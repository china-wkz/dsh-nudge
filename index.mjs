/**
 * dsh-nudge - narration kit.
 *
 * Tool calls never count. Two signals, either one triggers a reminder on the
 * next step:
 * - how many consecutive thinking rounds produced no user-facing text;
 * - how long a single thinking round took, so one very long thought is enough.
 *
 * Any assistant text or a new user turn resets both. The reminder is appended
 * to the next request; nothing is ever blocked.
 *
 * Every failure path falls back to the downstream decision.
 */

import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import z from '@deepseek-ai/schemastery'

export const name = 'nudge'

/** Default language for the injected copy: Chinese when the OS locale is Chinese. */
function osLocale() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase()
  } catch {
    return 'en'
  }
}

const CHINESE = osLocale().startsWith('zh')

const DEFAULT_REMINDER = CHINESE
  ? '工作规范提醒：你已经有一段时间没有向用户说明进展了。继续之前，先用一两句话讲清当前进度和下一步；若刚说明过，可忽略本条。'
  : 'Narration reminder: you have gone a while without telling the user what is happening. '
    + 'Before continuing, say in one or two sentences where things stand and what you will do next. '
    + 'Ignore this if you just did.'

const DEFAULT_SUMMARY = CHINESE ? '工作规范：先说明再继续' : 'Narration check: say something first'

/**
 * Row configuration. Volatile fields are editable from the Plugins page.
 * Tool calls never count; only silent thinking rounds and single-turn duration.
 */
export const Config = z.object({
  enabled: z.boolean().default(true).description('插件总开关'),
  silenceLimit: z.number().step(1).min(0).default(3)
    .description('连续多少个思考回合没说话就提醒；0 关闭该轴').volatile(),
  turnSeconds: z.number().step(1).min(0).default(120)
    .description('单次思考超过多少秒就在下一步提醒；0 关闭该轴').volatile(),
  preset: z.string().default('*')
    .description('旧字段：单个预设 id，* 表示全部'),
  presets: z.array(z.string()).default([])
    .description('生效的预设列表，* 表示全部；为空时回退到 preset').volatile(),
  skipSubagents: z.boolean().default(true)
    .description('子智能体会话是否也提醒').volatile(),
  reminder: z.string().default(DEFAULT_REMINDER)
    .description('提醒正文').volatile(),
  // 已废弃的旧字段，仅为兼容已保存的配置保留，不再参与任何判断。
  remindAfterSeconds: z.number().min(0).default(0).description('已废弃'),
  gateAfter: z.number().min(0).default(0).description('已废弃'),
  gateAfterSeconds: z.number().min(0).default(0).description('已废弃'),
})

/** Freeze a freshly built message tree the way the message helpers do. */
function frozen(value) {
  if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) frozen(item)
    Object.freeze(value)
  }
  return value
}

/** Build one user-role notice carrying the reminder. */
function reminderMessage(text, summary) {
  return frozen({
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: { kind: name, form: 'notice', summary },
  })
}

/** Whether an assistant message carries any user-facing text. */
function hasText(message) {
  const content = message?.content
  if (!Array.isArray(content)) return false
  return content.some(block => block?.type === 'text'
    && typeof block.text === 'string'
    && block.text.trim() !== '')
}

/** Whether an assistant message carries a thinking block. */
function hasReasoning(message) {
  const content = message?.content
  if (!Array.isArray(content)) return false
  return content.some(block => block?.type === 'reasoning')
}

/** Unwrap a volatile config reference; plain values pass through. */
function unwrap(value) {
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    try {
      return value.get()
    } catch {
      return undefined
    }
  }
  return value
}

/** Non-negative integer or the fallback. */
function count(value, fallback) {
  const plain = unwrap(value)
  return Number.isSafeInteger(plain) && plain >= 0 ? plain : fallback
}

/** Apply the row config defensively: bad values fall back to defaults. */
function resolveConfig(config) {
  const source = config ?? {}
  return {
    enabled: typeof unwrap(source.enabled) === 'boolean' ? unwrap(source.enabled) : true,
    silenceLimit: count(source.silenceLimit, 3),
    turnSeconds: count(source.turnSeconds, 120),
    preset: typeof unwrap(source.preset) === 'string' && unwrap(source.preset).trim() !== ''
      ? unwrap(source.preset).trim()
      : '*',
    presets: Array.isArray(unwrap(source.presets))
      ? unwrap(source.presets).filter(value => typeof value === 'string' && value.trim() !== '')
      : [],
    skipSubagents: typeof unwrap(source.skipSubagents) === 'boolean' ? unwrap(source.skipSubagents) : true,
    reminder: typeof unwrap(source.reminder) === 'string' && unwrap(source.reminder).trim() !== ''
      ? unwrap(source.reminder)
      : DEFAULT_REMINDER,
  }
}

/**
 * Install the reminder listeners.
 * @param {object} ctx - plugin context; listeners are disposed with it.
 * @param {object} [config] - row config from the composition.
 */
export function apply(ctx, config) {
  const options = resolveConfig(config)
  if (!options.enabled) return
  try {
    appendFileSync(join(tmpdir(), 'dsh-nudge.log'), `${new Date().toISOString()} config limit=${options.silenceLimit} turnSeconds=${options.turnSeconds} preset=${options.preset} skipSubagents=${options.skipSubagents}\n`)
  } catch {
    // Diagnostics only.
  }

  /**
   * Per-session state:
   * - silent: consecutive thinking rounds with no user-facing text;
   * - lastEventAt: when the previous session event landed, so the next
   *   assistant message measures only the request that followed it;
   * - preStepMs: the older pre-step based measure, kept for comparison;
   * - turnMs: the current round duration, measured from the previous event;
   * - longTurn: sticky flag set by a round over the duration threshold.
   */
  const state = new WeakMap()

  const stateOf = (session) => {
    let current = state.get(session)
    if (current === undefined) {
      current = { silent: 0, startedAt: null, preStepMs: 0, turnMs: 0, longTurn: false, lastEventAt: Date.now() }
      state.set(session, current)
    }
    return current
  }

  const inScope = (agent) => {
    try {
      if (agent === undefined || agent.session === undefined) return false
      const header = agent.session.header
      if (options.skipSubagents
        && (header?.origin === 'subagent' || (header?.delegationDepth ?? 0) > 0)) return false
      const wanted = options.presets.length > 0
        ? options.presets
        : (options.preset === '*' ? ['*'] : [options.preset])
      if (wanted.includes('*')) return true
      const presets = ctx.get('agentPresets')
      if (presets === undefined) return false
      return wanted.includes(presets.presetForSession(agent.session))
    } catch {
      return false
    }
  }

  // A thinking round ends with one assistant message: text resets, silence counts.
  ctx.on('session/event', (session, event) => {
    try {
      if (session === undefined || event === undefined) return
      const now = Date.now()
      if (event.type === 'assistant/message') {
        const message = event.data?.message ?? event.data
        if (hasText(message)) {
          state.delete(session)
          return
        }
        if (!hasReasoning(message)) {
          // A pure tool-call step: tool calls never count as a thinking round.
          stateOf(session).lastEventAt = now
          return
        }
        const current = stateOf(session)
        const gap = Math.max(0, now - current.lastEventAt)
        const fromStep = current.startedAt === null ? 0 : Math.max(0, now - current.startedAt)
        // The first message of a turn can have no preceding event, so fall back
        // to the request start; later rounds use the event gap directly.
        const duration = gap >= 1000 ? gap : (fromStep > 0 ? fromStep : gap)
        current.silent += 1
        current.preStepMs = fromStep
        current.turnMs = duration
        current.lastEventAt = now
        try {
          appendFileSync(join(tmpdir(), 'dsh-nudge.log'), `${new Date().toISOString()} turn silent=${current.silent} durationMs=${duration} gapMs=${gap} preStepMs=${current.preStepMs} limit=${options.silenceLimit} turnSeconds=${options.turnSeconds}\n`)
        } catch {
          // Diagnostics only.
        }
        if (options.turnSeconds > 0 && duration >= options.turnSeconds * 1000) {
          current.longTurn = true
        }
        return
      }
      // A new turn or a message the user inserted mid-turn starts a fresh count.
      if (event.type === 'turn/start' || String(event.type).includes('user')) {
        state.delete(session)
        return
      }
      stateOf(session).lastEventAt = now
    } catch {
      // Advisory plugin: never interfere with session logging.
    }
  })

  // Decide on entry, then stamp the start of this thinking round.
  ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
    const startedAt = Date.now()
    const decision = await next()
    try {
      if (decision.kind === 'reject' || signal?.aborted || !inScope(agent)) return decision
      const current = stateOf(agent.session)
      const dueTurns = options.silenceLimit > 0 && current.silent >= options.silenceLimit
      const dueTurn = current.longTurn
        || (options.turnSeconds > 0 && current.turnMs >= options.turnSeconds * 1000)
      current.startedAt = startedAt
      if (!dueTurns && !dueTurn) return decision
      try {
        appendFileSync(join(tmpdir(), 'dsh-nudge.log'), `${new Date().toISOString()} trigger limit=${options.silenceLimit} turnSeconds=${options.turnSeconds} silent=${current.silent} turnMs=${current.turnMs} preStepMs=${current.preStepMs} longTurn=${current.longTurn} turnsDue=${dueTurns} turnDue=${dueTurn}\n`)
      } catch {
        // Diagnostics only.
      }
      current.silent = 0
      current.turnMs = 0
      current.preStepMs = 0
      current.longTurn = false
      return {
        ...decision,
        messages: [...decision.messages, reminderMessage(options.reminder, DEFAULT_SUMMARY)],
      }
    } catch {
      return decision
    }
  })
}

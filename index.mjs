/**
 * dsh-nudge - standard-mode narration kit.
 *
 * Two layers keep the model talking while it works:
 * - a reminder notice after a run of silent tool calls, and
 * - a hard gate that refuses the next tool call once the silence gets worse,
 *   forcing one short status sentence before the model may continue.
 *
 * Any assistant text or a new turn resets the silence count, so a model that
 * keeps narrating is never interrupted. Advisory by default: the gate is
 * escalation, not constant friction, and every failure path falls back to the
 * downstream decision.
 */

import { randomUUID } from 'node:crypto'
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
  ? '工作规范提醒：你已连续多步没有向用户说明进展。继续之前，先用一两句话讲清当前进度和下一步；若刚说明过，可忽略本条。'
  : 'Narration reminder: you have gone several steps without telling the user what is happening. '
    + 'Before continuing, say in one or two sentences where things stand and what you will do next. '
    + 'Ignore this if you just did.'

const DEFAULT_SUMMARY = CHINESE ? '工作规范：先说明再继续' : 'Narration check: say something first'

/** Row configuration. Volatile fields are editable from the Plugins page. */
export const Config = z.object({
  enabled: z.boolean().default(true).description('插件总开关'),
  silenceLimit: z.number().step(1).min(1).default(3)
    .description('连续多少次工具调用没说话才提醒').volatile(),
  gateAfter: z.number().step(1).min(0).default(6)
    .description('连续多少次没说话就阻断下一次工具调用；0 表示不阻断').volatile(),
  preset: z.string().default('*')
    .description('只对哪个预设生效，* 表示全部'),
  skipSubagents: z.boolean().default(true).description('跳过子代理会话'),
  reminder: z.string().default(DEFAULT_REMINDER)
    .description('提醒正文').volatile(),
  summary: z.string().default(DEFAULT_SUMMARY).description('会话里显示的摘要'),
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

/** Apply the row config defensively: bad values fall back to defaults. */
function resolveConfig(config) {
  const source = config ?? {}
  const limit = source.silenceLimit
  const gate = source.gateAfter
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : true,
    silenceLimit: Number.isSafeInteger(limit) && limit >= 1 ? limit : 3,
    gateAfter: Number.isSafeInteger(gate) && gate >= 0 ? gate : 6,
    preset: typeof source.preset === 'string' && source.preset.trim() !== ''
      ? source.preset.trim()
      : '*',
    skipSubagents: typeof source.skipSubagents === 'boolean' ? source.skipSubagents : true,
    reminder: typeof source.reminder === 'string' && source.reminder.trim() !== ''
      ? source.reminder
      : DEFAULT_REMINDER,
    summary: typeof source.summary === 'string' && source.summary.trim() !== ''
      ? source.summary
      : DEFAULT_SUMMARY,
  }
}

/** Model-facing reason the gate returns to the blocked call. */
function gateReason(after, chinese) {
  return chinese
    ? `你已经连续 ${after} 次工具调用没有对用户说话。先用一两句话说明当前进度和下一步，然后重新调用这个工具。`
    : `You have gone ${after} tool calls without telling the user anything. `
      + 'Say in one or two sentences where things stand and what you will do next, then retry this tool call.'
}

/**
 * Install the reminder and gate listeners.
 * @param {object} ctx - plugin context; listeners are disposed with it.
 * @param {object} [config] - row config from the composition.
 */
export function apply(ctx, config) {
  const options = resolveConfig(config)
  if (!options.enabled) return

  /** Per-session count of silent tool calls since the last assistant text. */
  const silence = new WeakMap()

  /** True while a blocked call still needs the model to speak. */
  const gated = new WeakSet()

  const inScope = (agent) => {
    try {
      if (agent === undefined || agent.session === undefined) return false
      const header = agent.session.header
      if (options.skipSubagents
        && (header?.origin === 'subagent' || (header?.delegationDepth ?? 0) > 0)) return false
      if (options.preset === '*') return true
      const presets = ctx.get('agentPresets')
      if (presets === undefined) return false
      return presets.presetForSession(agent.session) === options.preset
    } catch {
      return false
    }
  }

  // Any assistant text or a new turn means the model is (still) talking: reset.
  ctx.on('session/event', (session, event) => {
    try {
      if (session === undefined || event === undefined) return
      if (event.type === 'assistant/message' && hasText(event.data)) {
        silence.set(session, 0)
        gated.delete(session)
        return
      }
      if (event.type === 'turn/start') {
        silence.set(session, 0)
        gated.delete(session)
      }
    } catch {
      // Advisory plugin: never interfere with session logging.
    }
  })

  // Gate: once the silence crosses the threshold, refuse the next call until
  // the model says something. The denial itself is the feedback.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const downstream = await next()
    try {
      const agent = exec?.agent
      if (downstream.kind !== 'allow' || !inScope(agent)) return downstream
      const session = agent.session
      if (options.gateAfter <= 0) return downstream
      const count = silence.get(session) ?? 0
      if (count < options.gateAfter) return downstream
      silence.set(session, 0)
      gated.add(session)
      return { kind: 'deny', reason: gateReason(options.gateAfter, CHINESE) }
    } catch {
      return downstream
    }
  })

  ctx.on('tools/post-execute', async (exec, _result, next) => {
    let reminder
    try {
      const agent = exec?.agent
      if (inScope(agent)) {
        const session = agent.session
        const count = (silence.get(session) ?? 0) + 1
        silence.set(session, count)
        // Remind on every multiple of the soft threshold; the gate escalates
        // separately and is not cancelled by a notice.
        if (count % options.silenceLimit === 0) {
          reminder = reminderMessage(options.reminder, options.summary)
        }
      }
    } catch {
      reminder = undefined
    }
    const downstream = await next()
    if (reminder === undefined || downstream === undefined) return downstream
    return {
      ...downstream,
      additionalContexts: [reminder, ...(downstream.additionalContexts ?? [])],
    }
  })
}

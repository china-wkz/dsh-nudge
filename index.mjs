/**
 * dsh-nudge - narration kit.
 *
 * Counts model turns ("steps"), not tool calls: a step that calls ten tools is
 * one step, a step that says one sentence resets the count. After a run of
 * silent steps a reminder is appended to the next request; once the silence
 * gets worse, the next tool call is denied until the model says something.
 *
 * Any assistant text or a new user turn resets the count, so a model that
 * keeps narrating is never interrupted. Every failure path falls back to the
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
  ? '工作规范提醒：你已经连续多个回合没有向用户说明进展。继续之前，先用一两句话讲清当前进度和下一步；若刚说明过，可忽略本条。'
  : 'Narration reminder: you have gone several turns without telling the user what is happening. '
    + 'Before continuing, say in one or two sentences where things stand and what you will do next. '
    + 'Ignore this if you just did.'

const DEFAULT_SUMMARY = CHINESE ? '工作规范：先说明再继续' : 'Narration check: say something first'

/** Row configuration. Volatile fields are editable from the Plugins page. */
export const Config = z.object({
  enabled: z.boolean().default(true).description('插件总开关'),
  silenceLimit: z.number().step(1).min(1).default(3)
    .description('连续多少个模型回合没说话才提醒').volatile(),
  gateAfter: z.number().step(1).min(0).default(6)
    .description('连续多少个回合没说话就阻断下一次工具调用；0 表示不阻断').volatile(),
  preset: z.string().default('*')
    .description('只对哪个预设生效，* 表示全部').volatile(),
  reminder: z.string().default(DEFAULT_REMINDER)
    .description('提醒正文').volatile(),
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
    reminder: typeof source.reminder === 'string' && source.reminder.trim() !== ''
      ? source.reminder
      : DEFAULT_REMINDER,
  }
}

/** Model-facing reason the gate returns to the blocked call. */
function gateReason(after, chinese) {
  return chinese
    ? `你已经连续 ${after} 个回合没有对用户说话。先用一两句话说明当前进度和下一步，然后重新调用这个工具。`
    : `You have gone ${after} turns without telling the user anything. `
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

  /** Per-session silent-step counter and the count at which the last reminder fired. */
  const state = new WeakMap()

  const stateOf = (session) => {
    let current = state.get(session)
    if (current === undefined) {
      current = { silent: 0, nudgedAt: 0 }
      state.set(session, current)
    }
    return current
  }

  const inScope = (agent) => {
    try {
      if (agent === undefined || agent.session === undefined) return false
      const header = agent.session.header
      if (header?.origin === 'subagent' || (header?.delegationDepth ?? 0) > 0) return false
      if (options.preset === '*') return true
      const presets = ctx.get('agentPresets')
      if (presets === undefined) return false
      return presets.presetForSession(agent.session) === options.preset
    } catch {
      return false
    }
  }

  // Count turns without user-facing text; any text or a new turn starts over.
  ctx.on('session/event', (session, event) => {
    try {
      if (session === undefined || event === undefined) return
      if (event.type === 'assistant/message') {
        if (hasText(event.data)) {
          state.delete(session)
        } else {
          stateOf(session).silent += 1
        }
        return
      }
      if (event.type === 'turn/start') state.delete(session)
    } catch {
      // Advisory plugin: never interfere with session logging.
    }
  })

  // Reminder: appended to the next request instead of waiting for a tool call.
  ctx.on('agent/pre-step', async ({ agent, signal }, next) => {
    const decision = await next()
    try {
      if (decision.kind === 'reject' || signal?.aborted || !inScope(agent)) return decision
      const current = stateOf(agent.session)
      if (current.silent < options.silenceLimit) return decision
      if (current.silent <= current.nudgedAt) return decision
      current.nudgedAt = current.silent
      return {
        ...decision,
        messages: [...decision.messages, reminderMessage(options.reminder, DEFAULT_SUMMARY)],
      }
    } catch {
      return decision
    }
  })

  // Gate: silence past the hard threshold refuses the next tool call.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const downstream = await next()
    try {
      const agent = exec?.agent
      if (downstream.kind !== 'allow' || !inScope(agent)) return downstream
      if (options.gateAfter <= 0) return downstream
      const current = stateOf(agent.session)
      if (current.silent < options.gateAfter) return downstream
      state.delete(agent.session)
      return { kind: 'deny', reason: gateReason(options.gateAfter, CHINESE) }
    } catch {
      return downstream
    }
  })
}

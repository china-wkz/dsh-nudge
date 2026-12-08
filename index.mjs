/**
 * Standard-mode narration kit.
 *
 * Silences-aware nudge: whenever a standard-mode agent has gone several tool
 * calls without saying anything to the user, one short reminder is appended to
 * the conversation. Any assistant text (or a new turn) resets the count, so a
 * model that keeps narrating is never interrupted, while a long silent run is
 * reminded indefinitely - there is no per-turn cap.
 *
 * The editing surface is the Plugins page's row configuration form (client.js);
 * the fields marked volatile below are the ones that form writes.
 *
 * Advisory only: it never blocks, rewrites, or delays a tool call, and every
 * failure path falls back to the downstream decision.
 */

import { randomUUID } from 'node:crypto'
import z from '@deepseek-ai/schemastery'

export const name = 'nudge'

const DEFAULT_REMINDER = '工作规范提醒：你已连续执行多步操作。继续之前，先用一两句话向用户说明：'
  + '当前进度、接下来打算做什么。若最近刚说明过，可忽略本条。'

const DEFAULT_SUMMARY = '工作规范：先说明再继续'

/** Row configuration. Volatile fields are editable from the Plugins page. */
export const Config = z.object({
  enabled: z.boolean().default(true).description('插件总开关'),
  silenceLimit: z.number().step(1).min(1).default(3)
    .description('连续多少次工具调用没说话才提醒').volatile(),
  preset: z.string().default('standard')
    .description('只对哪个预设生效').volatile(),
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
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : true,
    silenceLimit: Number.isSafeInteger(limit) && limit >= 1 ? limit : 3,
    preset: typeof source.preset === 'string' && source.preset.trim() !== ''
      ? source.preset.trim()
      : 'standard',
    skipSubagents: typeof source.skipSubagents === 'boolean' ? source.skipSubagents : true,
    reminder: typeof source.reminder === 'string' && source.reminder.trim() !== ''
      ? source.reminder
      : DEFAULT_REMINDER,
    summary: typeof source.summary === 'string' && source.summary.trim() !== ''
      ? source.summary
      : DEFAULT_SUMMARY,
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

  /** Per-session silence counter; the session object is stable across a conversation. */
  const silence = new WeakMap()

  const silenceOf = (session) => silence.get(session) ?? 0

  /** Only ordinary top-level sessions of the configured preset are nudged. */
  const eligible = (agent) => {
    try {
      if (agent === undefined || agent.session === undefined) return false
      const header = agent.session.header
      if (options.skipSubagents
        && (header?.origin === 'subagent' || (header?.delegationDepth ?? 0) > 0)) return false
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
        return
      }
      if (event.type === 'turn/start') silence.set(session, 0)
    } catch {
      // Advisory plugin: never interfere with session logging.
    }
  })

  ctx.on('tools/post-execute', async (exec, _result, next) => {
    let reminder
    try {
      const agent = exec?.agent
      if (eligible(agent)) {
        const session = agent.session
        const count = silenceOf(session) + 1
        if (count >= options.silenceLimit) {
          silence.set(session, 0)
          reminder = reminderMessage(options.reminder, options.summary)
        } else {
          silence.set(session, count)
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

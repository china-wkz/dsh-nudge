import assert from 'node:assert/strict'
import * as plugin from '../index.mjs'

function harness(config, options = {}) {
  const handlers = new Map()
  let preset = options.preset ?? 'standard'
  let presetsAvailable = options.presetsAvailable ?? true
  const ctx = {
    on(event, handler) {
      handlers.set(event, handler)
    },
    get(name) {
      if (name !== 'agentPresets' || !presetsAvailable) return undefined
      return { presetForSession: () => preset }
    },
  }
  plugin.apply(ctx, config)
  return {
    handlers,
    setPreset(value) { preset = value },
    setPresetsAvailable(value) { presetsAvailable = value },
  }
}

const agent = (header = { delegationDepth: 0 }) => ({ session: { header } })
const ex = a => ({ agent: a })
const allow = async () => ({ kind: 'allow' })
const proceed = async () => ({ kind: 'proceed', messages: [] })

function silentStep(handlers, a) {
  handlers.get('session/event')(a.session, { type: 'assistant/message', data: { content: [] } })
}

function spokenStep(handlers, a, text = '我先改这个文件') {
  handlers.get('session/event')(a.session, {
    type: 'assistant/message',
    data: { content: [{ type: 'text', text }] },
  })
}

async function preStep(handlers, a) {
  return handlers.get('agent/pre-step')({ agent: a, step: 1 }, proceed)
}

// Reminder after the configured number of silent turns, counted per turn.
{
  const { handlers } = harness({ gateAfter: 100 })
  const a = agent()
  for (let i = 0; i < 2; i += 1) silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  silentStep(handlers, a)
  const decision = await preStep(handlers, a)
  assert.equal(decision.messages.length, 1)
  assert.equal(decision.messages[0].source.kind, 'nudge')
  assert.match(decision.messages[0].content[0].text, /工作规范提醒|Narration reminder/)

  // One reminder per threshold crossing, not one per step.
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Many tool calls inside one turn still count as one turn.
{
  const { handlers } = harness({ silenceLimit: 2, gateAfter: 100 })
  const a = agent()
  silentStep(handlers, a)          // one turn that called many tools
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 1)
}

// Speaking resets the count.
{
  const { handlers } = harness({ silenceLimit: 3, gateAfter: 100 })
  const a = agent()
  silentStep(handlers, a)
  silentStep(handlers, a)
  spokenStep(handlers, a)
  silentStep(handlers, a)
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// A new user turn resets the count.
{
  const { handlers } = harness({ silenceLimit: 2, gateAfter: 100 })
  const a = agent()
  silentStep(handlers, a)
  handlers.get('session/event')(a.session, { type: 'turn/start', data: { turn: 2 } })
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Gate: silence past the hard threshold refuses the next tool call once.
{
  const { handlers } = harness({ silenceLimit: 2, gateAfter: 3 })
  const a = agent()
  for (let i = 0; i < 3; i += 1) silentStep(handlers, a)
  const denied = await handlers.get('tools/pre-execute')(ex(a), allow)
  assert.equal(denied.kind, 'deny')
  assert.match(denied.reason, /3/)
  const retried = await handlers.get('tools/pre-execute')(ex(a), allow)
  assert.equal(retried.kind, 'allow')
}

// Gate can be disabled.
{
  const { handlers } = harness({ gateAfter: 0 })
  const a = agent()
  for (let i = 0; i < 12; i += 1) silentStep(handlers, a)
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'allow')
}

// Default scope is every preset; an explicit preset still filters.
{
  const anyPreset = harness(undefined, { preset: 'minimal' })
  const a = agent()
  silentStep(anyPreset.handlers, a)
  silentStep(anyPreset.handlers, a)
  silentStep(anyPreset.handlers, a)
  assert.equal((await preStep(anyPreset.handlers, a)).messages.length, 1)

  const onlyStandard = harness({ preset: 'standard' }, { preset: 'minimal' })
  const b = agent()
  silentStep(onlyStandard.handlers, b)
  silentStep(onlyStandard.handlers, b)
  silentStep(onlyStandard.handlers, b)
  assert.equal((await preStep(onlyStandard.handlers, b)).messages.length, 0)
}

// Subagent sessions are always skipped.
{
  const { handlers } = harness()
  const child = agent({ origin: 'subagent', delegationDepth: 1 })
  for (let i = 0; i < 9; i += 1) silentStep(handlers, child)
  assert.equal((await preStep(handlers, child)).messages.length, 0)
}

// Invalid values fall back to the defaults.
{
  const { handlers } = harness({ silenceLimit: 0, gateAfter: -1 })
  const a = agent()
  for (let i = 0; i < 3; i += 1) silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 1)
  for (let i = 0; i < 3; i += 1) silentStep(handlers, a)
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'deny')
}

// Master switch: no listeners at all.
{
  const { handlers } = harness({ enabled: false })
  assert.equal(handlers.size, 0)
}

// Downstream decisions are preserved; downstream errors still propagate.
{
  const { handlers } = harness({ silenceLimit: 1, gateAfter: 1 })
  const a = agent()
  silentStep(handlers, a)
  const deniedDownstream = async () => ({ kind: 'deny', reason: 'other policy' })
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), deniedDownstream)).reason, 'other policy')

  const withMessages = async () => ({ kind: 'proceed', messages: [{ existing: true }] })
  const merged = await handlers.get('agent/pre-step')({ agent: a, step: 2 }, withMessages)
  assert.equal(merged.messages.length, 2)
  assert.deepEqual(merged.messages[0], { existing: true })
}

console.log('nudge tests passed (turn-based reminder + gate)')

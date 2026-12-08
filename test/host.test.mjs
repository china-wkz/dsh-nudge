import assert from 'node:assert/strict'
import * as plugin from '../index.mjs'

let clock = 1_000_000
const realNow = Date.now
Date.now = () => clock
const advance = seconds => { clock += seconds * 1000 }

function harness(config, options = {}) {
  const handlers = new Map()
  let preset = options.preset ?? 'standard'
  let presetsAvailable = options.presetsAvailable ?? true
  const ctx = {
    on(event, handler) { handlers.set(event, handler) },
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
const preStep = (handlers, a) => handlers.get('agent/pre-step')({ agent: a, step: 1 }, proceed)

// Turn axis: three silent turns remind; the fourth does not repeat.
{
  const { handlers } = harness({ remindAfterSeconds: 0, gateAfterSeconds: 0 })
  const a = agent()
  silentStep(handlers, a)
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 1)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Time axis: one long thought is enough.
{
  const { handlers } = harness({ silenceLimit: 0, gateAfterSeconds: 0 })
  const a = agent()
  silentStep(handlers, a)          // a single turn, but it took minutes
  advance(180)
  assert.equal((await preStep(handlers, a)).messages.length, 1)
}

// Speaking resets both axes.
{
  const { handlers } = harness({ silenceLimit: 2, remindAfterSeconds: 100 })
  const a = agent()
  silentStep(handlers, a)
  advance(150)
  spokenStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// A new user turn resets both axes.
{
  const { handlers } = harness({ silenceLimit: 2, remindAfterSeconds: 100 })
  const a = agent()
  silentStep(handlers, a)
  advance(150)
  handlers.get('session/event')(a.session, { type: 'turn/start', data: { turn: 2 } })
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Gate by turns.
{
  const { handlers } = harness({ silenceLimit: 2, gateAfter: 3, gateAfterSeconds: 0 })
  const a = agent()
  for (let i = 0; i < 3; i += 1) silentStep(handlers, a)
  const denied = await handlers.get('tools/pre-execute')(ex(a), allow)
  assert.equal(denied.kind, 'deny')
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'allow')
}

// Gate by time: a single very long thought blocks the next tool call.
{
  const { handlers } = harness({ silenceLimit: 0, gateAfter: 0, gateAfterSeconds: 300 })
  const a = agent()
  silentStep(handlers, a)
  advance(301)
  const denied = await handlers.get('tools/pre-execute')(ex(a), allow)
  assert.equal(denied.kind, 'deny')
  assert.match(denied.reason, /300|5 分钟|5 minutes|秒|seconds/)
}

// Zero disables both axes.
{
  const { handlers } = harness({
    silenceLimit: 0, remindAfterSeconds: 0, gateAfter: 0, gateAfterSeconds: 0,
  })
  const a = agent()
  for (let i = 0; i < 20; i += 1) silentStep(handlers, a)
  advance(10_000)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'allow')
}

// Default scope is every preset; an explicit preset still filters.
{
  const anyPreset = harness(undefined, { preset: 'minimal' })
  const a = agent()
  for (let i = 0; i < 3; i += 1) silentStep(anyPreset.handlers, a)
  assert.equal((await preStep(anyPreset.handlers, a)).messages.length, 1)

  const onlyStandard = harness({ preset: 'standard' }, { preset: 'minimal' })
  const b = agent()
  for (let i = 0; i < 3; i += 1) silentStep(onlyStandard.handlers, b)
  assert.equal((await preStep(onlyStandard.handlers, b)).messages.length, 0)
}

// Subagent sessions are always skipped.
{
  const { handlers } = harness()
  const child = agent({ origin: 'subagent', delegationDepth: 1 })
  for (let i = 0; i < 9; i += 1) silentStep(handlers, child)
  advance(600)
  assert.equal((await preStep(handlers, child)).messages.length, 0)
}

// Invalid values fall back to defaults.
{
  const { handlers } = harness({
    silenceLimit: -1, remindAfterSeconds: -5, gateAfter: -2, gateAfterSeconds: -3,
  })
  const a = agent()
  for (let i = 0; i < 3; i += 1) silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 1)
}

// Master switch: no listeners at all.
{
  const { handlers } = harness({ enabled: false })
  assert.equal(handlers.size, 0)
}

// Downstream decisions are preserved.
{
  const { handlers } = harness({ silenceLimit: 1, gateAfter: 1, gateAfterSeconds: 0 })
  const a = agent()
  silentStep(handlers, a)
  const deniedDownstream = async () => ({ kind: 'deny', reason: 'other policy' })
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), deniedDownstream)).reason, 'other policy')

  const withMessages = async () => ({ kind: 'proceed', messages: [{ existing: true }] })
  const merged = await handlers.get('agent/pre-step')({ agent: a, step: 2 }, withMessages)
  assert.equal(merged.messages.length, 2)
  assert.deepEqual(merged.messages[0], { existing: true })
}

Date.now = realNow
console.log('nudge tests passed (turn + time axes)')

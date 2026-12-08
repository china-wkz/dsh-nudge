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
const proceed = async () => ({ kind: 'proceed', messages: [] })
const preStep = (handlers, a) => handlers.get('agent/pre-step')({ agent: a, step: 1 }, proceed)

// The real payload nests the message: { turn, step, message, stream }.
function silentStep(handlers, a) {
  handlers.get('session/event')(a.session, {
    type: 'assistant/message',
    data: {
      turn: 1, step: 1, stream: [],
      message: { role: 'assistant', content: [{ type: 'reasoning', text: 'hmm' }] },
    },
  })
}

// A step that only calls tools carries neither text nor reasoning.
function toolOnlyStep(handlers, a) {
  handlers.get('session/event')(a.session, {
    type: 'assistant/message',
    data: {
      turn: 1, step: 1, stream: [],
      message: {
        role: 'assistant',
        content: [{ type: 'tool-call', id: 'c1', name: 'pwsh', arguments: '{}' }],
      },
    },
  })
}
function spokenStep(handlers, a, text = '我先改这个文件') {
  handlers.get('session/event')(a.session, {
    type: 'assistant/message',
    data: {
      turn: 1, step: 1, stream: [],
      message: { role: 'assistant', content: [{ type: 'text', text }] },
    },
  })
}

// Turn axis: three silent thinking rounds remind; tool calls never add up.
{
  const { handlers } = harness({ turnSeconds: 0 })
  const a = agent()
  for (let i = 0; i < 2; i += 1) {
    await preStep(handlers, a)
    silentStep(handlers, a)
  }
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 1)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Time axis: one single thinking round longer than the threshold is enough.
{
  const { handlers } = harness({ silenceLimit: 0, turnSeconds: 120 })
  const a = agent()
  await preStep(handlers, a)
  advance(200)                      // this one thought took 200 s
  silentStep(handlers, a)
  const decision = await preStep(handlers, a)
  assert.equal(decision.messages.length, 1)
  // A short turn right after does not repeat it.
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// A long turn stays pending even when another round lands before the request.
{
  const { handlers } = harness({ silenceLimit: 0, turnSeconds: 60 })
  const a = agent()
  await preStep(handlers, a)
  advance(90)
  silentStep(handlers, a)          // a 90 s thinking round
  advance(1)
  silentStep(handlers, a)          // a later short round would overwrite turnMs
  assert.equal((await preStep(handlers, a)).messages.length, 1)
  // Consumed once, then quiet again.
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Speaking clears a pending long turn as well.
{
  const { handlers } = harness({ silenceLimit: 0, turnSeconds: 60 })
  const a = agent()
  await preStep(handlers, a)
  advance(90)
  silentStep(handlers, a)          // long turn pending
  spokenStep(handlers, a)          // a reply to the user clears everything
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Speaking resets both axes.
{
  const { handlers } = harness({ silenceLimit: 2, turnSeconds: 60 })
  const a = agent()
  await preStep(handlers, a)
  advance(90)
  silentStep(handlers, a)
  spokenStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// A user message inserted mid-turn also resets both axes.
{
  const { handlers } = harness({ silenceLimit: 2, turnSeconds: 60 })
  const a = agent()
  await preStep(handlers, a)
  advance(90)
  silentStep(handlers, a)
  handlers.get('session/event')(a.session, {
    type: 'user/message',
    data: { content: [{ type: 'text', text: '插一句' }] },
  })
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// A new user turn resets both axes.
{
  const { handlers } = harness({ silenceLimit: 2, turnSeconds: 60 })
  const a = agent()
  await preStep(handlers, a)
  advance(90)
  silentStep(handlers, a)
  handlers.get('session/event')(a.session, { type: 'turn/start', data: { turn: 2 } })
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Zero disables both axes.
{
  const { handlers } = harness({ silenceLimit: 0, turnSeconds: 0 })
  const a = agent()
  for (let i = 0; i < 10; i += 1) {
    await preStep(handlers, a)
    advance(600)
    silentStep(handlers, a)
  }
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  assert.equal(handlers.has('tools/pre-execute'), false)
}

// Default scope is every preset; an explicit preset still filters.
{
  const anyPreset = harness(undefined, { preset: 'minimal' })
  const a = agent()
  for (let i = 0; i < 3; i += 1) {
    await preStep(anyPreset.handlers, a)
    silentStep(anyPreset.handlers, a)
  }
  assert.equal((await preStep(anyPreset.handlers, a)).messages.length, 1)

  const onlyStandard = harness({ preset: 'standard' }, { preset: 'minimal' })
  const b = agent()
  for (let i = 0; i < 3; i += 1) {
    await preStep(onlyStandard.handlers, b)
    silentStep(onlyStandard.handlers, b)
  }
  assert.equal((await preStep(onlyStandard.handlers, b)).messages.length, 0)
}

// Subagent sessions are skipped by default, and can be included on demand.
{
  const { handlers } = harness()
  const child = agent({ origin: 'subagent', delegationDepth: 1 })
  for (let i = 0; i < 5; i += 1) {
    await preStep(handlers, child)
    silentStep(handlers, child)
  }
  assert.equal((await preStep(handlers, child)).messages.length, 0)

  const included = harness({ skipSubagents: false, turnSeconds: 0 })
  const child2 = agent({ origin: 'subagent', delegationDepth: 1 })
  for (let i = 0; i < 3; i += 1) {
    await preStep(included.handlers, child2)
    silentStep(included.handlers, child2)
  }
  assert.equal((await preStep(included.handlers, child2)).messages.length, 1)
}

// Multiple presets can be selected at once.
{
  const both = harness({ presets: ['minimal', 'ptc'], turnSeconds: 0 })
  const a = agent()
  for (let i = 0; i < 3; i += 1) {
    await preStep(both.handlers, a)
    silentStep(both.handlers, a)
  }
  assert.equal((await preStep(both.handlers, a)).messages.length, 0)

  const b = agent()
  const minimal = harness({ presets: ['minimal', 'ptc'], turnSeconds: 0 }, { preset: 'minimal' })
  for (let i = 0; i < 3; i += 1) {
    await preStep(minimal.handlers, b)
    silentStep(minimal.handlers, b)
  }
  assert.equal((await preStep(minimal.handlers, b)).messages.length, 1)
}

// Invalid values fall back to defaults.
{
  const { handlers } = harness({ silenceLimit: -1, turnSeconds: -5 })
  const a = agent()
  for (let i = 0; i < 3; i += 1) {
    await preStep(handlers, a)
    silentStep(handlers, a)
  }
  assert.equal((await preStep(handlers, a)).messages.length, 1)
}

// Volatile fields arrive as { get } references and must be unwrapped.
{
  const { handlers } = harness({
    silenceLimit: { get: () => 2 },
    turnSeconds: { get: () => 60 },
    presets: { get: () => ['standard'] },
    skipSubagents: { get: () => true },
    reminder: { get: () => 'hi there' },
  })
  const a = agent()
  await preStep(handlers, a)
  silentStep(handlers, a)
  assert.equal((await preStep(handlers, a)).messages.length, 0)
  silentStep(handlers, a)
  const decision = await preStep(handlers, a)
  assert.equal(decision.messages.length, 1)
  assert.equal(decision.messages[0].content[0].text, 'hi there')
}

// Tool-call-only steps never count as thinking rounds.
{
  const { handlers } = harness({ turnSeconds: 0 })
  const a = agent()
  for (let i = 0; i < 10; i += 1) {
    await preStep(handlers, a)
    toolOnlyStep(handlers, a)
  }
  assert.equal((await preStep(handlers, a)).messages.length, 0)
}

// Master switch: no listeners at all.
{
  const { handlers } = harness({ enabled: false })
  assert.equal(handlers.size, 0)
}

// Existing downstream messages are preserved when the reminder is appended.
{
  const { handlers } = harness({ silenceLimit: 1, turnSeconds: 0 })
  const a = agent()
  await preStep(handlers, a)
  silentStep(handlers, a)
  const withMessages = async () => ({ kind: 'proceed', messages: [{ existing: true }] })
  const merged = await handlers.get('agent/pre-step')({ agent: a, step: 2 }, withMessages)
  assert.equal(merged.messages.length, 2)
  assert.deepEqual(merged.messages[0], { existing: true })
}

Date.now = realNow
console.log('nudge tests passed (silent turns + single-turn duration)')

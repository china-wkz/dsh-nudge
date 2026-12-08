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

const downstream = async () => ({ kind: 'proceed', messages: [], additionalContexts: [] })
const agent = (header = { delegationDepth: 0 }) => ({ session: { header } })
const ex = (a) => ({ agent: a })

// Default behavior: every third consecutive silent call.
{
  const { handlers } = harness()
  const post = handlers.get('tools/post-execute')
  const a = agent()
  const say = (text) => handlers.get('session/event')(a.session, {
    type: 'assistant/message', data: { content: [{ type: 'text', text }] },
  })
  const positions = []
  let sample
  for (let i = 1; i <= 9; i += 1) {
    const decision = await post(ex(a), {}, downstream)
    if ((decision.additionalContexts ?? []).length > 0) {
      positions.push(i)
      sample = decision.additionalContexts[0]
    }
  }
  assert.deepEqual(positions, [3, 6, 9])
  assert.equal(sample.role, 'user')
  assert.match(sample.id, /^[0-9a-f-]{36}$/)
  assert.match(sample.content[0].text, /工作规范提醒/)
  assert.equal(sample.source.kind, 'nudge')
  assert.equal(sample.source.form, 'notice')
  assert.ok(Object.isFrozen(sample))

  // Talking resets the count.
  await post(ex(a), {}, downstream)
  await post(ex(a), {}, downstream)
  say('我来改一下这个文件')
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 1)
}

// Configurable silence limit: 2 fires on the second call.
{
  const { handlers } = harness({ silenceLimit: 2 })
  const post = handlers.get('tools/post-execute')
  const a = agent()
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 1)
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 1)
}

// Invalid values fall back to the default of 3.
{
  const { handlers } = harness({ silenceLimit: 0 })
  const post = handlers.get('tools/post-execute')
  const a = agent()
  for (let i = 0; i < 2; i += 1) {
    assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  }
  assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 1)
}

// Master switch: no listeners at all.
{
  const { handlers } = harness({ enabled: false })
  assert.equal(handlers.size, 0)
}

// Custom reminder text is used verbatim.
{
  const { handlers } = harness({ silenceLimit: 1, reminder: '请先说明进展', summary: '摘要' })
  const decision = await handlers.get('tools/post-execute')(ex(agent()), {}, downstream)
  assert.equal(decision.additionalContexts[0].content[0].text, '请先说明进展')
  assert.equal(decision.additionalContexts[0].source.summary, '摘要')
}

// Preset filter follows config.
{
  const { handlers } = harness({ preset: 'minimal' })
  const post = handlers.get('tools/post-execute')
  const a = agent()
  for (let i = 0; i < 9; i += 1) {
    assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  }
}

// Other presets never trigger under the default config.
{
  const { handlers, setPreset } = harness()
  setPreset('minimal')
  const post = handlers.get('tools/post-execute')
  const a = agent()
  for (let i = 0; i < 9; i += 1) {
    assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  }
}

// Subagents are skipped unless configured otherwise.
{
  const skip = harness()
  const child = agent({ origin: 'subagent', delegationDepth: 1 })
  for (let i = 0; i < 9; i += 1) {
    assert.equal(((await skip.handlers.get('tools/post-execute')(ex(child), {}, downstream)).additionalContexts ?? []).length, 0)
  }
  const allow = harness({ skipSubagents: false, silenceLimit: 3 })
  const child2 = agent({ origin: 'subagent', delegationDepth: 1 })
  let fired = 0
  for (let i = 0; i < 3; i += 1) {
    fired += ((await allow.handlers.get('tools/post-execute')(ex(child2), {}, downstream)).additionalContexts ?? []).length
  }
  assert.equal(fired, 1)
}

// No per-turn cap: sixty silent calls keep producing reminders.
{
  const { handlers } = harness()
  const post = handlers.get('tools/post-execute')
  const a = agent()
  let fired = 0
  for (let i = 0; i < 60; i += 1) {
    fired += ((await post(ex(a), {}, downstream)).additionalContexts ?? []).length
  }
  assert.equal(fired, 20)
}

// Downstream contexts are preserved and errors still propagate.
{
  const { handlers } = harness({ silenceLimit: 1 })
  const post = handlers.get('tools/post-execute')
  const extra = { id: 'x', role: 'user', content: [{ type: 'text', text: 'downstream' }], source: { kind: 'time-context' } }
  const withDownstream = async () => ({ kind: 'proceed', messages: [], additionalContexts: [extra] })
  const merged = await post(ex(agent()), {}, withDownstream)
  assert.equal(merged.additionalContexts.length, 2)
  assert.equal(merged.additionalContexts[0].source.kind, 'nudge')
  assert.equal(merged.additionalContexts[1], extra)
  await assert.rejects(
    () => post(ex(agent()), {}, async () => { throw new Error('boom') }),
    /boom/,
  )
}

// Missing preset service disables the kit instead of failing.
{
  const { handlers, setPresetsAvailable } = harness()
  setPresetsAvailable(false)
  const post = handlers.get('tools/post-execute')
  const a = agent()
  for (let i = 0; i < 9; i += 1) {
    assert.equal(((await post(ex(a), {}, downstream)).additionalContexts ?? []).length, 0)
  }
}

console.log('nudge tests passed (configurable)')

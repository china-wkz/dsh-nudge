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

const proceed = async () => ({ kind: 'proceed', messages: [], additionalContexts: [] })
const allow = async () => ({ kind: 'allow' })
const agent = (header = { delegationDepth: 0 }) => ({ session: { header } })
const ex = a => ({ agent: a })

async function countCalls(handlers, a, n) {
  const post = handlers.get('tools/post-execute')
  let reminders = 0
  for (let i = 0; i < n; i += 1) {
    reminders += ((await post(ex(a), {}, proceed)).additionalContexts ?? []).length
  }
  return reminders
}

// Soft reminder: every third silent call, with the gate pushed out of the way.
{
  const { handlers } = harness({ gateAfter: 100 })
  assert.ok(handlers.get('tools/pre-execute'))
  const a = agent()
  const post = handlers.get('tools/post-execute')
  const positions = []
  for (let i = 1; i <= 9; i += 1) {
    const decision = await post(ex(a), {}, proceed)
    if ((decision.additionalContexts ?? []).length > 0) positions.push(i)
    assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'allow')
  }
  assert.deepEqual(positions, [3, 6, 9])
}

// Gate: after gateAfter silent calls the next call is denied once.
{
  const { handlers } = harness({ gateAfter: 4 })
  const a = agent()
  await countCalls(handlers, a, 4)
  const denied = await handlers.get('tools/pre-execute')(ex(a), allow)
  assert.equal(denied.kind, 'deny')
  assert.match(denied.reason, /4/)
  const retried = await handlers.get('tools/pre-execute')(ex(a), allow)
  assert.equal(retried.kind, 'allow')
}

// gateAfter: 0 disables the gate.
{
  const { handlers } = harness({ gateAfter: 0 })
  const a = agent()
  await countCalls(handlers, a, 12)
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'allow')
}

// Assistant text resets the silence count and the gate.
{
  const { handlers } = harness({ gateAfter: 3 })
  const a = agent()
  await countCalls(handlers, a, 2)
  handlers.get('session/event')(a.session, {
    type: 'assistant/message',
    data: { content: [{ type: 'text', text: '进展：改完了两个文件' }] },
  })
  await countCalls(handlers, a, 2)
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'allow')
}

// Custom soft threshold: reminders on every second call.
{
  const { handlers } = harness({ silenceLimit: 2 })
  assert.equal(await countCalls(handlers, agent(), 4), 2)
}

// Default preset scope is '*': other presets are nudged too.
{
  const { handlers } = harness(undefined, { preset: 'minimal' })
  assert.equal(await countCalls(handlers, agent(), 3), 1)
}

// An explicit preset still filters.
{
  const { handlers } = harness({ preset: 'standard' }, { preset: 'minimal' })
  assert.equal(await countCalls(handlers, agent(), 6), 0)
}

// Subagents stay skipped unless configured otherwise.
{
  const skip = harness()
  const child = agent({ origin: 'subagent', delegationDepth: 1 })
  assert.equal(await countCalls(skip.handlers, child, 9), 0)

  const allowChild = harness({ skipSubagents: false })
  const child2 = agent({ origin: 'subagent', delegationDepth: 1 })
  assert.equal(await countCalls(allowChild.handlers, child2, 3), 1)
}

// Invalid values fall back to the defaults.
{
  const { handlers } = harness({ silenceLimit: 0, gateAfter: -1 })
  const a = agent()
  assert.equal(await countCalls(handlers, a, 3), 1)
  await countCalls(handlers, a, 3)
  assert.equal((await handlers.get('tools/pre-execute')(ex(a), allow)).kind, 'deny')
}

// Master switch: no listeners at all.
{
  const { handlers } = harness({ enabled: false })
  assert.equal(handlers.size, 0)
}

// Downstream decisions are preserved; downstream errors still propagate.
{
  const { handlers } = harness({ silenceLimit: 1 })
  const a = agent()
  const extra = { id: 'x', role: 'user', content: [{ type: 'text', text: 'downstream' }], source: { kind: 'time-context' } }
  const withContext = async () => ({ kind: 'proceed', messages: [], additionalContexts: [extra] })
  const merged = await handlers.get('tools/post-execute')(ex(a), {}, withContext)
  assert.equal(merged.additionalContexts.length, 2)
  assert.equal(merged.additionalContexts[1], extra)

  const deniedDownstream = async () => ({ kind: 'deny', reason: 'other policy' })
  const decision = await handlers.get('tools/pre-execute')(ex(a), deniedDownstream)
  assert.equal(decision.reason, 'other policy')

  await assert.rejects(
    () => handlers.get('tools/post-execute')(ex(a), {}, async () => { throw new Error('boom') }),
    /boom/,
  )
}

// With preset '*' the reminder service is not required.
{
  const { handlers } = harness()
  const a = agent()
  assert.equal(await countCalls(handlers, a, 3), 1)
}

console.log('nudge tests passed (reminder + gate)')

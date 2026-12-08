import assert from 'node:assert/strict'

const loaded = []
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      loaded.push(definition)
    },
  },
}

await import(new URL('../client.js', import.meta.url).href)

assert.equal(loaded.length, 1)
const definition = loaded[0]
assert.equal(definition.id, 'dsh-nudge')
assert.equal(typeof definition.factory, 'function')

const requireStub = (name) => {
  if (name === 'react/jsx-runtime') {
    return { jsx: (type, props) => ({ type, props }) }
  }
  if (name === '@deepseek-ai/dsh-client-ui-primitives') {
    return {
      SettingsForm: function SettingsForm() {},
      SettingsValueField: function SettingsValueField() {},
      SettingsFormModel: class {
        constructor(scope, fields) {
          this.scope = scope
          this.fields = fields
        }

        bind(projection) {
          this.projection = projection
          return { get: () => projection() }
        }

        field(name) {
          return { text: String(name), overridden: false, invalid: false }
        }

        shell() {
          return { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false }
        }

        actions() {
          return { save() {}, discard() {}, edit() {}, resetField() {} }
        }

        dispose() {}
      },
      settingsNumberField: field => ({ kind: 'number', field }),
      settingsTextField: field => ({ kind: 'text', field }),
    }
  }
  throw new Error('unexpected require: ' + name)
}

const client = definition.factory(requireStub)
assert.equal(typeof client.apply, 'function')
assert.deepEqual(client.inject, ['slots', 'locale', 'configForms'])

const registrations = []
let servedCallback
const ctx = {
  effect(fn) {
    const value = fn()
    return () => {
      if (typeof value === 'function') value()
    }
  },
  locale: {
    register() {},
    bind() {
      return key => key
    },
  },
  configForms: {
    get() {
      return {
        subscribe() { return () => {} },
        getSnapshot() { return { status: 'ready', writable: true } },
      }
    },
    whileServed(_names, callback) {
      servedCallback = callback
      callback()
    },
  },
  slots: {
    inject(_slot, callback) {
      callback()
    },
    register(options, component) {
      registrations.push({ options, component })
      return { dispose() {} }
    },
  },
}

client.apply(ctx)
assert.equal(servedCallback === undefined, false)
assert.equal(registrations.length, 1)
assert.equal(registrations[0].options.name, 'plugins.row.config')
assert.equal(registrations[0].options.key, 'dsh-nudge#standard-mode-kit')
assert.equal(typeof registrations[0].component, 'function')

// The card renders a page and a summary without throwing.
const state = {
  available: true,
  writable: true,
  dirty: false,
  invalid: false,
  saving: false,
  failed: false,
  silenceLimit: { text: '3', overridden: false, invalid: false },
  preset: { text: 'standard', overridden: false, invalid: false },
  reminder: { text: 'hello', overridden: false, invalid: false },
}
const props = {
  t: key => key,
  view: 'page',
  useNudgeCard: selector => selector(state),
  save() {}, discard() {}, edit() {}, resetField() {},
}
const page = registrations[0].component(props)
assert.ok(page)
const summary = registrations[0].component({ ...props, view: 'summary' })
assert.equal(summary, 'description')

console.log('nudge client module tests passed')

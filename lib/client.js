window.__ModuleLoader__.load({ id: `dsh-nudge`, factory: require => {
var module = { exports: {} }
var exports = module.exports
Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })

const jsxRuntime = require('react/jsx-runtime')
const primitives = require('@deepseek-ai/dsh-client-ui-primitives')

const NS = 'settings.nudge'
const ENTRY_ID = 'standard-mode-kit'
const ROW_KEY = 'dsh-nudge#standard-mode-kit'
const BUNDLE_KEY = 'dsh-nudge'

const zh = {
  title: `工作规范提醒`,
  description: `沉默时先提醒，必要时阻断一次工具调用，促使模型交代进展。`,
  silenceLimit: `提醒阈值`,
  silenceLimitHint: `连续多少个模型回合没说话就提醒一次；越小越密。`,
  gateAfter: `阻断阈值`,
  gateAfterHint: `连续多少个回合没说话就阻断下一次工具调用，等模型开口后放行；0 表示不阻断。`,
  preset: `生效模式`,
  presetHint: `填预设 id，或 * 表示全部；常用：standard / ptc / minimal / cordis。`,
  reminder: `提醒文案`,
  reminderHint: `注入到对话里的那句话。`,
  overridden: `已覆盖`,
  reset: `恢复默认`,
  save: `保存`,
  saving: `保存中…`,
  saveFailed: `没有保存成功，已保留你填的内容。`,
  readOnly: `当前部署的设置为只读。`,
  unavailable: `插件当前未加载，暂时无法配置。`,
  invalidNumber: `请填整数：提醒阈值至少 1，阻断阈值 0 表示关闭。`,
}

const en = {
  title: `Narration nudge`,
  description: `Reminds the agent to speak up, and after prolonged silence blocks one tool call until it does.`,
  silenceLimit: `Reminder threshold`,
  silenceLimitHint: `Consecutive model turns without a user-facing sentence before a reminder. Lower is denser.`,
  gateAfter: `Gate threshold`,
  gateAfterHint: `Consecutive silent turns before the next tool call is blocked until the model says something. 0 disables the gate.`,
  preset: `Preset`,
  presetHint: `A preset id, or * for every preset; common: standard / ptc / minimal / cordis.`,
  reminder: `Reminder text`,
  reminderHint: `The sentence injected into the conversation.`,
  overridden: `Overridden`,
  reset: `Reset to default`,
  save: `Save`,
  saving: `Saving…`,
  saveFailed: `The deployment did not accept these values; they were kept for you.`,
  readOnly: `This deployment stores settings read-only.`,
  unavailable: `This plugin is not loaded, so it cannot be configured right now.`,
  invalidNumber: `Enter an integer: the reminder threshold is at least 1, and a gate threshold of 0 disables the gate.`,
}

function formLabels(t) {
  return {
    unavailable: t(`unavailable`),
    readOnly: t(`readOnly`),
    saveFailed: t(`saveFailed`),
    save: t(`save`),
    saving: t(`saving`),
  }
}

class NudgeCardController {
  constructor(scope) {
    this.form = new primitives.SettingsFormModel(scope, [
      primitives.settingsNumberField(`silenceLimit`),
      primitives.settingsNumberField(`gateAfter`),
      primitives.settingsTextField(`preset`),
      primitives.settingsTextField(`reminder`),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  projection() {
    return {
      ...this.form.shell(),
      silenceLimit: this.form.field(`silenceLimit`),
      gateAfter: this.form.field(`gateAfter`),
      preset: this.form.field(`preset`),
      reminder: this.form.field(`reminder`),
    }
  }

  inject() {
    return { hooks: { nudgeCard: this.store }, ...this.form.actions() }
  }

  dispose() {
    this.form.dispose()
  }
}

function NudgeCard(props) {
  const t = props.t
  const state = props.useNudgeCard(snapshot => snapshot)
  if (props.view === 'summary') return t(`description`)
  return jsxRuntime.jsx(primitives.SettingsForm, {
    labels: formLabels(t),
    state,
    onSave: props.save,
    onDiscard: props.discard,
    children: [
      jsxRuntime.jsx(primitives.SettingsValueField, {
        id: `nudge-silence-limit`,
        key: 'silenceLimit',
        label: t(`silenceLimit`),
        hint: t(`silenceLimitHint`),
        overriddenLabel: t(`overridden`),
        resetLabel: t(`reset`),
        invalidLabel: t(`invalidNumber`),
        numeric: true,
        disabled: !state.writable,
        ...state.silenceLimit,
        onEdit: text => { props.edit(`silenceLimit`, text) },
        onReset: () => { props.resetField(`silenceLimit`) },
      }),
      jsxRuntime.jsx(primitives.SettingsValueField, {
        id: `nudge-gate-after`,
        key: 'gateAfter',
        label: t(`gateAfter`),
        hint: t(`gateAfterHint`),
        overriddenLabel: t(`overridden`),
        resetLabel: t(`reset`),
        invalidLabel: t(`invalidNumber`),
        numeric: true,
        disabled: !state.writable,
        ...state.gateAfter,
        onEdit: text => { props.edit(`gateAfter`, text) },
        onReset: () => { props.resetField(`gateAfter`) },
      }),
      jsxRuntime.jsx(primitives.SettingsValueField, {
        id: `nudge-preset`,
        key: 'preset',
        label: t(`preset`),
        hint: t(`presetHint`),
        overriddenLabel: t(`overridden`),
        resetLabel: t(`reset`),
        disabled: !state.writable,
        ...state.preset,
        onEdit: text => { props.edit(`preset`, text) },
        onReset: () => { props.resetField(`preset`) },
      }),
      jsxRuntime.jsx(primitives.SettingsValueField, {
        id: `nudge-reminder`,
        key: 'reminder',
        label: t(`reminder`),
        hint: t(`reminderHint`),
        overriddenLabel: t(`overridden`),
        resetLabel: t(`reset`),
        disabled: !state.writable,
        ...state.reminder,
        onEdit: text => { props.edit(`reminder`, text) },
        onReset: () => { props.resetField(`reminder`) },
      }),
    ],
  })
}

const inject = [`slots`, `locale`, `configForms`]

function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), `dsh-nudge: dictionaries`)
  const t = ctx.locale.bind(NS)
  const card = new NudgeCardController(ctx.configForms.get(ENTRY_ID))
  ctx.effect(() => () => { card.dispose() }, `dsh-nudge: form subscription`)

  const face = () => card.inject()
  ctx.slots.inject(`plugins.bundle.config`, () => ctx.slots.register({
    name: `plugins.bundle.config`,
    key: BUNDLE_KEY,
    locale: NS,
    inject: face,
  }, NudgeCard))
  ctx.slots.inject(`plugins.row.config`, () => ctx.slots.register({
    name: `plugins.row.config`,
    key: ROW_KEY,
    locale: NS,
    inject: face,
  }, NudgeCard))
}

exports.NS = NS
exports.inject = inject
exports.apply = apply
return module.exports
}})

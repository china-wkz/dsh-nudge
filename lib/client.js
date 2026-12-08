window.__ModuleLoader__.load({ id: `dsh-nudge`, factory: require => {
var module = { exports: {} }
var exports = module.exports
Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })

const jsxRuntime = require('react/jsx-runtime')
const primitives = require('@deepseek-ai/dsh-client-ui-primitives')

const NS = 'settings.nudge'
const ENTRY_ID = 'standard-mode-kit'
const ROW_KEY = 'dsh-nudge#standard-mode-kit'

const zh = {
  title: `工作规范提醒`,
  description: `标准模式增强：规则常驻 + 连续沉默提醒。`,
  silenceLimit: `沉默阈值`,
  silenceLimitHint: `连续多少次工具调用没说话才提醒；越小越密。`,
  preset: `生效模式`,
  presetHint: `只对这个预设 id 生效，默认 standard。`,
  reminder: `提醒文案`,
  reminderHint: `注入到对话里的那句话。`,
  overridden: `已覆盖`,
  reset: `恢复默认`,
  save: `保存`,
  saving: `保存中…`,
  saveFailed: `没有保存成功，已保留你填的内容。`,
  readOnly: `当前部署的设置为只读。`,
  unavailable: `插件当前未加载，暂时无法配置。`,
  invalidNumber: `请填正整数，留空使用默认值。`,
}

const en = {
  title: `Narration nudge`,
  description: `Standard-mode kit: always-on rules plus silence reminders.`,
  silenceLimit: `Silence threshold`,
  silenceLimitHint: `Consecutive tool calls without a user-facing sentence before reminding.`,
  preset: `Preset`,
  presetHint: `Only sessions using this preset id are nudged.`,
  reminder: `Reminder text`,
  reminderHint: `The sentence injected into the conversation.`,
  overridden: `Overridden`,
  reset: `Reset to default`,
  save: `Save`,
  saving: `Saving…`,
  saveFailed: `The deployment did not accept these values; they were kept for you.`,
  readOnly: `This deployment stores settings read-only.`,
  unavailable: `This plugin is not loaded, so it cannot be configured right now.`,
  invalidNumber: `Enter a positive integer, or leave blank for the default.`,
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
      primitives.settingsTextField(`preset`),
      primitives.settingsTextField(`reminder`),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  projection() {
    return {
      ...this.form.shell(),
      silenceLimit: this.form.field(`silenceLimit`),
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
    key: `dsh-nudge`,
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

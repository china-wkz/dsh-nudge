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
  description: `按「回合数」和「静默时长」两个信号提醒模型说明进展；超过阻断阈值时拒绝一次工具调用，逼它开口。`,
  silenceLimit: `回合提醒阈值`,
  silenceLimitHint: `连续多少个回合没说话就提醒。1 个回合 = 模型的一次思考或行动，同一回合里调多少工具都只算 1 次。0 关闭这一轴。`,
  remindAfterSeconds: `时长提醒阈值（秒）`,
  remindAfterSecondsHint: `连续多少秒没说话就提醒。一次很长的思考也会单独触发。0 关闭这一轴。与回合阈值是「或」的关系，先到先触发。`,
  gateAfter: `回合阻断阈值`,
  gateAfterHint: `连续多少个回合没说话就拒绝下一次工具调用，等模型开口后放行。0 关闭这一轴。`,
  gateAfterSeconds: `时长阻断阈值（秒）`,
  gateAfterSecondsHint: `连续多少秒没说话就拒绝下一次工具调用。一次几分钟的思考也会触发。0 关闭这一轴。与回合阈值是「或」的关系。`,
  preset: `生效模式`,
  presetHint: `只对哪个预设生效。填 * 表示全部；常用：standard / ptc / minimal / cordis。`,
  reminder: `提醒文案`,
  reminderHint: `提醒正文，会原样注入到对话里。默认文案跟随系统语言。`,
  overridden: `已覆盖`,
  reset: `恢复默认`,
  save: `保存`,
  saving: `保存中…`,
  saveFailed: `没有保存成功，已保留你填的内容。`,
  readOnly: `当前部署的设置为只读。`,
  unavailable: `插件当前未加载，暂时无法配置。`,
  invalidNumber: `请填整数：回合阈值至少 1，时长阈值至少 1 秒，填 0 表示关闭该轴。`,
}

const en = {
  title: `Narration nudge`,
  description: `Reminds the model to report progress using two signals, turns silent and time silent; past the gate threshold it blocks one tool call until it speaks.`,
  silenceLimit: `Turn reminder threshold`,
  silenceLimitHint: `Silent turns before a reminder. One turn is one reasoning/action round; any number of tool calls inside it counts once. 0 disables this axis.`,
  remindAfterSeconds: `Time reminder threshold (s)`,
  remindAfterSecondsHint: `Seconds of silence before a reminder. A single very long thought triggers on its own. 0 disables this axis. Either axis fires first.`,
  gateAfter: `Turn gate threshold`,
  gateAfterHint: `Silent turns before the next tool call is blocked until the model speaks. 0 disables this axis.`,
  gateAfterSeconds: `Time gate threshold (s)`,
  gateAfterSecondsHint: `Seconds of silence before the next tool call is blocked. A minutes-long thought triggers it. 0 disables this axis. Either axis fires first.`,
  preset: `Preset`,
  presetHint: `A preset id, or * for every preset; common: standard / ptc / minimal / cordis.`,
  reminder: `Reminder text`,
  reminderHint: `The sentence injected into the conversation verbatim. The default follows the OS language.`,
  overridden: `Overridden`,
  reset: `Reset to default`,
  save: `Save`,
  saving: `Saving…`,
  saveFailed: `The deployment did not accept these values; they were kept for you.`,
  readOnly: `This deployment stores settings read-only.`,
  unavailable: `This plugin is not loaded, so it cannot be configured right now.`,
  invalidNumber: `Enter an integer: turn thresholds are at least 1, time thresholds at least 1 second, and 0 disables that axis.`,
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
      primitives.settingsNumberField(`remindAfterSeconds`),
      primitives.settingsNumberField(`gateAfter`),
      primitives.settingsNumberField(`gateAfterSeconds`),
      primitives.settingsTextField(`preset`),
      primitives.settingsTextField(`reminder`),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  projection() {
    return {
      ...this.form.shell(),
      silenceLimit: this.form.field(`silenceLimit`),
      remindAfterSeconds: this.form.field(`remindAfterSeconds`),
      gateAfter: this.form.field(`gateAfter`),
      gateAfterSeconds: this.form.field(`gateAfterSeconds`),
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

function formField(t, state, props, key, label, hint, numeric) {
  return jsxRuntime.jsx(primitives.SettingsValueField, {
    id: `nudge-${key}`,
    key,
    label: t(label),
    hint: t(hint),
    overriddenLabel: t(`overridden`),
    resetLabel: t(`reset`),
    ...numeric ? { numeric: true, invalidLabel: t(`invalidNumber`) } : {},
    disabled: !state.writable,
    ...state[key],
    onEdit: text => { props.edit(key, text) },
    onReset: () => { props.resetField(key) },
  })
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
      formField(t, state, props, 'silenceLimit', `silenceLimit`, `silenceLimitHint`, true),
      formField(t, state, props, 'remindAfterSeconds', `remindAfterSeconds`, `remindAfterSecondsHint`, true),
      formField(t, state, props, 'gateAfter', `gateAfter`, `gateAfterHint`, true),
      formField(t, state, props, 'gateAfterSeconds', `gateAfterSeconds`, `gateAfterSecondsHint`, true),
      formField(t, state, props, 'preset', `preset`, `presetHint`, false),
      formField(t, state, props, 'reminder', `reminder`, `reminderHint`, false),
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

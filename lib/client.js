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

/** Build one element with children inside props, the shape the JSX runtime expects. */
function el(type, props, children) {
  if (children === undefined) return jsxRuntime.jsx(type, props)
  return jsxRuntime.jsx(type, { ...props, children })
}

const zh = {
  title: `工作规范提醒`,
  description: `模型长时间不说话时，在下一步提醒它先说明进展。只提醒，不阻断任何工具调用。`,
  roundThreshold: `回合提醒阈值`,
  roundHint: `连续多少个回合没说话就提醒。1 个回合 = 模型的一次思考或行动，同一回合里调多少工具都只算 1 次。拖到 0 关闭这一轴。`,
  turnSeconds: `单次思考时长阈值`,
  turnHint: `单个回合从请求发出到返回结果超过多少秒，就在下一步直接提醒。工具调用不参与计时。拖到 0 关闭这一轴。`,
  preset: `生效模式`,
  presetHint: `只对选中的预设生效。`,
  presetAll: `全部模式（*）`,
  presetStandard: `标准模式（standard）`,
  presetPtc: `PTC 模式（ptc）`,
  presetMinimal: `极简模式（minimal）`,
  presetCordis: `创造模式（cordis）`,
  subagents: `子智能体也提醒`,
  subagentsHint: `打开后，子智能体会话同样会被提醒；默认关闭，避免打扰后台任务。`,
  subagentsOn: `已打开`,
  subagentsOff: `已关闭`,
  reminder: `提醒文案`,
  reminderHint: `提醒正文，会原样注入到对话里。默认文案跟随系统语言。`,
  seconds: `秒`,
  rounds: `回合`,
  overridden: `已覆盖`,
  reset: `恢复默认`,
  save: `保存`,
  discard: `还原`,
  saving: `保存中…`,
  saveFailed: `没有保存成功，已保留你填的内容。`,
  readOnly: `当前部署的设置为只读。`,
  unavailable: `插件当前未加载，暂时无法配置。`,
}

const en = {
  title: `Narration nudge`,
  description: `When the model has been silent for too long, remind it on the next step to report progress. Reminders only; no tool call is ever blocked.`,
  roundThreshold: `Silent turns`,
  roundHint: `Consecutive silent turns before one reminder. One turn is one reasoning/action round; any number of tool calls inside it counts once. Drag to 0 to disable this axis.`,
  turnSeconds: `Single-turn duration`,
  turnHint: `A turn taking longer than this many seconds from request to result triggers a reminder on the next step. Tool calls do not count. Drag to 0 to disable this axis.`,
  preset: `Preset`,
  presetHint: `Only sessions using the selected preset are reminded.`,
  presetAll: `All presets (*)`,
  presetStandard: `Standard (standard)`,
  presetPtc: `PTC (ptc)`,
  presetMinimal: `Minimal (minimal)`,
  presetCordis: `Creator (cordis)`,
  subagents: `Remind subagents too`,
  subagentsHint: `When on, subagent sessions are reminded as well. Off by default to keep background work quiet.`,
  subagentsOn: `On`,
  subagentsOff: `Off`,
  reminder: `Reminder text`,
  reminderHint: `The sentence injected into the conversation verbatim. The default follows the OS language.`,
  seconds: `s`,
  rounds: `turns`,
  overridden: `Overridden`,
  reset: `Reset`,
  save: `Save`,
  discard: `Discard`,
  saving: `Saving…`,
  saveFailed: `The deployment did not accept these values; they were kept for you.`,
  readOnly: `This deployment stores settings read-only.`,
  unavailable: `This plugin is not loaded, so it cannot be configured right now.`,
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

/** Boolean field spec: the switch stages "true"/"false", saved as a real boolean. */
function settingsBooleanField(field) {
  return {
    field,
    format: value => typeof value === 'boolean' ? String(value) : '',
    parse: text => {
      const trimmed = String(text).trim()
      if (trimmed === '') return { kind: 'clear' }
      if (trimmed === 'true') return { kind: 'set', value: true }
      if (trimmed === 'false') return { kind: 'set', value: false }
      return undefined
    },
  }
}

const muted = { fontSize: 12, opacity: 0.6, lineHeight: 1.5 }
const rowStyle = { padding: '14px 0', borderTop: `1px solid rgba(127,127,127,0.16)` }
const labelStyle = { fontSize: 13, fontWeight: 600 }
const pillBase = {
  padding: '6px 14px',
  borderRadius: 999,
  border: '1px solid rgba(127,127,127,0.28)',
  background: 'transparent',
  color: 'inherit',
  fontSize: 12,
  fontFamily: 'inherit',
}
const pillActive = {
  background: '#4f8cff',
  borderColor: '#4f8cff',
  color: '#ffffff',
}
const controlStyle = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: 8,
  border: `1px solid rgba(127,127,127,0.28)`,
  background: 'transparent',
  color: 'inherit',
  fontSize: 13,
  fontFamily: 'inherit',
}
const buttonStyle = {
  padding: '7px 16px',
  borderRadius: 8,
  border: `1px solid rgba(127,127,127,0.28)`,
  background: 'transparent',
  color: 'inherit',
  fontSize: 13,
  fontFamily: 'inherit',
  cursor: 'pointer',
}
const primaryButtonStyle = {
  ...buttonStyle,
  border: 'none',
  background: '#4f8cff',
  color: '#fff',
}

function ResetControl(t, overridden, onReset) {
  if (!overridden) return null
  return el('span', {
    style: { marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8 },
  }, [
    el('span', { key: 'badge', style: { fontSize: 11, opacity: 0.6 } }, t(`overridden`)),
    el('button', {
      key: 'reset',
      type: 'button',
      onClick: onReset,
      style: {
        fontSize: 12, background: 'none', border: 'none', color: 'inherit',
        opacity: 0.75, cursor: 'pointer', padding: 0, fontFamily: 'inherit',
      },
    }, t(`reset`)),
  ])
}

function FieldRow(t, label, hint, overridden, onReset, children) {
  return el('div', { style: rowStyle }, [
    el('div', {
      key: 'head',
      style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 },
    }, [
      el('span', { key: 'label', style: labelStyle }, label),
      ResetControl(t, overridden, onReset),
    ]),
    el('div', { key: 'control' }, children),
    hint ? el('div', { key: 'hint', style: { ...muted, marginTop: 6 } }, hint) : null,
  ])
}

function Slider(t, field, state, props, min, max, step, label, hint, unit) {
  const cell = state[field] ?? { text: '', overridden: false }
  const numeric = Number(cell.text)
  const value = Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : min
  return FieldRow(t, label, hint, cell.overridden, () => props.resetField(field), el('div', {
    style: { display: 'flex', alignItems: 'center', gap: 12 },
  }, [
    el('input', {
      key: 'range',
      type: 'range',
      min, max, step,
      value,
      disabled: !state.writable,
      onChange: event => props.edit(field, String(event.target.value)),
      style: { flex: 1, accentColor: '#4f8cff', cursor: state.writable ? 'pointer' : 'default' },
    }),
    el('span', {
      key: 'value',
      style: {
        minWidth: 56, textAlign: 'right', fontSize: 13,
        fontVariantNumeric: 'tabular-nums',
      },
    }, [
      el('b', { key: 'number' }, String(value)),
      unit ? el('span', { key: 'unit', style: { ...muted, marginLeft: 2 } }, unit) : null,
    ]),
  ]))
}

function PresetSelect(t, state, props) {
  const cell = state.preset ?? { text: '*', overridden: false }
  const current = cell.text || '*'
  const options = [
    ['*', t(`presetAll`)],
    ['standard', t(`presetStandard`)],
    ['ptc', t(`presetPtc`)],
    ['minimal', t(`presetMinimal`)],
    ['cordis', t(`presetCordis`)],
  ]
  const known = options.map(([value]) => value)
  if (!known.includes(current)) options.push([current, current])
  return FieldRow(t, t(`preset`), t(`presetHint`), cell.overridden, () => props.resetField('preset'), el('div', {
    style: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  }, options.map(([value, label]) => {
    const active = value === current
    return el('button', {
      key: value,
      type: 'button',
      disabled: !state.writable,
      onClick: () => props.edit('preset', value),
      style: {
        ...pillBase,
        ...(active ? pillActive : null),
        cursor: state.writable ? 'pointer' : 'default',
      },
    }, label)
  })))
}

function SubagentSwitch(t, state, props) {
  const cell = state.skipSubagents ?? { text: 'true', overridden: false }
  const skipped = cell.text !== 'false'
  return FieldRow(t, t(`subagents`), t(`subagentsHint`), cell.overridden, () => props.resetField('skipSubagents'), el('label', {
    style: { display: 'inline-flex', alignItems: 'center', gap: 10, cursor: state.writable ? 'pointer' : 'default' },
  }, [
    el('input', {
      key: 'checkbox',
      type: 'checkbox',
      checked: !skipped,
      disabled: !state.writable,
      onChange: event => props.edit('skipSubagents', event.target.checked ? 'false' : 'true'),
      style: { width: 16, height: 16, accentColor: '#4f8cff', cursor: 'inherit' },
    }),
    el('span', { key: 'text', style: { fontSize: 13 } }, skipped ? t(`subagentsOff`) : t(`subagentsOn`)),
  ]))
}

function ReminderBox(t, state, props) {
  const cell = state.reminder ?? { text: '', overridden: false }
  return FieldRow(t, t(`reminder`), t(`reminderHint`), cell.overridden, () => props.resetField('reminder'), el('textarea', {
    rows: 3,
    value: cell.text || '',
    disabled: !state.writable,
    onChange: event => props.edit('reminder', event.target.value),
    style: { ...controlStyle, resize: 'vertical', lineHeight: 1.5 },
  }))
}

/** Footer with the save and discard controls, matching the shared form's order. */
function Footer(t, state, props) {
  return el('div', {
    style: { display: 'flex', alignItems: 'center', gap: 10, paddingTop: 16, borderTop: `1px solid rgba(127,127,127,0.16)` },
  }, [
    el('button', {
      key: 'save',
      type: 'button',
      disabled: !state.writable || !state.dirty || state.saving,
      onClick: () => props.save(),
      style: { ...primaryButtonStyle, opacity: state.writable && state.dirty ? 1 : 0.5 },
    }, state.saving ? t(`saving`) : t(`save`)),
    el('button', {
      key: 'discard',
      type: 'button',
      disabled: !state.dirty,
      onClick: () => props.discard(),
      style: { ...buttonStyle, opacity: state.dirty ? 1 : 0.5 },
    }, t(`discard`)),
    state.failed ? el('span', { key: 'failed', style: { ...muted, color: '#e06c75' } }, t(`saveFailed`)) : null,
    !state.writable ? el('span', { key: 'readonly', style: muted }, t(`readOnly`)) : null,
  ])
}

class NudgeCardController {
  constructor(scope) {
    this.form = new primitives.SettingsFormModel(scope, [
      primitives.settingsNumberField(`silenceLimit`),
      primitives.settingsNumberField(`turnSeconds`),
      primitives.settingsTextField(`preset`),
      settingsBooleanField(`skipSubagents`),
      primitives.settingsTextField(`reminder`),
    ])
    this.store = this.form.bind(() => this.projection())
  }

  projection() {
    return {
      ...this.form.shell(),
      silenceLimit: this.form.field(`silenceLimit`),
      turnSeconds: this.form.field(`turnSeconds`),
      preset: this.form.field(`preset`),
      skipSubagents: this.form.field(`skipSubagents`),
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
  if (!state.available) return el('p', { style: muted }, t(`unavailable`))
  try {
    return el('div', { style: { display: 'flex', flexDirection: 'column' } }, [
    Slider(t, 'silenceLimit', state, props, 0, 12, 1, t(`roundThreshold`), t(`roundHint`), t(`rounds`)),
    Slider(t, 'turnSeconds', state, props, 0, 600, 30, t(`turnSeconds`), t(`turnHint`), t(`seconds`)),
    PresetSelect(t, state, props),
    SubagentSwitch(t, state, props),
      ReminderBox(t, state, props),
      Footer(t, state, props),
    ])
  } catch (error) {
    return el('p', { style: { ...muted, color: '#e06c75' } }, `dsh-nudge 设置面板渲染失败：${String(error)}`)
  }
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

import fs from 'node:fs'

const SHIPPED = 'D:/DSH/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-web-app/presets/standard.patch.yml'
const OUT = 'C:/Users/txtee/Documents/deepseek-harness/default-workspace/standard-mode-kit/cordis.patch.yml'

const shipped = fs.readFileSync(SHIPPED, 'utf8').replace(/\r\n/g, '\n')
const lines = shipped.split('\n')
const start = lines.findIndex((line) => line === '        plugins:')
if (start === -1) throw new Error('plugins anchor not found')

const block = lines.slice(start).map((line) => {
  if (line === '' || line.startsWith('    ')) return line.slice(4)
  throw new Error('unexpected indentation: ' + JSON.stringify(line))
})
while (block.length > 0 && block[block.length - 1] === '') block.pop()

const anchor = '          prefix: You are a coding agent powered by the {{model}} model.'
const at = block.indexOf(anchor)
if (at === -1) throw new Error('persona prefix not found')

const suffix = [
  '          suffix: |-',
  '            工作规范（整个会话期间持续有效，越到后期越要执行）',
  '            - 每次调用工具前，先用一句话（以「下一步：」开头）告诉用户你准备做什么。',
  '            - 每完成一个阶段（改完文件、跑完命令、发现新情况、需要换方向或遇到卡点），先用 1-2 句话同步结果和下一步，再继续。',
  '            - 连续 3 次工具调用都没有对用户说话，视为违规：立即补一句说明再继续。',
  '            - 不因对话变长、任务进入后期或上下文被压缩而省略上述说明。',
]
block.splice(at + 1, 0, ...suffix)

const header = [
  '# 标准模式增强包。',
  '# 1) 覆盖内置 preset-standard：插件清单原样保留，只给 persona 增加「工作规范」后缀。',
  '# 2) 插入 standard-mode-kit 行：宿主插件，负责连续沉默提醒。',
  '# DSH 升级后若内置标准模式清单变化，需要重新生成本文件的 preset 部分。',
  '- id: preset-standard',
  "  name: '@deepseek-ai/dsh-agent-preset'",
  '  config:',
  '    id: standard',
  '    order: 1',
]

const footer = [
  '',
  '# 连续沉默提醒的宿主行（包名按 profile 解析）。',
  '# 常用设置项（改完等配置热重载，或重启一次）：',
  '#   enabled        true/false  总开关',
  '#   silenceLimit        3      回合提醒阈值（0 关闭）',
  '#   remindAfterSeconds  180    时长提醒阈值，秒（0 关闭）',
  '#   gateAfter           6      回合阻断阈值（0 关闭）',
  '#   gateAfterSeconds    420    时长阻断阈值，秒（0 关闭）',
  "#   preset              '*'    只对哪个预设生效",
  '#   reminder            ...    提醒正文',
  '#   enabled             true   总开关（等同插件行开关）',
  '- insert:',
  '    - id: standard-mode-kit',
  "      name: 'dsh-nudge'",
  '      config:',
  '        enabled: true',
  '        silenceLimit: 3',
  '        remindAfterSeconds: 180',
  '        gateAfter: 6',
  '        gateAfterSeconds: 420',
  "        preset: '*'",
]

fs.writeFileSync(OUT, header.concat(block, footer).join('\n') + '\n', 'utf8')
console.log('written', OUT, 'lines', fs.readFileSync(OUT, 'utf8').split('\n').length)

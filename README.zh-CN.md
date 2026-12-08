# dsh-nudge

[English](README.md) | [简体中文](README.zh-CN.md)

[![Release](https://img.shields.io/github/v/release/china-wkz/dsh-nudge?include_prereleases)](https://github.com/china-wkz/dsh-nudge/releases)
[![License](https://img.shields.io/github/license/china-wkz/dsh-nudge)](LICENSE)

一个面向 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）
**标准模式**的插件包。

它把「工作规范」常驻在标准模式的系统提示里，并在模型连续多步工具调用都不说话时
轻推一下——正是那种代理闷头改了几十步文件、却一句话都不告诉你的情况。

## 特性

- **规则常驻**：标准模式的人设里带一小段工作规范——每次调用工具前先说明要做什么，
  每完成一个阶段先同步再继续，连续 3 次工具调用不说话视为违规。
- **沉默感知提醒**：连续 `silenceLimit` 次工具调用没有面向用户的文字时，往对话里插入
  一条简短提醒。模型一开口或进入新轮次，计数立即清零，所以正常汇报的会话不会被打扰；
  没有每轮条数上限。
- **只对标准模式生效**：PTC、极简、创造模式不受影响；默认跳过子代理会话。
- **图形化设置**：插件页的该插件行会出现「配置」入口，可改沉默阈值、生效模式、
  提醒文案。
- **只建议、不阻断**：提醒通过 `additionalContexts` 注入，绝不否决、改写或延迟工具
  调用；任何失败路径都会退回下游决策。
- **零运行时依赖**：Host 侧只用 Node 内置模块和 DSH 自带的配置 schema。

## 环境要求

DSH `0.2.0-rc.1` 及以上、`0.3.0` 以下。

## 安装

### 从 GitHub 仓库安装

在 DSH 里打开 **插件 → 添加插件**，填入：

```
github:china-wkz/dsh-nudge
```

然后选择 **立即启用**。

### 从 Release 压缩包安装

从 [Releases](https://github.com/china-wkz/dsh-nudge/releases) 下载
`dsh-nudge-<version>.tgz`，再用 **插件 → 添加插件 → 安装第三方插件** 指向该文件
（本地路径或包目录都可以）。

### 从本地代码安装

```bash
git clone https://github.com/china-wkz/dsh-nudge.git
```

然后用插件管理器把 profile 指向该目录，或者直接链接：

```bash
pnpm add "link:/path/to/dsh-nudge"
```

并在 profile 的 bundle 列表里勾选 `dsh-nudge`。

安装后重启 DSH；客户端插件模块是在页面启动时加载的。

## 使用

新开一个**标准模式**会话，交给模型一个需要多步工具操作的任务。它应该会在动手前用
一句话说明要做什么，每完成一个阶段再同步一次。如果它连续 3 次工具调用都没说话，
对话里会出现一条提醒：

> 工作规范提醒：你已连续执行多步操作。继续之前，先用一两句话向用户说明：当前进度、接下来打算做什么。若最近刚说明过，可忽略本条。

## 设置

**插件 → dsh-nudge → 组件 → standard-mode-kit → 配置**

| 设置项 | 默认值 | 说明 |
|---|---|---|
| 沉默阈值（`silenceLimit`） | `3` | 连续多少次工具调用没说话才提醒，越小越密 |
| 生效模式（`preset`） | `standard` | 只对这个预设 id 生效 |
| 提醒文案（`reminder`） | 内置 | 注入到对话里的那句话 |
| 总开关（`enabled`） | `true` | 也可以直接用插件行的开关 |
| 跳过子代理（`skipSubagents`） | `true` | 子代理会话不打扰 |

设置通过 DSH 的标准设置机制写入 profile 的 `cordis.patch.yml`，重启后保留，每个
字段都可以单独恢复默认。

## 实现原理

插件包只带一个补丁，分两部分：

1. **预设覆盖**：重新声明 `preset-standard`，插件清单与内置标准模式保持一致，只给
   persona 增加一个包含工作规范的 `suffix`。这份清单是一份快照：DSH 升级导致标准
   模式清单变化后需要重新生成（见下文）。
2. **宿主行**：`standard-mode-kit` 加载提醒插件，监听 `tools/post-execute` 和
   `session/event`，按预设过滤会话，在沉默累积时通过 `additionalContexts` 注入提醒。

## 开发

```bash
node test/client.test.mjs   # 客户端模块结构与槽注册
node test/host.test.mjs     # Host 提醒逻辑（需要能解析 @deepseek-ai/schemastery）
```

`generate-patch.mjs` 会从当前安装的 DSH 重新生成 `cordis.patch.yml`。升级 DSH 后
运行它、检查 diff、再升版本号：

```bash
node generate-patch.mjs
```

## 兼容性与注意事项

- 预设覆盖是刻意的全量快照。DSH 发布新的标准模式组合后，插件会停留在旧清单上，
  直到重新生成；请对照 diff 而不是想当然。
- 客户端设置页需要 Plugins 页声明了 `plugins.row.config` 槽的 DSH 版本（0.2.x）。
- 提醒只是建议。如果模型无视它，可以调低阈值，或加强预设覆盖里的规则文案。

## 许可证

[MIT](LICENSE)

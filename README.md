# dsh-nudge

[English](README.md) | [简体中文](README.zh-CN.md)

[![Release](https://img.shields.io/github/v/release/china-wkz/dsh-nudge?include_prereleases)](https://github.com/china-wkz/dsh-nudge/releases)
[![License](https://img.shields.io/github/license/china-wkz/dsh-nudge)](LICENSE)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin
bundle for the **Standard** agent preset.

It keeps the working rules visible in the standard preset's system prompt and
nudges the model when it stays silent through a long run of tool calls — the
failure mode where an agent quietly edits files for dozens of steps without
telling you what it is doing.

## Features

- **Always-on working rules** — the standard preset's persona carries a short
  rule block: say what you are about to do before each tool call, report after
  each completed stage, and treat three silent tool calls as a violation.
- **Silence-aware reminders** — after `silenceLimit` consecutive tool calls with
  no user-facing text, one short notice is appended to the conversation. Any
  assistant text or a new turn resets the counter, so a model that keeps
  narrating is never interrupted. There is no per-turn cap.
- **Standard mode only** — PTC, Minimal and Creator sessions are untouched.
  Subagent sessions are skipped by default.
- **Settings page** — the Plugins page grows a **Configure** control on the
  plugin row with the silence threshold, the target preset and the reminder text.
- **Advisory, never blocking** — reminders ride `additionalContexts`; they never
  veto, rewrite or delay a tool call, and every failure path falls back to the
  downstream decision.
- **No runtime dependencies** — the host half uses Node built-ins and the
  DSH-provided config schema only.

## Requirements

DSH `0.2.0-rc.1` up to (not including) `0.3.0`.

## Install

### From the GitHub repository

In DSH: **Plugins → Add plugin**, then enter:

```
github:china-wkz/dsh-nudge
```

and choose **Enable now**.

### From a release tarball

Download `dsh-nudge-<version>.tgz` from
[Releases](https://github.com/china-wkz/dsh-nudge/releases), then add the local
file with **Plugins → Add plugin → Install a third-party plugin** (a local path
or the package directory both work).

### From a local checkout

```bash
git clone https://github.com/china-wkz/dsh-nudge.git
```

Then point a profile at the directory with the plugin manager, or link it:

```bash
pnpm add "link:/path/to/dsh-nudge"
```

and select `dsh-nudge` in the profile's bundle list.

Restart DSH after installing; client-side plugin modules are loaded when the
page starts.

## Usage

Open a **Standard** session and give the agent a task that takes several tool
calls. You should see a short sentence before it starts working, and another one
after each completed stage. If it falls silent for three tool calls in a row, a
notice appears in the conversation:

> 工作规范提醒：你已连续执行多步操作。继续之前，先用一两句话向用户说明：当前进度、接下来打算做什么。若最近刚说明过，可忽略本条。

## Settings

**Plugins → dsh-nudge → components → standard-mode-kit → Configure**

| Setting | Default | Meaning |
|---|---|---|
| Silence threshold (`silenceLimit`) | `3` | Consecutive tool calls without user-facing text before a reminder. Lower is denser. |
| Preset (`preset`) | `standard` | Only sessions using this preset are nudged. |
| Reminder text (`reminder`) | built in | The sentence injected into the conversation. |
| Enabled (`enabled`) | `true` | Master switch; also available as the plugin row toggle. |
| Skip subagents (`skipSubagents`) | `true` | Do not nudge subagent sessions. |

Values are stored through the standard settings machinery into the profile's
`cordis.patch.yml`, so they survive restarts and can be reset to defaults per
field.

## How it works

The bundle ships one patch with two parts:

1. **Preset override** — `preset-standard` is re-declared with the shipped
   Standard plugin list unchanged, except that the persona gets a `suffix`
   containing the working rules. The list is a snapshot: after a DSH upgrade
   that changes the Standard preset, regenerate it (see below).
2. **Host row** — `standard-mode-kit` loads the reminder plugin, which listens
   to `tools/post-execute` and `session/event`, filters sessions by preset, and
   injects a notice through `additionalContexts` when silence accumulates.

## Development

```bash
node test/client.test.mjs   # client module structure and slot registration
node test/host.test.mjs     # host reminder logic (needs @deepseek-ai/schemastery)
```

`generate-patch.mjs` rebuilds `cordis.patch.yml` from the installed DSH's
Standard preset. Run it after upgrading DSH, then review the diff and bump the
version:

```bash
node generate-patch.mjs
```

## Compatibility and caveats

- The preset override is intentionally a full snapshot. When DSH ships a new
  Standard composition, the plugin keeps the old one until regenerated; review
  the diff rather than assuming it still matches.
- The client settings page needs a DSH release whose Plugins page declares the
  `plugins.row.config` slot (0.2.x).
- The reminder is advisory. A model that ignores it will keep working silently;
  lower the threshold or strengthen the rule text in the preset override.

## License

[MIT](LICENSE)

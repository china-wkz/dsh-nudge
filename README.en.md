# dsh-nudge

English | [简体中文](README.md)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin
for the failure mode where an agent quietly edits files for dozens of steps
without telling you what it is doing.

It keeps a short working-rules block in the standard preset, and when the model
has been silent for too long it appends a reminder — triggered by either silent
turns or wall-clock silence, whichever comes first. It only reminds; it never
blocks a tool call.

## Features

- **Always-on working rules** — the standard preset's persona carries the rule
  block: say what you are about to do before each tool call, and report after
  each completed stage.
- **Two reminder axes** — after `silenceLimit` (default 3) silent turns, or
  a single turn longer than `turnSeconds` (default 120 s), a reminder is appended. One
  turn is one reasoning/action round, no matter how many tools it calls; tool calls
  never count, and one very long thought triggers the time axis on its own.
- **Speaking resets both** — any assistant text or a new user turn zeroes the
  counts, so a model that keeps narrating is never interrupted.
- **All presets by default** — reminders apply to every agent preset (PTC,
  Minimal and Creator included); narrow it with `preset`. Subagent sessions are
  skipped by default.
- **Settings page** — the plugin detail page shows all four settings, each with
  a clear explanation.
- **Never blocks** — the reminder is one appended message; it never vetoes,
  rewrites or delays a tool call.
- **No runtime dependencies** — Node built-ins and the DSH-provided config
  schema only.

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
file with **Plugins → Add plugin → Install a third-party plugin**.

### From a local checkout

```bash
git clone https://github.com/china-wkz/dsh-nudge.git
pnpm add "link:/path/to/dsh-nudge"
```

Restart DSH after installing; the settings page loads with the web client.

## Usage

Open a session and give the agent a multi-step task. It should say what it is
about to do before starting, and report after each completed stage.

If it stays silent for three turns, or one turn takes longer than 120 seconds, a reminder appears in the
conversation; the count resets as soon as the model speaks.

## Settings

Open **Plugins → dsh-nudge**; the settings form sits between the description and
the components (the row's **Configure** control opens the same form).

Two independent signals, whichever fires first:

- **Turns**: one reasoning/action round counts once, no matter how many tools it
  calls;
- **Single-turn duration**: how long one round took from request to result; tool calls do not count.

| Setting | Default | Meaning |
|---|---|---|
| Turn reminder threshold (`silenceLimit`) | `3` | Silent turns before one reminder; `0` disables this axis |
| Single-turn duration threshold (`turnSeconds`) | `120` s | A round longer than this triggers a reminder on the next step; `0` disables this axis |
| Preset (`preset`) | `*` | A preset id, or `*` for every preset; common: `standard` / `ptc` / `minimal` / `cordis` |
| Reminder text (`reminder`) | by OS language | The sentence injected into the conversation verbatim |`n| Remind subagents (`skipSubagents`) | off | Include subagent sessions in the reminders |

The two axes are OR-ed; set one to 0 to use only the other. The master switch is
the plugin row toggle; subagent sessions are skipped unless the switch is on. Values are
stored through the standard settings machinery into the profile's
`cordis.patch.yml`, survive restarts, and can be reset per field.

## How it works

- **Preset override** — `preset-standard` is re-declared with the shipped
  Standard plugin list unchanged, except that the persona gets a `suffix` with
  the working rules. The list is a snapshot: regenerate it after a DSH upgrade
  that changes the Standard preset.
- **Host plugin** — `session/event` tracks silent turns and the start of the
  silent run; `agent/pre-step` checks both thresholds and appends the reminder
  to the next request.

## Development

```bash
node test/client.test.mjs   # client module, slot registration, form rendering
node test/host.test.mjs     # two reminder axes, resets, preset filter, fallbacks (needs @deepseek-ai/schemastery)
```

`generate-patch.mjs` rebuilds `cordis.patch.yml` from the installed DSH's
Standard preset. Run it after upgrading DSH, review the diff and bump the
version.

## Compatibility and caveats

- The preset override is intentionally a full snapshot. When DSH ships a new
  Standard composition the plugin keeps the old one until regenerated; review
  the diff rather than assuming it still matches.
- The settings page needs a DSH release whose Plugins page declares the
  `plugins.bundle.config` / `plugins.row.config` slots (0.2.x).
- The reminder is advisory: a model that ignores it will keep working silently.
  Lower the thresholds or adjust the reminder text.

## License

[MIT](LICENSE)

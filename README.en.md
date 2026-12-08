# dsh-nudge

English | [简体中文](README.md)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin
for the failure mode where an agent quietly edits files for dozens of steps
without telling you what it is doing.

It keeps a short working-rules block in the standard preset. When the model has
been silent for too long, it appends one reminder on the next step, triggered by
either silent turns or a single thinking round that ran too long — whichever
comes first. **It only reminds; it never blocks a tool call.**

## Features

- **Always-on working rules** — the standard preset's persona carries the rule
  block: say what you are about to do before each tool call, and report after
  each completed stage.
- **Tool calls never count** — only turns that carry reasoning count; a tool-only
  turn without reasoning does not, no matter how many tools it calls.
- **Two reminder axes, whichever fires first**:
  - `silenceLimit` (default 3) consecutive turns with no user-facing text;
  - or any single turn running longer than `turnSeconds` (default 120 s), so one
    very long thought triggers on its own.
- **Speaking resets both** — any assistant text or a new user turn zeroes both
  counts, so a model that keeps narrating is never interrupted.
- **All presets by default** — reminders apply to every agent preset (PTC,
  Minimal and Creator included); pick any combination of presets in settings.
- **Settings page** — sliders for the thresholds, multi-select buttons for the
  preset, a switch for subagents, and a box for the reminder text; colors follow
  the host's light/dark theme tokens.
- **Never blocks** — a reminder is one appended message; it never vetoes,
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

If it stays silent for three turns, or one turn takes longer than 120 seconds, a
reminder appears on the next step; both counts reset as soon as the model speaks.

## Settings

Open **Plugins → dsh-nudge**; the settings form sits between the description and
the components (the row's **Configure** control opens the same form). Controls:

- both thresholds are sliders with a live numeric readout;
- the preset is a multi-select button group (All / Standard / PTC / Minimal / Creator);
- subagents are a switch;
- the reminder text is a multi-line box.

Two independent signals, whichever fires first:

- **Turns**: only rounds that carry reasoning count, no matter how many tools a
  round calls; tool-only rounds without reasoning do not;
- **Single-turn duration**: how long one round took from request to result; tool
  calls do not count.

| Setting | Default | Meaning |
|---|---|---|
| Turn reminder threshold (`silenceLimit`) | `3` | Silent turns before one reminder; `0` disables this axis |
| Single-turn duration threshold (`turnSeconds`) | `120` s | A round longer than this triggers a reminder on the next step; `0` disables this axis |
| Presets (`presets`) | all | Multi-select: `standard` / `ptc` / `minimal` / `cordis`; All or an empty selection means `*` |
| Remind subagents (`skipSubagents`) | off | Include subagent sessions in the reminders |
| Reminder text (`reminder`) | by OS language | The sentence injected into the conversation verbatim |

The two axes are OR-ed; set one to 0 to use only the other. The master switch is
the plugin row toggle. Values are stored through the standard settings machinery
into the profile's `cordis.patch.yml`, survive restarts, and can be reset per
field.

## How it works

- **Preset override** — `preset-standard` is re-declared with the shipped
  Standard plugin list unchanged, except that the persona gets a `suffix` with
  the working rules. The list is a snapshot: regenerate it after a DSH upgrade
  that changes the Standard preset.
- **Host plugin**:
  - `session/event` counts silent turns and measures each round as the gap from
    the previous session event (or this request start) to the assistant message, so tool execution time
    is excluded;
  - `agent/pre-step` checks both thresholds, appends the reminder to the next
    request when one is crossed, and resets both counts;
  - no `tools/*` hook is registered, so no tool call can be blocked or rewritten.

## Development

```bash
node test/client.test.mjs   # client module, slot registration, form rendering
node test/host.test.mjs     # two reminder axes, resets, preset filter, subagent switch, fallbacks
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
- Legacy 3.x config fields (`remindAfterSeconds`, `gateAfter`,
  `gateAfterSeconds`) are still accepted but no longer have any effect.

## License

[MIT](LICENSE)

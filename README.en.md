# dsh-nudge

English | [简体中文](README.md)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin
for the failure mode where an agent quietly edits files for dozens of steps
without telling you what it is doing.

It keeps a short working-rules block in the standard preset, reminds the model
when it goes silent, and after prolonged silence **blocks the next tool call**
until the model says one sentence about where things stand.

## Features

- **Always-on working rules** — the standard preset's persona carries the rule
  block: say what you are about to do before each tool call, and report after
  each completed stage.
- **Silence-aware reminders** — after `silenceLimit` (default 3) consecutive
  tool calls with no user-facing text, one reminder notice is appended. Any
  assistant text or a new turn resets the count.
- **Hard gate** — once the silence reaches `gateAfter` (default 6), the next
  tool call is denied with a reason telling the model to describe the current
  progress and next step, then retry. The model continues as soon as it speaks,
  so the rule is enforced instead of merely suggested. Set `gateAfter` to 0 to
  disable the gate.
- **All presets by default** — reminders and the gate apply to every agent
  preset (PTC, Minimal and Creator included); narrow it with `preset`. Subagent
  sessions are skipped by default.
- **Settings page** — the plugin detail page shows the reminder threshold, the
  gate threshold and the reminder text.
- **Interrupts only when needed** — the reminder is advisory; the gate fires
  once after sustained silence and never vetoes ordinary calls. Every failure
  path falls back to the downstream decision.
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

After three silent tool calls a reminder appears. If the silence reaches six,
the next tool call is denied with:

> You have gone 6 tool calls without telling the user anything. Say in one or
> two sentences where things stand and what you will do next, then retry this
> tool call.

The call proceeds as soon as the model speaks.

## Settings

Open **Plugins → dsh-nudge**; the settings form sits between the description and
the components (the row's **Configure** control opens the same form).

Two independent signals, whichever fires first:

- **Turns**: one reasoning/action round counts once, no matter how many tools it
  calls;
- **Wall-clock silence**: seconds since the model last said anything.

| Setting | Default | Meaning |
|---|---|---|
| Turn reminder threshold (`silenceLimit`) | `3` | Silent turns before one reminder; `0` disables this axis |
| Time reminder threshold (`remindAfterSeconds`) | `180` s | Seconds of silence before one reminder, so a single long thought triggers; `0` disables this axis |
| Turn gate threshold (`gateAfter`) | `6` | Silent turns before the next tool call is blocked; `0` disables this axis |
| Time gate threshold (`gateAfterSeconds`) | `420` s | Seconds of silence before the next tool call is blocked; `0` disables this axis |
| Preset (`preset`) | `*` | A preset id, or `*` for every preset; common: `standard` / `ptc` / `minimal` / `cordis` |
| Reminder text (`reminder`) | by OS language | The sentence injected into the conversation verbatim |

The two reminder axes and the two gate axes are OR-ed; set one to 0 to use only
the other. The master switch is the plugin row toggle, and subagent sessions are
always skipped.

Values are stored through the standard settings machinery into the profile's
`cordis.patch.yml`, survive restarts, and can be reset per field. The default
reminder text follows the OS language (Chinese on Chinese systems, English
otherwise).

## How it works

- **Preset override** — `preset-standard` is re-declared with the shipped
  Standard plugin list unchanged, except that the persona gets a `suffix` with
  the working rules. The list is a snapshot: regenerate it after a DSH upgrade
  that changes the Standard preset.
- **Host plugin** — counts silent steps on `tools/post-execute` and appends the
  reminder; on `tools/pre-execute` it returns a `deny` decision once the gate
  threshold is crossed, so the model must speak before retrying.

## Development

```bash
node test/client.test.mjs   # client module, slot registration, form rendering
node test/host.test.mjs     # reminder, gate, preset filter, fallbacks (needs @deepseek-ai/schemastery)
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
- A gated call appears as a failed tool call with a reason; that is the intended
  constraint. Set `gateAfter` to 0 to keep reminders only.

## License

[MIT](LICENSE)

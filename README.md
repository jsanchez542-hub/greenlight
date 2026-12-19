# GreenLight

[![CI](https://github.com/jsanchez542-hub/greenlight/actions/workflows/ci.yml/badge.svg)](https://github.com/jsanchez542-hub/greenlight/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 22+](https://img.shields.io/badge/node-22%2B-339933)

**Finds the n8n workflows that fail while reporting success.**

English | [Español](README.es.md)

A production workflow reported success for three weeks while it sent nothing at all.

The step that failed had "continue on fail" enabled, so its error travelled downstream
as ordinary data and every run finished green. What gave it away was the clock:
execution time had drifted from 1.2 to 10.5 seconds, because the node was retrying
against a revoked credential before giving up.

No dashboard shows that. Every run was a success, and the counter said so.

GreenLight reads an n8n instance through its API and looks for the failures that do not
announce themselves.

![The overview of a scan: findings by severity and a map of every workflow](docs/images/overview.png)

**[Try the live demo](https://jsanchez542-hub.github.io/greenlight/)**: the real dashboard with invented data, in English or Spanish. Nothing to install, and it connects to nothing.

## Quick start

You need **Node.js 22.12 or newer** (from [nodejs.org](https://nodejs.org); the button marked LTS is
the right one) and an API key from your n8n. In n8n the key is under Settings, then n8n API, and
read access is enough.

```bash
npx greenlight-n8n init
npx greenlight-n8n
```

`init` asks for the address of your n8n and the key, checks the connection step by step and saves
both in a `.env` file in the current folder. The key stays on your computer, so keep that file out
of git. The second command scans once and prints the report. If something does not work,
`npx greenlight-n8n doctor` checks the connection and says what to fix.

The package has no dependencies and runs nothing when it is installed. To type `greenlight` instead
of `npx greenlight-n8n`, install it once with `npm install --global greenlight-n8n`.

### The dashboard

The dashboard is not in the npm package. It is in this repository, so you also need **Git**, or the
**Code, then Download ZIP** button on this page.

```bash
git clone https://github.com/jsanchez542-hub/greenlight.git
cd greenlight
npm ci
npm run panel
```

`npm run panel` prepares the dashboard, starts it and opens it in your browser. The first time takes a
minute or two. It starts with sample data, so you can look around straight away. If something else
is using port 3000 it picks the next free one and says which.

To see your own n8n, press **Connect your n8n**, type its address and an API key, and press
**Connect**. The key stays on this computer, in a `.env` file that git ignores. If something is wrong
the page says what and how to fix it, and **Disconnect** undoes it.

In a clone, `npm run setup`, `npm run scan` and `npm run doctor` do the same as the three commands
above.

The dashboard and the command line speak English and Spanish; see [Language](#language).

## What it looks for

| Check | Question it answers |
| --- | --- |
| Silent error | Did a step, or a tool of an AI agent, fail inside a run that reported success? |
| Duration drift | Is this workflow suddenly much slower than it used to be? |
| Silence | Has a scheduled workflow stopped running without being switched off? |
| Frequency drop | Is it still running, but far less often than before? |

Each check is derived from a failure that happened in a real instance, not from a list of
things that might theoretically go wrong.

## Example

```
GreenLight  scanned 18 workflows  5 findings, 2 critical

CRITICAL Order confirmations
         "Send receipt" emitted an error in 5 of the last 5 successful
         executions. The workflow reports success while this step fails.
             node                 Send receipt
             executionsWithError  5
             executionsInspected  5

CRITICAL Warehouse load
         Active workflow has not run for 9.0 h despite running every 1.0 h. Its
         trigger is most likely no longer registered.
             lastRunAt      2026-03-02T00:00:00.000Z
             silentFor      9.0 h
             usualInterval  1.0 h

WARNING  Inventory sync
         Typical run time rose from 1.2s to 10.5s, 8.6 times slower than before,
         which usually means a downstream service is retrying before it gives up.
             baselineMedian   1.2s
             baselineP95      1.5s
             recentMedian     10.5s
             slowdown         8.6x
             baselineSamples  142
             recentSamples    24

WARNING  Price monitor
         Ran 1 time in the last 24h where roughly 24 were expected. A schedule
         was probably edited.
             recentRuns    1
             expectedRuns  24
             windowHours   24
             baselineRuns  168

WARNING  Support ticket triage
         The tool "Look up customer" failed in 2 of the last 5 successful
         executions. The agent that called it received the error and the workflow
         reports success.
             node                 Look up customer
             agent                Triage agent
             executionsWithError  2
             executionsInspected  5
```

That report is the real output of the program, run against a synthetic instance so the
example can show every check at once. `npm run example` reproduces it from
[`examples/synthetic-instance.mjs`](examples/synthetic-instance.mjs).

## The dashboard

`npm run panel` starts a local dashboard that scans your instance and keeps the result fresh.

| | |
| --- | --- |
| ![A finding with the numbers it rests on](docs/images/finding.png) | ![Every workflow, sortable and filterable](docs/images/workflows.png) |
| Each finding shows the evidence it rests on and what to review. | Every workflow that was checked, with its state, trigger and last run. |
| ![The tour shown on the first visit, pointing at the four states](docs/images/tour.png) | ![The page that connects your n8n: two fields and a button](docs/images/setup.png) |
| A short tour the first time you open it. | **Connect your n8n**: an address, a key and one button. |
| ![The light theme](docs/images/light.png) | <img src="docs/images/mobile.png" alt="The overview on a phone screen" width="240"> |
| A light and a dark theme, with a switch. | It works on a phone screen too. |

- **Overview, Findings, Workflows and Checks.** The last page explains what each check looks for
  and the exact defaults it uses.
- **Live or sample.** With a configured instance it scans on its own and shows how old the data is.
  Without one it shows sample data, labelled as such.
- **A guide for the first visit.** The first time you open it there is a short tour, once. **Connect your n8n**
  is a form with two fields: it runs the same check, step by step, as `npm run doctor` and saves the
  connection for you, with no terminal.
- **Light and dark.** A switch in the sidebar, and in the top bar on a phone, cycles System, Light
  and Dark and remembers the choice. System follows your operating system.
- **It works on a phone screen.** It needs a current browser: Chrome or Edge 123, Firefox 120
  or Safari 17.5 and newer.
- **Keyboard first.** `g` then `o`, `f`, `w` or `c` moves between pages, and `/` searches workflows.

The dashboard has no login of its own. It listens on `127.0.0.1` and refuses other host names, so
it is meant for your own machine. See [SECURITY.md](SECURITY.md) before putting it anywhere else.

## Watching and alerts

```bash
npm run watch
```

Scans on a schedule and reports only what changed. A finding is announced once when it
appears, once more if it goes from a warning to critical, and once when it has stayed away for
two scans in a row, so a borderline case that flickers does not produce an alert every few
minutes. What was already reported is kept in a small file (`.greenlight-state.json`), so
restarting does not repeat old alerts.

If the scan itself cannot run three times in a row, which usually means the instance is down
or the key was revoked, it says so, because a watcher that fails silently is the problem this
project exists to solve. It says so again when scanning resumes.

Without a webhook, changes are only printed. With one, each change is posted as JSON:

```json
{
  "source": "greenlight",
  "type": "findings",
  "lang": "en",
  "subject": "GreenLight: 1 new critical finding on n8n.example.com",
  "text": "CRITICAL Order confirmations (silent-error)\n\"Send receipt\" emitted an error in 5 of the last 5 successful executions. ...",
  "instance": "n8n.example.com",
  "scannedAt": "2026-03-02T09:00:00.000Z",
  "newFindings": [
    {
      "workflowId": "orders",
      "workflowName": "Order confirmations",
      "detector": "silent-error",
      "severity": "critical",
      "summary": "\"Send receipt\" emitted an error in 5 of the last 5 successful executions. ..."
    }
  ],
  "resolvedFindings": []
}
```

`type` is `findings`, `scan-failing` or `scan-recovered`. `subject` and `text` are written to be
used as they are in an email or a chat message, in the language named by `lang`; the arrays carry
the same information as data.
If a delivery fails, the alert is kept and tried again on the next scan.

GreenLight does not know what is behind the URL, so it works with anything that accepts a JSON
POST. [`examples/n8n-alert-to-email.json`](examples/n8n-alert-to-email.json) is an n8n workflow
with two nodes that turns the alert into an email: import it, choose your own SMTP credentials and
addresses, and create a Header Auth credential whose name is `Authorization` and whose value is
`Bearer ` followed by your token. Then set `GREENLIGHT_WEBHOOK_URL` to the production URL of its
webhook and `GREENLIGHT_WEBHOOK_TOKEN` to the same token. The webhook URL is treated as a secret
and never appears in error messages.

`npm run watch -- --once` runs a single scan and exits, with the same exit codes as a normal
scan, so it can run from cron or a scheduler instead of staying alive.

## Configuration

`npm run setup` writes these to `.env`. A value set in the environment wins over the file.

| Variable | Default | Purpose |
| --- | --- | --- |
| `N8N_BASE_URL` | required | address of the instance, without `/api/v1` |
| `N8N_API_KEY` | required | API key with read access |
| `GREENLIGHT_EXECUTION_LIMIT` | 200 | executions read per workflow |
| `GREENLIGHT_DETAIL_SAMPLE` | 5 | executions inspected node by node |
| `GREENLIGHT_CONCURRENCY` | 4 | workflows read at the same time, from 1 to 16; `1` reads them one after another |
| `GREENLIGHT_ALLOW_INSECURE_HTTP` | off | `1` lets the key travel over plain http to a public host; not recommended |
| `GREENLIGHT_LANG` | language of the computer | `en` or `es`, for the command line, the alerts and the dashboard |
| `GREENLIGHT_CHECK_UPDATES` | off | `1` tells you when a new version is out; see [Versions and updates](#versions-and-updates) |
| `GREENLIGHT_WEBHOOK_URL` | none | where `watch` posts alerts |
| `GREENLIGHT_WEBHOOK_TOKEN` | none | sent as `Authorization: Bearer <token>` |
| `GREENLIGHT_INTERVAL_MINUTES` | 5 | time between scans in `watch` |
| `GREENLIGHT_NOTIFY_MIN` | `warning` | `critical` to alert only on critical findings |
| `GREENLIGHT_STATE_FILE` | `.greenlight-state.json` | what `watch` has already reported |

Only read endpoints are used. GreenLight never writes to the instance. It talks to your n8n and,
if you set one, to the alert webhook; and, only if you turn it on, once a day to GitHub to ask for
the number of the latest version (see [Versions and updates](#versions-and-updates)).

Where n8n lets you choose the scopes of an API key, `workflow:list`, `workflow:read`,
`execution:list` and `execution:read` are all a scan needs.

## Commands

| Command | What it does |
| --- | --- |
| `npm run setup` | guided first setup, saves `.env` |
| `npm run doctor` | checks the connection step by step |
| `npm run scan` | scans once and prints the report; add `-- --json` for structured output |
| `npm run watch` | scans on a schedule and alerts on changes |
| `npm run panel` | prepares and starts the dashboard, and opens it in the browser |
| `npm run example` | prints the report for a synthetic instance |
| `npm run benchmark` | times a scan of an invented instance, to measure what reading several workflows at once gains |

`scan` and `watch --once` exit with 0 when nothing is found, 1 when something is, and 2 when the
scan could not run, so they can gate a deployment pipeline. Outside a clone of this repository the
same commands are `npx greenlight-n8n init`, `npx greenlight-n8n doctor`, `npx greenlight-n8n` and
`npx greenlight-n8n watch`, or `greenlight init` and so on once it is installed globally.

## Output

`--json` returns one object. `findings` holds what the checks raised, critical first.
`workflows` holds one entry per workflow, including the healthy ones, so a consumer can
show what was checked and not only what failed.

```json
{
  "version": 1,
  "scannedAt": "2026-03-02T09:00:00.000Z",
  "workflowsScanned": 18,
  "workflows": [
    {
      "id": "inventory",
      "name": "Inventory sync",
      "active": true,
      "trigger": "schedule",
      "executionsRead": 166,
      "lastStartedAt": "2026-03-02T09:00:00.000Z",
      "health": "warning"
    }
  ],
  "findings": [
    {
      "workflowId": "inventory",
      "workflowName": "Inventory sync",
      "detector": "duration-drift",
      "severity": "warning",
      "summary": "Typical run time rose from 1.2s to 10.5s, ...",
      "evidence": { "baselineMedian": "1.2s", "recentMedian": "10.5s" }
    }
  ]
}
```

`health` is `critical`, `warning`, `healthy` or `no-runs`. `no-runs` means the instance
keeps no history for that workflow, so nothing could be judged; it is not a verdict.
`trigger` is `schedule` for workflows started by a clock and `event` for everything else.
`version` changes only when a field is removed or changes meaning. The complete output for
the example above is in [`examples/scan-result.json`](examples/scan-result.json).

The same result is available from code:

```ts
import { N8nClient, scan } from 'greenlight-n8n';

const client = new N8nClient({ baseUrl, apiKey });
const result = await scan(client, { executionLimit: 200, detailSampleSize: 5 });
```

## How it decides

**Thresholds come from each workflow, not from a config file.** A workflow that always
takes ten seconds is not a problem. One that used to take one second and now takes ten
is. Duration drift requires the recent median to clear both the historical 95th
percentile and twice the historical median, because either condition alone reports
ordinary variation.

**It refuses to judge without enough history.** Duration drift needs ten baseline runs and
three recent ones, frequency drop needs ten baseline runs, and silence needs three runs to
know what a usual interval is. Silent error needs no history at all, because one error
inside a run that reported success is already the finding. An alert that is confident and
wrong costs more trust than a missed one.

**The remaining defaults are stated, not hidden.** Silence is reported when a scheduled
workflow has been quiet for more than four times its usual interval between runs. Frequency
drop is reported when the last 24 hours hold fewer than half the runs the history predicts;
a workflow that did not run at all in that window is judged by the silence check instead.

**It reads the trigger node rather than inferring the schedule.** The first version
worked out whether a workflow was scheduled by measuring how evenly its runs were
spaced. That passed every synthetic test and then failed on a real instance: a burst of
manual tests against a webhook workflow is evenly spaced, so it was reported as a dead
trigger. Polling triggers are excluded for a different reason, one that only shows up in
production data. They record a run only when they find something, so an idle Gmail
trigger and a broken one look identical from the outside.

**It leaves alone what was switched off.** Another lesson from a real instance: a workflow
paused on purpose kept its old failed runs in history and was reported as critical
indefinitely. Silent errors are only judged for active workflows.

**A tool of an agent is judged by how often it fails.** When a tool of an AI agent fails, n8n
hands the error to the agent and lets the run go on, so the run ends as a success without anyone
having asked for that. GreenLight reads the run of every tool. One that failed is a warning,
because an agent can often do its job without it, and it is critical when it failed in every
execution that was inspected and at least three were. A tool that works and answers with a
document of its own that has a field called `error` did not fail: only the error that n8n itself
writes counts.

**Detection is deterministic.** Every finding is a comparison between numbers, which is
why each one can be covered by a test and reproduced from the evidence printed beside it.

## Limits

It reads whatever execution history the instance still holds, so a short retention window
limits what can be compared. Workflows that have never run are skipped rather than guessed at.
Detail inspection is sampled, not exhaustive, because that endpoint is expensive. It reads what each
node produced and not what the rest of the workflow does with it, so an error that a later step
handles on purpose, such as one routed through the error output of a node, is still reported.

The failure of a tool of an agent is recognised in two ways: the run of the tool ended in error,
or its output is the error n8n writes for a step that was told to continue. A tool that puts its
error into its output as plain text and still reports a successful run cannot be told from one
that answered with a document, so it is not reported. This was checked on n8n 2.43.7, 2.45.7 and
3.0.1 with tools that call a service and tools that call another workflow. A node written by
someone else may keep its failure in another way.

The scan reads four workflows at a time by default (`GREENLIGHT_CONCURRENCY`), so there are never
more than four requests in flight against your instance. On an invented instance of 500 workflows
where each request takes about 31 ms, a scan took 23 seconds, against 93 seconds reading one
workflow at a time as version 1.0 did, with an identical result. A real instance answers at its own
pace and may slow down if it is asked for more at once, so lower the setting if it does, or if a
proxy in front of it limits requests. `npm run benchmark` repeats the measurement.

The CI scans a real n8n of versions 2.45.7 and 3.0.1 on every change to the scanner, with workflows
that fail in known ways, agents among them, and checks that the scan reports exactly what was planted
([e2e/README.md](e2e/README.md)). The checks that depend on time (drift, silence and frequency drop)
are covered by tests with invented histories, because a new instance has no history to judge. Other
versions that offer the same public API should work, but they are not tested.

## Versions and updates

GreenLight follows [semantic versioning](https://semver.org). Throughout 1.x the following does not
change in a way that breaks a setup that works: the commands and their flags, the environment
variables, the exit codes, the `--json` output (`version: 1`) and the alert payload. New checks and
settings arrive in minor versions, fixes in patch versions, and anything that would break that list
waits for 2.0.0. The look and the internals of the dashboard may change in any minor version.

What each exit code means stays the same, but a new check can find what an older version missed, so
after moving to a new minor version a scan that ended with 0 can end with 1. With 1.2.0 that happens
when a tool of an AI agent failed in any of the executions that were inspected, because 1.1 did not
look at tools.

`greenlight --version` tells you which version you have, and `greenlight doctor` prints it too, so it
is in every bug report. To get the newest version with npx, write `npx greenlight-n8n@latest`. A
global install is updated with `npm install --global greenlight-n8n@latest`, and a clone with
`git pull` and then `npm ci`. What changed is in [CHANGELOG.md](CHANGELOG.md).

If `git pull` stops because it would overwrite a `package-lock.json`, run
`git restore package-lock.json web/package-lock.json` and pull again. These instructions used to say
`npm install`, which can rewrite those files.

**Being told about a new version is optional and off by default**, because GreenLight otherwise
contacts nothing but your n8n and your alert webhook. If you turn it on (a checkbox in the
dashboard's connection form, the question in `greenlight init`, or `GREENLIGHT_CHECK_UPDATES=1`),
it makes one request, at most once a day: a plain `GET` to GitHub's public API for the number of
the latest release. No key, no address of your n8n and nothing about you is sent, although GitHub,
like any website, sees your IP address. If it cannot be reached, nothing is shown and nothing breaks.
The notice appears in the dashboard, at the end of `scan` and `doctor`, and in the `watch` log. It
never installs anything: it links to the release notes, and you update the way you installed it.

Without it, use **Watch, then Custom, then Releases** on this repository on GitHub to be emailed.

## Language

The dashboard, the command line, the connection check and the alerts are available in English and
Spanish. On the command line and in the alerts the language is chosen in this order: `--lang es` or
`--lang en`, `GREENLIGHT_LANG`, the language of your computer, and English if none of those says
Spanish. In the dashboard the order is: the ES | EN switch in the sidebar (it remembers your
choice), `GREENLIGHT_LANG`, the language of your browser, and English if none of those says Spanish.
The `--json` output and the keys of the alert payload do not change with the language, so a program
reading them is never affected; only sentences meant for a person are translated. The sentence of a finding in `--json` stays in English
and the evidence beside it carries the same numbers.

This README, [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md) and
[SECURITY.md](SECURITY.md) are in English; the README is also in [Spanish](README.es.md).

## Project layout

| Folder | What is in it |
| --- | --- |
| `src/` | the scanner: n8n client, the four checks, `watch`, and the setup assistant |
| `tests/` | its tests |
| `web/` | the dashboard, a separate Next.js project |
| `examples/` | the synthetic instance, its output, and the n8n workflow for email alerts |
| `e2e/` | the test against a real n8n that the CI runs on every change to the scanner |
| `scripts/` | the launcher of the dashboard, the benchmark and the checks that run before a release |
| `docs/` | the screenshots and [how a release is made](docs/releasing.md) |
| `assets/logo/` | the logo in the sizes a page needs |

The scanner has no production dependencies and runs on Node alone.

## Contributing

Issues and pull requests are welcome; [CONTRIBUTING.md](CONTRIBUTING.md) says what makes a good
change and how to add a check. Report security problems as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Miguel Sanchez Torres

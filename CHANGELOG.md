# Changelog

All notable changes are written here. The format follows [Keep a Changelog](https://keepachangelog.com),
and the project follows [semantic versioning](https://semver.org); the README says what that promises.

## [Unreleased]

### Fixed

- Building the dashboard no longer sends anything to the makers of Next.js. Next.js reports
  anonymous data about its use unless it is told not to, so `npm run panel` did that while it built
  the dashboard, although the README says that the dashboard contacts nothing but your n8n. The
  setting that Next.js keeps on your computer is not touched.
- A clone can be updated with `git pull` after following the instructions. They said `npm install`,
  which with Node 22 rewrites `package-lock.json`, and git then refuses to replace it. They say
  `npm ci` now, and `npm run panel` leaves the one in `web/` alone. If git refuses on your clone, run
  `git restore package-lock.json web/package-lock.json` and pull again.
- On the install page of the demo the commands work in the PowerShell that comes with Windows, which
  does not know `&&`, and the button that copies them is no longer cut on a phone.

## [1.2.0] - 2026-12-03

Finds the tools of AI agents that fail inside runs that report success, so a scan that ended with 0
on 1.1 can end with 1.

### Added

- The silent error check reads the tools of AI agents. When a tool fails, n8n hands the error to
  the agent and lets the run go on, so the run ends as a success, and until now nothing was
  reported. A tool that failed is a finding that names the tool and carries the agent it works for:
  a warning, and critical when the tool failed in every execution that was inspected and at least
  three were. A tool that answers with a document of its own that has a field called `error` is
  left alone. The test against a real n8n covers it with six agents and a pretend model.

### Changed

- An instance with agents can have findings that 1.1 did not report, so `scan` and `watch --once`
  may end with 1 where they ended with 0. What each exit code means has not changed.
  `GREENLIGHT_NOTIFY_MIN=critical` keeps the alerts to the critical ones.
- `watch` announces a finding once more when it goes from a warning to critical. Until now a
  finding was announced when it appeared and never again while it stayed open, which was enough
  while every check always gave the same severity. The end of a finding is announced whenever the
  finding itself was. A state file written by an older version is read as it is.
- A finding from a single inspected execution reads "in the last successful execution" where it
  read "in 1 of the last 1 successful executions".

## [1.1.2] - 2026-11-25

A scan now copes with an instance that answers in ways n8n does not, and a name on the instance can
no longer act on a terminal.

### Fixed

- A scan no longer stops because one execution holds data in a shape n8n does not produce. The
  silent error check read the output of every step as if it always had that shape, so a single odd
  execution among the ones it inspects ended the scan of the whole instance with an error. It now
  skips what it cannot read and reports the rest.
- An address that answers, but not as the n8n API does, is reported as that. When the answer was a
  web page, or a document without the list that was asked for, the scan ended with an error that
  explained nothing, and the connection check said that no answer had come back. Both now say that
  what answered is not the n8n API and that the address is the thing to check.
- A workflow whose nodes cannot be read no longer stops the scan. It is treated as one that does
  not run on a schedule.
- A list that the instance never ends no longer keeps a scan going for ever. When the instance
  points again to a page it already gave, gives an empty page that says there is more, or the list
  passes 100000 entries, the scan stops and says which list it was.
- A workflow whose id the instance sends as a number is handled like any other. The number went
  on as it was into the `--json` output, where an id is text, and the dashboard refused a result
  that held one.

### Security

- A name that the instance holds can no longer act on a terminal. The report, the log of `watch`
  and the text of an alert wrote the names of workflows and nodes as they were, so a name with
  control characters in it could move the cursor, wipe a line or turn round the reading order of
  what followed, and make a report say something it did not. Those characters are now written out
  as the escapes they stand for, such as `\x1B`. The `--json` output and the lists of an alert
  still carry every name unchanged, as data.
- In the dashboard a name that the instance holds is set apart from the text around it, so one that
  carries characters for the direction of text cannot change the order in which the page is read.

## [1.1.1] - 2026-11-25

Keeps a promise the README makes about privacy, and fixes two English plurals.

### Fixed

- The notice about new versions is off until you turn it on, as the README says: `init` asks with
  no as the default answer, and the dashboard's Connect form leaves its box unticked unless the
  notice is already on.
- English plurals: "2 warnings" in the dashboard and "Scanned 1 workflow" in the watch log.
- The screenshots show the current version.

## [1.1.0] - 2026-11-07

One command to try it, faster scans and a test against a real n8n.

### Added

- A live demo of the dashboard with invented data, built as a static site, published on GitHub
  Pages and linked from both READMEs.
- `GREENLIGHT_CONCURRENCY` (4 by default, from 1 to 16) sets how many workflows are read at the
  same time. `scan()` takes the same setting as the `concurrency` option; left out, it reads one
  workflow at a time as before, so code that uses the package directly sees no change.
- `npm run benchmark` times a scan of an invented instance whose every answer is delayed, to
  measure what reading several workflows at once gains.
- A test against a real n8n, which the CI runs on 2.45.7 and 3.0.1. It puts workflows that fail in
  known ways on the instance, scans it with the packaged program and a key that has only the four
  scopes a scan needs, and checks that exactly what was planted is reported.
- The scanner is published on npm as `greenlight-n8n`, so `npx greenlight-n8n init` and
  `npx greenlight-n8n` work without cloning anything. It installs two commands, `greenlight-n8n` and
  `greenlight`. It has no dependencies and no install scripts, each version is built and published by
  a GitHub Actions workflow with provenance, and the file is tried on Linux and Windows before it is
  published. The dashboard stays in the repository.

### Changed

- The scan reads four workflows at a time instead of one after another. The result is identical, in
  the same order. On an invented instance of 500 workflows where each request takes about 31 ms, a
  scan went from 93 to 23 seconds. A real instance may not keep that pace if it is asked for more at
  once: `GREENLIGHT_CONCURRENCY=1` brings back the old behavior.
- The dashboard no longer says, while it scans, that the workflows are read one at a time.
- When a setting is not valid, the dashboard names it, in both languages and without repeating the
  value, as the command line already did. Before it only said that the scan could not finish.
- The help, the missing settings error, the connection check and the steps after the setup name the
  command you have: `npx greenlight-n8n ...` when you started it with npx, `greenlight ...`
  otherwise. Before, someone trying it with npx was told to type a command that does not exist on
  their computer.
- The package is called `greenlight-n8n`, so a program that uses it from code writes
  `import { scan } from 'greenlight-n8n'`. The commands, the options, the environment variables, the
  exit codes, the `--json` output and the alert payload are as in 1.0.

## [1.0.0] - 2026-10-08

First public release.

### What it does

- Four checks, each born from a failure on a real instance:
  - **Silent error**: a step failed inside a run that reported success.
  - **Duration drift**: a workflow became much slower than its own history.
  - **Silence**: a scheduled workflow stopped running without being switched off.
  - **Frequency drop**: it still runs, but far less often than before.
- Command line: `scan` (with `--json`), `watch` (with `--once`), `init`, `doctor` and `--version`.
- `watch` alerts only on what changed and posts a JSON alert to a webhook of your choice; an
  example n8n workflow turns it into an email.
- A local dashboard with overview, findings, workflows and an explanation of every check, in light
  and dark, usable on a phone screen, with a tour on the first visit and a form to connect your n8n.
- A guided setup (`npm run setup` or the form) that checks the connection step by step and explains
  each failure in plain words.
- English and Spanish: the dashboard, the command line, the connection check and the alerts. The
  language is `--lang`, `GREENLIGHT_LANG`, the language switch of the dashboard or the language of
  the computer. The `--json` output does not depend on it. There is a Spanish README.
- An optional notice of new versions, off unless you turn it on: one request a day to GitHub for the
  number of the latest release, nothing about you or your n8n sent, silent if it fails.

### Security

- The API key is sent only to the address you configured, never over plain http to a public host
  unless you opt in, and redirects to another host are refused.
- The dashboard listens only on this machine, has a strict content security policy, validates every
  request that writes, and never returns or stores the key.
- No production dependencies in the scanner. The build runs with least privilege, pinned actions and
  an audit of production dependencies.

### Limits

- It reads the execution history the instance still holds, so a short retention window limits what it
  can compare. Workflows that never ran are not judged.
- The checks use defaults that are stated in the README; they are not tuned per instance.
- It has been used on a single real instance so far. Reports from others are what will improve it.
- Tested on Windows and Linux. macOS and browsers other than Chrome and Edge are not tested.

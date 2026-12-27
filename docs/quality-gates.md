# Quality gates

Every pull request runs the checks below and gets one comment with the result, edited in place on each push. The pull request is red when any of them fails.

A gate must give the same answer every time for the same code. That is the only rule for what is on this page: a number that depends on how busy a runner is, or on another company's server, is not a gate.

## What is gated

| Kind | Where it is defined | What it protects |
| --- | --- | --- |
| Core checks | `.github/workflows/ci.yaml` | Biome, types, UI tests, unit and integration tests, the production build |
| Size budgets | `SizeBudgets` in `infra/quality-gates/budgets.ts` | What a browser downloads, and what a cold server loads |
| Package boundaries | `PackageBoundaries` in the same file | Server code out of the browser, the note editor and the artifact compiler loaded on demand, only the two Google clients in use |
| Behavior guards | `infra/quality-gates/guards.ts` | The wins of pull requests #57 to #68, and artifacts compiling under Bun (#71) |

Biome owns import direction, file placement and style (`biome.json`, `infra/biome`). The boundaries here look at the built files instead, so they also catch a package that arrives through another package.

A behavior guard is a test that already runs in `bun run test` or `bun run test:ui`. Listing it means it cannot be deleted, renamed or skipped quietly: a guard whose test did not run fails like one whose test broke.

## Size budgets

`bun run gates` builds the app and measures the files. Sizes are bytes on disk after minifying, not gzip, because Bun and Node compress the same file about 1% differently.

The baseline is the size of `main` at 5317399 (#68). The limit is the baseline plus its headroom: 5%, enough for ordinary features and small dependency updates, and too little for a library that landed in the wrong place. The packages copied beside the server get 10%, because two thirds of them are jsdom, which grows in steps.

When a budget fails, the message names the largest parts of what was measured, and `quality-report/bundle.json` lists every file with the modules inside it. Then either:

1. load the new code on demand, or drop it; or
2. accept the growth: set the baseline to the measured bytes the message prints, and say why in the pull request.

After a change that makes the app smaller, lower the baseline too, or the gain can be lost without anyone noticing.

## What is not gated, and why

| Not gated | Why | What covers it instead |
| --- | --- | --- |
| Response times, render times and benchmarks in milliseconds | Shared GitHub runners vary far more between runs than the regressions we look for | Guards on the cause: how many queries, requests, rows and redraws |
| Cold start time | Same, and it depends on Vercel | The bytes the server loads before its first answer |
| Time for Google, the AI providers and WhatsApp to answer | Not ours, and CI must not need their credentials | Tests with fake clients for retries, time limits and how often we call |
| Database query plans and timings | The planner chooses by table size, and test tables are tiny | The number of queries and the amount read |
| Lighthouse and Web Vitals | Scores move between runs of the same build | JS and CSS budgets |
| Gzip and Brotli sizes | They change with the compressor's version | The minified size |
| Coverage percentage | It rewards running lines, not checking behavior | `bun run test:coverage`, when wanted |
| Duration of the test suites | It depends on the runner | Shown in the comment, for information |

## How CI is wired

`ci.yaml` runs on every pull request and on pushes to `main`; a branch without a pull request runs nothing. A new push cancels the older run of the same pull request.

- `biome`, `typecheck`, `ui`, `tests` and `gates` run side by side with a read-only token, and leave their results as JSON.
- `quality` reads those results, checks the behavior guards, writes the report and fails if anything is missing or red. It runs even when the run is cancelled, because GitHub accepts a skipped check as a passing one. **This is the one check to require in the branch protection of `main`.**
- `comment` is the only job that may write to the pull request. It runs no code from the repository: it finds its earlier comment by a hidden marker and edits it, or creates it. A run for a commit that is no longer the newest leaves the comment alone. A pull request from a fork gets a read-only token, so there this job is skipped and the report stays in the summary of the `quality` job.

`bun run gates:report` renders the same report on your machine from whatever is in `quality-report/`. Without the CI job results it reports the core checks as not run.

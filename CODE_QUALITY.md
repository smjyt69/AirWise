# Code quality

How the code is organised, the rules it is held to, and where each rule is enforced. Everything below can be checked
by running `npm run check`.

## Structure

The code is layered (config, rule engine, validators, services, routes, app), and the rules for what may import what are
tested. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The rule engine is made of pure functions, so every decision
can be tested without a network or a clock.

| Principle               | How it is applied                                                      | Where                                                                          |
| ----------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| One job per module      | Each file has one responsibility; actions are grouped by theme         | [src/engine/action-builders](src/engine/action-builders), [src/http](src/http) |
| No magic numbers        | Thresholds, limits, TTLs and emission factors are named constants      | [src/config/constants.js](src/config/constants.js)                             |
| Dependencies injected   | Network, clock, sleep and logger are parameters, so tests replace them | [src/services/gemini.js](src/services/gemini.js), [src/app.js](src/app.js)     |
| Untrusted data isolated | Input and model output pass through validators before use              | [src/validators](src/validators)                                               |
| Documented decisions    | The reasons for the main choices are written down                      | [docs/DECISIONS.md](docs/DECISIONS.md)                                         |

## Rules enforced by lint

From [eslint.config.js](eslint.config.js), run by `npm run lint` with zero warnings allowed:

| Rule                                        | Limit                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| `max-lines`                                 | 160 lines per file (blank lines and comments skipped; test files exempt) |
| `max-lines-per-function`                    | 45 lines (test files exempt)                                             |
| `complexity`                                | 10                                                                       |
| `max-depth`                                 | 3                                                                        |
| `max-params`                                | 4                                                                        |
| `eqeqeq`, `no-var`, `prefer-const`          | enforced                                                                 |
| `no-eval`, `no-implied-eval`, `no-new-func` | enforced                                                                 |
| `no-warning-comments`                       | no TODO, FIXME, XXX or HACK left in the code                             |

Types are checked by `npm run typecheck` (see below). Formatting is checked by `npm run format:check` using [.prettierrc.json](.prettierrc.json) and
[.editorconfig](.editorconfig).

## Conventions enforced by tests

[test/conventions.test.js](test/conventions.test.js) reads every import line and fails if:

- the rule engine imports anything outside `src/engine` and `src/config` (plus the one shared pure helper),
- validators import services, routes or HTTP code,
- browser code imports server code or Node built-ins,
- the engine or validators read `process.env`.

## Continuous integration

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs `npm ci` and `npm run check` (lint, format check, tests) on every
push and pull request, with read-only repository permissions.

## Type checking

The code is plain JavaScript with JSDoc types, and `npm run typecheck` runs the TypeScript compiler over it
(`checkJs`, see [tsconfig.json](tsconfig.json)). Shared shapes such as `Profile`, `Plan` and `Action` are defined once in
[src/types.js](src/types.js) and [public/js/types.js](public/js/types.js), so a comment cannot claim a type the code does
not have. Type checking found a real bug during adoption: a list of notices was passed to `append()` as an array and
would have been shown as `[object HTMLParagraphElement]`. A test now covers it.

## Known gaps

- Type checking runs in non-strict mode (`strict: false`), so implicit `any` is still allowed in places such as
  `FormFields` and the generic element lookup in `public/js/main.js`. Tightening it is future work.

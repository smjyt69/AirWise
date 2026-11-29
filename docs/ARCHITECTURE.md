# Architecture

AirWise separates **facts** from **wording**. Facts come from live data and a deterministic rule engine. Wording
comes from Gemini and is always optional.

## Request flow

```mermaid
flowchart LR
  B[Browser] -->|profile + location| R[Routes]
  R --> V[Validators]
  V --> A[Air service: Open-Meteo]
  A --> E[Rule engine]
  E -->|facts + ranked actions| G[Gemini service]
  G -->|schema-checked JSON| R
  E -.->|fallback if Gemini fails| R
  R --> B
```

## Layers

A module may import its own layer or one below it. The rules marked "tested" are enforced by
[`test/conventions.test.js`](../test/conventions.test.js).

| Layer        | Folder           | May import                         | Rule                                                           |
| ------------ | ---------------- | ---------------------------------- | -------------------------------------------------------------- |
| Config       | `src/config`     | nothing                            | Every threshold, limit and factor lives here                   |
| Rule engine  | `src/engine`     | config                             | Pure functions, no I/O, no `process.env` (tested)              |
| Validators   | `src/validators` | config                             | No services, routes or HTTP (tested)                           |
| Services     | `src/services`   | config, validators                 | Open-Meteo, Gemini, cache; network injected so tests use mocks |
| Middleware   | `src/middleware` | config                             | Security headers and rate limiting                             |
| HTTP helpers | `src/http`       | config, middleware, errors         | Responses, JSON body reading, static files                     |
| Routes       | `src/routes`     | engine, services, validators, http | Compose the layers into API handlers                           |
| App          | `src/app.js`     | everything above                   | Routing table and server creation                              |
| Browser      | `public/js`      | itself                             | No server code, no Node built-ins (tested)                     |

The one file shared by server and browser is `public/js/format.js` (hour formatting). A test checks that it has no
imports and uses no DOM or Node APIs.

## Module map

- `src/engine/risk.js`: AQI band and household risk level.
- `src/engine/windows.js`: cleanest and dirtiest two-hour windows from the forecast.
- `src/engine/action-builders/`: one file per theme (`protection`, `lifestyle`, `family`), each building actions with
  an impact estimate and its assumption. `src/engine/actions.js` ranks and trims them.
- `src/engine/safety.js`: emergency and self-harm wording, handled before any model call.
- `src/types.js` and `public/js/types.js`: shared type definitions (comments only), checked by `npm run typecheck`.
- `src/services/gemini.js`: REST calls, retries, optional fallback model. `prompts.js` builds the fenced prompts and
  response schemas. `src/validators/aiOutput.js` checks what comes back.
- `public/js/main.js` wires the page. `cityPicker.js`, `profileForm.js`, `chart.js`, `render.js` and `tracker.js`
  each do one job.

## Failure behaviour

| Failure                         | What the user sees                                     |
| ------------------------------- | ------------------------------------------------------ |
| No Gemini key                   | Rule-based plan with a notice; chat explains it is off |
| Gemini overloaded (503, 429)    | Up to 3 tries, then the fallback model, then rule plan |
| Gemini returns malformed output | Rule-based plan with a notice                          |
| Open-Meteo unreachable          | A clear error message, no stack trace                  |
| Browser storage blocked         | The page works; only the weekly tracker is not saved   |

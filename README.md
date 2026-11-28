# AirWise: smog-smart daily plans for urban families

**Live app:** https://airwise-i2a7.onrender.com

<<<<<<< HEAD
AirWise is a GenAI-assisted Urban Air Quality Assistant, built for PromptWars Challenge 06. It turns live air data and a
short household profile into a daily plan: when to go out, how to protect the home, what to change in the commute, and
what each choice is worth.
=======

AirWise is a GenAI-assisted Urban Air Quality Assistant, built for PromptWars Challenge 06. It turns live air data and a short household profile into a daily plan: when to go out, how to protect the home, what to change in the commute, and what each choice is worth.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

> The free Render instance sleeps when idle, so the first visit can take up to a minute to load.

## Chosen vertical and persona

**Urban families with children and older adults in Indian metros** (Delhi NCR, Bengaluru, Mumbai and similar).

<<<<<<< HEAD
The persona drives the logic. Children, older adults, people with asthma or heart conditions, and pregnancy each raise
the household risk level and unlock specific advice. Commute mode, home type, cooking fuel, an existing purifier and
budget shape which actions are recommended.
=======

The persona drives the logic. Children, older adults, people with asthma or heart conditions, and pregnancy each raise the household risk level and unlock specific advice. Commute mode, home type, cooking fuel, an existing purifier and budget shape which actions are recommended.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

## Approach and logic

The key design choice is a split between **facts** and **wording**:

<<<<<<< HEAD

| Layer                                                   | Who does it                                                         | Why                               |
| ------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------- |
| AQI, pollutants, hourly forecast                        | Open-Meteo, fetched by the server and never trusted from the client | Real data, no API key needed      |
| Risk level, ranked actions, impact numbers              | **Deterministic rule engine** (`src/engine`)                        | Testable, no hallucinated numbers |
| Personal day plan, plain-language reasons, chat answers | **Google Gemini** (`src/services/gemini.js`)                        | Natural, personalised wording     |

Gemini only explains and personalises what the engine produced. Its output is schema-checked, stripped of markup, and
matched against known action ids. If Gemini is overloaded or unavailable, AirWise retries, then tries a fallback model,
and finally shows the rule-based plan with a notice. The page never breaks.

## How the solution works

1. The user searches for a city (geocoded) or shares their location, then fills in the household form: who lives there,
   commute, home type, purifier, cooking fuel and budget.
2. `POST /api/plan` validates every field, fetches current AQI and a 24-hour forecast, and runs the rule engine:
   - **Risk:** the US AQI band, raised one step for any sensitive household member and one more step for respiratory
     conditions once AQI is above 100.
   - **Windows:** the cleanest and dirtiest two-hour windows from the hourly forecast.
   - **Actions:** up to 9, ranked by priority. They cover masks, outdoor timing, ventilation, purifier or low-cost DIY
     filter by budget, commute swaps, cooking, child, elder, respiratory and pregnancy advice, indoor sources, and a
     check on the "plants clean the air" myth.
   - **Impact:** each action carries an estimate and the assumption behind it. Timing benefit comes from the forecast,
     and commute CO2 comes from distance and mode factors in `src/config/constants.js`.
3. Gemini writes the headline, a morning-to-night schedule and a short "why" for each action.
4. The user ticks off the actions they did. The tracker, stored in the browser only, shows the week's actions, estimated
   CO2 saved and the average estimated exposure reduction.
5. **Ask AirWise** answers follow-up questions grounded in the same facts. Emergency or self-harm wording is intercepted
   before any model call and receives fixed guidance (112, and Tele-MANAS 14416).
   \=======
   | Layer                                                   | Who does it                                                         | Why                               |
   | ------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------- |
   | AQI, pollutants, hourly forecast                        | Open-Meteo, fetched by the server and never trusted from the client | Real data, no API key needed      |
   | Risk level, ranked actions, impact numbers              | **Deterministic rule engine** (`src/engine`)                        | Testable, no hallucinated numbers |
   | Personal day plan, plain-language reasons, chat answers | **Google Gemini** (`src/services/gemini.js`)                        | Natural, personalised wording     |

Gemini only explains and personalises what the engine produced. Its output is schema-checked, stripped of markup, and matched against known action ids. If Gemini is overloaded or unavailable, AirWise retries, then tries a fallback model, and finally shows the rule-based plan with a notice. The page never breaks.

## How the solution works

1. The user searches for a city (geocoded) or shares their location, then fills in the household form: who lives there, commute, home type, purifier, cooking fuel and budget.
2. `POST /api/plan` validates every field, fetches current AQI and a 24-hour forecast, and runs the rule engine:
   - **Risk:** the US AQI band, raised one step for any sensitive household member and one more step for respiratory conditions once AQI is above 100.
   - **Windows:** the cleanest and dirtiest two-hour windows from the hourly forecast.
   - **Actions:** up to 9, ranked by priority. They cover masks, outdoor timing, ventilation, purifier or low-cost DIY filter by budget, commute swaps, cooking, child, elder, respiratory and pregnancy advice, indoor sources, and a check on the "plants clean the air" myth.
   - **Impact:** each action carries an estimate and the assumption behind it. Timing benefit comes from the forecast, and commute CO2 comes from distance and mode factors in `src/config/constants.js`.
3. Gemini writes the headline, a morning-to-night schedule and a short "why" for each action.
4. The user ticks off the actions they did. The tracker, stored in the browser only, shows the week's actions, estimated CO2 saved and the average estimated exposure reduction.
5. **Ask AirWise** answers follow-up questions grounded in the same facts. Emergency or self-harm wording is intercepted before any model call and receives fixed guidance (112, and Tele-MANAS 14416).

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

```mermaid
flowchart LR
  U[Browser] -->|profile + location| API[Node API]
  API --> V[Validators]
  V --> AIR[Open-Meteo air + forecast]
  AIR --> E[Rule engine]
  E -->|facts + actions| G[Gemini]
  G -->|schema-checked JSON| API
  E -.->|fallback if Gemini fails| API
  API --> U
```

## Gen AI services used, and where

<<<<<<< HEAD
**Google Gemini API**, called from the Node backend over REST with a JSON response schema. The default model is
`gemini-3.5-flash-lite`, with an optional fallback model.
=======

**Google Gemini API**, called from the Node backend over REST with a JSON response schema. The default model is `gemini-3.5-flash-lite`, with an optional fallback model.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

1. A personalised daily schedule and headline, built from the engine's facts.
2. Plain-language explanations of why each action matters and its estimated impact.
3. A grounded follow-up chat ("Ask AirWise").

<<<<<<< HEAD
Gemini never supplies AQI numbers or risk levels. Temporary errors (overload, rate limit, network) are retried up to 3
times, then the fallback model is tried, then the rule-based plan is shown.

## Run it locally

Requires **Node 22 or newer**. The app has **no runtime dependencies**. Development tools (ESLint, Prettier, jsdom,
axe-core) are installed with `npm install`.
=======

Gemini never supplies AQI numbers or risk levels. Temporary errors (overload, rate limit, network) are retried up to 3 times, then the fallback model is tried, then the rule-based plan is shown.

## Run it locally

Requires **Node 22 or newer**. There are **no runtime dependencies**, so nothing needs installing.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

```bash
cp .env.example .env     # on Windows, create a file named .env by hand
# edit .env and set GEMINI_API_KEY (free from Google AI Studio)
<<<<<<< HEAD
npm install
npm start                # loads .env automatically; http://localhost:8080
=======
npm start                # loads .env automatically; http://localhost:8080
npm test                 # unit, API, security, accessibility and frontend tests
npm run coverage
>>>>>>> d1c799b095c63b15f01e0c3086c35f81ff217e61
```

Without a key the app runs in rule-based mode. Open `/healthz` to see whether AI is on (`"ai":true`).

<<<<<<< HEAD

### Commands

| Command                | What it does                                                 |
| ---------------------- | ------------------------------------------------------------ |
| `npm start`            | Run the server                                               |
| `npm test`             | Run all tests                                                |
| `npm run coverage`     | Run tests with a coverage report                             |
| `npm run lint`         | ESLint with size, complexity and safety rules, zero warnings |
| `npm run format:check` | Check formatting with Prettier (`npm run format` fixes it)   |
| `npm run check`        | Lint, format check and tests: the same command CI runs       |

### Configuration

| Variable                | Purpose                                                                                       | Default                 |
| ----------------------- | --------------------------------------------------------------------------------------------- | ----------------------- |
| `GEMINI_API_KEY`        | Gemini key, read on the server only                                                           | none, so AI is off      |
| `GEMINI_MODEL`          | Main model                                                                                    | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Tried if the main model keeps failing                                                         | none                    |
| `PORT`                  | Port to listen on                                                                             | `8080`                  |
| `TRUST_PROXY`           | Set to `1` behind a trusted proxy such as Render or Cloud Run, so rate limits use the real IP | `0`                     |
| =======                 |

### Configuration

| Variable                | Purpose                                                                                              | Default                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------- |
| `GEMINI_API_KEY`        | Gemini key, read on the server only                                                                  | none, so AI is off      |
| `GEMINI_MODEL`          | Main model                                                                                           | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Tried if the main model keeps failing                                                                | none                    |
| `PORT`                  | Port to listen on                                                                                    | `8080`                  |
| `TRUST_PROXY`           | Set to `1` behind a trusted proxy such as Render or Cloud Run, so rate limits use the real client IP | `0`                     |

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

## Deploy

### Render (used for the live app)

1. Create a **Web Service** from this public repo, branch `main`.
   <<<<<<< HEAD
2. Build command `npm ci --omit=dev`, start command `npm start`, health check path `/healthz`.
3. Environment variables: `NODE_VERSION=22`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` (optional),
   `TRUST_PROXY=1`.
   \=======
4. Build command `npm install`, start command `npm start`, health check path `/healthz`.
5. Environment variables: `NODE_VERSION=22`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` (optional), `TRUST_PROXY=1`.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

### Google Cloud Run (alternative)

```bash
gcloud run deploy airwise --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars TRUST_PROXY=1 --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

A `Dockerfile` is included (non-root user, health check).
<<<<<<< HEAD

## API

| Route                 | Purpose                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `GET /healthz`        | Liveness and whether AI is enabled                                             |
| `GET /api/geocode?q=` | City search (Open-Meteo geocoding)                                             |
| `POST /api/plan`      | Profile and location in, plan out (air data, risk, windows, actions, schedule) |
| `POST /api/chat`      | A question in, a grounded answer out                                           |

## Project structure

```
public/            Frontend: HTML, CSS and plain JS modules (no build step, no innerHTML)
src/engine/        Pure rules: risk, windows, actions (action-builders/), impact, safety
src/services/      Open-Meteo, Gemini, prompts, TTL cache
src/validators/    Allowlist validation of input and of model output
src/middleware/    Security headers, rate limiting
src/http/          Responses, JSON body reading, static files
src/routes/        API handlers
src/config/        All thresholds, limits and emission factors in one place
test/              Node test runner suites
docs/              Architecture and decision records
```

## Documentation

| Document                                     | What it covers                                                      |
| -------------------------------------------- | ------------------------------------------------------------------- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, module map and failure behaviour                 |
| [docs/DECISIONS.md](docs/DECISIONS.md)       | Why the main choices were made                                      |
| [CODE_QUALITY.md](CODE_QUALITY.md)           | Structure, lint limits and conventions, with where each is enforced |
| [SECURITY.md](SECURITY.md)                   | Threats, defences, headers, prompt-injection handling               |
| [TESTING.md](TESTING.md)                     | What each test suite proves, coverage and limits                    |
| [ACCESSIBILITY.md](ACCESSIBILITY.md)         | WCAG 2.1 AA features and how they are checked                       |
| [EFFICIENCY.md](EFFICIENCY.md)               | Caching, compression, timeouts and page weight                      |
| [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) | How each part of the challenge brief is met                         |

## Quality gates

`npm run check` is the single command that CI runs on every push:

- **Lint:** ESLint with limits on file length (160), function length (45), complexity (10), nesting (3) and parameters (4).
- **Format:** Prettier.
- **Tests:** 139 tests using Node's built-in runner. They cover the rule engine, validators, mocked services, the API,
  security, architecture rules, the front-end logic, a simulated-browser run of the real page code against the real
  server, and an axe-core accessibility scan.

## Assumptions and limitations

- The app uses the **US AQI** scale from Open-Meteo, not India's NAQI, so numbers can differ from local apps. Forecasts
  are model-based.
- Impact figures are rough planning estimates, each with its assumption shown. CO2 factors are rounded per-passenger-km
  values, not measurements.
  \=======

## API

| Route                 | Purpose                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `GET /healthz`        | Liveness and whether AI is enabled                                             |
| `GET /api/geocode?q=` | City search (Open-Meteo geocoding)                                             |
| `POST /api/plan`      | Profile and location in, plan out (air data, risk, windows, actions, schedule) |
| `POST /api/chat`      | A question in, a grounded answer out                                           |

## Project structure

```
public/            Frontend: HTML, CSS and plain JS modules (no build step, no innerHTML)
src/engine/        Pure rules: risk, windows, actions, impact, safety
src/services/      Open-Meteo, Gemini, prompts, TTL cache
src/validators/    Allowlist validation of input and of model output
src/middleware/    Security headers, rate limiting
src/routes/        API handlers
src/config/        All thresholds, limits and emission factors in one place
test/              Node test runner suites
```

## How it maps to the judging criteria

**Code quality.** Layered structure, with the rule engine as pure functions. Thresholds and factors live in a single config file. JSDoc types, small functions, injected dependencies for testing, and conventional commits on a single branch.

**Security.** The API key stays server-side in an environment variable, and `.env` is git-ignored. Every field is validated against an allowlist, with a body size cap and JSON content-type check. Prompt-injection defences: user text is cleaned, fenced in tags and declared untrusted, and model output is validated before use. Strict CSP with no inline script or style, security headers, no CORS, per-client rate limits (stricter on AI routes), path-traversal protection, generic error messages, and no `innerHTML` anywhere (enforced by a test).

**Efficiency.** Zero dependencies. TTL caches for geocoding (24 h), air data (15 min, with rounded coordinates) and Gemini plans (30 min), with in-flight request sharing. Gzip for text responses, a small static bundle, and no build step.

**Testing.** 129 tests using Node's built-in runner: engine bands and every persona branch, impact maths, validators, services with mocked network (including Gemini retries and fallback), API integration, security headers, rate limits, path traversal, prompt injection, the tracker, and static accessibility checks.

**Accessibility.** Semantic landmarks, a skip link, labelled controls, visible focus, keyboard-only use, live regions for status and errors, and focus moved to results. AQI is shown as text plus a shape, not colour alone, and the chart has a full data table. Light and dark themes use AA-contrast colours, with reduced-motion support and a layout that reflows at 200% zoom and 390 px width. Accessibility is checked by static tests, not by an automated tool such as axe-core.

**Problem alignment.** Location-aware (live data and forecast) and lifestyle-aware (household, commute, home, fuel, budget). It covers low-emission routines, indoor air hacks and sustainable alternatives, and it explains the direct impact of each choice.

## Assumptions and limitations

- The app uses the **US AQI** scale from Open-Meteo, not India's NAQI, so numbers can differ from local apps. Forecasts are model-based.
- Impact figures are rough planning estimates, each with its assumption shown. CO2 factors are rounded per-passenger-km values, not measurements.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

- AirWise gives general guidance and is not medical advice.
- The in-memory cache and rate limiter are per instance. A multi-instance deployment would need a shared store.
- Gemini availability varies. During demand spikes the app falls back to another model or to the rule-based plan.
- The interface is English only.
  <<<<<<< HEAD
- Live Open-Meteo and Gemini calls are checked manually, not by the automated tests, which use mocks.
- Colour contrast and real screen-reader behaviour are not covered by automated tests, because the accessibility scan
  runs in jsdom.
- There is no static type checking yet (see `docs/DECISIONS.md`).
  \=======
- The Gemini and Open-Meteo integrations are tested against mocks in the automated suite, and checked manually against the live services.

> > > > > > > d1c799b095c63b15f01e0c3086c35f81ff217e61

## Repository rules

Single public branch (`main`), well under 10 MB, no secrets committed.

## License

MIT

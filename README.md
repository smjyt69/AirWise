# AirWise: smog-smart daily plans for urban families

**Live app:** https://airwise-i2a7.onrender.com

AirWise is a GenAI-assisted Urban Air Quality Assistant, built for PromptWars Challenge 06. It turns live air data and a
short household profile into a daily plan: when to go out, how to protect the home, what to change in the commute, and
what each choice is worth.

> The free Render instance sleeps when idle, so the first visit can take up to a minute to load.

## Chosen vertical and persona

**Urban families with children and older adults in Indian metros** (Delhi NCR, Bengaluru, Mumbai and similar).

The persona drives the logic. Children, older adults, people with asthma or heart conditions, and pregnancy each raise
the household risk level and unlock specific advice. Commute mode, home type, cooking fuel, an existing purifier and
budget shape which actions are recommended.

## Approach and logic

The key design choice is a split between **facts** and **wording**:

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

**Google Gemini API**, called from the Node backend over REST with a JSON response schema. The default model is
`gemini-3.5-flash-lite`, with an optional fallback model.

1. A personalised daily schedule and headline, built from the engine's facts.
2. Plain-language explanations of why each action matters and its estimated impact.
3. A grounded follow-up chat ("Ask AirWise").

Gemini never supplies AQI numbers or risk levels. Temporary errors (overload, rate limit, network) are retried up to 3
times, then the fallback model is tried, then the rule-based plan is shown.

## Run it locally

Requires **Node 22 or newer**. The app has **no runtime dependencies**. Development tools (ESLint, Prettier, jsdom,
axe-core, TypeScript) are installed with `npm install`.

```bash
cp .env.example .env     # on Windows, create a file named .env by hand
# edit .env and set GEMINI_API_KEY (free from Google AI Studio)
npm install
npm start                # loads .env automatically; http://localhost:8080
```

Without a key the app runs in rule-based mode. Open `/healthz` to see whether AI is on (`"ai":true`).

### Commands

| Command                | What it does                                                 |
| ---------------------- | ------------------------------------------------------------ |
| `npm start`            | Run the server                                               |
| `npm test`             | Run all tests                                                |
| `npm run coverage`     | Run tests with a coverage report                             |
| `npm run lint`         | ESLint with size, complexity and safety rules, zero warnings |
| `npm run format:check` | Check formatting with Prettier (`npm run format` fixes it)   |
| `npm run typecheck`    | TypeScript compiler over the JSDoc types (`checkJs`)         |
| `npm run check`        | Lint, format, type check and tests: the same command CI runs |

### Configuration

| Variable                | Purpose                                                                                       | Default                 |
| ----------------------- | --------------------------------------------------------------------------------------------- | ----------------------- |
| `GEMINI_API_KEY`        | Gemini key, read on the server only                                                           | none, so AI is off      |
| `GEMINI_MODEL`          | Main model                                                                                    | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | Tried if the main model keeps failing                                                         | none                    |
| `PORT`                  | Port to listen on                                                                             | `8080`                  |
| `TRUST_PROXY`           | Set to `1` behind a trusted proxy such as Render or Cloud Run, so rate limits use the real IP | `0`                     |

## Deploy

### Render (used for the live app)

1. Create a **Web Service** from this public repo, branch `main`.
2. Build command `npm install --omit=dev`, start command `npm start`, health check path `/healthz`.
3. Environment variables: `NODE_VERSION=22`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` (optional),
   `TRUST_PROXY=1`.

### Google Cloud Run (alternative)

```bash
gcloud run deploy airwise --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars TRUST_PROXY=1 --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

A `Dockerfile` is included (non-root user, health check).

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
src/types.js      Shared type definitions (comments only), checked by the type check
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
- **Types:** the TypeScript compiler checks the JSDoc types of every source file.
- **Tests:** 140 tests using Node's built-in runner. They cover the rule engine, validators, mocked services, the API,
  security, architecture rules, the front-end logic, a simulated-browser run of the real page code against the real
  server, and an axe-core accessibility scan.

## Assumptions and limitations

- The app uses the **US AQI** scale from Open-Meteo, not India's NAQI, so numbers can differ from local apps. Forecasts
  are model-based.
- Impact figures are rough planning estimates, each with its assumption shown. CO2 factors are rounded per-passenger-km
  values, not measurements.
- AirWise gives general guidance and is not medical advice.
- The in-memory cache and rate limiter are per instance. A multi-instance deployment would need a shared store.
- Gemini availability varies. During demand spikes the app falls back to another model or to the rule-based plan.
- The interface is English only.
- Live Open-Meteo and Gemini calls are checked manually, not by the automated tests, which use mocks.
- Colour contrast and real screen-reader behaviour are not covered by automated tests, because the accessibility scan
  runs in jsdom.
- Type checking is non-strict (see `CODE_QUALITY.md`).

## Repository rules

Single public branch (`main`), well under 10 MB, no secrets committed.

## License

MIT

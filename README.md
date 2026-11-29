# AirWise: smog-smart daily plans for urban families

**Live app:** https://airwise-i2a7.onrender.com

AirWise is a GenAI-assisted Urban Air Quality Assistant, built for PromptWars Challenge 06. It turns live air data and a
short household profile into a daily plan: when to go out, how to protect the home, what to change in the commute, and
what each choice is worth.

> The free Render instance sleeps when idle, so the first visit can take up to a minute to load.

## 1. Chosen vertical

**Urban air quality and household health, for families with children and older adults in Indian metros** (Delhi NCR,
Bengaluru, Mumbai and similar).

### Problem being addressed

- **One number for everyone.** City-wide AQI apps show the same figure to a healthy adult and to a family with a toddler
  and a grandparent, and rarely say what to do about it.
- **Vulnerable members are invisible.** Children, older adults, people with asthma or heart conditions, and pregnant
  women are harmed at lower pollution levels, but the advice is not tailored to them.
- **Commutes and cooking add to exposure.** Riding in traffic, and cooking on wood or dung cakes, raise exposure and
  emissions, and people are not shown the trade-off.
- **Clean air at home feels unaffordable.** Many families cannot buy a purifier and do not know about low-cost options,
  or when opening a window helps and when it hurts.

### Target users

- Households with children, older adults, or someone with a respiratory or heart condition, or who is pregnant.
- Commuters choosing between car, two-wheeler, metro, bus, walking and cycling.

### Why this fits the challenge

The brief asks for low-emission routines, indoor air quality hacks and sustainable alternatives, tailored to location and
lifestyle, with the direct impact of each choice explained. AirWise ties every recommendation to the household, today's
air and an estimate with its assumption shown. See [PROBLEM_ALIGNMENT.md](PROBLEM_ALIGNMENT.md) for the full mapping.

## 2. Approach and logic

### The key design choice: facts versus wording

| Layer                                                   | Who does it                                                         | Why                               |
| ------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------- |
| AQI, pollutants, hourly forecast                        | Open-Meteo, fetched by the server and never trusted from the client | Real data, no API key needed      |
| Risk level, ranked actions, impact numbers              | **Deterministic rule engine** (`src/engine`)                        | Testable, no hallucinated numbers |
| Personal day plan, plain-language reasons, chat answers | **Google Gemini** (`src/services/gemini.js`)                        | Natural, personalised wording     |

Gemini only explains and personalises what the engine produced. Its output is schema-checked, stripped of markup, and
matched against known action ids. If Gemini is overloaded or unavailable, AirWise retries, then tries a fallback model,
and finally shows the rule-based plan with a notice. The page never breaks.

### Core logic

- **Risk:** the US AQI band, raised one step for any sensitive household member (children, older adults, respiratory
  condition, pregnancy) and one more step for respiratory conditions once AQI is above 100.
- **Windows:** the cleanest and dirtiest two-hour windows from the 24-hour forecast, used to time outdoor activity and
  airing rooms.
- **Actions:** up to nine, ranked by priority. They cover masks, outdoor timing, ventilation, a purifier or low-cost
  alternative by budget, commute swaps, cooking, advice for children, older adults, respiratory conditions and pregnancy,
  indoor sources, and a check on the "plants clean the air" myth.
- **Impact:** each action carries an estimated PM2.5 reduction or CO2 saving and the assumption behind it. Commute CO2
  comes from distance and mode factors in [src/config/constants.js](src/config/constants.js).
- **Safety:** emergency or self-harm wording is intercepted before any model call and answered with fixed guidance (112,
  and Tele-MANAS 14416).

### Key decisions and trade-offs

| Decision                            | Reason                                                            | Cost                                  |
| ----------------------------------- | ----------------------------------------------------------------- | ------------------------------------- |
| Rule engine owns every number       | Repeatable, testable, explainable                                 | Less free-form than a pure LLM answer |
| Zero runtime dependencies           | Small attack surface, instant install, readable code              | More code written by hand             |
| Gemini over REST, with retries      | No SDK needed, and temporary overload (503, 429) is handled       | Own retry logic to maintain           |
| Plain JavaScript with checked JSDoc | No build step, and the TypeScript compiler still checks the types | Type checking is non-strict           |
| In-memory caches and rate limits    | Enough for one small deployment, no extra service                 | Per instance, lost on restart         |

More detail is in [docs/DECISIONS.md](docs/DECISIONS.md).

### Technology

| Part            | Technology                                                                       |
| --------------- | -------------------------------------------------------------------------------- |
| Server          | Node.js 22, built-in `http`, `fetch`, `zlib`, `crypto` (no runtime dependencies) |
| Front end       | Plain HTML, CSS and JavaScript modules, hand-built SVG chart, no build step      |
| Air data        | Open-Meteo air-quality and geocoding APIs                                        |
| Generative AI   | Google Gemini API over REST, JSON response schemas                               |
| Quality tooling | ESLint, Prettier, TypeScript (`checkJs`), Node test runner, jsdom, axe-core      |
| CI and hosting  | GitHub Actions, Render                                                           |

## 3. How the solution works

### What the user does

1. Searches for a city (or shares their location).
2. Describes the household: who lives there, commute, home type, purifier, cooking fuel and budget.
3. Gets a plan: a colour-coded AQI card, a 24-hour chart with a data table, a daily schedule, and ranked actions with
   reasons and impact.
4. Ticks off the actions they did. A weekly tracker, stored only in their browser, totals estimated CO2 saved and
   exposure reduced.
5. Asks follow-up questions in **Ask AirWise**, answered from the same facts.

### Request flow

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

### Gen AI services used, and where

**Google Gemini API**, called from the Node backend over REST with a JSON response schema. The default model is
`gemini-3.5-flash-lite`, with an optional fallback model.

1. A personalised daily schedule and headline, built from the engine's facts.
2. Plain-language explanations of why each action matters and its estimated impact.
3. A grounded follow-up chat ("Ask AirWise").

Gemini never supplies AQI numbers or risk levels. Temporary errors (overload, rate limit, network) are retried up to 3
times, then the fallback model is tried, then the rule-based plan is shown.

### API

| Route                 | Purpose                                                                        |
| --------------------- | ------------------------------------------------------------------------------ |
| `GET /healthz`        | Liveness and whether AI is enabled                                             |
| `GET /api/geocode?q=` | City search (Open-Meteo geocoding)                                             |
| `POST /api/plan`      | Profile and location in, plan out (air data, risk, windows, actions, schedule) |
| `POST /api/chat`      | A question in, a grounded answer out                                           |

### Run it locally

Requires **Node 22 or newer**. The app has **no runtime dependencies**; development tools are installed with
`npm install`.

```bash
git clone https://github.com/smjyt69/AirWise.git
cd AirWise
cp .env.example .env     # on Windows, create a file named .env by hand
# edit .env and set GEMINI_API_KEY (free from Google AI Studio)
npm install
npm start                # loads .env automatically; http://localhost:8080
```

Without a key the app runs in rule-based mode. Open `/healthz` to see whether AI is on (`"ai":true`).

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

### Deploy

**Render (used for the live app):** create a Web Service from this public repo on branch `main`, with build command
`npm install --omit=dev`, start command `npm start`, health check path `/healthz`, and the environment variables
`NODE_VERSION=22`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` (optional) and `TRUST_PROXY=1`.

**Google Cloud Run (alternative):**

```bash
gcloud run deploy airwise --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars TRUST_PROXY=1 --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

A `Dockerfile` is included (non-root user, health check).

## 4. Assumptions made

### Data and scale

- Air data comes from Open-Meteo, which provides the **US AQI** scale, not India's NAQI, so numbers can differ from
  local apps. Forecasts are model-based, not sensor readings.
- The user's chosen city or device location is accurate to about one kilometre, which is enough for air quality.

### Estimates

- Impact figures are rough planning estimates, each shown with its assumption. CO2 factors are rounded per-passenger-km
  values, not measurements.
- A purifier or box-fan filter is assumed to be sized for the room, in a closed room, with fresh filters.

### Users

- The household profile is entered by the user and is not verified.
- AirWise gives general guidance and is not medical advice.

### Limitations

- The in-memory cache and rate limiter are per instance. A multi-instance deployment would need a shared store.
- Gemini availability varies. During demand spikes the app falls back to another model or to the rule-based plan.
- The interface is English only.
- Live Open-Meteo and Gemini calls are checked manually, not by the automated tests, which use mocks.
- Colour contrast and real screen-reader behaviour are not covered by automated tests, because the accessibility scan
  runs in jsdom.
- Type checking is non-strict (see [CODE_QUALITY.md](CODE_QUALITY.md)).

## 5. Security

The Gemini key stays on the server. All input is validated against allowlists, request bodies are capped at 10 KB, API
routes are rate limited, user text is treated as untrusted in prompts, model output is validated before use, and a strict
Content-Security-Policy applies with no inline scripts or styles. Details and where each is tested:
[SECURITY.md](SECURITY.md).

## 6. Accessibility

Semantic landmarks, a skip link, labelled controls, visible focus, live regions, a data table for the chart, and AQI
bands shown as text and shape as well as colour. Light and dark themes follow the system setting, and motion is reduced
when requested. An axe-core scan runs in the test suite. Details and limits: [ACCESSIBILITY.md](ACCESSIBILITY.md).

## 7. Testing and quality gates

`npm run check` is the single command that CI runs on every push:

- **Lint:** ESLint with limits on file length (160), function length (45), complexity (10), nesting (3) and parameters (4).
- **Format:** Prettier.
- **Types:** the TypeScript compiler checks the JSDoc types of every source file.
- **Tests:** 140 tests using Node's built-in runner. They cover the rule engine, validators, mocked services, the API,
  security, architecture rules, the front-end logic, a simulated-browser run of the real page code against the real
  server, and an axe-core accessibility scan. Details: [TESTING.md](TESTING.md).

## 8. Project structure

```
public/            Front end: HTML, CSS and plain JS modules (no build step, no innerHTML)
src/engine/        Pure rules: risk, windows, actions (action-builders/), impact, safety
src/services/      Open-Meteo, Gemini, prompts, TTL cache
src/validators/    Allowlist validation of input and of model output
src/middleware/    Security headers, rate limiting
src/http/          Responses, JSON body reading, static files
src/routes/        API handlers
src/config/        All thresholds, limits and emission factors in one place
src/types.js       Shared type definitions (comments only), checked by the type check
test/              Node test runner suites
docs/              Architecture and decision records
```

## 9. Documentation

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

## Repository rules

Single public branch (`main`), well under 10 MB, no secrets committed.

## License

MIT

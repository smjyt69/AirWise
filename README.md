# AirWise: smog-smart daily plans for urban families

AirWise is a GenAI-assisted Urban Air Quality Assistant (PromptWars Challenge 06). It turns live air data and a short household profile into a daily plan: when to go out, how to protect the home, what to change in the commute, and what each choice is worth.

## Chosen vertical and persona

**Urban families with children and older adults in Indian metros** (Delhi NCR, Bengaluru, Mumbai and similar). The persona drives the logic: children, older adults, people with asthma or heart conditions, and pregnancy each raise the household risk level and unlock specific advice. Commute mode, home type, cooking fuel, an existing purifier and budget shape the actions.

## Approach and logic

The key design choice is a split between facts and wording:

| Layer                                                   | Who does it                                                       | Why                               |
| ------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------- |
| AQI, pollutants, hourly forecast                        | Open-Meteo (fetched by the server, never trusted from the client) | Real data, no API key             |
| Risk level, ranked actions, impact numbers              | **Deterministic rule engine** (`src/engine`)                      | Testable, no hallucinated numbers |
| Personal day plan, plain-language reasons, chat answers | **Google Gemini** (`src/services/gemini.js`)                      | Natural, personalised wording     |

Gemini only rewrites and explains what the engine produced. Its output is schema-checked, stripped of markup, and matched against known action ids. If Gemini or its key is missing, the rule-based plan still renders with a notice.

### How the solution works

1. The user picks a city (geocoded) or shares their location, then fills in the household form.
2. `POST /api/plan` validates input, fetches current AQI and a 24-hour forecast, and runs the engine:
   - **Risk:** US AQI band, raised one step for any sensitive member and one more for respiratory conditions once AQI is above 100.
   - **Windows:** the cleanest and dirtiest two-hour windows from the hourly forecast.
   - **Actions:** up to 9, ranked by priority (masks, outdoor timing, ventilation, purifier or DIY filter by budget, commute swap, cooking, child, elder, respiratory and pregnancy advice, indoor sources, a plant myth check).
   - **Impact:** each action carries an estimate and its assumption. Timing benefit comes from the forecast; commute CO2 comes from distance and mode factors in `src/config/constants.js`.
3. Gemini writes the headline, a morning-to-night schedule and a "why" for each action.
4. The user ticks actions done. The tracker (stored in the browser only) shows the week's actions, estimated CO2 saved and the average estimated exposure cut.
5. "Ask AirWise" answers follow-up questions grounded in the same facts. Emergency or self-harm wording is intercepted before any model call and gets fixed guidance (112, Tele-MANAS 14416).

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

- **Google Gemini API** (model from `GEMINI_MODEL`, default `gemini-3.5-flash-lite`), called from the server over REST with a JSON response schema:
  1. personalised daily schedule and headline,
  2. plain-language explanation of each action and its impact,
  3. grounded follow-up chat.

## Run it

Requires Node 22 or newer. There are **no runtime dependencies**, so nothing to install.

```bash
cp .env.example .env        # then add your GEMINI_API_KEY (free from Google AI Studio)
export $(grep -v '^#' .env | xargs)
npm start                   # http://localhost:8080
npm test                    # unit, API, security, accessibility and frontend tests
npm run coverage
```

Without a key the app runs in rule-based mode.

### Deploy (Google Cloud Run)

```bash
gcloud run deploy airwise --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars TRUST_PROXY=1 --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

## How it maps to the judging criteria

**Code quality.** Layers: `src/engine` (pure rules), `src/services`, `src/validators`, `src/middleware`, `src/routes`, `public`. Thresholds and factors live in one config file. JSDoc types, small functions, injected dependencies, conventional commits.

**Security.** Key stays server-side in an env var (`.env` is git-ignored). Strict allowlist validation of every field, body size cap, JSON content-type check. Prompt-injection defences: user text is cleaned, fenced in tags and declared untrusted; model output is validated before use. Strict CSP (no inline script or style), security headers, no CORS, per-client rate limits (stricter for AI routes), path-traversal protection, generic error messages, no `innerHTML` anywhere (enforced by a test).

**Efficiency.** Zero dependencies. TTL caches for geocoding (24 h), air data (15 min, coordinates rounded) and Gemini plans (30 min), with in-flight request sharing. Gzip for text responses. Small static bundle, no build step.

**Testing.** 126 tests with Node's built-in runner: engine bands and every persona branch, impact maths, validators, services with mocked network, API integration, security headers, rate limits, traversal, prompt-injection, tracker, static accessibility checks.

**Accessibility.** Semantic landmarks, skip link, labelled controls, visible focus, keyboard-only use, live regions for status and errors, focus moved to results, AQI shown as text plus a shape (not colour alone), chart with a full data table, AA-contrast light and dark themes, reduced-motion support, reflows at 200% zoom and 390 px width.

**Problem alignment.** Location-aware (live data and forecast), lifestyle-aware (household, commute, home, fuel, budget), covers routines, indoor air hacks and sustainable alternatives, and explains the direct impact of each choice.

## Assumptions and limitations

- Uses the **US AQI** scale from Open-Meteo, not India's NAQI, so numbers can differ from local apps. Forecasts are model-based.
- Impact figures are rough planning estimates, each with its assumption shown. CO2 factors are rounded values per passenger-km, not measurements.
- AirWise gives general guidance and is not medical advice.
- The in-memory cache and rate limiter are per instance. A multi-instance deployment would need a shared store.
- English only for now.

## Repository rules

Single branch (`main`), public, well under 10 MB.

## License

MIT

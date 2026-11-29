# Testing

Tests use Node's built-in runner, with no test framework to install. Run them with `npm test`, or `npm run coverage` for a
coverage report. `npm run check` runs lint, the format check, the type check and the tests together.

## What is tested

| Area                      | What it proves                                                                                            | File                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Rule engine               | AQI bands, risk uplift for each sensitive group, forecast windows, actions for each persona, impact maths | [test/engine.test.js](test/engine.test.js)               |
| Validators                | Allowlists, defaults, rejection of unknown values, text cleaning, prompt-injection cleaning               | [test/validators.test.js](test/validators.test.js)       |
| Services (mocked network) | Open-Meteo parsing, caching, Gemini request shape, retries, fallback model, output validation             | [test/services.test.js](test/services.test.js)           |
| API                       | Plan and chat routes with and without AI, fallbacks, error mapping                                        | [test/api.test.js](test/api.test.js)                     |
| Security                  | Headers, CSP, CORS, traversal, body limits, rate limits, source hygiene                                   | [test/security.test.js](test/security.test.js)           |
| Architecture              | Layering rules between modules                                                                            | [test/conventions.test.js](test/conventions.test.js)     |
| Front end                 | Tracker logic, formatting helpers, static accessibility and stylesheet checks                             | [test/frontend.test.js](test/frontend.test.js)           |
| Browser flow              | The real `main.js` in a simulated browser against the real server: search, plan, tick-off, chat           | [test/browser.test.js](test/browser.test.js)             |
| Accessibility             | axe-core (WCAG 2.1 A and AA rules) on the page markup                                                     | [test/accessibility.test.js](test/accessibility.test.js) |

## How tests stay reliable

- No test touches the network. Open-Meteo and Gemini are replaced by fakes passed in as dependencies
  ([test/helpers.js](test/helpers.js)).
- Time and sleeping are injected, so retry tests run instantly.
- Fixtures are shared in [test/fixtures.js](test/fixtures.js).

## Measured coverage

`npm run coverage` reports about 98% line coverage and 93% branch coverage across the repository. The figure includes the
test files themselves.

## Limitations

- The live Open-Meteo and Gemini services are not called by the automated tests. They were checked manually.
- The browser flow runs in jsdom, not in a real browser, so layout, colour contrast and real screen-reader behaviour are not
  covered by automation.

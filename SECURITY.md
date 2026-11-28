# Security

What AirWise protects, how, and where each protection is tested.

## Secrets

- The Gemini key is read from the `GEMINI_API_KEY` environment variable on the server only. It is never sent to the
  browser, logged, or committed. `.env` files are git-ignored.
- A test scans the source for hard-coded keys ([test/security.test.js](test/security.test.js), "source hygiene").

## Input handling

| Threat                         | Defence                                                                              | Where                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Malformed or hostile input     | Every field is checked against an allowlist; unknown fields are dropped              | [src/validators/profile.js](src/validators/profile.js)     |
| Oversized requests             | Body capped at 10,000 bytes, checked from the header and while streaming             | [src/http/readJson.js](src/http/readJson.js)               |
| Wrong content type             | Only `application/json` is accepted on POST routes                                   | [src/http/readJson.js](src/http/readJson.js)               |
| Client-supplied AQI            | Ignored. Air data is always fetched by the server                                    | [src/routes/api.js](src/routes/api.js)                     |
| Path traversal on static files | Paths are resolved and must stay inside `public/`; only listed file types are served | [src/http/static.js](src/http/static.js)                   |
| Abuse and cost                 | Per-client rate limits: 60 requests a minute for the API, 10 for AI routes           | [src/middleware/rateLimit.js](src/middleware/rateLimit.js) |
| Information leaks              | Unknown errors return a generic message; details go to the server log only           | [src/http/respond.js](src/http/respond.js)                 |

## Browser protections

Every response carries these headers ([src/middleware/security.js](src/middleware/security.js)): a strict
`Content-Security-Policy` (no inline script or style, no `unsafe-eval`, `frame-ancestors 'none'`), `X-Content-Type-Options`,
`Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`,
`Strict-Transport-Security` and `X-Frame-Options`. No CORS headers are sent, so only the same origin can call the API.

The page never uses `innerHTML`, `eval` or inline event handlers. All dynamic text goes through `textContent`
([public/js/dom.js](public/js/dom.js)). A test fails if any of these appear.

## Prompt injection and unsafe model output

- User text is cleaned, length-limited and placed inside `<user_question>` tags that the system prompt declares untrusted
  ([src/services/prompts.js](src/services/prompts.js)).
- Model output is untrusted too. It is parsed against a JSON schema, stripped of markup, length-limited, and matched to
  action ids the engine produced ([src/validators/aiOutput.js](src/validators/aiOutput.js)).
- Gemini is never given a way to change risk levels or numbers; those come from the rule engine.
- Emergency and self-harm wording is intercepted before any model call ([src/engine/safety.js](src/engine/safety.js)).

## Dependencies

There are no runtime dependencies. Development tools are `devDependencies` and are not installed in production with
`npm ci --omit=dev`. `npm audit` reported no known vulnerabilities when the tools were installed.

## Tests

[test/security.test.js](test/security.test.js) covers headers, CSP, absence of CORS, path traversal, content type, body size,
wrong methods, error leakage, rate limits and source hygiene. The prompt-injection suite is in
[test/validators.test.js](test/validators.test.js) and [test/services.test.js](test/services.test.js).

## Limitations

- The rate limiter and cache are in memory, per instance.
- Client IPs are only trusted behind a proxy when `TRUST_PROXY=1` is set.
- Prompt-injection defences reduce risk but cannot guarantee a model never follows hostile text, which is why the model
  has no control over facts or numbers.

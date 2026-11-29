# Decisions

Short records of the choices that shaped AirWise, and why.

## The AI never supplies numbers

Risk levels, ranked actions and impact estimates come from a rule engine, because they must be repeatable, testable
and explainable. Gemini only writes the schedule, the "why" text and chat answers, and its output is checked against the
engine's own action ids. Cost: the text can be less lively than a free-form model answer. Benefit: no invented figures.

## Zero runtime dependencies

The server uses Node's built-in `http`, `fetch`, `zlib`, `crypto` and test runner. This keeps the install instant,
the attack surface small and the code easy to read. Development tools (ESLint, Prettier, jsdom, axe-core) are
`devDependencies` only.

## Gemini over REST, with retries and a fallback

The REST endpoint avoids an SDK dependency. During demand spikes Gemini can answer 503, so temporary errors are retried
and an optional `GEMINI_FALLBACK_MODEL` is tried next; permanent errors (bad key, unknown model) fail immediately so
they are easy to diagnose. The default model is `gemini-3.5-flash-lite`, chosen for speed and availability on short
structured answers.

## US AQI scale

Open-Meteo provides the US AQI worldwide with no key. India's NAQI uses different breakpoints, so numbers can differ
from local apps. This is stated in the README and in the app's disclaimer.

## In-memory cache and rate limiter

Both are per instance. That is enough for a single small deployment and avoids an external store. A multi-instance
deployment would need a shared store.

## Plain JavaScript and JSDoc, no front-end framework

The page is small, so a framework would cost more than it saves. Rendering goes through a tiny `el()` helper that only
uses `textContent` and `setAttribute`, so untrusted text can never become markup. A test forbids `innerHTML`.

## Size limits enforced by lint

`eslint.config.js` caps file length, function length, complexity, nesting depth and parameter count. When code grew
past those limits it was split into smaller modules instead of raising the limits.

## JSDoc types checked by the TypeScript compiler

The code stays plain JavaScript, with no build step, but `npm run typecheck` runs `tsc` with `checkJs` over every source
file. Loose `object` types were replaced with named shapes in `src/types.js` and `public/js/types.js`. The check runs in
non-strict mode, because strict mode would force many casts on DOM lookups for little gain at this size. It is part of
`npm run check` and CI.

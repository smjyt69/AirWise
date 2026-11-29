# Efficiency

AirWise keeps work, network calls and bytes low. All numbers below come from the code or were measured.

## Server

| Technique                 | Detail                                                                                               | Where                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Zero runtime dependencies | Nothing to install or load at start-up in production                                                 | [package.json](package.json)                                                                       |
| TTL caches                | Geocoding for 24 hours, air data for 15 minutes, Gemini plans for 30 minutes (capped at 500 entries) | [src/config/constants.js](src/config/constants.js), [src/services/cache.js](src/services/cache.js) |
| Shared in-flight requests | Two identical requests at once make one upstream call                                                | [src/services/cache.js](src/services/cache.js)                                                     |
| Coordinate rounding       | Locations are rounded to 2 decimals (about 1 km) so nearby users share cache entries                 | [src/services/air.js](src/services/air.js)                                                         |
| AI cache buckets          | A plan's text is reused while the AQI stays in the same 10-point bucket                              | [src/routes/api.js](src/routes/api.js)                                                             |
| Upstream timeouts         | 8 seconds for Open-Meteo and 15 seconds for each Gemini attempt, so requests cannot hang             | [src/config/constants.js](src/config/constants.js)                                                 |
| Compression               | Text responses of 1 KB or more are gzipped when the client accepts it                                | [src/http/respond.js](src/http/respond.js)                                                         |
| Static file cache         | Files are kept in memory and reloaded only when their modified time changes                          | [src/http/static.js](src/http/static.js)                                                           |
| Targeted retries          | Only temporary Gemini errors are retried; permanent errors fail at once                              | [src/services/gemini.js](src/services/gemini.js)                                                   |

## Browser

- No build step and no framework. The whole front end is about 49 KB uncompressed, and the JavaScript is about 30 KB
  (about 10 KB gzipped).
- The chart is a hand-built SVG with no charting library.
- Static assets are cached for an hour; the HTML is revalidated so updates appear at once.
- Modules are native ES modules, loaded in parallel by the browser.

## Limitations

- The caches live in process memory and are lost on restart.
- Rate limiting is per instance.

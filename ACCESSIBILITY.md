# Accessibility

The target is WCAG 2.1 level AA. This file lists what is built in and how it is checked.

## What is built in

| Need                   | What AirWise does                                                                                                                                 | Where                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Page structure         | `lang="en"`, landmarks (`header`, `main`, `footer`), one `h1`, ordered headings                                                                   | [public/index.html](public/index.html)                             |
| Keyboard use           | Everything is a native control. A skip link jumps to the main content                                                                             | [public/index.html](public/index.html)                             |
| Visible focus          | A `:focus-visible` outline is defined for all controls                                                                                            | [public/css/styles.css](public/css/styles.css)                     |
| Labels                 | Every form control has a `label`; groups use `fieldset` and `legend`                                                                              | [public/index.html](public/index.html)                             |
| Status messages        | A polite live region announces searching, results and errors; the chat log is `role="log"`                                                        | [public/index.html](public/index.html)                             |
| Focus management       | After the plan loads, focus moves to the results section                                                                                          | [public/js/main.js](public/js/main.js)                             |
| Not colour alone       | Each AQI band has a text label and a distinct symbol shape                                                                                        | [public/js/render.js](public/js/render.js)                         |
| Chart alternative      | The line chart has a text summary and a full data table                                                                                           | [public/js/chart.js](public/js/chart.js)                           |
| Touch targets          | Buttons and inputs have a minimum height of 2.75rem                                                                                               | [public/css/styles.css](public/css/styles.css)                     |
| User preferences       | Light and dark themes follow the system; animation is reduced when requested                                                                      | [public/css/styles.css](public/css/styles.css)                     |
| Zoom and small screens | No `user-scalable=no` or `maximum-scale`; the layout is one fluid column that was checked at 390 px wide in a headless browser during development | [test/frontend.test.js](test/frontend.test.js) (viewport tag only) |

## How it is checked

- [test/accessibility.test.js](test/accessibility.test.js) runs axe-core with the WCAG 2.1 A and AA rule sets on the page markup.
- [test/frontend.test.js](test/frontend.test.js) checks labels, the skip link, live regions, the viewport tag and the stylesheet's
  focus, reduced-motion and dark-mode rules.
- [test/security.test.js](test/security.test.js) checks that no inline styles or scripts are used, which keeps the page compatible
  with the strict Content-Security-Policy.

## Limitations

- The 390 px layout check was done by hand during development; no automated test covers it.
- axe-core runs in jsdom, which cannot compute colour contrast, so that rule is not covered by automated tests.
- The page has not been tested with real screen readers such as NVDA, JAWS or VoiceOver.
- The interface is English only.

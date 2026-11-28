# Problem alignment

**Challenge:** a GenAI assistant that suggests low-emission daily routines, indoor air quality hacks and sustainable
alternatives, tailored to the user's location and lifestyle, while explaining the direct impact of their choices, with a
responsive UI that makes low-pollution habits easy.

**Vertical:** urban families with children and older adults in Indian metros.

| Requirement in the brief    | How AirWise meets it                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Tailored to location        | Live AQI, pollutants and a 24-hour forecast for the chosen city or device location (Open-Meteo)                                       |
| Tailored to lifestyle       | Household members, commute mode and distance, home type, purifier ownership, cooking fuel and budget                                  |
| Low-emission daily routines | Best and worst hours for outdoor activity, commute swaps with CO2 estimates, cooking changes                                          |
| Indoor air quality hacks    | Window timing, purifier use, a box-fan filter (Corsi-Rosenthal box), sealing gaps, avoiding indoor smoke, a myth check on houseplants |
| Sustainable alternatives    | Metro, bus or carpool over car; LPG, piped gas or induction over biomass; walking and cycling on quieter lanes                        |
| Explain the direct impact   | Every action shows an estimated PM2.5 reduction or CO2 saving and the assumption behind it                                            |
| Make habits easy            | A ranked list of at most nine actions, a daily schedule, and a weekly tracker of what the family has done                             |
| GenAI assistant             | Gemini writes the schedule and explanations, and answers follow-up questions grounded in the user's own data                          |
| Responsive UI               | A single fluid column that was checked at phone width (390 px) during development, with light and dark themes                         |

## Logical decisions from context

- The risk level rises one step for any sensitive household member, and one more for respiratory conditions when AQI is
  above 100 ([src/engine/risk.js](src/engine/risk.js)).
- Advice differs by persona: child-size masks, indoor play for children, avoiding long walks for older adults, an inhaler
  reminder, extra caution in pregnancy ([src/engine/action-builders/family.js](src/engine/action-builders/family.js)).
- Purifier advice depends on budget and ownership: use the one you have, buy a HEPA unit, build a box-fan filter, or seal
  gaps ([src/engine/action-builders/protection.js](src/engine/action-builders/protection.js)).
- Windows are opened only when the forecast shows a clean window, and kept shut when it does not.

## Assumptions

Impact figures are planning estimates, each shown with its assumption. The app uses the US AQI scale. It gives general
guidance, not medical advice. See the README for more.

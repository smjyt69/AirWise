import { searchCities } from './api.js';
import { clear, el } from './dom.js';

/**
 * Step 1 of the page: find the user's city (search or device location) and
 * report the chosen place through `onLocation`. Everything it needs from the
 * page is passed in, so it holds no global state.
 */

const GEOLOCATION_OPTIONS = { timeout: 10_000, maximumAge: 600_000 };
const MIN_QUERY_CHARS = 2;

const placeName = (r, parts) =>
  parts
    .map((key) => r[key])
    .filter(Boolean)
    .join(', ');

/** List the matches as radio buttons and select the first one. */
function showChoices({ choices, onLocation }, results) {
  clear(choices);
  choices.append(el('legend', { text: 'Choose your city' }));
  results.forEach((r, i) => {
    const label = placeName(r, ['name', 'region', 'country']);
    const onChange = () => onLocation({ name: label, lat: r.lat, lon: r.lon });
    choices.append(
      el(
        'label',
        { class: 'check' },
        el('input', { type: 'radio', name: 'city-choice', checked: i === 0, onChange }),
        label,
      ),
    );
  });
  choices.hidden = false;
  const first = results[0];
  onLocation({ name: placeName(first, ['name', 'region']), lat: first.lat, lon: first.lon });
}

async function search(page, query) {
  const { choices, status, announce } = page;
  announce(`Searching for ${query}...`);
  try {
    const { results } = await searchCities(query);
    if (!results.length) {
      choices.hidden = true;
      status.textContent = `No city found for "${query}". Try a nearby larger city.`;
      announce('');
      return;
    }
    showChoices(page, results);
    announce(`${results.length} match${results.length === 1 ? '' : 'es'} found. ${status.textContent}`);
  } catch (error) {
    status.textContent = error.message;
    announce('');
  }
}

function useDeviceLocation({ choices, status, announce, onLocation }) {
  if (!navigator.geolocation) {
    status.textContent = 'Your browser cannot share location. Search for your city instead.';
    return;
  }
  announce('Asking your device for your location...');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      choices.hidden = true;
      onLocation({ name: 'Your location', lat: coords.latitude, lon: coords.longitude });
      announce(status.textContent);
    },
    () => {
      status.textContent = 'Location was not shared. Search for your city instead.';
      announce('');
    },
    GEOLOCATION_OPTIONS,
  );
}

/**
 * @param {{
 *   form: HTMLFormElement, input: HTMLInputElement, choices: HTMLFieldSetElement,
 *   status: HTMLElement, geoButton: HTMLButtonElement,
 *   announce: (message: string) => void,
 *   onLocation: (place: {name:string, lat:number, lon:number}) => void,
 * }} page
 */
export function initCityPicker(page) {
  const { form, input, status, geoButton } = page;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query.length >= MIN_QUERY_CHARS) return search(page, query);
    status.textContent = 'Type at least 2 letters of your city.';
    input.focus();
  });
  geoButton.addEventListener('click', () => useDeviceLocation(page));
}

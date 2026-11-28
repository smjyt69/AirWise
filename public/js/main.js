import { postJson, searchCities } from './api.js';
import { clear, el } from './dom.js';
import { appendMessage, renderActions, renderAir, renderChart, renderPlan, renderTracker } from './render.js';
import { dateKey, doneOn, loadState, saveState, setDone, summarise } from './tracker.js';

const PROFILE_KEY = 'airwise.profile.v1';
const $ = (id) => document.getElementById(id);

const ui = {
  status: $('status'), cityForm: $('city-form'), city: $('city'), choices: $('city-choices'), locationStatus: $('location-status'),
  profileForm: $('profile-form'), formError: $('form-error'), submit: $('submit-btn'),
  results: $('results'), resultsHeading: $('results-h'), airCard: $('air-card'), chart: $('chart-box'), plan: $('plan-box'),
  actions: $('actions-list'), tracker: $('tracker-box'), disclaimer: $('disclaimer'),
  chatForm: $('chat-form'), chatInput: $('chat-q'), chatBtn: $('chat-btn'), chatLog: $('chat-log'),
};

let location = null;
let lastRequest = null;
let trackerState = loadState(window.localStorage);

/** Light, per-device convenience: remember the last city and answers. */
function remember(value) {
  try { window.localStorage.setItem(PROFILE_KEY, JSON.stringify(value)); } catch { /* storage unavailable */ }
}
function recall() {
  try { return JSON.parse(window.localStorage.getItem(PROFILE_KEY)); } catch { return null; }
}

const announce = (message) => { ui.status.textContent = message; };

function setLocation(next) {
  location = next;
  ui.locationStatus.textContent = `Using ${next.name}.`;
}

/* ---------- Step 1: choose a city ---------- */

function showChoices(results) {
  clear(ui.choices);
  ui.choices.append(el('legend', { text: 'Choose your city' }));
  results.forEach((r, i) => {
    const label = [r.name, r.region, r.country].filter(Boolean).join(', ');
    ui.choices.append(el('label', { class: 'check' },
      el('input', { type: 'radio', name: 'city-choice', checked: i === 0, onChange: () => setLocation({ name: label, lat: r.lat, lon: r.lon }) }),
      label));
  });
  ui.choices.hidden = false;
  setLocation({ name: [results[0].name, results[0].region].filter(Boolean).join(', '), lat: results[0].lat, lon: results[0].lon });
}

ui.cityForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = ui.city.value.trim();
  if (query.length < 2) { ui.locationStatus.textContent = 'Type at least 2 letters of your city.'; ui.city.focus(); return; }
  announce(`Searching for ${query}...`);
  try {
    const { results } = await searchCities(query);
    if (!results.length) {
      ui.choices.hidden = true;
      ui.locationStatus.textContent = `No city found for "${query}". Try a nearby larger city.`;
      announce('');
      return;
    }
    showChoices(results);
    announce(`${results.length} match${results.length === 1 ? '' : 'es'} found. ${ui.locationStatus.textContent}`);
  } catch (error) {
    ui.locationStatus.textContent = error.message;
    announce('');
  }
});

$('geo-btn').addEventListener('click', () => {
  if (!navigator.geolocation) { ui.locationStatus.textContent = 'Your browser cannot share location. Search for your city instead.'; return; }
  announce('Asking your device for your location...');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      ui.choices.hidden = true;
      setLocation({ name: 'Your location', lat: coords.latitude, lon: coords.longitude });
      announce(ui.locationStatus.textContent);
    },
    () => { ui.locationStatus.textContent = 'Location was not shared. Search for your city instead.'; announce(''); },
    { timeout: 10_000, maximumAge: 600_000 },
  );
});

/* ---------- Step 2: household profile ---------- */

function readProfile() {
  const form = ui.profileForm.elements;
  return {
    household: Object.fromEntries(['children', 'elderly', 'respiratory', 'pregnant'].map((k) => [k, form[k].checked])),
    commute: form.commute.value,
    commuteKm: Number(form.commuteKm.value),
    homeType: form.homeType.value,
    hasPurifier: form.hasPurifier.checked,
    cookingFuel: form.cookingFuel.value,
    budget: form.budget.value,
  };
}

function restoreProfile(saved) {
  const form = ui.profileForm.elements;
  const p = saved.profile;
  for (const key of ['children', 'elderly', 'respiratory', 'pregnant']) form[key].checked = Boolean(p.household?.[key]);
  for (const key of ['commute', 'homeType', 'cookingFuel', 'budget']) if (p[key]) form[key].value = p[key];
  form.commuteKm.value = Number.isFinite(p.commuteKm) ? p.commuteKm : 10;
  form.hasPurifier.checked = Boolean(p.hasPurifier);
  if (saved.location && Number.isFinite(saved.location.lat) && Number.isFinite(saved.location.lon)) {
    setLocation({ name: String(saved.location.name).slice(0, 80), lat: saved.location.lat, lon: saved.location.lon });
    ui.locationStatus.textContent = `Using ${location.name} (saved on this device). Search again to change it.`;
  }
}

function refreshTracker() {
  renderTracker(ui.tracker, summarise(trackerState));
}

function onToggle(action, done) {
  trackerState = setDone(trackerState, dateKey(), action.id, action.impact, done);
  saveState(window.localStorage, trackerState);
  refreshTracker();
  announce(done ? `Marked done: ${action.title}` : `Unmarked: ${action.title}`);
}

function showResults(data) {
  renderAir(ui.airCard, data);
  renderChart(ui.chart, data.hourly);
  renderPlan(ui.plan, data);
  renderActions(ui.actions, data.actions, doneOn(trackerState, dateKey()), onToggle);
  refreshTracker();
  ui.disclaimer.textContent = data.disclaimer;
  ui.results.hidden = false;
  ui.resultsHeading.scrollIntoView({ block: 'start' });
  ui.results.focus();
  announce(`Plan ready. Air quality index ${data.air.aqi}, ${data.risk.band.label}. Household risk ${data.risk.risk}.`);
}

ui.profileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  ui.formError.textContent = '';
  if (!location) {
    ui.formError.textContent = 'Choose your city first (step 1).';
    ui.city.focus();
    return;
  }
  const profile = readProfile();
  if (!Number.isFinite(profile.commuteKm) || profile.commuteKm < 0 || profile.commuteKm > 100) {
    ui.formError.textContent = 'Distance must be between 0 and 100 km.';
    ui.profileForm.elements.commuteKm.focus();
    return;
  }
  ui.submit.disabled = true;
  ui.profileForm.setAttribute('aria-busy', 'true');
  announce("Checking today's air and building your plan...");
  try {
    lastRequest = { profile, location };
    const data = await postJson('/api/plan', lastRequest);
    remember(lastRequest);
    showResults(data);
  } catch (error) {
    lastRequest = null;
    ui.formError.textContent = error.message;
    announce('');
  } finally {
    ui.submit.disabled = false;
    ui.profileForm.removeAttribute('aria-busy');
  }
});

/* ---------- Chat ---------- */

ui.chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = ui.chatInput.value.trim();
  if (question.length < 3 || !lastRequest) return;
  appendMessage(ui.chatLog, 'user', question);
  ui.chatInput.value = '';
  ui.chatBtn.disabled = true;
  ui.chatForm.setAttribute('aria-busy', 'true');
  try {
    const { answer } = await postJson('/api/chat', { ...lastRequest, question });
    appendMessage(ui.chatLog, 'ai', answer);
  } catch (error) {
    appendMessage(ui.chatLog, 'error', error.message);
  } finally {
    ui.chatBtn.disabled = false;
    ui.chatForm.removeAttribute('aria-busy');
    ui.chatInput.focus();
  }
});

/* ---------- Start ---------- */

const saved = recall();
if (saved?.profile) restoreProfile(saved);

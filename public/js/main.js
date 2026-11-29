import { postJson } from './api.js';
import { renderChart } from './chart.js';
import { initCityPicker } from './cityPicker.js';
import { applyProfile, readProfile, validSavedLocation } from './profileForm.js';
import { appendMessage, renderActions, renderAir, renderPlan, renderTracker } from './render.js';
import { dateKey, doneOn, loadState, saveState, setDone, summarise } from './tracker.js';

const PROFILE_KEY = 'airwise.profile.v1';
/** Look up an element by id; the caller's annotation decides its type (HTMLInputElement and so on). */
/** @type {<T extends HTMLElement = HTMLElement>(id: string) => T} */
const $ = (id) => /** @type {any} */ (document.getElementById(id));

/**
 * @type {{
 *   status: HTMLElement, cityForm: HTMLFormElement, city: HTMLInputElement, choices: HTMLFieldSetElement,
 *   locationStatus: HTMLElement, profileForm: HTMLFormElement, formError: HTMLElement, submit: HTMLButtonElement,
 *   results: HTMLElement, resultsHeading: HTMLElement, airCard: HTMLElement, chart: HTMLElement, plan: HTMLElement,
 *   actions: HTMLElement, tracker: HTMLElement, disclaimer: HTMLElement, chatForm: HTMLFormElement,
 *   chatInput: HTMLInputElement, chatBtn: HTMLButtonElement, chatLog: HTMLElement,
 * }}
 */
const ui = {
  status: $('status'),
  cityForm: $('city-form'),
  city: $('city'),
  choices: $('city-choices'),
  locationStatus: $('location-status'),
  profileForm: $('profile-form'),
  formError: $('form-error'),
  submit: $('submit-btn'),
  results: $('results'),
  resultsHeading: $('results-h'),
  airCard: $('air-card'),
  chart: $('chart-box'),
  plan: $('plan-box'),
  actions: $('actions-list'),
  tracker: $('tracker-box'),
  disclaimer: $('disclaimer'),
  chatForm: $('chat-form'),
  chatInput: $('chat-q'),
  chatBtn: $('chat-btn'),
  chatLog: $('chat-log'),
};

/** @type {import('./types.js').Place|null} */
let location = null;
/** @type {{profile:object, location:import('./types.js').Place}|null} */
let lastRequest = null;
let trackerState = loadState(window.localStorage);

/** Light, per-device convenience: remember the last city and answers. */
function remember(value) {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}
function recall() {
  try {
    return JSON.parse(window.localStorage.getItem(PROFILE_KEY));
  } catch {
    return null;
  }
}

const announce = (message) => {
  ui.status.textContent = message;
};

function setLocation(next) {
  location = next;
  ui.locationStatus.textContent = `Using ${next.name}.`;
}

initCityPicker({
  form: ui.cityForm,
  input: ui.city,
  choices: ui.choices,
  status: ui.locationStatus,
  geoButton: $('geo-btn'),
  announce,
  onLocation: setLocation,
});

/* ---------- Step 2: household profile ---------- */

function restoreProfile(saved) {
  applyProfile(ui.profileForm.elements, saved.profile);
  const savedPlace = validSavedLocation(saved.location);
  if (!savedPlace) return;
  setLocation(savedPlace);
  ui.locationStatus.textContent = `Using ${location.name} (saved on this device). Search again to change it.`;
}

function refreshTracker() {
  renderTracker(ui.tracker, summarise(trackerState));
}

function onToggle(action, done) {
  trackerState = setDone(trackerState, dateKey(), action, done);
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
  const profile = readProfile(ui.profileForm.elements);
  if (!Number.isFinite(profile.commuteKm) || profile.commuteKm < 0 || profile.commuteKm > 100) {
    ui.formError.textContent = 'Distance must be between 0 and 100 km.';
    /** @type {import('./types.js').FormFields} */ (ui.profileForm.elements).commuteKm.focus();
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

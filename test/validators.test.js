import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { combineReductions, sumCo2 } from '../public/js/impact.js';
import {
  cleanText,
  validateCityQuery,
  validateLocation,
  validateProfile,
  validateQuestion,
} from '../src/validators/profile.js';
import { baseProfile } from './fixtures.js';

describe('validateProfile', () => {
  it('accepts a valid profile and keeps only known keys', () => {
    const r = validateProfile({ ...baseProfile, extra: 'ignored', household: { children: true } });
    assert.equal(r.ok, true);
    assert.equal(r.value.household.children, true);
    assert.equal(r.value.household.elderly, false);
    assert.equal('extra' in r.value, false);
  });
  it('defaults the commute distance', () => {
    const rest = { ...baseProfile };
    delete rest.commuteKm;
    assert.equal(validateProfile(rest).value.commuteKm, 10);
  });
  it('rejects values outside the allowlists', () => {
    for (const patch of [
      { commute: 'teleport' },
      { homeType: 'castle' },
      { cookingFuel: 'coal' },
      { budget: 'infinite' },
    ]) {
      const r = validateProfile({ ...baseProfile, ...patch });
      assert.equal(r.ok, false, JSON.stringify(patch));
    }
  });
  it('rejects bad types and ranges', () => {
    assert.equal(validateProfile({ ...baseProfile, commuteKm: -1 }).ok, false);
    assert.equal(validateProfile({ ...baseProfile, commuteKm: 500 }).ok, false);
    assert.equal(validateProfile({ ...baseProfile, commuteKm: '10' }).ok, false);
    assert.equal(validateProfile({ ...baseProfile, hasPurifier: 'yes' }).ok, false);
    assert.equal(validateProfile({ ...baseProfile, household: { children: 'yes' } }).ok, false);
  });
  it('rejects non-objects', () => {
    for (const bad of [null, undefined, 'x', 5, []]) assert.equal(validateProfile(bad).ok, false);
  });
});

describe('validateLocation', () => {
  it('accepts coordinates and cleans the name', () => {
    const r = validateLocation({ name: '  <b>Delhi</b>  ', lat: 28.6, lon: 77.2 });
    assert.equal(r.ok, true);
    assert.match(r.value.name, /Delhi/);
    assert.doesNotMatch(r.value.name, /[<>]/);
  });
  it('falls back to a default name', () => {
    assert.equal(validateLocation({ lat: 1, lon: 1 }).value.name, 'Your location');
  });
  it('rejects out-of-range or non-numeric coordinates', () => {
    assert.equal(validateLocation({ lat: 91, lon: 0 }).ok, false);
    assert.equal(validateLocation({ lat: 0, lon: 181 }).ok, false);
    assert.equal(validateLocation({ lat: '28', lon: '77' }).ok, false);
    assert.equal(validateLocation(null).ok, false);
  });
});

describe('validateQuestion / validateCityQuery / cleanText', () => {
  it('strips angle brackets and control characters', () => {
    assert.equal(cleanText('hi <script>\u0000x', 50), 'hi script x');
  });
  it('limits question length', () => {
    const r = validateQuestion('a'.repeat(280));
    assert.equal(r.ok, true);
    assert.equal(validateQuestion('a'.repeat(2000)).ok, false);
  });
  it('rejects tiny or non-text questions', () => {
    assert.equal(validateQuestion('hi').ok, false);
    assert.equal(validateQuestion(123).ok, false);
  });
  it('validates city search', () => {
    assert.equal(validateCityQuery('Bengaluru').ok, true);
    assert.equal(validateCityQuery('a').ok, false);
    assert.equal(validateCityQuery(undefined).ok, false);
  });
});

describe('impact maths', () => {
  it('combines reductions multiplicatively', () => {
    assert.equal(combineReductions([50, 50]), 75);
    assert.equal(combineReductions([80]), 80);
  });
  it('ignores empty and invalid entries', () => {
    assert.equal(combineReductions([null, undefined, NaN, 0]), 0);
    assert.equal(combineReductions([]), 0);
  });
  it('caps the combined estimate', () => {
    assert.equal(combineReductions([80, 80, 80, 80]), 90);
  });
  it('sums CO2 and ignores missing values', () => {
    assert.equal(sumCo2([2.8, null, 0.8, undefined]), 3.6);
    assert.equal(sumCo2([]), 0);
  });
});

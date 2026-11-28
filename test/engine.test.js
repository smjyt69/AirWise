import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AQI_BANDS, MAX_ACTIONS } from '../src/config/constants.js';
import { buildActions } from '../src/engine/actions.js';
import { buildPlan } from '../src/engine/plan.js';
import { assessRisk, getBand, pm25Multiple } from '../src/engine/risk.js';
import { classifySafety } from '../src/engine/safety.js';
import { findWindows, formatHour, periodOfHour } from '../src/engine/windows.js';
import { makeAir, makeHourly, makeProfile } from './fixtures.js';

describe('getBand', () => {
  const cases = [
    [0, 'good'],
    [50, 'good'],
    [51, 'moderate'],
    [100, 'moderate'],
    [101, 'usg'],
    [150, 'usg'],
    [151, 'unhealthy'],
    [200, 'unhealthy'],
    [201, 'very-unhealthy'],
    [300, 'very-unhealthy'],
    [301, 'hazardous'],
    [999, 'hazardous'],
  ];
  for (const [aqi, id] of cases) {
    it(`maps AQI ${aqi} to ${id}`, () => assert.equal(getBand(aqi).id, id));
  }
  it('covers every band level once', () => {
    assert.deepEqual(
      AQI_BANDS.map((b) => b.level),
      [0, 1, 2, 3, 4, 5],
    );
  });
  it('rejects invalid values', () => {
    for (const bad of [-1, NaN, Infinity, undefined, null]) {
      assert.throws(() => getBand(bad), RangeError);
    }
  });
});

describe('assessRisk', () => {
  it('keeps risk equal to band for a healthy adult household', () => {
    const r = assessRisk(180, makeProfile());
    assert.equal(r.effectiveLevel, 3);
    assert.equal(r.risk, 'high');
  });
  it('raises risk one step for children or elderly', () => {
    assert.equal(assessRisk(180, makeProfile({ household: { children: true } })).effectiveLevel, 4);
    assert.equal(assessRisk(180, makeProfile({ household: { elderly: true } })).effectiveLevel, 4);
  });
  it('raises respiratory households an extra step once AQI is above 100', () => {
    assert.equal(assessRisk(80, makeProfile({ household: { respiratory: true } })).effectiveLevel, 2);
    assert.equal(assessRisk(120, makeProfile({ household: { respiratory: true } })).effectiveLevel, 4);
  });
  it('never exceeds the top level', () => {
    const r = assessRisk(450, makeProfile({ household: { respiratory: true, children: true } }));
    assert.equal(r.effectiveLevel, 5);
    assert.equal(r.risk, 'severe');
  });
  it('lists the sensitive groups in the explanation', () => {
    const r = assessRisk(120, makeProfile({ household: { children: true, pregnant: true } }));
    assert.deepEqual(r.vulnerabilities, ['children', 'pregnant']);
    assert.match(r.explanation, /children, pregnant/);
  });
});

describe('pm25Multiple', () => {
  it('compares to the WHO 24-hour guideline', () => assert.equal(pm25Multiple(90), 6));
  it('returns null for missing data', () => assert.equal(pm25Multiple(null), null));
});

describe('findWindows', () => {
  it('finds the cleanest daytime window and the dirtiest window', () => {
    const { best, worst, dayAvg } = findWindows(makeHourly(150));
    assert.equal(best.startHour, 12);
    assert.equal(best.avgAqi, 100);
    assert.equal(best.label, '12 pm to 2 pm');
    assert.ok(worst.avgAqi >= 210);
    assert.ok(dayAvg > best.avgAqi);
  });
  it('returns nulls when there is too little data', () => {
    assert.deepEqual(findWindows([]), { best: null, worst: null, dayAvg: null });
    assert.deepEqual(findWindows([{ time: '2026-11-28T09:00', aqi: 100 }]), { best: null, worst: null, dayAvg: null });
  });
  it('ignores hours with missing AQI', () => {
    const hourly = makeHourly(150).map((h, i) => (i === 5 ? { ...h, aqi: null } : h));
    assert.ok(findWindows(hourly).best);
  });
  it('labels tomorrow when today has no daytime left', () => {
    const lateEvening = Array.from({ length: 24 }, (_, i) => {
      const h = (22 + i) % 24;
      return { time: `${22 + i >= 24 ? '2026-11-29' : '2026-11-28'}T${String(h).padStart(2, '0')}:00`, aqi: 150 };
    });
    assert.match(findWindows(lateEvening).best.label, /^tomorrow/);
  });
  it('formats hours and periods', () => {
    assert.equal(formatHour(0), '12 am');
    assert.equal(formatHour(13), '1 pm');
    assert.equal(formatHour(12), '12 pm');
    assert.equal(periodOfHour(8), 'morning');
    assert.equal(periodOfHour(14), 'afternoon');
    assert.equal(periodOfHour(19), 'evening');
    assert.equal(periodOfHour(23), 'night');
  });
});

describe('buildActions by persona', () => {
  const ids = (profile, aqi = 180) => buildPlan({ profile, air: makeAir(aqi) }).actions.map((a) => a.id);

  it('gives a healthy adult on clean air almost nothing urgent', () => {
    const list = ids(makeProfile(), 40);
    assert.ok(!list.includes('mask'));
    assert.ok(!list.includes('ventilation'));
  });
  it('adds mask, ventilation and purifier advice on bad air', () => {
    const list = ids(makeProfile());
    for (const id of ['mask', 'ventilation', 'diy-purifier']) assert.ok(list.includes(id), id);
  });
  it('adds family actions only for the matching household members', () => {
    const family = ids(
      makeProfile({ household: { children: true, elderly: true, respiratory: true, pregnant: true } }),
    );
    for (const id of ['kids-play', 'elderly-care', 'respiratory-plan', 'pregnancy-care'])
      assert.ok(family.includes(id), id);
    const adult = ids(makeProfile());
    for (const id of ['kids-play', 'elderly-care', 'respiratory-plan', 'pregnancy-care'])
      assert.ok(!adult.includes(id), id);
  });
  it('picks a purifier action by budget and ownership', () => {
    assert.ok(ids(makeProfile({ hasPurifier: true })).includes('use-purifier'));
    assert.ok(ids(makeProfile({ budget: 'high' })).includes('buy-purifier'));
    assert.ok(ids(makeProfile({ budget: 'medium' })).includes('diy-purifier'));
    assert.ok(ids(makeProfile({ budget: 'low' })).includes('low-cost-seal'));
  });
  it('treats biomass cooking as a top indoor-air priority', () => {
    assert.ok(ids(makeProfile({ cookingFuel: 'biomass' }), 120).includes('clean-fuel'));
    assert.ok(!ids(makeProfile({ cookingFuel: 'induction' })).includes('clean-fuel'));
    assert.ok(ids(makeProfile({ cookingFuel: 'lpg' })).includes('cooking-vent'));
  });
  it('always returns a commute action and respects the cap', () => {
    for (const commute of ['walk', 'cycle', 'two-wheeler', 'car', 'bus', 'metro', 'wfh']) {
      const list = ids(makeProfile({ commute }));
      assert.ok(list.includes('commute-swap'), commute);
    }
    const everything = buildPlan({
      profile: makeProfile({
        household: { children: true, elderly: true, respiratory: true, pregnant: true },
        cookingFuel: 'biomass',
        commute: 'car',
      }),
      air: makeAir(250),
    });
    assert.ok(everything.actions.length <= MAX_ACTIONS);
  });
  it('ranks actions by descending priority', () => {
    const { actions } = buildPlan({ profile: makeProfile({ household: { children: true } }), air: makeAir(220) });
    for (let i = 1; i < actions.length; i += 1) assert.ok(actions[i - 1].priority >= actions[i].priority);
  });
  it('gives every action the fields the UI needs', () => {
    const { actions } = buildPlan({ profile: makeProfile({ household: { children: true } }), air: makeAir(180) });
    for (const a of actions) {
      for (const key of ['id', 'category', 'title', 'detail', 'why', 'priority', 'periods', 'impact'])
        assert.ok(a[key] !== undefined, `${a.id}.${key}`);
      assert.ok(a.impact.assumption.length > 0);
    }
  });
});

describe('impact estimates', () => {
  it('computes CO2 saved from commute distance and mode', () => {
    const car = buildPlan({ profile: makeProfile({ commute: 'car', commuteKm: 10 }), air: makeAir(180) }).actions.find(
      (a) => a.id === 'commute-swap',
    );
    assert.equal(car.impact.co2SavedKgPerDay, 2.8); // (0.17 - 0.03) * 20 km
    const bike = buildPlan({
      profile: makeProfile({ commute: 'two-wheeler', commuteKm: 10 }),
      air: makeAir(180),
    }).actions.find((a) => a.id === 'commute-swap');
    assert.equal(bike.impact.co2SavedKgPerDay, 0.8); // (0.07 - 0.03) * 20 km
  });
  it('scales CO2 with distance and gives zero for zero km', () => {
    const zero = buildPlan({ profile: makeProfile({ commute: 'car', commuteKm: 0 }), air: makeAir(180) }).actions.find(
      (a) => a.id === 'commute-swap',
    );
    assert.equal(zero.impact.co2SavedKgPerDay, 0);
  });
  it('bases the timing benefit on the forecast, not on a fixed number', () => {
    const { actions } = buildPlan({ profile: makeProfile(), air: makeAir(150) });
    const shift = actions.find((a) => a.id === 'shift-outdoor');
    assert.ok(shift.impact.pm25ReductionPct > 0 && shift.impact.pm25ReductionPct < 100);
  });
  it('skips timing advice when the day is uniformly clean', () => {
    const flat = { ...makeAir(120), hourly: makeHourly(120).map((h) => ({ ...h, aqi: 120 })) };
    assert.ok(!buildPlan({ profile: makeProfile(), air: flat }).actions.some((a) => a.id === 'shift-outdoor'));
  });
});

describe('buildActions guard', () => {
  it('works without forecast windows', () => {
    const windows = { best: null, worst: null, dayAvg: null };
    const risk = assessRisk(180, makeProfile());
    const actions = buildActions({
      profile: makeProfile(),
      aqi: 180,
      pm25: 90,
      band: risk.band,
      effectiveLevel: risk.effectiveLevel,
      windows,
    });
    assert.ok(actions.length > 0);
    assert.ok(!actions.some((a) => a.id === 'shift-outdoor'));
  });
});

describe('classifySafety', () => {
  it('flags medical emergencies', () => {
    assert.equal(classifySafety('I have chest pain and cannot breathe').kind, 'emergency');
    assert.equal(classifySafety("grandma can't breathe").kind, 'emergency');
  });
  it('flags self-harm with a support message', () => {
    const r = classifySafety('I want to die');
    assert.equal(r.kind, 'crisis');
    assert.match(r.message, /14416/);
  });
  it('lets normal questions through', () => {
    assert.equal(classifySafety('Is it safe to jog tomorrow morning?'), null);
    assert.equal(classifySafety(42), null);
  });
});

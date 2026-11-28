import { createApp } from '../src/app.js';
import { makeAir } from './fixtures.js';

export const silentLogger = { error() {} };

/** Fake services so no test touches the network. */
export function makeServices({ aqi = 180, aiEnabled = true, aiFails = false } = {}) {
  const calls = { air: 0, plan: 0, answer: 0, lastQuestionPrompt: null };
  return {
    calls,
    air: {
      async geocode(q) {
        return [{ name: q, region: 'Karnataka', country: 'India', lat: 12.97, lon: 77.59 }];
      },
      async getAir() {
        calls.air += 1;
        return makeAir(aqi);
      },
    },
    ai: {
      enabled: aiEnabled,
      model: 'test-model',
      async generatePlan({ plan }) {
        calls.plan += 1;
        if (aiFails) throw new Error('boom');
        return {
          headline: 'AI headline',
          schedule: [{ period: 'morning', tips: ['AI tip'] }],
          explanations: new Map(plan.actions.map((a) => [a.id, `AI why for ${a.id}`])),
        };
      },
      async answer({ question }) {
        calls.answer += 1;
        calls.lastQuestionPrompt = question;
        if (aiFails) throw new Error('boom');
        return 'AI answer';
      },
    },
  };
}

/**
 * Start the app on a random port.
 * @param {object} [options] passed to makeServices / createApp
 */
export async function startApp({ services, ...appOptions } = {}) {
  const svc = services ?? makeServices();
  const server = createApp({ services: { air: svc.air, ai: svc.ai }, logger: silentLogger, ...appOptions });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { baseUrl, services: svc, close: () => new Promise((resolve) => server.close(resolve)) };
}

export const jsonPost = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

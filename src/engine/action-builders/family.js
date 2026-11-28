import { impact, NO_NUMBER } from './shared.js';

/** Actions for children, older adults, respiratory conditions and pregnancy. */

export function childrenAction({ profile, band }) {
  if (!profile.household.children || band.level < 2) return null;
  return {
    id: 'kids-play',
    category: 'family',
    periods: ['afternoon', 'evening'],
    priority: 88,
    title:
      band.level >= 3
        ? 'Keep children indoors for sports and hard play'
        : 'Limit strenuous outdoor play and ask about school sports',
    detail:
      'Short outdoor breaks in the cleanest window are fine. Try indoor games, skipping, or stretching at home instead.',
    why: 'Children breathe faster and take in more polluted air for their body size, and their lungs are still growing.',
    impact: impact(null, null, NO_NUMBER),
  };
}

export function elderlyAction({ profile, band, windows }) {
  if (!profile.household.elderly || band.level < 1) return null;
  const avoid = windows.worst ? ` Avoid being outside around ${windows.worst.label}.` : '';
  return {
    id: 'elderly-care',
    category: 'family',
    periods: ['morning', 'evening'],
    priority: 85,
    title: 'Swap long outdoor walks for gentle indoor exercise',
    detail: `Do light stretching, yoga or a corridor walk indoors.${avoid} Keep regular medicines within reach.`,
    why: 'Older lungs and hearts are more sensitive to fine particles, and smog often peaks early and late in winter.',
    impact: impact(null, null, NO_NUMBER),
  };
}

export function respiratoryAction({ profile, band }) {
  if (!profile.household.respiratory || band.level < 1) return null;
  return {
    id: 'respiratory-plan',
    category: 'family',
    periods: ['morning', 'night'],
    priority: 92,
    title: "Keep reliever medicine within reach and follow your doctor's plan",
    detail:
      'Carry your inhaler when you go out. If breathing worsens, contact your doctor or a clinic rather than waiting. AirWise cannot diagnose.',
    why: 'Smog can trigger asthma and other lung symptoms, so being prepared matters more on bad days.',
    impact: impact(null, null, NO_NUMBER),
  };
}

export function pregnancyAction({ profile, band }) {
  if (!profile.household.pregnant || band.level < 2) return null;
  return {
    id: 'pregnancy-care',
    category: 'family',
    periods: ['morning', 'evening'],
    priority: 84,
    title: 'Limit time outside and wear an N95 when you go out',
    detail: 'Plan errands for the cleanest window, and mention any new breathlessness or dizziness to your doctor.',
    why: 'Fine particles can affect both the mother and the baby, so cutting exposure on bad days is worth the effort.',
    impact: impact(null, null, NO_NUMBER),
  };
}

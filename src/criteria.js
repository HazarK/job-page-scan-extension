// Criteria: the user's own requirements. The only thing Job Scan keeps between Scans
// (see docs/adr/0001). Stored in chrome.storage.local, never synced, never sent anywhere.

export const KEY = 'criteria';

export const emptyCriteria = () => ({
  salary: { min: null, importance: 'required' },
  workMode: { accepted: [], importance: 'required' },
  location: { accepted: [], importance: 'required' },
  experience: { years: null, importance: 'preferred' },
  languages: { spoken: [], importance: 'required' },
  visa: { needed: false, importance: 'required' },
  contract: { accepted: [], importance: 'preferred' },
  mustRequired: [],
  mustPreferred: [],
  dealBreakers: [],
});

/** Merge whatever is stored over the defaults, so new fields never break old data. */
export function normalize(stored) {
  const base = emptyCriteria();
  if (!stored || typeof stored !== 'object') return base;
  for (const k of Object.keys(base)) {
    if (Array.isArray(base[k])) base[k] = Array.isArray(stored[k]) ? stored[k] : [];
    else if (stored[k] && typeof stored[k] === 'object') base[k] = { ...base[k], ...stored[k] };
  }
  return base;
}

/** Which Conditions/Keywords are actually switched on. */
export function active(c) {
  return {
    salary: Number(c.salary.min) > 0,
    workMode: c.workMode.accepted.length > 0 && c.workMode.accepted.length < 3,
    location: c.location.accepted.length > 0,
    experience: c.experience.years !== null && c.experience.years !== '' && Number(c.experience.years) >= 0,
    languages: c.languages.spoken.length > 0,
    visa: !!c.visa.needed,
    contract: c.contract.accepted.length > 0,
    keywords: c.mustRequired.length + c.mustPreferred.length + c.dealBreakers.length > 0,
  };
}

export const hasAny = (c) => Object.values(active(c)).some(Boolean);

export async function load() {
  const got = await chrome.storage.local.get(KEY);
  return normalize(got[KEY]);
}

export async function save(c) {
  await chrome.storage.local.set({ [KEY]: normalize(c) });
}

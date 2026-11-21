// Verdict: judges Facts (and the Job Post text) against the user's Criteria.
// Every result is pass | near | miss | unknown. See CONTEXT.md for the rules.

import { active } from './criteria.js';
import { LEVEL_ORDER, CONTRACT_GROUPS } from './facts.js';
import { termRegex, toLines, around, fold } from './text.js';

const ALIASES = [
  ['germany', 'deutschland', 'de'], ['munich', 'münchen'], ['cologne', 'köln'], ['nuremberg', 'nürnberg'],
  ['vienna', 'wien'], ['zurich', 'zürich'], ['austria', 'österreich'], ['switzerland', 'schweiz'],
  ['uk', 'united kingdom', 'england', 'great britain'], ['netherlands', 'niederlande', 'holland'],
  ['eu', 'europe', 'european union', 'europa', 'eea', 'emea'],
];

function placeVariants(p) {
  const f = fold(p.trim());
  const group = ALIASES.find((g) => g.map(fold).includes(f));
  return group ? group.map(fold) : [f];
}

function placeMatches(accepted, text) {
  const t = fold(text);
  return accepted.find((a) => placeVariants(a).some((v) =>
    v.length <= 3 ? new RegExp(`(?<![\\p{L}])${v}(?![\\p{L}])`, 'u').test(t) : t.includes(v)));
}

const k = (n) => (n >= 1000 ? `€${Math.round(n / 1000)}k` : `€${n}`);
const MODE_LABEL = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };
const CONTRACT_LABEL = {
  fulltime: 'Full-time', parttime: 'Part-time', permanent: 'Permanent', fixedterm: 'Fixed-term',
  freelance: 'Freelance', internship: 'Internship', student: 'Working student',
};
export { MODE_LABEL, CONTRACT_LABEL };

function result(id, label, importance, status, detail, snippet = null) {
  return { id, label, importance, status, detail, snippet };
}

// ---------------------------------------------------------------- Conditions

function salary(f, c) {
  const s = f.salary;
  if (!s) return ['unknown', 'No salary given'];
  if (s.currency !== 'EUR') return ['unknown', `Salary is in ${s.currency}, not compared`, s.snippet];
  const range = s.yearlyMin === s.yearlyMax ? k(s.yearlyMax) : `${k(s.yearlyMin)}–${k(s.yearlyMax)}`;
  const note = s.period === 'year' ? '/ year' : `/ year (from ${s.period === 'hour' ? 'hourly' : s.thirteen ? 'monthly ×13' : 'monthly ×12'})`;
  const min = Number(c.salary.min);
  return s.yearlyMax >= min
    ? ['pass', `${range} ${note}`, s.snippet]
    : ['miss', `${range} ${note}, below your ${k(min)}`, s.snippet];
}

function workMode(f, c) {
  const offered = f.workMode.modes;
  if (!offered.length) return ['unknown', 'Work mode not stated'];
  const labels = offered.map((m) => MODE_LABEL[m]).join(', ');
  return offered.some((m) => c.workMode.accepted.includes(m))
    ? ['pass', labels, f.workMode.snippet]
    : ['miss', `${labels}, not one you accept`, f.workMode.snippet];
}

function location(f, c) {
  const acc = c.location.accepted;
  const modes = f.workMode.modes;
  const outcomes = [];
  if (modes.includes('remote')) {
    const r = f.workMode.remoteRegion;
    if (!r) outcomes.push(['pass', 'Remote, no region limit found', f.workMode.snippet]);
    else {
      const hit = placeMatches(acc, r);
      outcomes.push(hit
        ? ['pass', `Remote, open to ${r}`, f.workMode.regionSnippet]
        : ['miss', `Remote only for ${r}`, f.workMode.regionSnippet]);
    }
  }
  if (!modes.length || modes.some((m) => m !== 'remote')) {
    if (f.location) {
      const hit = placeMatches(acc, f.location.text);
      outcomes.push(hit
        ? ['pass', f.location.text, f.location.snippet]
        : ['miss', `${f.location.text}, not one of your locations`, f.location.snippet]);
    } else outcomes.push(['unknown', 'Location not found']);
  }
  return outcomes.find((o) => o[0] === 'pass')
    || outcomes.find((o) => o[0] === 'miss')
    || outcomes[0];
}

function experience(f, c) {
  const e = f.experience;
  if (!e) return ['unknown', 'No years of experience stated'];
  const mine = Number(c.experience.years);
  const asked = e.max && e.max > e.min ? `${e.min}–${e.max} years` : `${e.min}+ years`;
  if (mine >= e.min) return ['pass', `Asks ${asked}, you have ${mine}`, e.snippet];
  if (e.min - mine <= 2) return ['near', `Asks ${asked}, you have ${mine} (within 2 years)`, e.snippet];
  return ['miss', `Asks ${asked}, you have ${mine}`, e.snippet];
}

function languages(f, c) {
  const wanted = f.languages.filter((l) => !l.optional);
  if (!f.languages.length) return ['unknown', 'No language requirement found'];
  if (!wanted.length) return ['pass', `Only nice-to-have: ${f.languages.map((l) => l.lang).join(', ')}`, f.languages[0].snippet];
  const mine = Object.fromEntries(c.languages.spoken.map((s) => [s.lang, s.level]));
  const misses = [], unknowns = [], passes = [];
  for (const w of wanted) {
    const have = mine[w.lang];
    const need = w.level ? `${w.lang} ${w.level}` : w.lang;
    if (!have) misses.push({ text: `${need} (you don't speak it)`, w });
    else if (!w.level) unknowns.push({ text: `${w.lang}, level not stated`, w });
    else if (LEVEL_ORDER.indexOf(have) >= LEVEL_ORDER.indexOf(w.level)) passes.push({ text: `${need} (you: ${have})`, w });
    else misses.push({ text: `${need} (you: ${have})`, w });
  }
  if (misses.length) return ['miss', misses.map((m) => m.text).join('; '), misses[0].w.snippet];
  if (unknowns.length) return ['unknown', [...passes, ...unknowns].map((m) => m.text).join('; '), unknowns[0].w.snippet];
  return ['pass', passes.map((m) => m.text).join('; '), passes[0].w.snippet];
}

function visa(f) {
  const v = f.visa;
  if (v.status === 'offered') return ['pass', 'Sponsorship / relocation offered', v.snippet];
  if (v.status === 'notOffered') return ['miss', 'No sponsorship', v.snippet];
  return ['unknown', v.status === 'mentioned' ? 'Mentioned, but unclear' : 'Not mentioned', v.snippet];
}

function contract(f, c) {
  const acc = c.contract.accepted;
  const offered = f.contract;
  const stated = Object.values(offered).flat();
  if (!stated.length) return ['unknown', 'Contract type not stated'];
  const label = stated.map((v) => CONTRACT_LABEL[v]).join(', ');
  const bad = [];
  for (const group of ['hours', 'duration']) {
    const mineInGroup = CONTRACT_GROUPS[group].map(([v]) => v).filter((v) => acc.includes(v));
    if (mineInGroup.length && offered[group].length && !offered[group].some((v) => acc.includes(v))) {
      bad.push(...offered[group]);
    }
  }
  // freelance / internship / working student must be explicitly accepted
  bad.push(...offered.engagement.filter((v) => !acc.includes(v)));
  return bad.length
    ? ['miss', `${label}: ${bad.map((v) => CONTRACT_LABEL[v]).join(', ')} not accepted`]
    : ['pass', label];
}

// ---------------------------------------------------------------- Keywords

function keyword(term, text, lines) {
  const re = termRegex(term, 'giu');
  const count = (text.match(re) || []).length;
  const one = termRegex(term);
  const line = count ? lines.find((l) => one.test(l)) : null;
  return { count, snippet: line ? around(line, one) : null };
}

// ---------------------------------------------------------------- Verdict

const CONDITIONS = [
  ['salary', 'Salary', salary],
  ['workMode', 'Work mode', workMode],
  ['location', 'Location', location],
  ['experience', 'Experience', experience],
  ['languages', 'Languages', languages],
  ['visa', 'Visa', visa],
  ['contract', 'Contract', contract],
];

/**
 * @returns {{verdict: 'fits'|'partly'|'no'|null, unknowns: number, results: Array}}
 *   verdict is null when no Criteria are set (Facts only).
 */
export function judge(facts, criteria, page) {
  const on = active(criteria);
  const results = [];

  for (const [id, label, fn] of CONDITIONS) {
    if (!on[id]) continue;
    const [status, detail, snippet] = fn(facts, criteria);
    results.push(result(id, label, criteria[id].importance, status, detail, snippet));
  }

  const text = `${page.meta || ''}\n${page.text || ''}`;
  const lines = toLines(text);
  for (const [list, importance] of [[criteria.mustRequired, 'required'], [criteria.mustPreferred, 'preferred']]) {
    for (const term of list) {
      const { count, snippet } = keyword(term, text, lines);
      results.push(result(`must:${term}`, `“${term}”`, importance,
        count ? 'pass' : 'miss', count ? `Found ${count}×` : 'Not found', snippet));
    }
  }
  let anyBreaker = false;
  for (const term of criteria.dealBreakers) {
    const { count, snippet } = keyword(term, text, lines);
    if (count) {
      anyBreaker = true;
      results.push(result(`breaker:${term}`, `“${term}”`, 'dealbreaker', 'miss', `Deal-breaker found ${count}×. Check the sentence`, snippet));
    }
  }
  if (criteria.dealBreakers.length && !anyBreaker) {
    results.push(result('breaker:none', 'Deal-breakers', 'dealbreaker', 'pass', 'None found'));
  }

  if (!results.length) return { verdict: null, unknowns: 0, results };

  const isHardMiss = (r) => r.status === 'miss' && (r.importance === 'required' || r.importance === 'dealbreaker');
  const isSoftMiss = (r) => (r.status === 'miss' && r.importance === 'preferred') || r.status === 'near';
  const verdict = results.some(isHardMiss) ? 'no' : results.some(isSoftMiss) ? 'partly' : 'fits';
  const unknowns = results.filter((r) => r.status === 'unknown').length;

  // misses first, then near, unknown, pass
  const order = { miss: 0, near: 1, unknown: 2, pass: 3 };
  results.sort((a, b) => order[a.status] - order[b.status]);
  return { verdict, unknowns, results };
}

// Run with: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFacts } from '../src/facts.js';
import { judge } from '../src/verdict.js';
import { emptyCriteria } from '../src/criteria.js';

const remotePost = {
  title: 'Product Analyst Lead',
  meta: 'Seniority level\nMid-Senior level\nEmployment type\nFull-time',
  location: 'Berlin Metropolitan Area',
  text: `This role is 100% remote and open to candidates based in Germany, Spain, Portugal or the UK.
YOUR PROFILE
You've managed analysts and have at least three years of experience in product analytics.
You write SQL all day and Python when you need it, and dbt is how you transform data.
Bonus points for:
Dagster or Airflow for scheduling
WHY US?
No overtime expectations, and if it happens, you get that time back!
Tools and support: MacBook, monitor, and €1,000 annual learning budget.
Excellent written and verbal communication skills in English.`,
};

const hybridPost = {
  title: 'Lead Product Manager, Landing Pages',
  meta: 'Full-time',
  location: 'Berlin, Berlin, Germany',
  text: `Your toolkit
6+ years of experience in product management, with at least 2 years as a Lead or Senior PM.
Excellent written and verbal communication skills in English.
Benefits
Work from anywhere in the world for 30 days per year
A hybrid working approach with three days of in office collaboration and two days at home.`,
};

const germanPost = {
  title: 'Werkstudent Data (m/w/d)',
  meta: 'München · Teilzeit · befristet',
  location: 'München',
  text: `Dein Profil
Fließende Deutschkenntnisse (C1) und gute Englischkenntnisse
Erste Erfahrung mit Excel
Wir bieten
Vergütung: 2.000 € brutto monatlich, 13. Monatsgehalt
Kein Homeoffice möglich – die Arbeit findet vor Ort statt.
Leider können wir kein Visa sponsern. Du musst bereits eine Arbeitserlaubnis haben.`,
};

test('remote post: region limit, no fake salary, experience in words', () => {
  const f = readFacts(remotePost);
  assert.deepEqual(f.workMode.modes, ['remote']);
  assert.match(f.workMode.remoteRegion, /Germany, Spain, Portugal or the UK/);
  assert.equal(f.salary, null, 'learning budget is not a salary');
  assert.equal(f.experience.min, 3);
  assert.equal(f.languages[0].lang, 'English');
  assert.equal(f.languages[0].level, 'C1');
  assert.ok(f.skills.required.includes('SQL'));
  assert.ok(f.skills.nice.includes('Airflow'));
  assert.deepEqual(f.contract.hours, ['fulltime']);
});

test('hybrid post: perk "work from anywhere" is not remote; highest experience wins', () => {
  const f = readFacts(hybridPost);
  assert.deepEqual(f.workMode.modes, ['hybrid']);
  assert.equal(f.experience.min, 6);
  assert.equal(f.location.text, 'Berlin, Berlin, Germany');
});

test('german post: monthly ×13, on-site, levels, visa, contract', () => {
  const f = readFacts(germanPost);
  assert.equal(f.salary.period, 'month');
  assert.equal(f.salary.yearlyMax, 26000);
  assert.deepEqual(f.workMode.modes, ['onsite']);
  const de = f.languages.find((l) => l.lang === 'German');
  const en = f.languages.find((l) => l.lang === 'English');
  assert.equal(de.level, 'C1');
  assert.equal(en.level, 'B2');
  assert.equal(f.visa.status, 'notOffered');
  assert.deepEqual(f.contract.hours, ['parttime']);
  assert.deepEqual(f.contract.duration, ['fixedterm']);
  assert.deepEqual(f.contract.engagement, ['student']);
});

test('no Criteria: Facts only, no Verdict', () => {
  const v = judge(readFacts(remotePost), emptyCriteria(), remotePost);
  assert.equal(v.verdict, null);
});

test('Verdict: fits with unknowns; region check; deal-breaker shows sentence', () => {
  const c = emptyCriteria();
  c.salary.min = 70000;
  c.workMode.accepted = ['remote', 'hybrid'];
  c.location.accepted = ['Berlin', 'Deutschland'];
  c.languages.spoken = [{ lang: 'English', level: 'C2' }, { lang: 'German', level: 'B1' }];
  c.experience.years = 5;
  let v = judge(readFacts(remotePost), c, remotePost);
  assert.equal(v.verdict, 'fits');
  assert.equal(v.unknowns, 1); // salary not given

  c.dealBreakers = ['overtime'];
  v = judge(readFacts(remotePost), c, remotePost);
  assert.equal(v.verdict, 'no');
  assert.match(v.results[0].snippet, /No overtime expectations/);
});

test('Verdict: experience within 2 years is Partly fits; Required miss is Doesn\'t fit', () => {
  const c = emptyCriteria();
  c.experience = { years: 4, importance: 'required' };
  assert.equal(judge(readFacts(hybridPost), c, hybridPost).verdict, 'partly');
  c.experience.years = 2;
  assert.equal(judge(readFacts(hybridPost), c, hybridPost).verdict, 'no');
});

test('Verdict: German C1 required vs B1 spoken, Location aliases, contract groups', () => {
  const c = emptyCriteria();
  c.languages.spoken = [{ lang: 'German', level: 'B1' }, { lang: 'English', level: 'C1' }];
  c.location.accepted = ['Munich'];
  c.contract.accepted = ['fulltime', 'permanent'];
  const v = judge(readFacts(germanPost), c, germanPost);
  const byId = Object.fromEntries(v.results.map((r) => [r.id, r]));
  assert.equal(byId.languages.status, 'miss');
  assert.equal(byId.location.status, 'pass'); // München = Munich
  assert.equal(byId.contract.status, 'miss');
  assert.equal(v.verdict, 'no');
});

test('Keywords: wildcard and Preferred miss', () => {
  const c = emptyCriteria();
  c.mustPreferred = ['Kubernetes'];
  c.mustRequired = ['analy*'];
  const v = judge(readFacts(remotePost), c, remotePost);
  assert.equal(v.verdict, 'partly');
});

import { readPosted, parseDate, parseAgo } from '../src/facts.js';

test('posted date: exact from page data, estimated from "x ago", English and German', () => {
  const now = new Date('2026-11-21T12:00:00');
  assert.deepEqual(readPosted({ posted: { date: '2026-11-20' } }, [], now).daysAgo, 1);
  const li = readPosted({ posted: { text: 'Reposted 2 weeks ago' } }, [], now);
  assert.equal(li.exact, false); assert.equal(li.daysAgo, 14); assert.equal(li.reposted, true);
  assert.equal(readPosted({}, ['Veröffentlicht am 12.11.2026'], now).date, '2026-11-12');
  assert.equal(readPosted({}, ['Posted on November 3, 2026'], now).date, '2026-11-03');
  assert.equal(readPosted({}, ['We were founded 10 years ago'], now), null);
  assert.equal(parseAgo('vor einer Woche'), 7);
  assert.equal(parseDate('3. März 2026'), '2026-03-03');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummary, headingOf } from '../src/summary.js';
import { readFacts } from '../src/facts.js';

const english = {
  title: 'Product Analytics Team Lead', company: 'Acme', meta: 'Department\n\nAnalytics',
  text: `HEY THERE
You'll lead our squad analysts and be the hands-on analyst for Monetization.
YOUR MISSION
Lead a small team of analysts embedded in our product squads.
Set the data quality bar across ingestion, transformation and reporting.
YOUR PROFILE
You've managed analysts without stepping away from the work yourself.
You write SQL all day and Python when you need it.
Bonus points for:
Experience with subscription businesses.
OUR CORE TECH STACK
Warehouse: Snowflake
WHY US?
A remote-first setup: work 100% from home or from a co-working space.
30 vacation days to relax and recharge.
A great team culture.
€1,000 annual learning budget.
DIVERSITY AND INCLUSION
We celebrate different perspectives.
READY TO JOIN US?
Please send us your CV in English.`,
};

const german = {
  title: 'Werkstudent Data (m/w/d)', company: 'Beispiel GmbH', meta: '',
  text: `Wir sind ein Berliner Fintech mit rund 200 Mitarbeitenden und machen Geldanlage einfach.
Deine Aufgaben
Du baust Dashboards für unser Produktteam.
Du unterstützt bei A/B-Tests.
Dein Profil
Du studierst Informatik, Statistik oder Ähnliches.
Gute Deutsch- und Englischkenntnisse.
Wir bieten
Flexible Arbeitszeiten und Homeoffice.
Deutschlandticket und Urban Sports Club.
Ein tolles Team.
Bewerbungsprozess
Kurzes Kennenlerngespräch mit HR, danach ein Case-Interview mit dem Team.
Start: ab sofort. Ansprechpartnerin: Anna Muster, jobs@beispiel.de`,
};

test('headings: English, German, caps, colon; sentences are not headings', () => {
  assert.equal(headingOf('YOUR PROFILE'), 'requirements');
  assert.equal(headingOf('Das bringst du mit'), 'requirements');
  assert.equal(headingOf('Bonus points for:'), 'nice');
  assert.equal(headingOf('Was wir bieten'), 'benefits');
  assert.equal(headingOf('You write SQL all day and Python when you need it.'), null);
});

test('English post: sections, concrete benefits only, department, one-liner', () => {
  const s = buildSummary(english, readFacts(english));
  assert.match(s.oneLiner, /lead our squad analysts/);
  assert.equal(s.responsibilities.length, 2);
  assert.equal(s.requirements.length, 2);
  assert.deepEqual(s.nice, ['Experience with subscription businesses.']);
  assert.equal(s.benefits.length, 3); // "A great team culture." dropped
  assert.ok(!s.benefits.some((b) => /great team/.test(b)));
  assert.equal(s.company.area.text, 'Analytics');
  assert.equal(s.company.area.guessed, false);
  assert.match(s.logistics.documents, /CV in English/);
  assert.ok(!JSON.stringify(s).includes('celebrate different perspectives'));
});

test('German post: sections, industry guess, size, process, start, contact', () => {
  const s = buildSummary(german, readFacts(german));
  assert.equal(s.responsibilities.length, 2);
  assert.equal(s.requirements.length, 2);
  assert.equal(s.benefits.length, 2); // "Ein tolles Team." dropped
  assert.equal(s.company.industry.text, 'Finance & fintech');
  assert.equal(s.company.industry.guessed, true);
  assert.match(s.company.size.text, /200 Mitarbeitenden/);
  assert.match(s.company.size.snippet, /Berliner Fintech/);
  assert.match(s.company.industry.snippet, /Fintech/);
  assert.equal(s.company.area.text, 'Data & analytics');
  assert.match(s.logistics.steps[0], /Kennenlerngespräch/);
  assert.match(s.logistics.start, /ab sofort/);
  assert.match(s.logistics.contact, /jobs@beispiel\.de/);
});

test('unstructured post: falls back to an overview', () => {
  const p = { title: 'Analyst', text: 'We are hiring an analyst to join our team in Berlin and work on reporting. You will work with SQL and talk to stakeholders across the company every day.' };
  const s = buildSummary(p, readFacts(p));
  assert.equal(s.structured, false);
  assert.ok(s.overview.length >= 1);
});

test('sources: every Fact and company detail keeps the sentence it came from', () => {
  const f = readFacts(german);
  assert.match(f.sources.contract, /Werkstudent/);
  assert.match(f.workMode.snippet, /Homeoffice|vor Ort/);
  assert.ok(readFacts(english).sources.skills.some((l) => /SQL/.test(l)));
  const s = buildSummary(english, readFacts(english));
  assert.equal(s.company.area.snippet, 'Department: Analytics');
  const t = buildSummary(german, readFacts(german));
  assert.equal(t.company.area.fromTitle, true);
});

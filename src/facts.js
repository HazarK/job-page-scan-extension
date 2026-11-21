// Facts: what a Scan reads out of a Job Post, regardless of Criteria.
// Pure functions: input is the text the page reader returned, output is plain data.

import { toLines, around, firstLine, wordsToDigits, termRegex } from './text.js';

// ---------------------------------------------------------------- salary

const CUR = '(?:€|\\$|£|\\b(?:EUR|USD|GBP|CHF|Euro)\\b)';
const NUM = '(?:\\d{1,3}(?:[.,\\u00a0\\u202f ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?\\s?[kK]\\b|\\d{2,6}(?:[.,]\\d{1,2})?)';
const SEP = '\\s?(?:-|–|—|to|bis)\\s?';
const AMOUNT = new RegExp(
  `(${CUR})?\\s?(${NUM})(?:${SEP}(${CUR})?\\s?(${NUM}))?\\s?(${CUR})?`, 'gi');

const SALARY_WORDS = /salary|gehalt|vergütung|compensation|pay range|\bbase\b|brutto|gross|\bwage|\blohn|jahresgehalt|ote\b|einstiegsgehalt|salary range|pay band|\bpay\b/i;
const PERIOD_WORDS = /per (?:year|annum|month|hour)|\/\s?(?:yr|year|a|hr|hour|h|month|mo)\b|annual|yearly|monthly|hourly|p\.\s?a\.|jährlich|monatlich|stündlich|pro (?:jahr|monat|stunde)|im jahr|im monat|mtl\./i;
const NOT_SALARY = /budget|allowance|stipend|zuschuss|reimburs|erstattung|voucher|gutschein|raised|funding|revenue|umsatz|million|\bmio\b|\bbn\b|billion|learning|referral|signing|relocation|equity|\bvsop\b|\besop\b|discount|rabatt/i;
const HOURLY = /per hour|\/\s?(?:hr|hour|h)\b|hourly|stündlich|pro stunde|stundenlohn/i;
const MONTHLY = /per month|\/\s?(?:month|mo)\b|monthly|monatlich|pro monat|im monat|mtl\.|monatsgehalt/i;
const THIRTEENTH = /13(?:th|\.)\s?(?:month|monthly|monatsgehalt|gehalt)|13 (?:gehälter|monatsgehälter|salaries)|dreizehnte/i;

function parseNum(raw) {
  let s = raw.replace(/[   ]/g, '');
  let k = 1;
  if (/k$/i.test(s)) { k = 1000; s = s.slice(0, -1); }
  if (/^\d{1,3}([.,]\d{3})+([.,]\d{1,2})?$/.test(s)) {
    s = s.replace(/[.,]\d{1,2}$/, '').replace(/[.,]/g, '');
  } else {
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n * k : null;
}

function currencyCode(c) {
  if (!c) return null;
  const u = c.toUpperCase();
  if (u === '€' || u === 'EUR' || u === 'EURO') return 'EUR';
  if (u === '$' || u === 'USD') return 'USD';
  if (u === '£' || u === 'GBP') return 'GBP';
  return u;
}

export function readSalary(lines, fullText) {
  const thirteen = THIRTEENTH.test(fullText);
  for (const line of lines) {
    const strong = SALARY_WORDS.test(line);
    if (!strong && !(PERIOD_WORDS.test(line) && !NOT_SALARY.test(line))) continue;
    if (!strong && NOT_SALARY.test(line)) continue;
    for (const m of line.matchAll(AMOUNT)) {
      const cur = currencyCode(m[1] || m[3] || m[5]);
      if (!cur) continue;
      let lo = parseNum(m[2]);
      let hi = m[4] ? parseNum(m[4]) : null;
      if (lo == null) continue;
      if (hi != null && /k\b/i.test(m[4]) && !/k\b/i.test(m[2]) && lo < 1000) lo *= 1000;
      if (hi != null && hi < lo) [lo, hi] = [hi, lo];
      const period = HOURLY.test(line) ? 'hour' : MONTHLY.test(line) ? 'month' : 'year';
      const factor = period === 'hour' ? 40 * 52 : period === 'month' ? (thirteen ? 13 : 12) : 1;
      const yLo = lo * factor, yHi = (hi ?? lo) * factor;
      if (yHi < 12000 || yHi > 1000000) continue; // not a plausible salary
      return {
        currency: cur, period, raw: m[0].trim(), thirteen: period === 'month' && thirteen,
        yearlyMin: Math.round(yLo), yearlyMax: Math.round(yHi), snippet: around(line, AMOUNT),
      };
    }
  }
  return null;
}

// ---------------------------------------------------------------- work mode & location

const STRONG_REMOTE = /\b(?:fully remote|full[- ]remote|100\s?%\s?remote|remote[- ]first|remote[- ]only|komplett remote|vollständig remote|100\s?%\s?(?:home ?office|mobil)|work 100\s?% from home)|\b(?:is|this is) (?:a |an )?(?:fully )?remote (?:role|position|job)|\bremote (?:role|position|job)\b/i;
const HYBRID = /\bhybrid\b|\b\d\s?(?:-\s?\d\s?)?(?:days?|tage?)\s(?:(?:per|a|each|pro|die|in der) (?:week|woche)\s)?(?:of\s)?(?:in[- ]office|in the office|im büro|at (?:the|our) office|vor ort|on[- ]?site|in-person)/i;
const WEAK_REMOTE = /\b(?:remote|home[- ]?office|work from home|wfh|mobiles arbeiten|mobile work)\b/i;
const PERK_REMOTE = /(?:days?|weeks?|tage?|wochen) (?:per|a|each|pro|im) (?:year|jahr)|work from anywhere for|workation|remote (?:team|colleagues|collaboration|tools|culture|friendly)|optional at home/i;
const NO_REMOTE = /\b(?:no|not|non)[- ](?:fully\s)?remote|kein(?:e)? (?:home ?office|remote)|remote (?:is )?not (?:possible|available|an option)|this (?:is|role is) (?:an )?(?:on[- ]?site|office[- ]based)/i;
const ONSITE = /\b(?:on[- ]?site|in[- ]office|office[- ]based|in[- ]person|vor ort|präsenz)/i;

const REGION_RES = [
  /open to (?:candidates|applicants|people|anyone)?\s?(?:who are\s)?(?:based|located|living|residing)?\s?(?:in|within|from) ([^.;!]+)/i,
  /\bremote\s?\(([^)]{2,60})\)/i,
  /\b[Rr]emote (?:within|in|from|across) (?:the )?((?:EU|EEA|UK|US|USA|[A-Z][\p{L}]+)(?:[\s,]+(?:or |and )?(?:the )?(?:EU|EEA|UK|US|USA|[A-Z][\p{L}]+))*)/u,
  /(?:must|need to|should|have to) (?:be )?(?:based|located|residing|living|reside|live) in ([^.;!]+)/i,
  /(?:only|exclusively) (?:for|open to) (?:candidates |applicants )?(?:in|from|based in) ([^.;!]+)/i,
];

export function readWorkMode(lines) {
  const modes = new Set();
  let snippet = null;
  const strong = lines.find((l) => STRONG_REMOTE.test(l) && !NO_REMOTE.test(l));
  const hybrid = lines.find((l) => HYBRID.test(wordsToDigits(l)));
  if (strong) { modes.add('remote'); snippet = around(strong, STRONG_REMOTE); }
  if (hybrid) { modes.add('hybrid'); snippet = snippet || around(hybrid, /hybrid|office|büro|vor ort/i); }
  const noRemote = lines.find((l) => NO_REMOTE.test(l));
  if (!modes.size) {
    const weak = lines.find((l) => WEAK_REMOTE.test(l) && !PERK_REMOTE.test(l) && !NO_REMOTE.test(l));
    if (weak && !noRemote) { modes.add('remote'); snippet = around(weak, WEAK_REMOTE); }
  }
  if (!modes.size) {
    const on = noRemote || lines.find((l) => ONSITE.test(l));
    if (on) { modes.add('onsite'); snippet = around(on, noRemote ? NO_REMOTE : ONSITE); }
  }

  let remoteRegion = null, regionSnippet = null;
  if (modes.has('remote')) {
    for (const l of lines) {
      if (!/remote|home ?office|candidates|based|located|reside|live/i.test(l)) continue;
      for (const re of REGION_RES) {
        const m = l.match(re);
        if (m && m[1] && !/office|team/i.test(m[1])) {
          remoteRegion = m[1].replace(/\s+only$/i, '').trim();
          regionSnippet = around(l, re);
          break;
        }
      }
      if (remoteRegion) break;
    }
  }
  return { modes: [...modes], snippet, remoteRegion, regionSnippet };
}

const LOCATION_LINE = /^(?:job )?(?:location|standort|arbeitsort|einsatzort|dienstort|office)\s*[:–-]\s*(.{2,80})$/i;

export function readLocation(lines, boardLocation) {
  if (boardLocation) return { text: boardLocation, snippet: boardLocation };
  for (const l of lines) {
    const m = l.match(LOCATION_LINE);
    if (m) return { text: m[1], snippet: l };
  }
  return null;
}

// ---------------------------------------------------------------- experience & level

const YEARS = /(\d{1,2})\s?\+?\s?(?:(?:-|–|to|bis)\s?(\d{1,2})\s?\+?\s?)?(?:years?|yrs?|jahre?n?)\b/gi;
const EXP_CTX = /experience|erfahrung|\bexp\b|background|track record|working (?:as|in|with)|you've (?:been|spent)|you have (?:been|spent)/i;
const NOT_EXP = /years? old|jahre alt|founded|gegründet|history|since \d{4}|seit \d{4}/i;

export function readExperience(lines) {
  let best = null;
  for (const raw of lines) {
    if (!/year|yrs|jahr/i.test(raw)) continue;
    const l = wordsToDigits(raw);
    if (!EXP_CTX.test(l) || NOT_EXP.test(l)) continue;
    for (const m of l.matchAll(YEARS)) {
      const min = +m[1], max = m[2] ? +m[2] : null;
      if (min < 1 || min > 25 || (max && max > 30)) continue;
      if (!best || min > best.min) best = { min, max, snippet: around(raw, /year|jahr/i) };
    }
  }
  return best;
}

const LEVELS = [
  ['Intern / student', /\b(?:intern(?:ship)?|praktik(?:um|ant)|werkstudent|working student|trainee|apprentice|ausbildung)/i],
  ['Junior', /\b(?:junior|entry[- ]level|graduate|berufseinsteiger)/i],
  ['Mid-level', /\bmid[- ](?:level|senior)\b|\bintermediate\b/i],
  ['Senior', /\bsenior\b|\bsr\.?\s/i],
  ['Lead / Staff / Principal', /\b(?:lead|staff|principal|head of|director|teamleit)/i],
];

export function readLevels(title, meta) {
  const inTitle = LEVELS.filter(([, re]) => re.test(title)).map(([l]) => l);
  if (inTitle.length) return inTitle;
  return LEVELS.filter(([, re]) => re.test(meta)).map(([l]) => l);
}

// ---------------------------------------------------------------- contract

export const CONTRACT_GROUPS = {
  hours: [['fulltime', /\bfull[- ]?time\b|\bvollzeit/i], ['parttime', /\bpart[- ]?time\b|\bteilzeit/i]],
  duration: [
    ['permanent', /\bpermanent\b|\bunbefristet|festanstellung/i],
    ['fixedterm', /\bfixed[- ]term\b|(?<!un)befristet|\btemporary\b|\b\d{1,2}[- ]months? (?:fixed|contract)|elternzeitvertretung/i],
  ],
  engagement: [
    ['freelance', /\b(?:freelance|freelancer|freiberuf|contractor\b|b2b contract|contract (?:role|position|basis))/i],
    ['internship', /\b(?:internship|intern\b|praktikum|praktikant)/i],
    ['student', /\b(?:working student|werkstudent)/i],
  ],
};

export function readContract(text) {
  const out = {};
  for (const [group, list] of Object.entries(CONTRACT_GROUPS)) {
    out[group] = list.filter(([, re]) => re.test(text)).map(([v]) => v);
  }
  return out;
}

// ---------------------------------------------------------------- languages

export const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const LANGS = [
  ['English', /\b(?:english|englisch)/i],
  ['German', /\b(?:german|deutsch)(?!y|land)/i],
  ['French', /\b(?:french|französisch)/i],
  ['Spanish', /\b(?:spanish|spanisch)/i],
  ['Italian', /\b(?:italian|italienisch)/i],
  ['Dutch', /\b(?:dutch|niederländisch)/i],
  ['Polish', /\b(?:polish|polnisch)/i],
  ['Portuguese', /\b(?:portuguese|portugiesisch)/i],
];
export const LANGUAGE_NAMES = LANGS.map(([n]) => n);

// level words, mapped to a CEFR level
const LEVEL_WORDS = [
  [/\b([ABC][12])\b/, null],
  [/native|mother tongue|muttersprach|bilingual/i, 'C2'],
  [/fluen|fließend|fliessend|verhandlungssicher|excellent|exzellent|hervorragend|proficien|advanced|sehr gute?/i, 'C1'],
  [/\bgood\b|\bgute?n?\b|solid|working knowledge|business|professional|strong/i, 'B2'],
  [/intermediate|conversational|mittlere/i, 'B1'],
  [/basic|grundkenntnisse|grundlegende|elementary/i, 'A2'],
];
const REQ_WORDS = /required|requirement|must|need|essential|mandatory|erforderlich|voraussetzung|voraus|speak|sprichst|sprechen|communicat|kenntnisse|skills|proficiency|level|niveau|written|spoken|verbal|schriftlich|mündlich|command of/i;
const OPTIONAL_WORDS = /\bplus\b|nice[- ]to[- ]have|bonus|von vorteil|wünschenswert|ideally|idealerweise|advantage|preferred|optional|helpful|hilfreich|wäre schön/i;

function levelNear(line, at) {
  let best = null;
  for (const [re, lvl] of LEVEL_WORDS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const m of line.matchAll(g)) {
      const dist = Math.abs(m.index - at);
      if (dist > 70) continue;
      const level = lvl || m[1].toUpperCase();
      if (!best || dist < best.dist) best = { level, dist };
    }
  }
  return best ? best.level : null;
}

export function readLanguages(lines) {
  const found = new Map();
  for (const line of lines) {
    for (const [name, re] of LANGS) {
      const m = line.match(re);
      if (!m) continue;
      const level = levelNear(line, m.index);
      if (!level && !REQ_WORDS.test(line)) continue;
      const optional = OPTIONAL_WORDS.test(line);
      const entry = { lang: name, level, optional, snippet: around(line, re) };
      const prev = found.get(name);
      // keep the strongest requirement: required beats optional, known level beats unknown, higher beats lower
      const score = (e) => (e.optional ? 0 : 100) + (e.level ? 10 + LEVEL_ORDER.indexOf(e.level) : 0);
      if (!prev || score(entry) > score(prev)) found.set(name, entry);
    }
  }
  return [...found.values()];
}

// ---------------------------------------------------------------- visa

const VISA_ANY = /visa|sponsor|relocat|work permit|right to work|eligible to work|work authori[sz]ation|blue card|arbeitserlaubnis|aufenthaltstitel|arbeitsgenehmigung|umzug/i;
const VISA_NO = /(?:no|not|unable to|cannot|can't|do not|don't|won't|will not|are not able to)\s(?:\w+\s){0,3}(?:sponsor|provide (?:a )?(?:visa|relocation))|must (?:already )?(?:have|hold|possess) (?:the |a )?(?:right|authori[sz]ation|valid work permit|work permit)|without (?:visa )?sponsorship|kein(?:e|en)? (?:visa|visum|sponsor|arbeitserlaubnis)|(?:musst|müssen|muss) (?:bereits |schon )?(?:über )?(?:eine )?(?:gültige )?arbeitserlaubnis|(?:already|currently) (?:have|hold) (?:the )?(?:right|permission) to work/i;
const VISA_YES = /(?:we|will|can|able to|happy to|do)\s(?:\w+\s){0,3}(?:sponsor|support (?:your |with )?(?:visa|relocation))|visa sponsorship (?:is )?(?:available|provided|offered|possible)|relocation (?:support|package|assistance|bonus|budget)|blue card support|umzugs(?:unterstützung|kosten)|visa support/i;

export function readVisa(lines) {
  const no = lines.find((l) => VISA_NO.test(l));
  if (no) return { status: 'notOffered', snippet: around(no, VISA_NO) };
  const yes = lines.find((l) => VISA_YES.test(l));
  if (yes) return { status: 'offered', snippet: around(yes, VISA_YES) };
  const any = lines.find((l) => VISA_ANY.test(l));
  if (any) return { status: 'mentioned', snippet: around(any, VISA_ANY) };
  return { status: 'none', snippet: null };
}

// ---------------------------------------------------------------- skills

export const SKILLS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'Kotlin', 'Swift', 'C++', 'C#', '.NET', 'Golang', 'Rust', 'Ruby',
  'PHP', 'Scala', 'SQL', 'NoSQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Kafka', 'GraphQL', 'REST', 'React',
  'React Native', 'Next.js', 'Vue', 'Angular', 'Node.js', 'Django', 'FastAPI', 'Spring', 'Flutter', 'HTML', 'CSS',
  'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Linux', 'CI/CD', 'Git', 'Spark', 'Airflow',
  'Dagster', 'dbt', 'Snowflake', 'BigQuery', 'Databricks', 'Redshift', 'Pandas', 'PyTorch', 'TensorFlow',
  'Machine Learning', 'Statistics', 'A/B Testing', 'Experimentation', 'Data Quality', 'Data Modeling', 'ETL',
  'Tableau', 'Power BI', 'Looker', 'Metabase', 'Amplitude', 'Mixpanel', 'Google Analytics', 'Excel', 'SAP',
  'Salesforce', 'HubSpot', 'Jira', 'Confluence', 'Figma', 'Miro', 'SEO', 'SEM', 'Agile', 'Scrum', 'Kanban',
  'OKRs', 'Roadmap', 'Product Discovery', 'User Research', 'Stakeholder Management', 'Project Management',
  'People Management', 'UX', 'UI',
];
const CASE_SENSITIVE = new Set(['REST', 'Spring', 'Excel', 'SAP', 'Git', 'SEO', 'SEM', 'Spark', 'Swift', 'UX', 'UI', 'Vue', 'Looker', 'ETL', 'OKRs', 'Miro', 'Roadmap']);
const SKILL_RES = SKILLS.map((s) => [s, termRegex(s, CASE_SENSITIVE.has(s) ? 'u' : 'iu')]);

const NICE_HEAD = /nice[- ]to[- ]have|bonus|a plus|preferred|ideally|would be great|pluspunkte|von vorteil|wünschenswert|optional|wäre schön|idealerweise/i;
const NICE_INLINE = /nice[- ]to[- ]have|(?:is|are) a (?:big )?plus|\bbonus\b|preferred|ideally|von vorteil|wünschenswert|idealerweise|plus ist/i;
const REQ_HEAD = /requirements|qualifications|must[- ]have|what you(?:'ll)? bring|you have|about you|your profile|who you are|what we(?:'re)? looking for|toolkit|skills|anforderungen|dein profil|ihr profil|das bringst du mit|qualifikation|you'll feel at home/i;
const OTHER_HEAD = /what we offer|benefits|perks|about us|why (?:join|us)|wir bieten|das bieten wir|über uns|responsibilities|what you(?:'ll)? do|your (?:role|tasks|mission)|aufgaben|tech stack|deine mission/i;

export function readSkills(lines) {
  const required = new Set(), nice = new Set();
  let section = 'req';
  for (const l of lines) {
    if (l.length < 70) {
      if (NICE_HEAD.test(l)) section = 'nice';
      else if (REQ_HEAD.test(l)) section = 'req';
      else if (OTHER_HEAD.test(l)) section = 'other';
    }
    const isNice = section === 'nice' || NICE_INLINE.test(l);
    for (const [s, re] of SKILL_RES) if (re.test(l)) (isNice ? nice : required).add(s);
  }
  required.forEach((s) => nice.delete(s));
  return { required: [...required], nice: [...nice] };
}

// ---------------------------------------------------------------- posted date

const MONTHS = {
  jan: 1, january: 1, januar: 1, jänner: 1, feb: 2, february: 2, februar: 2, mar: 3, march: 3, mär: 3, märz: 3, maerz: 3,
  apr: 4, april: 4, may: 5, mai: 5, jun: 6, june: 6, juni: 6, jul: 7, july: 7, juli: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, okt: 10, oktober: 10, nov: 11, november: 11,
  dec: 12, december: 12, dez: 12, dezember: 12,
};
const UNIT_DAYS = { minute: 0, hour: 0, stunde: 0, day: 1, tag: 1, week: 7, woche: 7, month: 30, monat: 30, year: 365, jahr: 365 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const DAY = 864e5;

/** A written date in English or German → 'YYYY-MM-DD', or null. */
export function parseDate(t) {
  let m = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m) return iso(m[1], m[2], m[3]);
  m = t.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/);
  if (m) return iso(m[3], m[2], m[1]);
  m = t.match(/\b(\d{1,2})\.?\s+([A-Za-zäÄ]{3,9})\.?\s+(20\d{2})\b/);
  if (m && MONTHS[m[2].toLowerCase()]) return iso(m[3], MONTHS[m[2].toLowerCase()], m[1]);
  m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})\b/);
  if (m && MONTHS[m[1].toLowerCase()]) return iso(m[3], MONTHS[m[1].toLowerCase()], m[2]);
  return null;
}

/** "1 week ago", "vor 3 Tagen", "yesterday" → days ago (approximate), or null. */
export function parseAgo(t) {
  if (/\b(just now|today|heute|gerade eben)\b/i.test(t)) return 0;
  if (/\b(yesterday|gestern)\b/i.test(t)) return 1;
  const num = (w) => (/^\d+$/.test(w) ? +w : 1); // "a week", "einer Woche"
  let m = t.match(/(\d+|an?|one)\+?\s+(minute|hour|day|week|month|year)s?\s+ago/i);
  if (m) return num(m[1]) * UNIT_DAYS[m[2].toLowerCase()];
  m = t.match(/vor\s+(\d+|einem|einer)\s+(minute|stunde|tag|woche|monat|jahr)/i);
  if (m) return num(m[1]) * UNIT_DAYS[m[2].toLowerCase()];
  return null;
}

const POSTED_LINE = /(?:date posted|posted(?: on)?|published(?: on)?|veröffentlicht(?: am)?|ausgeschrieben am|online seit|erstellt am)\s*:?\s*(.{4,40})/i;

/**
 * When the job was posted. `exact` = a real date from the page; otherwise estimated from "x ago".
 * @returns {{date:string, daysAgo:number, exact:boolean, reposted:boolean, raw:string|null}|null}
 */
export function readPosted(page, lines, now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const p = page.posted || {};
  const reposted = /reposted|erneut/i.test(p.text || '');
  const fromDate = (date, raw) => {
    const daysAgo = Math.round((today - Date.parse(date)) / DAY);
    return daysAgo >= -1 && daysAgo < 3650 ? { date, daysAgo: Math.max(0, daysAgo), exact: true, reposted, raw } : null;
  };
  if (p.date) { const r = fromDate(p.date, p.text); if (r) return { ...r, fromData: p.source === 'data' }; }
  if (p.text) {
    const ago = parseAgo(p.text);
    if (ago != null) return { date: new Date(today - ago * DAY).toISOString().slice(0, 10), daysAgo: ago, exact: false, reposted, raw: p.text };
  }
  for (const l of lines) {
    const m = l.match(POSTED_LINE);
    if (!m) continue;
    const d = parseDate(m[1]);
    if (d) { const r = fromDate(d, m[0].trim()); if (r) return r; }
    const ago = parseAgo(m[1]);
    if (ago != null) return { date: new Date(today - ago * DAY).toISOString().slice(0, 10), daysAgo: ago, exact: false, reposted: /reposted/i.test(l), raw: m[0].trim() };
  }
  return null;
}

// ---------------------------------------------------------------- all Facts

/**
 * @param {{title:string, meta:string, text:string, location?:string}} page  what the page reader returned
 */
export function readFacts(page, now = new Date()) {
  const all = `${page.meta || ''}\n${page.text || ''}`;
  const lines = toLines(all);
  const firstMatch = (res) => lines.find((l) => res.some((re) => re.test(l))) || null;
  const contractRes = Object.values(CONTRACT_GROUPS).flat().map(([, re]) => re);
  const levelRes = LEVELS.map(([, re]) => re);
  const loc = readLocation(lines, page.location);
  if (loc && page.location) {
    // show the whole header line the location was taken from
    const line = (page.meta || '').split('\n').map((x) => x.trim()).find((x) => x.includes(page.location) && x.length < 200);
    if (line) loc.snippet = line;
  }
  const skillLines = lines.filter((l) => SKILL_RES.some(([, re]) => re.test(l)));
  return {
    sources: {
      contract: firstMatch(contractRes) || (contractRes.some((re) => re.test(page.title || '')) ? page.title : null),
      levels: levelRes.some((re) => re.test(page.title || '')) ? page.title : firstMatch(levelRes),
      skills: [...new Set(skillLines.map((l) => around(l, /./)))].slice(0, 3),
    },
    posted: readPosted(page, lines, now),
    salary: readSalary(lines, all),
    workMode: readWorkMode(lines),
    location: loc,
    experience: readExperience(lines),
    levels: readLevels(page.title || '', page.meta || ''),
    contract: readContract(`${page.title || ""}\n${all}`),
    languages: readLanguages(lines),
    visa: readVisa(lines),
    skills: readSkills(toLines(page.text || '')),
  };
}

export { firstLine, toLines };

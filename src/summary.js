// Summary: the most important parts of a Job Post, cut down to bullet lists.
// Works from the post's own headings ("What you'll do", "Dein Profil", "What we offer"…), in English and German.

import { toLines } from './text.js';

// ---------------------------------------------------------------- section headings

const SECTIONS = [
  ['nice', /nice[- ]to[- ]have|bonus points|^bonus|a plus|preferred|ideally|von vorteil|wünschenswert|wäre schön|pluspunkte|idealerweise/i],
  ['requirements', /requirement|qualification|what you(?:'ll|’ll| will)? bring|your profile|who you are|about you|what we(?:'re|’re| are) looking for|you have|your toolkit|must[- ]have|skills|what you need|you'll feel at home|you’ll feel at home|dein profil|ihr profil|das bringst du mit|was du mitbringst|was sie mitbringen|anforderungen|qualifikation|du bringst mit|sie bringen mit/i],
  ['responsibilities', /what you(?:'ll|’ll| will)? (?:do|be doing|work on)|responsibilit|your (?:tasks|role|mission|impact|day)|in this role|day[- ]to[- ]day|the role|about the role|role overview|aufgaben|deine rolle|ihre rolle|das erwartet dich|was dich erwartet|deine mission|your mission|the job/i],
  ['benefits', /what we offer|benefits|perks|why (?:us|join|you'll love)|what you(?:'ll|’ll)? get|wir bieten|das bieten wir|was wir bieten|deine vorteile|ihre vorteile|unser angebot|how we(?:'ll|’ll)? (?:support|make)|compensation|our offer/i],
  ['process', /(?:interview|hiring|recruiting|application) process|how to apply|next steps|bewerbungsprozess|so geht es weiter|ready to (?:join|apply)|bewerbung|how we hire|apply now/i],
  ['tech', /tech(?:nology)? stack|our stack|tools we use|tech we use/i],
  ['company', /^about (?:us|the company|[A-Z])|who we are|über uns|wer wir sind|the company|our story|our mission|unternehmen/i],
  ['skip', /equal (?:opportunit|employment)|diversity|inclusion|chancengleich|vielfalt|privacy|datenschutz|disclaimer/i],
];

/** A heading line → its section, or 'other' for an unknown heading, or null when it's not a heading. */
export function headingOf(line) {
  const l = line.trim();
  if (!l || l.length > 70 || /[.,;!]$/.test(l)) return null;
  const words = l.split(/\s+/).length;
  if (words > 9) return null;
  for (const [name, re] of SECTIONS) if (re.test(l)) return name;
  const caps = l === l.toUpperCase() && /[A-ZÄÖÜ]{3}/.test(l);
  if (/:$/.test(l) || caps) return 'other';
  return null;
}

// ---------------------------------------------------------------- splitting the post

const clean = (s) => s.replace(/\s+/g, ' ').replace(/^[•·▪◦\-–*✓✔➤►→]+\s*/, '').replace(/…\s*more$/i, '').trim();

/** Group the post's lines under the sections their headings name. */
export function splitSections(text) {
  const out = { skip: [], intro: [], company: [], responsibilities: [], requirements: [], nice: [], benefits: [], process: [], tech: [], other: [] };
  let current = 'intro';
  let sawKnown = false;
  for (const raw of text.split(/\n+/)) {
    let line = clean(raw);
    if (!line) continue;
    // "Your profile: 3+ years…" — a heading and its content on one line
    const inline = line.match(/^([^:]{3,40}):\s+(.{10,})$/);
    if (inline) {
      const h = headingOf(inline[1]);
      if (h && h !== 'other') { current = h; sawKnown = true; line = inline[2]; }
    }
    if (/^(?:about the job|über den job|info zur stelle|stellenbeschreibung|job description)$/i.test(line)) { current = 'intro'; continue; }
    const h = headingOf(line);
    if (h) {
      if (h === 'other') current = sawKnown ? 'other' : 'intro';
      else { current = h; sawKnown = true; }
      continue;
    }
    if (current === 'skip') continue;
    if (line.length < 12 && !/\d/.test(line)) continue;
    out[current].push(line);
  }
  return out;
}

// long paragraphs → sentences, so bullets stay short
function bullets(lines) {
  const out = [];
  for (const l of lines) {
    if (l.length <= 220) out.push(l);
    else out.push(...toLines(l).filter((s) => s.length >= 12));
  }
  return [...new Set(out)];
}

// ---------------------------------------------------------------- benefits: concrete ones only

const CONCRETE = /\d|budget|vacation|holiday|urlaub|equity|vsop|esop|stock|shares|bonus|pension|altersvorsorge|retirement|4[- ]day|four[- ]day|remote|home ?office|hybrid|flexib|gleitzeit|gym|fitness|urban sports|egym|wellpass|jobrad|bike|bikeleasing|ticket|deutschlandticket|public transport|öpnv|laptop|macbook|equipment|insurance|versicherung|parental|elternzeit|childcare|kita|meal|lunch|essen|relocation|visa|language (?:course|class|lesson)|sprachkurs|sabbatical|training|learning|weiterbildung|conference|mental health|nilo|therapy|coaching|13th|13\.|salary|gehalt|discount|rabatt|workation|anywhere|dog|hund|parking|sport/i;
const VAGUE = /^(?:a |an )?(?:great|amazing|awesome|fun|friendly|dynamic|inspiring|open|international|motivated|young|flat hierarch|exciting|nettes|tolles|super|spannende)\b/i;

// ---------------------------------------------------------------- logistics

const START = /start(?:ing)? date|start(?:s|ing)? (?:on|in|from|as soon)|asap|as soon as possible|eintritt|starttermin|ab sofort|zum nächstmöglichen|nächstmöglich|ab dem \d|from \d{1,2}(?:st|nd|rd|th)? (?:of )?[A-Z]/i;
const DEADLINE = /deadline|apply by|applications? (?:close|until)|bewerbungsfrist|bewirb dich bis|bis zum \d|bis spätestens/i;
const CONTACT = /contact(?: person)?|ansprechpartner|ansprechperson|kontakt|questions\?|fragen\?|reach out to|@[a-z0-9-]+\.[a-z]{2,}/i;
const DOCS = /\b(?:cv|resume|résumé|lebenslauf|cover letter|motivation letter|anschreiben|motivationsschreiben|portfolio|zeugnisse|certificates|references|salary expectations?|gehaltsvorstellung)\b/i;
const DOCS_CTX = /send|submit|include|upload|attach|share|please|schick|sende|lade|bitte|apply|bewirb|in english|auf englisch|in german|auf deutsch/i;
const STEPS = /interview|call|case (?:study|task)|take[- ]home|assignment|gespräch|kennenlern|onsite|on-site day|meet the team|final round|\d (?:steps|stages|rounds)|stufen/i;

function logistics(text, processLines) {
  const lines = toLines(text);
  const first = (re, ctx) => lines.find((l) => re.test(l) && (!ctx || ctx.test(l))) || null;
  const steps = processLines.filter((l) => STEPS.test(l));
  return {
    start: first(START),
    deadline: first(DEADLINE),
    contact: first(CONTACT, /contact|ansprech|kontakt|questions|fragen|reach out|@/i),
    documents: first(DOCS, DOCS_CTX),
    steps: steps.length ? steps : lines.filter((l) => /(?:interview|hiring|recruiting|application) process|\d (?:steps|stages|rounds)|bewerbungsprozess/i.test(l)).slice(0, 3),
  };
}

// ---------------------------------------------------------------- company & field

const INDUSTRIES = [
  ['Finance & fintech', /fintech|bank|banking|broker|trading|invest|payments?|insurtech|financial services|asset management|crypto|neobank|lending|beleggen/i],
  ['Insurance', /insurance|versicherung/i],
  ['Travel & hospitality', /travel|tourism|booking|hotel|airline|vacation rental|reise/i],
  ['Health & wellness', /health|medical|medtech|pharma|clinic|patient|nutrition|fitness|wellness|biotech|gesundheit/i],
  ['E-commerce & retail', /e-?commerce|retail|marketplace|online shop|fashion|consumer goods|d2c|handel/i],
  ['Mobility & automotive', /mobility|automotive|car[- ]sharing|vehicle|scooter|ride|transport/i],
  ['Energy & climate', /energy|solar|renewable|climate|sustainability|carbon|battery|heat pump|energie/i],
  ['Logistics', /logistics|delivery|shipping|supply chain|freight|logistik/i],
  ['Education', /education|edtech|learning platform|school|university|bildung/i],
  ['Gaming', /gaming|games|game studio/i],
  ['Media & entertainment', /media|publishing|streaming|music|news|entertainment/i],
  ['Real estate', /real estate|proptech|property|immobilien/i],
  ['HR & recruiting', /\bhr\b|hr tech|recruiting|human resources|payroll|people platform/i],
  ['Consulting & agency', /consulting|consultancy|agency|beratung|agentur/i],
  ['Software / SaaS', /saas|software|cloud|platform|developer tools|b2b|api|data platform|ai\b|artificial intelligence/i],
];

const AREAS = [
  ['Product', /product (?:manager|owner|lead|director)|\bpm\b|head of product|produktmanager|product ops/i],
  ['Data & analytics', /analyst|analytics|\bdata\b|data scien|data engineer|\bbi\b|business intelligence|insights|daten/i],
  ['Engineering', /engineer|developer|entwickler|software|devops|sre|architect|frontend|backend|full[- ]?stack|qa\b|test automation/i],
  ['Design', /designer|\bux\b|\bui\b|user research|design lead/i],
  ['Marketing', /marketing|growth|seo|sem|content|brand|performance|crm manager|social media|communications/i],
  ['Sales', /sales|account executive|business development|account manager|vertrieb|partnerships/i],
  ['Customer success & support', /customer success|support|customer service|kundenservice|onboarding specialist|implementation/i],
  ['People & HR', /\bhr\b|people|talent|recruit|personal/i],
  ['Finance', /finance|accounting|controller|controlling|buchhaltung|tax|treasury/i],
  ['Operations', /operations|\bops\b|logistics|supply/i],
  ['Legal & compliance', /legal|counsel|compliance|jurist/i],
  ['Project management', /project manager|projektmanager|program manager|scrum master|delivery manager/i],
];

const LABELLED = /(?:^|\n)\s*(department|team|abteilung|job function|function|bereich|industries|industry|branche)\s*:?\s*\n+\s*([^\n]{2,60})/gi;

function labelled(text) {
  const out = {};
  for (const m of (text || '').matchAll(LABELLED)) {
    const key = /industr|branche/i.test(m[1]) ? 'industry' : 'area';
    if (!out[key]) out[key] = m[2].replace(/\s*\/\s*$/, '').trim();
  }
  return out;
}

function companyFacts(page, sections) {
  const info = page.companyInfo || '';
  const meta = page.meta || '';
  const lab = { ...labelled(meta), ...labelled(info.replace(/\n•\n/g, '\n')) };
  const jd = page.jobData || {};

  // LinkedIn's company box: "Financial Services • 51-200 employees"
  const infoLines = info.split('\n').map((s) => s.trim()).filter(Boolean);
  const sizeLine = infoLines.find((l) => /employees|mitarbeiter/i.test(l));
  const sizeIdx = infoLines.indexOf(sizeLine);
  const boxIndustry = sizeIdx > 0 ? infoLines.slice(0, sizeIdx).reverse().find((l) => l !== '•' && !/followers|follow|^about the company$|^unternehmensprofil$/i.test(l) && l !== page.company) : null;

  const companyText = [...sections.company, info, ...sections.intro].join(' ');
  const size = sizeLine
    || (companyText.match(/(?:team of|around|about|over|more than|rund|über|mehr als)\s+(\d[\d,.]*\+?)\s+(?:colleagues|employees|people|team members|mitarbeit\w*|kolleg\w*)/i) || [])[0]
    || null;

  const sentenceWith = (re) => toLines(companyText).find((l) => re.test(l)) || null;

  let industry = null;
  if (jd.industry) industry = { text: jd.industry, guessed: false, hidden: true };
  else if (lab.industry) industry = { text: lab.industry, guessed: false, snippet: `Industries: ${lab.industry}` };
  else if (boxIndustry) industry = { text: boxIndustry, guessed: false, snippet: boxIndustry };
  else {
    const hit = INDUSTRIES.find(([, re]) => re.test(companyText));
    if (hit) industry = { text: hit[0], guessed: true, snippet: sentenceWith(hit[1]) };
  }

  let area = null;
  if (jd.department) area = { text: jd.department, guessed: false, hidden: true };
  else if (lab.area) area = { text: lab.area, guessed: false, snippet: `Department: ${lab.area}` };
  else if (jd.category) area = { text: jd.category, guessed: false, hidden: true };
  else {
    const hit = AREAS.find(([, re]) => re.test(page.title || ''));
    if (hit) area = { text: hit[0], guessed: true, snippet: page.title, fromTitle: true };
  }

  const sizeInfo = size ? { text: size, snippet: sizeLine ? sizeLine : sentenceWith(new RegExp(size.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))) || size } : null;
  return { name: page.company || null, industry, size: sizeInfo, area };
}

// ---------------------------------------------------------------- the one-line role summary

function oneLiner(sections, title) {
  const pick = (lines) => {
    for (const l of lines) {
      const s = toLines(l)[0];
      if (s && s.length >= 30 && s.length <= 260) return s;
    }
    return null;
  };
  const youLine = sections.intro.find((l) => /\byou(?:'ll|’ll| will)?\b|\bdu\b|\bsie\b|\bas (?:a |an |our )?/i.test(l) && !/we are|wir sind|founded|gegründet/i.test(l));
  return (youLine && pick([youLine])) || pick(sections.responsibilities) || pick(sections.intro) || null;
}

// ---------------------------------------------------------------- the Summary

/**
 * @returns {{company, oneLiner, responsibilities, requirements, nice, benefits, process, tech, logistics, structured}}
 */
export function buildSummary(page, facts) {
  const text = page.text || '';
  const s = splitSections(text);
  const structured = ['responsibilities', 'requirements', 'benefits'].some((k) => s[k].length);
  const benefits = bullets(s.benefits).filter((l) => CONCRETE.test(l) && !VAGUE.test(l) && !/competitive salary/i.test(l));
  return {
    company: companyFacts(page, s),
    oneLiner: oneLiner(s, page.title),
    responsibilities: bullets(s.responsibilities),
    requirements: bullets(s.requirements),
    nice: bullets(s.nice),
    benefits,
    process: bullets(s.process),
    tech: facts ? [...facts.skills.required, ...facts.skills.nice] : [],
    logistics: logistics(text, bullets(s.process)),
    structured,
    overview: structured ? [] : toLines(text).filter((l) => l.length >= 30).slice(0, 4),
  };
}

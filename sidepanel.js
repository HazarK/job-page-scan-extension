// Side panel: shows the Verdict, the Criteria results and the Facts for the Job Post the user clicked on,
// and lets the user edit their Criteria. Holds scan results in memory only.

import { S } from './src/strings.js';
import { readFacts, LANGUAGE_NAMES, LEVEL_ORDER } from './src/facts.js';
import { judge, MODE_LABEL, CONTRACT_LABEL } from './src/verdict.js';
import { load, save, emptyCriteria, hasAny } from './src/criteria.js';
import { termPattern } from './src/text.js';
import { buildSummary } from './src/summary.js';
import {
  loadSettings, saveSettings, cleanJobUrl, bookmarkTitle, listFolders, folderPath, createFolder, findSaved, saveJob, removeBookmark,
} from './src/bookmarks.js';

const $ = (s) => document.querySelector(s);
const scanView = $('#scanView');
const criteriaView = $('#criteriaView');
const summaryView = $('#summaryView');

const COLORS = { must: '#b9f3c6', breaker: '#ffb4b4' };

let criteria = emptyCriteria();
let settings = { bookmarkFolderId: null };
let myWindowId = null;
let current = null; // the scan shown now: { tabId, frameId, page, facts, stale, forced, at }
// One scan per tab, kept only in this panel's memory (docs/adr/0001): gone when the tab or panel closes.
const scans = new Map();
let lastScan = { tabId: null, at: 0 };

// Optional access to the supported boards, so the panel's Scan button works there without the toolbar icon.
const BOARD_ORIGINS = chrome.runtime.getManifest().optional_host_permissions;
let boardAccess = false;
let askedForAccess = false;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'value') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid instanceof Node ? kid : String(kid));
  return e;
}

function isSafeLink(u) {
  try { return new URL(u).protocol === 'https:'; } catch (e) { return false; }
}

// ---------------------------------------------------------------- talking to the page

// `where` is a tab id, or { tabId, frameId } for a job embedded in a frame
const tgt = (w) => (typeof w === 'number' ? { tabId: w } : { tabId: w.tabId, frameIds: [w.frameId || 0] });
const here = () => ({ tabId: current.tabId, frameId: current.frameId || 0 });

async function inject(where) {
  await chrome.scripting.executeScript({ target: tgt(where), files: ['page/reader.js'] });
}

async function call(where, name, ...args) {
  const [res] = await chrome.scripting.executeScript({
    target: tgt(where),
    func: (n, a) => window.__jobScan && window.__jobScan[n](...a),
    args: [name, args],
  });
  return res ? res.result : undefined;
}

/**
 * Read the page and every embedded frame Chrome lets us into (e.g. an Ashby job box on a company
 * site). Frames without access are skipped by Chrome. Returns the frame holding the job.
 */
async function readBest(tabId) {
  let results;
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['page/reader.js'] });
    results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true }, func: () => window.__jobScan && window.__jobScan.read(),
    });
  } catch (e) {
    await inject(tabId);
    results = [{ frameId: 0, result: await call(tabId, 'read') }];
  }
  const top = results.find((r) => r.frameId === 0) || results[0];
  if (!top || !top.result) return null;
  const framed = results
    .filter((r) => r.frameId !== 0 && r.result && r.result.source === 'description' && r.result.text.length > 200)
    .sort((a, b) => b.result.text.length - a.result.text.length)[0];
  if (framed && (top.result.source !== 'description' || !top.result.looksLikeJobPost)) {
    // keep the address you see (and bookmark), use the job from the frame
    return { frameId: framed.frameId, page: { ...framed.result, url: top.result.url, embedded: true, embeds: [] } };
  }
  return { frameId: 0, page: top.result };
}

async function activeTabId() {
  const [tab] = await chrome.tabs.query({ active: true, windowId: myWindowId });
  return tab ? tab.id : null;
}

// ---------------------------------------------------------------- scanning

function showMessage(text, extra = null) {
  current = null;
  scanView.replaceChildren(el('div', { class: 'card empty' }, el('p', {}, text), extra));
  // the same message (with its own copy of any button) on the Summary tab
  summaryView.replaceChildren(el('div', { class: 'card empty' }, el('p', {}, text), extra ? extra.cloneNode(true) : null));
  const b = summaryView.querySelector('button');
  if (b) b.addEventListener('click', onScanClick);
}

function renderAll() { render(); renderSummary(); }

/** Scan button handler. Must ask for board access first, inside the click, or Chrome refuses. */
function onScanClick() {
  const go = async () => scan(await activeTabId(), { force: true });
  if (!boardAccess && !askedForAccess) {
    askedForAccess = true;
    chrome.permissions.request({ origins: BOARD_ORIGINS })
      .then((ok) => { boardAccess = ok; })
      .catch(() => {})
      .finally(go);
    return;
  }
  go();
}

const scanButton = () => el('button', { class: 'primary', onclick: onScanClick }, S.scanThis);

async function scan(tabId, { force = false } = {}) {
  if (tabId == null) return showMessage(S.clickIcon);
  const now = Date.now();
  if (!force && lastScan.tabId === tabId && now - lastScan.at < 1000) return;
  lastScan = { tabId, at: now };
  scanView.replaceChildren(el('div', { class: 'card empty' }, S.scanning));
  summaryView.replaceChildren(el('div', { class: 'card empty' }, S.scanning));

  let page, frameId = 0;
  try {
    const best = await readBest(tabId);
    page = best && best.page;
    frameId = best ? best.frameId : 0;
  } catch (e) {
    const msg = String(e && e.message);
    const needsClick = /activeTab|permission|Cannot access contents|must request/i.test(msg) && !/chrome:\/\/|webstore|extensions gallery/i.test(msg);
    return showMessage(needsClick ? S.needsClick : S.cantScan,
      needsClick && !boardAccess && askedForAccess ? el('p', { class: 'small' }, S.boardAccessDeclined) : null);
  }
  if (!page) return showMessage(S.cantScan);

  current = { tabId, frameId, page, facts: readFacts(page), stale: false, forced: false, at: new Date() };
  scans.set(tabId, current);
  renderAll();
}

function render() {
  if (!current) return;
  const { page, facts } = current;
  const judged = judge(facts, criteria, page);
  const out = [];

  const sourceText = { description: S.sourceDescription, selection: S.sourceSelection, page: S.sourcePage }[page.source];
  out.push(el('div', { class: 'card' },
    el('h1', {}, page.title || page.host),
    el('div', { class: 'muted small' }, [current.frameId ? new URL(page.url).hostname.replace(/^www\./, '') : (page.board ? S.boards[page.board] : page.host),
      current.frameId ? S.fromEmbed(S.boards[page.board] || page.host) : sourceText].join(' · ')),
    el('div', { class: 'muted small' }, S.scannedAt(current.at)),
    el('div', { class: 'muted small', id: 'hlStatus' }),
  ));

  if (current.stale) {
    out.push(el('div', { class: 'notice' }, 'This page changed since the scan. ',
      el('button', { class: 'secondary', onclick: () => scan(current.tabId, { force: true }) }, S.rescan)));
  }

  if (!page.looksLikeJobPost && !current.forced) {
    const box = el('div', { class: 'notice' }, el('div', {}, page.looksLikeResults ? S.resultsPage : S.notJobPost));
    if (page.embeds.length) {
      box.append(el('div', { class: 'small' }, boardAccess ? S.embeddedDeclined : S.embedded));
      if (!boardAccess) {
        // must call permissions.request straight inside the click
        box.append(el('div', {}, el('button', { class: 'primary', onclick: () => {
          const tabId = current.tabId;
          chrome.permissions.request({ origins: BOARD_ORIGINS })
            .then((ok) => { boardAccess = ok; })
            .catch(() => {})
            .finally(() => scan(tabId, { force: true }));
        } }, S.allowEmbedded)));
      }
      // page-supplied URLs: only plain https links, opened without access back to this panel
      page.embeds.filter(isSafeLink).forEach((u) => box.append(el('div', {},
        el('a', { class: 'secondary', href: u, target: '_blank', rel: 'noopener noreferrer' }, S.openEmbed))));
    }
    box.append(el('div', {}, el('button', { class: 'secondary', onclick: () => { current.forced = true; render(); } }, S.scanAnyway)));
    out.push(box);
    scanView.replaceChildren(...out);
    clearHighlights();
    return;
  }

  // Verdict
  if (judged.verdict) {
    out.push(el('div', { class: `verdict ${judged.verdict}` },
      S.verdict[judged.verdict],
      el('span', { class: 'sub' }, S.unknownCount(judged.unknowns))));
  } else {
    out.push(el('div', { class: 'notice' }, el('div', {}, S.noCriteria),
      el('button', { class: 'primary', onclick: () => showTab('criteria') }, S.setCriteria)));
  }

  const bar = el('div', { class: 'savebar' });
  out.push(bar);
  fillSaveBar(bar, judged.verdict);

  // Criteria results
  if (judged.results.length) {
    const card = el('div', { class: 'card' }, el('h2', {}, S.yourCriteria));
    for (const r of judged.results) card.append(resultRow(r));
    out.push(card);
  }

  out.push(factsCard(facts));
  scanView.replaceChildren(...out);
  applyHighlights();
}

function resultRow(r) {
  const row = el('div', { class: 'result' },
    el('div', { class: `icon ${r.status}` }, S.status[r.status]),
    el('div', { class: 'rlabel' }, r.label, el('span', { class: `badge ${r.importance}` }, S.importance[r.importance])),
    el('div', { class: 'rdetail' }, r.detail),
  );
  if (r.snippet && !r.detail.includes(r.snippet)) row.append(el('div', { class: 'snip' }, r.snippet));
  // found keywords jump between their highlights; Conditions jump to their sentence
  const isKeyword = r.id.startsWith('must:') || (r.id.startsWith('breaker:') && r.id !== 'breaker:none');
  if (r.snippet) {
    row.append(el('button', { class: 'link', onclick: () => jump(isKeyword ? r.id : null, r.snippet) }, S.showOnPage));
  }
  return row;
}

async function jump(key, snippet) {
  if (!current) return;
  try {
    await inject(here());
    const ok = key && $('#hl').checked ? await call(here(), 'jumpToKey', key) : false;
    if (!ok && snippet) await call(here(), 'jumpToText', snippet);
  } catch (e) { /* tab changed or permission gone */ }
}

// ---------------------------------------------------------------- ⓘ source sentences

let openBox = null;

/** An ⓘ button and the hidden box it opens, showing the sentence(s) an answer came from. */
function sourceInfo(sentences = [], note = null) {
  const list = [...new Set(sentences.filter(Boolean))];
  if (!list.length && !note) return { btn: null, box: null };
  const box = el('div', { class: 'srcbox', hidden: true },
    note ? el('div', { class: 'muted small' }, note) : null,
    list.map((t) => el('div', { class: 'srcline' },
      el('span', { class: 'quote' }, `“${t.replace(/^…|…$/g, '')}”`), ' ',
      el('button', { class: 'link inline', onclick: () => jump(null, t) }, S.showOnPage))));
  const btn = el('button', { class: 'infobtn', title: S.source, 'aria-label': S.source, 'aria-expanded': 'false' }, 'ⓘ');
  btn.addEventListener('click', () => {
    const opening = box.hidden;
    if (openBox && openBox !== box) { openBox.hidden = true; openBox.btn.setAttribute('aria-expanded', 'false'); }
    box.hidden = !opening;
    btn.setAttribute('aria-expanded', String(opening));
    openBox = opening ? box : null;
  });
  box.btn = btn;
  return { btn, box };
}

function factsCard(f) {
  const dl = el('dl', { class: 'facts' });
  const add = (label, value, sentences, note) => {
    const { btn, box } = value ? sourceInfo(sentences, note) : { btn: null, box: null };
    if (btn && value instanceof Node && value.classList.contains('chips')) value.append(btn); // ⓘ after the last chip
    dl.append(el('dt', {}, label), el('dd', {}, value ?? el('span', { class: 'muted' }, S.notStated),
      btn && !btn.parentNode ? ' ' : null, btn && !btn.parentNode ? btn : null));
    if (box) dl.append(box);
  };
  const L = S.factLabels;
  const src = f.sources || {};
  add(L.posted, f.posted && S.posted(f.posted), [f.posted && f.posted.raw], f.posted && f.posted.fromData ? S.srcHidden : null);
  const s = f.salary;
  add(L.salary, s && `${s.raw}${s.period !== 'year' ? ` (${s.period === 'hour' ? 'hourly' : 'monthly'})` : ''}`, [s && s.snippet]);
  add(L.workMode, f.workMode.modes.length ? f.workMode.modes.map((m) => MODE_LABEL[m]).join(', ') : null, [f.workMode.snippet]);
  if (f.workMode.remoteRegion) add(L.remoteRegion, f.workMode.remoteRegion, [f.workMode.regionSnippet]);
  add(L.location, f.location && f.location.text, [f.location && f.location.snippet]);
  add(L.experience, f.experience && (f.experience.max && f.experience.max > f.experience.min
    ? `${f.experience.min}–${f.experience.max} years` : `${f.experience.min}+ years`), [f.experience && f.experience.snippet]);
  if (f.levels.length) add(L.levels, f.levels.join(', '), [src.levels]);
  const contract = Object.values(f.contract).flat().map((v) => CONTRACT_LABEL[v]);
  add(L.contract, contract.length ? contract.join(', ') : null, [src.contract]);
  add(L.languages, f.languages.length ? f.languages.map((l) =>
    `${l.lang} ${l.level || `(${S.levelUnknown})`}${l.optional ? ` (${S.optional})` : ''}`).join(', ') : null, f.languages.map((l) => l.snippet));
  add(L.visa, f.visa.status === 'none' ? null : S.visaStatus[f.visa.status], [f.visa.snippet]);
  if (f.skills.required.length) add(L.skills, el('div', { class: 'chips' }, f.skills.required.map((x) => el('span', { class: 'chip' }, x))), src.skills);
  if (f.skills.nice.length) add(L.nice, el('div', { class: 'chips' }, f.skills.nice.map((x) => el('span', { class: 'chip nice' }, x))), src.skills);
  return el('div', { class: 'card' }, el('h2', {}, S.facts), dl);
}

// ---------------------------------------------------------------- save for later

/** Folder dropdown + "new folder" box. Saves the choice straight away and calls onPicked(id). */
async function folderPicker(slot, onPicked) {
  const folders = await listFolders();
  const msg = el('span', { class: 'savedmsg small' });
  const pick = async (id) => {
    settings = { ...settings, bookmarkFolderId: id };
    await saveSettings(settings);
    msg.textContent = S.folderSaved;
    setTimeout(() => { msg.textContent = ''; }, 2000);
    onPicked(id);
  };
  const select = el('select', { onchange: (e) => e.target.value && pick(e.target.value) },
    el('option', { value: '' }, S.pickFolder),
    folders.map((f) => el('option', { value: f.id, selected: f.id === settings.bookmarkFolderId }, f.path)));
  const name = el('input', { type: 'text', placeholder: S.newFolderPlaceholder });
  const create = el('button', { class: 'secondary', type: 'button', onclick: async () => {
    const title = name.value.trim();
    if (!title) return name.focus();
    const f = await createFolder(title);
    await pick(f.id);
    folderPicker(slot, onPicked);
  } }, S.createFolder);
  slot.replaceChildren(
    el('div', { class: 'row' }, select, msg),
    el('div', { class: 'row', style: 'margin-top:6px;flex-wrap:nowrap' }, name, create),
  );
}

/** The "Save for later" area under the Verdict. */
async function fillSaveBar(bar, verdict) {
  if (!current) return;
  const page = current.page;
  const url = cleanJobUrl(page.url);
  const draw = async () => {
    const saved = await findSaved(url);
    if (saved) {
      bar.replaceChildren(el('div', { class: 'row' },
        el('span', { class: 'saved' }, S.savedIn(saved.folder || '…')),
        el('button', { class: 'ghost', onclick: async () => { await removeBookmark(saved.id); draw(); } }, S.removeSaved)));
      return;
    }
    const path = settings.bookmarkFolderId ? await folderPath(settings.bookmarkFolderId) : null;
    if (!path) {
      const slot = el('div', {});
      bar.replaceChildren(el('div', { class: 'small' }, settings.bookmarkFolderId ? S.folderMissing : S.chooseFolder), slot);
      folderPicker(slot, () => draw());
      return;
    }
    bar.replaceChildren(el('div', { class: 'row' },
      el('button', { class: 'primary', onclick: async () => {
        await saveJob(settings.bookmarkFolderId, url, bookmarkTitle(page, verdict));
        draw();
      } }, S.saveForLater),
      el('span', { class: 'muted small' }, S.savingTo(path), ' · ',
        el('button', { class: 'link inline', onclick: () => showTab('criteria') }, S.change))));
  };
  try { await draw(); } catch (e) { bar.replaceChildren(); }
}

// ---------------------------------------------------------------- Summary tab

/** Text with the user's Must-have (green) and Deal-breaker (red) words marked. */
function marked(text) {
  const terms = [
    ...[...criteria.mustRequired, ...criteria.mustPreferred].map((t) => ({ p: termPattern(t), cls: 'm-must' })),
    ...criteria.dealBreakers.map((t) => ({ p: termPattern(t), cls: 'm-breaker' })),
  ];
  if (!terms.length) return [text];
  const re = new RegExp(terms.map((t) => `(${t.p})`).join('|'), 'giu');
  const out = [];
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (!m[0]) { re.lastIndex++; continue; }
    const t = terms[m.findIndex((v, i) => i > 0 && v !== undefined) - 1];
    out.push(text.slice(last, m.index), el('mark', { class: t.cls }, m[0]));
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

/** Up to 5 bullets, with "Show all n". */
function bulletList(items) {
  const ul = el('ul', { class: 'bullets' });
  const draw = (all) => {
    ul.replaceChildren(...items.slice(0, all ? items.length : 5).map((t) => el('li', {}, marked(t))));
  };
  draw(false);
  if (items.length <= 5) return ul;
  const more = el('button', { class: 'link more', onclick: () => {
    const open = more.dataset.open === '1';
    draw(!open);
    more.dataset.open = open ? '0' : '1';
    more.textContent = open ? S.showAll(items.length) : S.showLess;
  } }, S.showAll(items.length));
  return el('div', {}, ul, more);
}

function renderSummary() {
  if (!current) {
    if (!summaryView.firstChild) summaryView.replaceChildren(el('div', { class: 'card empty' }, el('p', {}, S.summaryNoScan), scanButton()));
    return;
  }
  const { page } = current;
  const sum = current.summary || (current.summary = buildSummary(page, current.facts));
  const out = [];

  // company and field
  const c = sum.company;
  const boxes = [];
  const chip = (item) => {
    if (!item) return null;
    const { btn, box } = sourceInfo([item.snippet], item.hidden ? S.srcHidden : null);
    if (box) boxes.push(box);
    return el('span', { class: `chip${item.guessed ? ' guess' : ''}`, title: item.guessed ? S.guessed : null },
      item.guessed ? `≈ ${item.text}` : item.text, btn ? ' ' : null, btn);
  };
  const chips = [chip(c.industry), chip(c.size), chip(c.area)].filter(Boolean);
  out.push(el('div', { class: 'card' },
    el('h1', {}, page.title || page.host),
    c.name ? el('div', { class: 'company' }, c.name) : null,
    chips.length ? el('div', { class: 'chips', style: 'margin-top:6px' }, chips) : null,
    boxes,
    chips.some((x) => x.classList.contains('guess')) ? el('div', { class: 'muted small', style: 'margin-top:4px' }, `≈ = ${S.guessed}`) : null));

  if (sum.oneLiner) out.push(el('div', { class: 'card' }, el('h2', {}, S.sum.role), el('p', { class: 'oneliner' }, marked(sum.oneLiner))));

  if (!sum.structured) {
    out.push(el('div', { class: 'notice' }, S.summaryUnstructured));
    if (sum.overview.length) out.push(el('div', { class: 'card' }, el('h2', {}, S.sum.overview), bulletList(sum.overview)));
  }

  const section = (key, items) => out.push(el('div', { class: 'card' }, el('h2', {}, S.sum[key]), bulletList(items)));
  if (sum.responsibilities.length) section('responsibilities', sum.responsibilities);
  if (sum.requirements.length) section('requirements', sum.requirements);
  else if (sum.structured) out.push(el('div', { class: 'card' }, el('h2', {}, S.sum.requirements), el('p', { class: 'muted' }, S.noRequirements)));
  if (sum.nice.length) section('nice', sum.nice);
  if (sum.benefits.length) section('benefits', sum.benefits);
  if (sum.tech.length) out.push(el('div', { class: 'card' }, el('h2', {}, S.sum.tech),
    el('div', { class: 'chips' }, sum.tech.map((t) => el('span', { class: 'chip' }, t)))));

  // process & logistics
  const L = sum.logistics;
  const dl = el('dl', { class: 'facts' });
  const row = (label, value) => value && dl.append(el('dt', {}, label), el('dd', {}, value));
  if (L.steps.length) row(S.logi.steps, el('ul', { class: 'bullets tight' }, L.steps.map((t) => el('li', {}, t))));
  row(S.logi.start, L.start);
  row(S.logi.deadline, L.deadline);
  row(S.logi.contact, L.contact);
  row(S.logi.documents, L.documents);
  const extra = sum.process.filter((p) => !L.steps.includes(p));
  if (dl.childNodes.length || extra.length) {
    out.push(el('div', { class: 'card' }, el('h2', {}, S.sum.process),
      dl.childNodes.length ? dl : null, extra.length ? bulletList(extra) : null));
  }

  summaryView.replaceChildren(...out);
}

// ---------------------------------------------------------------- highlights

function highlightTerms() {
  const terms = [];
  for (const t of [...criteria.mustRequired, ...criteria.mustPreferred]) terms.push({ pattern: termPattern(t), color: COLORS.must, key: `must:${t}` });
  for (const t of criteria.dealBreakers) terms.push({ pattern: termPattern(t), color: COLORS.breaker, key: `breaker:${t}` });
  return terms;
}

async function applyHighlights() {
  if (!current) return;
  const status = (t) => { const s = $('#hlStatus'); if (s) s.textContent = t; };
  const terms = highlightTerms();
  try {
    await inject(here());
    if (!$('#hl').checked) { await call(here(), 'clear'); return status(S.hlOff); }
    const counts = (await call(here(), 'highlight', terms)) || {};
    const n = Object.values(counts).reduce((a, b) => a + b, 0);
    status(!terms.length ? S.hlNoWords : n ? S.hlCount(n) : S.hlNone);
  } catch (e) { status(''); /* page gone or permission ended */ }
}

async function clearHighlights() {
  if (!current) return;
  try { await call(here(), 'clear'); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------- Criteria form

const splitList = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

function importanceSelect(value, onchange) {
  return el('select', { class: 'imp', onchange: (e) => onchange(e.target.value) },
    el('option', { value: 'required', selected: value === 'required' }, S.importance.required),
    el('option', { value: 'preferred', selected: value === 'preferred' }, S.importance.preferred));
}

function fieldHead(label, imp) {
  return el('div', { class: 'fhead' }, el('span', { class: 'flabel' }, label), imp);
}

function renderCriteria() {
  const c = structuredClone(criteria);
  const imp = (key) => importanceSelect(c[key].importance, (v) => { c[key].importance = v; });
  const checks = (options, selected, onToggle) => el('div', { class: 'checks' },
    Object.entries(options).map(([v, label]) => el('label', {},
      el('input', { type: 'checkbox', checked: selected.includes(v), onchange: (e) => onToggle(v, e.target.checked) }), label)));
  const toggle = (arr, v, on) => { const i = arr.indexOf(v); if (on && i < 0) arr.push(v); if (!on && i >= 0) arr.splice(i, 1); };

  const langRows = el('div', {});
  const drawLangs = () => {
    langRows.replaceChildren(...c.languages.spoken.map((s, i) => el('div', { class: 'row', style: 'margin-bottom:4px' },
      el('select', { onchange: (e) => { s.lang = e.target.value; } },
        LANGUAGE_NAMES.map((n) => el('option', { value: n, selected: n === s.lang }, n))),
      el('select', { onchange: (e) => { s.level = e.target.value; } },
        LEVEL_ORDER.map((n) => el('option', { value: n, selected: n === s.level }, n))),
      el('button', { class: 'ghost', type: 'button', onclick: () => { c.languages.spoken.splice(i, 1); drawLangs(); } }, S.remove))));
  };
  drawLangs();

  const savedMsg = el('span', { class: 'savedmsg' });
  const folderSlot = el('div', {});
  folderPicker(folderSlot, () => {});
  const num = (v) => (v === '' || v == null ? null : Number(v));

  criteriaView.replaceChildren(
    el('p', { class: 'muted small' }, S.formIntro),

    el('div', { class: 'field' }, fieldHead(S.salaryMin, imp('salary')),
      el('input', { type: 'number', min: 0, step: 1000, value: c.salary.min ?? '', oninput: (e) => { c.salary.min = num(e.target.value); } })),

    el('div', { class: 'field' }, fieldHead(S.workModes, imp('workMode')),
      checks(S.modes, c.workMode.accepted, (v, on) => toggle(c.workMode.accepted, v, on))),

    el('div', { class: 'field' }, fieldHead(S.locations, imp('location')),
      el('input', { type: 'text', value: c.location.accepted.join(', '), oninput: (e) => { c.location.accepted = splitList(e.target.value); } }),
      el('div', { class: 'hint' }, S.locationsHint)),

    el('div', { class: 'field' }, fieldHead(S.experienceYears, imp('experience')),
      el('input', { type: 'number', min: 0, max: 50, value: c.experience.years ?? '', oninput: (e) => { c.experience.years = num(e.target.value); } }),
      el('div', { class: 'hint' }, S.experienceHint)),

    el('div', { class: 'field' }, fieldHead(S.languagesSpoken, imp('languages')), langRows,
      el('button', { class: 'ghost', type: 'button', onclick: () => {
        const used = c.languages.spoken.map((s) => s.lang);
        c.languages.spoken.push({ lang: LANGUAGE_NAMES.find((n) => !used.includes(n)) || 'English', level: 'B2' });
        drawLangs();
      } }, S.addLanguage)),

    el('div', { class: 'field' }, fieldHead('Visa', imp('visa')),
      el('div', { class: 'checks' }, el('label', {},
        el('input', { type: 'checkbox', checked: c.visa.needed, onchange: (e) => { c.visa.needed = e.target.checked; } }), S.visaNeeded))),

    el('div', { class: 'field' }, fieldHead(S.contracts, imp('contract')),
      checks(S.contractOptions, c.contract.accepted, (v, on) => toggle(c.contract.accepted, v, on)),
      el('div', { class: 'hint' }, S.contractHint)),

    el('div', { class: 'field' }, el('label', {}, S.mustRequired),
      el('input', { type: 'text', value: c.mustRequired.join(', '), oninput: (e) => { c.mustRequired = splitList(e.target.value); } })),
    el('div', { class: 'field' }, el('label', {}, S.mustPreferred),
      el('input', { type: 'text', value: c.mustPreferred.join(', '), oninput: (e) => { c.mustPreferred = splitList(e.target.value); } })),
    el('div', { class: 'field' }, el('label', {}, S.dealBreakers),
      el('input', { type: 'text', value: c.dealBreakers.join(', '), oninput: (e) => { c.dealBreakers = splitList(e.target.value); } }),
      el('div', { class: 'hint' }, S.keywordsHint)),

    el('div', { class: 'field folderfield' }, el('label', {}, S.folderSetting), folderSlot,
      el('div', { class: 'hint' }, S.folderHint)),

    el('div', { class: 'formbar' },
      el('button', { class: 'primary', onclick: async () => {
        await save(c);
        criteria = await load();
        savedMsg.textContent = S.saved;
        setTimeout(() => { savedMsg.textContent = ''; }, 2000);
        render();
      } }, S.save),
      el('button', { class: 'secondary', onclick: async (e) => {
        if (e.target.dataset.armed !== '1') { e.target.dataset.armed = '1'; e.target.textContent = S.resetConfirm2; return; }
        await save(emptyCriteria());
        criteria = await load();
        renderCriteria();
        render();
      } }, S.reset),
      savedMsg),
  );
}

// ---------------------------------------------------------------- tabs & events

function showTab(name) {
  document.querySelectorAll('[role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  scanView.hidden = name !== 'scan';
  summaryView.hidden = name !== 'summary';
  criteriaView.hidden = name !== 'criteria';
  $('#scanTools').hidden = name === 'criteria';
  if (name === 'criteria') renderCriteria();
  else if (name === 'summary') renderSummary();
  else render();
}

async function init() {
  document.querySelector('[data-tab=scan]').textContent = S.tabScan;
  document.querySelector('[data-tab=criteria]').textContent = S.tabCriteria;
  document.querySelector('[data-tab=summary]').textContent = S.tabSummary;
  $('#rescan').textContent = S.rescan;
  $('#hlLabel').textContent = S.highlight;
  document.querySelectorAll('[role=tab]').forEach((b) => b.addEventListener('click', () => {
    // clicking "Scan" while there's nothing scanned scans the current tab
    if ((b.dataset.tab === 'scan' && !scanView.hidden) || (b.dataset.tab === 'summary' && !summaryView.hidden)) {
      if (!current) return onScanClick();
    }
    showTab(b.dataset.tab);
  }));
  $('#rescan').addEventListener('click', onScanClick);
  $('#hl').addEventListener('change', applyHighlights);

  myWindowId = (await chrome.windows.getCurrent()).id;
  criteria = await load();
  settings = await loadSettings();
  const refreshAccess = async () => { boardAccess = await chrome.permissions.contains({ origins: BOARD_ORIGINS }); };
  await refreshAccess();
  chrome.permissions.onAdded.addListener(refreshAccess);
  chrome.permissions.onRemoved.addListener(refreshAccess);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'scan' && msg.windowId === myWindowId) {
      if (!criteriaView.hidden) showTab('scan'); // stay on Summary if that's open
      scan(msg.tabId, { force: true });
    }
  });
  chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
    if (windowId !== myWindowId || (current && current.tabId === tabId)) return;
    if (!criteriaView.hidden) showTab('scan');
    const saved = scans.get(tabId);
    if (saved) { current = saved; renderAll(); } // that tab's earlier scan
    else showMessage(S.newTab, scanButton());
  });
  chrome.tabs.onUpdated.addListener((tabId, info) => {
    const s = scans.get(tabId);
    if (s && (info.url || info.status === 'loading') && !s.stale) {
      s.stale = true;
      if (current === s) renderAll();
    }
  });
  chrome.tabs.onRemoved.addListener((tabId) => { scans.delete(tabId); });

  if (!hasAny(criteria)) { /* first run: Facts only, the notice links to the Criteria tab */ }
  const first = await activeTabId();
  if (first == null) showMessage(S.clickIcon, scanButton()); else scan(first);
}

init();

// Page reader: injected into the current tab only after the user clicks the Job Scan icon.
// Finds the Job Post on the page and returns its text. Also draws and clears highlights.
// Keeps nothing: state lives only in this page until it is reloaded.
(() => {
  const VERSION = 8;
  if (window.__jobScan && window.__jobScan.version === VERSION) return;

  const state = { root: null, extra: [] };
  const txt = (el) => (el ? (el.innerText || '').trim() : '');
  const q = (sel, scope = document) => {
    for (const s of [].concat(sel)) {
      const el = scope.querySelector(s);
      if (el && txt(el)) return el;
    }
    return null;
  };
  const qText = (sel) => txt(q(sel));
  const big = (el) => el && txt(el).length >= 200;

  // Find a job description by its heading ("About the job"), however the page's classes change.
  function byHeading(re) {
    const heads = document.querySelectorAll('h1,h2,h3,h4,strong,span,div');
    for (const h of heads) {
      if (h.children.length > 2) continue;
      const t = txt(h);
      if (t.length > 40 || !re.test(t)) continue;
      let el = h.parentElement;
      for (let i = 0; i < 6 && el; i++, el = el.parentElement) {
        if (txt(el).length > t.length + 300) return el;
      }
    }
    return null;
  }

  // The small block around the title (company, location, tags) found on most boards.
  function titleBlock(h1, root) {
    // the widest block around the title that stays short and doesn't swallow the description
    let best = null;
    let el = h1 && h1.parentElement;
    for (let i = 0; i < 6 && el; i++, el = el.parentElement) {
      if (root && root !== document.body && el.contains(root)) break;
      const n = txt(el).length;
      if (n >= 900) break;
      if (n > txt(h1).length + 15) best = el;
    }
    return best;
  }

  const BOARDS = {
    linkedin: {
      match: (h) => /(^|\.)linkedin\.com$/.test(h),
      title: ['.job-details-jobs-unified-top-card__job-title', '.jobs-unified-top-card__job-title', '.top-card-layout__title', 'h1'],
      desc: ['[id^="JobDetails_AboutTheJob"]', '.jobs-description__content', '#job-details', '.jobs-box__html-content', '.show-more-less-html__markup', '.description__text'],
      heading: /^(about the job|über den job|info zur stelle|stellenbeschreibung|job description)$/i,
      meta: ['.job-details-jobs-unified-top-card__container--two-pane', '.jobs-unified-top-card', '.top-card-layout__entity-info',
        '.job-details-preferences-and-skills', '.job-details-fit-level-preferences', '.description__job-criteria-list'],
      location() {
        const guest = qText('.topcard__flavor--bullet');
        if (guest) return guest;
        const primary = qText(['.job-details-jobs-unified-top-card__primary-description-container', '.job-details-jobs-unified-top-card__tertiary-description-container']);
        return primary ? primary.split(/\s+·\s+/)[0] : null;
      },
      company: () => qText(['.job-details-jobs-unified-top-card__company-name', '.jobs-unified-top-card__company-name', '.topcard__org-name-link', '.topcard__flavor'])
        || (document.title.match(/ at (.+?) (?:—|\|)/) || [])[1]
        || (document.title.split(' | ').length >= 3 ? document.title.split(' | ')[1] : null),
    },
    greenhouse: {
      match: (h) => /greenhouse\.io$/.test(h),
      title: ['.job__title h1', '.app-title', 'h1'],
      desc: ['.job__description', '#content'],
      meta: ['.job__header', '#header'],
      location: () => qText(['.job__location', '#header .location', '.location']),
      company: () => (document.title.match(/ at ([^|]+)$/) || [])[1],
    },
    lever: {
      match: (h) => /(^|\.)lever\.co$/.test(h),
      title: ['.posting-headline h2', 'h2'],
      desc: ['.posting-page .content', '.content'],
      meta: ['.posting-categories'],
      location: () => qText(['.posting-categories .location', '.posting-categories .sort-by-location']),
      company: () => document.title.split(' - ')[0],
    },
    personio: {
      match: (h) => /\.jobs\.personio\.(de|com)$/.test(h),
      title: ['.job-position-title', 'h1'],
      desc: ['.detail-wrapper', 'main'],
      meta: ['.job-header'],
      location() {
        const h = txt(q('.job-header'));
        const t = qText(['.job-position-title', 'h1']);
        const rest = h.replace(t, '').trim().split('\n').map((s) => s.trim()).filter(Boolean);
        return rest[0] || null;
      },
      company: () => (document.title.match(/(?:Jobs at|Jobs bei|Karriere bei) (.+)$/i) || [])[1],
    },
  };

  // Ashby boards are also embedded on company career pages (jobs.ashbyhq.com in an iframe)
  BOARDS.ashby = {
    match: (h) => /(^|\.)ashbyhq\.com$/.test(h),
    title: ['.ashby-job-posting-heading', 'h1'],
    desc: ['[class*="_descriptionText"]', '[class*="description"]'],
    meta: ['[class*="_details"]', '[class*="_left"]'],
    location() {
      const lines = txt(q(['[class*="_details"]', '[class*="_left"]'])).split('\n').map((s) => s.trim()).filter(Boolean);
      const i = lines.findIndex((l) => /^location$/i.test(l));
      return i >= 0 && lines[i + 1] ? lines[i + 1] : null;
    },
    company: () => (document.title.match(/ @ (.+)$/) || [])[1],
  };

  const GENERIC = [
    '[class*="job-description"]', '[id*="job-description"]', '[class*="jobDescription"]', '[class*="JobDescription"]',
    '[data-automation-id="jobPostingDescription"]', '[class*="job-details"]', '[class*="posting"]',
    'article', 'main', '[role="main"]',
  ];
  const JOB_SIGNALS = /responsibilit|requirement|qualification|your profile|what you(?:'ll)? (?:do|bring)|benefits|we offer|apply|aufgaben|dein profil|ihr profil|wir bieten|bewerb|anforderungen/gi;
  const EMBED = /(^|\.)(ashbyhq\.com|greenhouse\.io|lever\.co|personio\.(de|com)|myworkdayjobs\.com|smartrecruiters\.com|recruitee\.com|join\.com|workable\.com)$/i;

  // The date a job was posted: the page's structured data (JobPosting.datePosted, used by most
  // hiring tools), then LinkedIn's own date tag, then any "1 week ago" in the job header.
  // Structured job data many sites publish (schema.org JobPosting): industry and job category.
  function jobData() {
    const find = (o) => {
      if (!o || typeof o !== 'object') return null;
      if (Array.isArray(o)) { for (const x of o) { const d = find(x); if (d) return d; } return null; }
      if (/JobPosting/.test(o['@type'] || '')) return o;
      return find(o['@graph']);
    };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const j = find(JSON.parse(s.textContent));
        if (j) {
          const str = (v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : null);
          return {
            industry: str(j.industry) || str(j.hiringOrganization && j.hiringOrganization.industry),
            category: str(j.occupationalCategory),
            department: str(j.department) || null,
          };
        }
      } catch (e) { /* not JSON */ }
    }
    return null;
  }

  function findPosted(boardName, metaEls) {
    const visit = (o) => {
      if (!o || typeof o !== 'object') return null;
      if (Array.isArray(o)) { for (const x of o) { const d = visit(x); if (d) return d; } return null; }
      if (typeof o.datePosted === 'string') return o.datePosted;
      return visit(o['@graph']);
    };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try { const d = visit(JSON.parse(s.textContent)); if (d) return { date: d.slice(0, 10), text: null, source: 'data' }; } catch (e) { /* not JSON */ }
    }
    if (boardName === 'linkedin') {
      const t = document.querySelector('.top-card-layout__entity-info time, .topcard__flavor-row time, .job-details-jobs-unified-top-card__container--two-pane time');
      if (t && /^\d{4}-\d{2}-\d{2}/.test(t.getAttribute('datetime') || '')) {
        return { date: t.getAttribute('datetime').slice(0, 10), text: txt(t), source: 'page' };
      }
      const g = qText(['.posted-time-ago__text']);
      if (g) return { date: null, text: g, source: 'page' };
    }
    for (const el of metaEls) {
      const seg = txt(el).split(/\s+·\s+|\n/).find((s) => /\bago\b|\bvor\s+\d|\bvor\s+ein|reposted|heute|gestern/i.test(s));
      if (seg) return { date: null, text: seg.trim().slice(0, 60), source: 'page' };
    }
    return null;
  }

  // The location line under the job title, whatever the page's classes: the first piece of the
  // header that reads like a place ("Berlin, Germany", "Berlin Metropolitan Area", "Munich, Bavaria, Germany (Hybrid)").
  const PLACE_PART = "[\\p{Lu}][\\p{L}.'’-]*(?:[ -][\\p{L}.'’-]+){0,3}";
  const PLACE = new RegExp(`^${PLACE_PART}(?:,\\s*${PLACE_PART}){1,2}(?:\\s*\\((?:[Oo]n-?site|[Hh]ybrid|[Rr]emote|[Vv]or [Oo]rt)\\))?$`, 'u');
  const AREA = /^[\p{Lu}][\p{L} .'’-]{1,40}\b(?:Metropolitan Area|Area|Region|Metropolregion)$|^(?:Germany|Deutschland|Austria|Österreich|Switzerland|Schweiz|European Union|Europe|EMEA|DACH|United Kingdom)(?:\s*\((?:On-site|Hybrid|Remote)\))?$/u;
  const NOT_PLACE = /\d|\bago\b|applicant|bewerb|\bvor\b|clicked|apply|save|see who|promoted|reposted|people|followers|employees|hiring|easy|level|time\b|contract|intern|senior|junior|permanent|vollzeit|teilzeit|matches|skills/i;
  function placeFromHeader(text, title, company) {
    const parts = text.split(/\n|\s+·\s+|\s+•\s+|\s{2,}/).map((s) => s.trim()).filter(Boolean);
    for (const s of parts) {
      if (s === title || s === company || s.length > 80 || NOT_PLACE.test(s)) continue;
      if (PLACE.test(s) || AREA.test(s)) return s;
    }
    return null;
  }

  // The element showing the job title, found by its words (for layouts with no heading and scrambled class names).
  function titleByText(title, avoid) {
    if (!title || title.length < 4) return null;
    const want = title.replace(/\s+/g, ' ').trim();
    for (const el of document.querySelectorAll('h1,h2,h3,p,span,div,a,strong')) {
      if (el.children.length > 3 || (avoid && avoid.contains(el))) continue;
      if ((el.textContent || '').replace(/\s+/g, ' ').trim() === want) return el;
    }
    return null;
  }

  function read() {
    const host = location.hostname.replace(/^www\./, '');
    const boardName = Object.keys(BOARDS).find((b) => BOARDS[b].match(host)) || null;
    const board = boardName ? BOARDS[boardName] : null;

    let root = null;
    if (board) {
      for (const s of board.desc) { const el = document.querySelector(s); if (big(el)) { root = el; break; } }
      if (!root && board.heading) root = byHeading(board.heading);
    }
    if (!root) {
      for (const s of GENERIC) {
        const el = [...document.querySelectorAll(s)].find(big);
        if (el) { root = el; break; }
      }
    }
    const usedFallback = !root;
    if (!root) root = document.body;

    const tabTitle = document.title.split(/ \| | — /)[0].replace(/ at [^|]+$/, '').trim();
    const titleEl = (board && q(board.title)) || q('h1') || titleByText(tabTitle, root !== document.body ? root : null);
    const title = txt(titleEl).replace(/\s+/g, ' ').slice(0, 160) || tabTitle || document.title;
    const metaEls = board ? board.meta.map((s) => q(s)).filter(Boolean) : [];
    if (!metaEls.length) { const tb = titleBlock(titleEl, root); if (tb) metaEls.push(tb); }
    const meta = metaEls.map(txt).filter(Boolean).join('\n');
    state.extra = metaEls;
    let loc = null;
    try { loc = board && board.location ? board.location() : null; } catch (e) { loc = null; }
    let company = null;
    try { company = board && board.company ? board.company() : null; } catch (e) { company = null; }
    if (!company) company = document.querySelector('meta[property="og:site_name"]')?.content || null;
    if (company) company = company.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!loc) loc = placeFromHeader(meta, title, company) || placeFromHeader(txt(titleBlock(titleEl, root)), title, company);

    let text = txt(root);
    let source = usedFallback ? 'page' : 'description';
    const sel = String(window.getSelection ? window.getSelection() : '').trim();
    if (sel.length > 150) {
      text = sel;
      source = 'selection';
      const range = window.getSelection().getRangeAt(0);
      let n = range.commonAncestorContainer;
      root = n.nodeType === 1 ? n : n.parentElement;
    }
    state.root = root;

    const signals = (text.match(JOB_SIGNALS) || []).length;
    const path = location.pathname;
    const looksLikeResults = boardName === 'linkedin'
      ? /\/jobs\/(search|collections)/.test(path) && usedFallback
      : false;
    const embeds = [...document.querySelectorAll('iframe[src]')]
      .map((f) => f.src)
      .filter((s) => { try { const u = new URL(s); return u.protocol === 'https:' && EMBED.test(u.hostname); } catch (e) { return false; } })
      .slice(0, 3);

    return {
      posted: (() => { try { return findPosted(boardName, metaEls); } catch (e) { return null; } })(),
      // "About the company" box (LinkedIn): industry, size, description
      companyInfo: qText(['[id^="JobDetails_AboutTheCompany"]', '.jobs-company__box', '.jobs-company']).slice(0, 2000) || null,
      jobData: (() => { try { return jobData(); } catch (e) { return null; } })(),
      url: location.href, inFrame: window.top !== window, host, board: boardName, title, company, meta, location: loc, text: text.slice(0, 60000),
      source, looksLikeJobPost: !looksLikeResults && (source !== 'page' || signals >= 2), looksLikeResults, embeds,
    };
  }

  // ---------------------------------------------------------------- highlights

  function clear() {
    const marks = document.querySelectorAll('mark[data-jobscan]');
    const parents = new Set();
    marks.forEach((m) => { parents.add(m.parentNode); m.replaceWith(document.createTextNode(m.textContent)); });
    parents.forEach((p) => p && p.normalize());
    return marks.length;
  }

  /** terms: [{pattern, color, key}] — patterns are regex sources built by the side panel. */
  function highlight(terms) {
    clear();
    if (!terms || !terms.length) return {};
    const re = new RegExp(terms.map((t) => `(${t.pattern})`).join('|'), 'giu');
    const main = state.root && document.contains(state.root) ? state.root : document.body;
    // description + header blocks, without walking the same text twice
    const roots = [main, ...state.extra.filter((e) => document.contains(e) && !main.contains(e) && !e.contains(main))];
    const nodes = [];
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          const p = n.parentElement;
          if (!p || p.closest('script,style,noscript,textarea,input,select,mark[data-jobscan]')) return NodeFilter.FILTER_REJECT;
          return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      while (walker.nextNode()) nodes.push(walker.currentNode);
    }
    const counts = {};
    for (const node of nodes) {
      const s = node.nodeValue;
      re.lastIndex = 0;
      let m, last = 0, any = false;
      const frag = document.createDocumentFragment();
      while ((m = re.exec(s))) {
        if (!m[0]) { re.lastIndex++; continue; }
        any = true;
        const t = terms[m.findIndex((v, i) => i > 0 && v !== undefined) - 1];
        frag.append(s.slice(last, m.index));
        const mark = document.createElement('mark');
        mark.dataset.jobscan = t.key;
        mark.textContent = m[0];
        mark.style.cssText = `background:${t.color};color:#111;border-radius:3px;padding:0 2px;box-shadow:0 0 0 1px rgba(0,0,0,.12)`;
        frag.append(mark);
        counts[t.key] = (counts[t.key] || 0) + 1;
        last = m.index + m[0].length;
      }
      if (any) { frag.append(s.slice(last)); node.replaceWith(frag); }
    }
    return counts;
  }

  function flash(el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const old = el.style.outline;
    el.style.outline = '3px solid #2563eb';
    el.style.outlineOffset = '2px';
    setTimeout(() => { el.style.outline = old; }, 1600);
  }

  const cursor = {};
  /** Scroll to the next highlight for a key (cycles). */
  function jumpToKey(key) {
    const marks = [...document.querySelectorAll('mark[data-jobscan]')].filter((m) => m.dataset.jobscan === key);
    if (!marks.length) return false;
    cursor[key] = ((cursor[key] ?? -1) + 1) % marks.length;
    flash(marks[cursor[key]]);
    return true;
  }

  /** Scroll to the element containing a snippet of text. */
  function jumpToText(snippet) {
    const needle = snippet.replace(/^…|…$/g, '').replace(/\s+/g, ' ').trim().slice(0, 50).toLowerCase();
    if (!needle) return false;
    const root = state.root && document.contains(state.root) ? state.root : document.body;
    const scopes = [root, document.body];
    for (const scope of scopes) {
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT);
      let best = null;
      while (walker.nextNode()) {
        const el = walker.currentNode;
        if (el.closest('script,style')) continue;
        const t = (el.textContent || '').replace(/\s+/g, ' ').toLowerCase();
        if (t.includes(needle)) best = el; // deepest match wins (walker goes depth-first)
      }
      if (best) { flash(best); return true; }
    }
    return false;
  }

  window.__jobScan = { version: VERSION, read, highlight, clear, jumpToKey, jumpToText };
})();

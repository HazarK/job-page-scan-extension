// Save for later: puts a Job Post into a bookmark folder the user picked (see docs/adr/0001, amendment).
// Job Scan keeps only the folder id; the bookmarks themselves live in Chrome's bookmarks.

export const SETTINGS_KEY = 'settings';

export async function loadSettings() {
  const got = await chrome.storage.local.get(SETTINGS_KEY);
  return { bookmarkFolderId: null, ...(got[SETTINGS_KEY] || {}) };
}

export async function saveSettings(s) {
  await chrome.storage.local.set({ [SETTINGS_KEY]: s });
}

// ---------------------------------------------------------------- pure helpers (tested in Node)

const TRACKING = /^(utm_|trk|tracking|refid|ebp$|origin$|ref$|refs$|source$|src$|gh_src$|lever-|lipi$|midtoken$|midsig$|fbclid$|gclid$|mc_|_hs|ga_|position$|pagenum$|from$|sid$)/i;

/** A stable, tracking-free link to the job. LinkedIn search links become /jobs/view/<id>/. */
export function cleanJobUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return raw; }
  if (/(^|\.)linkedin\.com$/i.test(u.hostname)) {
    const id = u.searchParams.get('currentJobId') || (u.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{5,})/) || [])[1];
    if (id) return `https://www.linkedin.com/jobs/view/${id}/`;
  }
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hash = '';
  return u.toString();
}

const VERDICT_PREFIX = { fits: '✓ Fits', partly: '≈ Partly fits', no: '✗ Doesn’t fit' };

/** "✓ Fits · Product Analyst Lead – Yazio" */
export function bookmarkTitle(page, verdict) {
  const job = [page.title, page.company].filter(Boolean).join(' – ') || page.host;
  return [verdict ? VERDICT_PREFIX[verdict] : null, job].filter(Boolean).join(' · ').slice(0, 200);
}

// ---------------------------------------------------------------- Chrome bookmarks

/** Every bookmark folder, with a readable path like "Bookmarks bar / Jobs". */
export async function listFolders() {
  const [root] = await chrome.bookmarks.getTree();
  const out = [];
  const walk = (node, path) => {
    for (const c of node.children || []) {
      if (c.url) continue;
      const p = path ? `${path} / ${c.title}` : c.title;
      out.push({ id: c.id, path: p });
      walk(c, p);
    }
  };
  walk(root, '');
  return out;
}

export async function folderPath(id) {
  const names = [];
  let cur = id;
  try {
    while (cur && cur !== '0') {
      const [n] = await chrome.bookmarks.get(cur);
      if (!n || n.url) break;
      names.unshift(n.title);
      cur = n.parentId;
    }
  } catch (e) { return null; } // folder was deleted
  return names.join(' / ') || null;
}

/** New folder under "Other bookmarks". */
export async function createFolder(name) {
  const [root] = await chrome.bookmarks.getTree();
  const parent = (root.children && (root.children[1] || root.children[0])) || root;
  return chrome.bookmarks.create({ parentId: parent.id, title: name });
}

/** Is this job already bookmarked anywhere? Returns { id, folder } or null. */
export async function findSaved(url) {
  const hits = await chrome.bookmarks.search({ url });
  if (!hits.length) return null;
  return { id: hits[0].id, folder: await folderPath(hits[0].parentId) };
}

export async function saveJob(folderId, url, title) {
  return chrome.bookmarks.create({ parentId: folderId, url, title });
}

export async function removeBookmark(id) {
  await chrome.bookmarks.remove(id);
}

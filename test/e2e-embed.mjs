// Embedded job test: a careers page that shows an Ashby job in an iframe.
// Runs twice: with access to the Ashby frame, and without (only the careers site).
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [chromePath, outDir = '/tmp'] = process.argv.slice(2);
const PAGE = 'https://www.acme-example.com/en/open-positions?utm_source=x&ashby_jid=123';

async function run(label, hostPerms) {
  const ext = mkdtempSync(join(tmpdir(), 'jobscan-'));
  cpSync(root, ext, { recursive: true, filter: (p) => !p.includes('/test') });
  const m = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
  m.host_permissions = hostPerms;
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(m));
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'prof-')), {
    executablePath: chromePath, headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const html = (f) => ({ contentType: 'text/html; charset=utf-8', body: readFileSync(join(root, 'test/fixtures', f), 'utf8') });
  await ctx.route((u) => u.hostname === 'www.acme-example.com', (r) => r.fulfill(html('careers.html')));
  await ctx.route((u) => u.hostname === 'jobs.ashbyhq.com', (r) => r.fulfill(html('ashby.html')));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  await sw.evaluate(() => chrome.storage.local.set({ criteria: {
    workMode: { accepted: ['remote'], importance: 'required' }, contract: { accepted: ['fulltime'], importance: 'required' },
    location: { accepted: ['Germany'], importance: 'required' }, mustRequired: ['SQL'],
  } }));
  const panel = await ctx.newPage();
  await panel.setViewportSize({ width: 380, height: 1000 });
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  const job = await ctx.newPage();
  await job.goto(PAGE);
  await job.waitForTimeout(500);
  await sw.evaluate(async () => {
    const t = (await chrome.tabs.query({})).find((x) => x.url && x.url.includes('acme-example'));
    chrome.runtime.sendMessage({ type: 'scan', tabId: t.id, windowId: t.windowId });
  });
  await panel.waitForTimeout(1200);
  const out = await panel.evaluate(() => ({
    header: document.querySelector('.card .muted')?.innerText,
    verdict: document.querySelector('.verdict')?.innerText,
    notice: document.querySelector('.notice')?.innerText.replace(/\n+/g, ' / '),
    results: [...document.querySelectorAll('.result')].map((r) => r.innerText.split('\n').slice(0, 3).join(' ')),
    hl: document.querySelector('#hlStatus')?.innerText,
    posted: [...document.querySelectorAll('.facts dt')].find((d) => d.innerText === 'Posted')?.nextElementSibling.innerText,
  }));
  const marks = await job.frames().find((f) => f.url().includes('ashbyhq'))?.evaluate(() => document.querySelectorAll('mark[data-jobscan]').length);
  console.log(`\n== ${label}\n`, JSON.stringify(out, null, 1), '\nmarks in Ashby frame:', marks);
  await panel.screenshot({ path: join(outDir, `embed-${label}.png`), fullPage: true });
  await ctx.close();
}

await run('with-access', ['<all_urls>']);
await run('without-access', ['https://www.acme-example.com/*']);

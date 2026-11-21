// Browser test: loads the extension in Chrome, serves sample job pages at their real board
// addresses, triggers a scan the same way the toolbar click does, and screenshots the side panel.
// Usage: node test/e2e.mjs <path-to-chrome> <out-dir>
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [chromePath, outDir = '/tmp'] = process.argv.slice(2);

// Test copy: host access replaces the toolbar click, which automation can't press.
const ext = mkdtempSync(join(tmpdir(), 'jobscan-'));
cpSync(root, ext, { recursive: true, filter: (p) => !p.includes('/test') && !p.includes('node_modules') });
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
manifest.host_permissions = ['<all_urls>'];
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'prof-')), {
  executablePath: chromePath, headless: true,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  viewport: { width: 1100, height: 900 },
});
const fixtures = {
  'https://jobs.lever.co/acme/123': 'lever.html',
  'https://www.linkedin.com/jobs/view/4490318134/': 'linkedin-signedin.html',
  'https://www.linkedin.com/jobs/search-results/?currentJobId=4491925737&eBP=abc&trackingId=xyz&keywords=PM': 'linkedin.html',
};
for (const [url, file] of Object.entries(fixtures)) {
  const path = new URL(url).pathname;
  await ctx.route((u) => u.pathname === path, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(join(root, 'test/fixtures', file), 'utf8') }));
}

let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;

await sw.evaluate(() => chrome.storage.local.set({
  criteria: {
    salary: { min: 70000, importance: 'required' },
    workMode: { accepted: ['remote', 'hybrid'], importance: 'required' },
    location: { accepted: ['Berlin'], importance: 'required' },
    experience: { years: 3, importance: 'preferred' },
    languages: { spoken: [{ lang: 'English', level: 'C2' }, { lang: 'German', level: 'B2' }], importance: 'required' },
    visa: { needed: false, importance: 'required' },
    contract: { accepted: ['fulltime', 'permanent'], importance: 'preferred' },
    mustRequired: ['SQL'], mustPreferred: ['Looker', 'Hamburg'], dealBreakers: ['on-call'],
  },
}));

const panel = await ctx.newPage();
const jobPages = {};
await panel.setViewportSize({ width: 380, height: 1100 });
await panel.goto(`chrome-extension://${id}/sidepanel.html`);
const errors = [];
panel.on('pageerror', (e) => errors.push(e.message));

for (const [url] of Object.entries(fixtures)) {
  const job = await ctx.newPage();
  await job.goto(url);
  jobPages[url] = job;
  const name = url.includes('lever') ? 'lever' : url.includes('4490318134') ? 'linkedin-signedin' : 'linkedin';
  const { tabId, windowId } = await sw.evaluate(async (u) => {
    const [t] = (await chrome.tabs.query({})).filter((x) => x.url === u);
    return { tabId: t.id, windowId: t.windowId };
  }, url);
  await sw.evaluate(({ tabId, windowId }) => chrome.runtime.sendMessage({ type: 'scan', tabId, windowId }), { tabId, windowId });
  await panel.waitForSelector('.facts', { timeout: 5000 });
  await panel.waitForTimeout(400);
  const summary = await panel.evaluate(() => ({
    verdict: document.querySelector('.verdict')?.innerText,
    results: [...document.querySelectorAll('.result')].map((r) => r.querySelector('.rlabel').innerText.split('\n')[0] + ' ' + r.querySelector('.icon').innerText + ' ' + r.querySelector('.rdetail').innerText),
    facts: document.querySelector('.facts').innerText.replace(/\n/g, ' | '),
    posted: [...document.querySelectorAll('.facts dt')].find((d) => d.innerText === 'Posted')?.nextElementSibling.innerText,
    hlStatus: document.querySelector('#hlStatus')?.innerText,
  }));
  const marks = await job.evaluate(() => [...document.querySelectorAll('mark[data-jobscan]')].map((m) => m.textContent));
  console.log(`\n== ${name}\n`, JSON.stringify(summary, null, 1), '\nhighlights:', marks);
  await panel.screenshot({ path: join(outDir, `panel-${name}.png`), fullPage: true });
  await job.screenshot({ path: join(outDir, `page-${name}.png`) });
}

// Save for later on the last scanned job (LinkedIn search link)
await panel.waitForSelector('.savebar select');
console.log('\nsave bar before folder:', await panel.locator('.savebar').innerText());
await panel.fill('.savebar input[type=text]', 'Jobs to apply');
await panel.click('.savebar button:has-text("Create")');
await panel.waitForSelector('.savebar button:has-text("Save for later")');
console.log('save bar ready:', (await panel.locator('.savebar').innerText()).replace(/\n/g, ' '));
await panel.click('.savebar button:has-text("Save for later")');
await panel.waitForSelector('.savebar .saved');
console.log('after save:', (await panel.locator('.savebar').innerText()).replace(/\n/g, ' '));
const bms = await sw.evaluate(async () => (await chrome.bookmarks.search({ query: 'linkedin' })).map((b) => ({ title: b.title, url: b.url })));
console.log('bookmarks:', bms);
// rescan: duplicate check should still say saved
await sw.evaluate(async () => {
  const t = (await chrome.tabs.query({})).find((x) => x.url && x.url.includes('search-results'));
  chrome.runtime.sendMessage({ type: 'scan', tabId: t.id, windowId: t.windowId });
});
await panel.waitForTimeout(800);
console.log('after rescan:', (await panel.locator('.savebar').innerText()).replace(/\n/g, ' '));
await panel.screenshot({ path: join(outDir, 'panel-saved.png'), fullPage: false });

// Switching tabs: a scanned tab shows its own results straight away; an unscanned one offers Scan
const leverUrl = Object.keys(fixtures).find((u) => u.includes('lever'));
const activate = (part) => sw.evaluate(async (p) => {
  const t = (await chrome.tabs.query({})).find((x) => x.url && x.url.includes(p));
  await chrome.tabs.update(t.id, { active: true });
}, part);
await activate('lever');
await panel.waitForTimeout(400);
console.log('\nback on lever tab:', await panel.locator('#scanView h1').innerText(), '|', await panel.locator('.verdict').innerText());
await activate('search-results');
await panel.waitForTimeout(400);
console.log('back on linkedin tab:', await panel.locator('#scanView h1').innerText(), '|', await panel.locator('.verdict').innerText());
const fresh = await ctx.newPage();
await ctx.route((u) => u.pathname === '/careers/new', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(join(root, 'test/fixtures/lever.html'), 'utf8') }));
await fresh.goto('https://jobs.lever.co/careers/new');
await activate('careers/new');
await panel.waitForSelector('.empty button');
console.log('unscanned tab:', (await panel.locator('#scanView').innerText()).replace(/\n/g, ' '));
await panel.click('.empty button');
await panel.waitForSelector('.facts');
console.log('after Scan click:', await panel.locator('#scanView h1').innerText(), '|', await panel.locator('#hlStatus').innerText());
await activate('lever.co/acme');
await panel.waitForTimeout(400);
console.log('lever tab still remembered:', await panel.locator('#scanView h1').innerText());
await panel.screenshot({ path: join(outDir, 'panel-after-switch.png') });

// Summary tab on the signed-in LinkedIn job
await activate('4490318134');
await panel.waitForTimeout(300);
await panel.click('[data-tab=summary]');
await panel.waitForSelector('#summaryView .card');
console.log('\nsummary:', (await panel.locator('#summaryView').innerText()).replace(/\n+/g, ' | ').slice(0, 900));
const chipInfo = panel.locator('#summaryView .chip .infobtn');
console.log('summary ⓘ count:', await chipInfo.count());
await chipInfo.first().click();
console.log('summary ⓘ box:', await panel.locator('#summaryView .srcbox:not([hidden])').innerText());
await panel.screenshot({ path: join(outDir, 'panel-summary.png'), fullPage: true });
await activate('lever.co/acme');
await panel.waitForTimeout(300);
console.log('summary after tab switch:', (await panel.locator('#summaryView h1').innerText()));
await panel.click('[data-tab=scan]');
const infos = panel.locator('#scanView .facts .infobtn');
console.log('facts ⓘ count:', await infos.count());
await infos.nth(1).click();
console.log('open box:', (await panel.locator('#scanView .srcbox:not([hidden])').innerText()).replace(/\n/g, ' '));
await infos.nth(2).click();
console.log('boxes open after 2nd click:', await panel.locator('#scanView .srcbox:not([hidden])').count(), '|', (await panel.locator('#scanView .srcbox:not([hidden])').innerText()).replace(/\n/g, ' '));
await panel.locator('#scanView .facts').screenshot({ path: join(outDir, 'panel-facts-info.png') });

// Criteria tab
await panel.click('[data-tab=criteria]');
await panel.screenshot({ path: join(outDir, 'panel-criteria.png'), fullPage: true });
console.log('\npage errors:', errors);
await ctx.close();
rmSync(ext, { recursive: true, force: true });

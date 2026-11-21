import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanJobUrl, bookmarkTitle } from '../src/bookmarks.js';

test('LinkedIn search link becomes a clean job link', () => {
  assert.equal(
    cleanJobUrl('https://www.linkedin.com/jobs/search-results/?currentJobId=4491925737&eBP=abc&refId=x&trackingId=y&keywords=PM&geoId=1'),
    'https://www.linkedin.com/jobs/view/4491925737/');
  assert.equal(cleanJobUrl('https://de.linkedin.com/jobs/view/product-analyst-lead-at-yazio-4491925737?trk=public'),
    'https://www.linkedin.com/jobs/view/4491925737/');
});

test('tracking removed, needed params kept', () => {
  assert.equal(cleanJobUrl('https://acme.com/careers?gh_jid=123&gh_src=abc&utm_source=li#apply'), 'https://acme.com/careers?gh_jid=123');
  assert.equal(cleanJobUrl('https://jobs.lever.co/acme/1?lever-source=LinkedIn'), 'https://jobs.lever.co/acme/1');
});

test('bookmark name has Verdict, title and company', () => {
  assert.equal(bookmarkTitle({ title: 'Product Analyst Lead', company: 'Yazio' }, 'fits'), '✓ Fits · Product Analyst Lead – Yazio');
  assert.equal(bookmarkTitle({ title: 'PM', company: null, host: 'x.com' }, null), 'PM');
});

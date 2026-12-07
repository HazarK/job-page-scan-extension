# Job Scan

A Chrome extension that reads the job post you're looking at **when you click its icon**, and tells you whether it fits your Criteria. It saves nothing about the jobs you scan unless you click **Save for later**, which adds a normal Chrome bookmark. Only your Criteria and your chosen bookmark folder are saved, in this browser. See `CONTEXT.md` for the terms and `docs/adr/` for the decisions behind it.

## Install (personal use)

1. Download or clone this repo somewhere you'll keep it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the folder you downloaded (`job-page-scan-extension`).
4. Pin it: click the puzzle icon in the toolbar → pin **Job Scan**.

After changing any file, press the ↻ reload button on the Job Scan card in `chrome://extensions`.

## Use

1. Open a job post (LinkedIn, Personio, Greenhouse, Lever, Ashby, or any company careers page).
2. Click the **Job Scan** icon. The side panel opens and scans that page.
3. Open the **Criteria** tab to set what you need. Each Condition can be *Required* or *Preferred*.
4. Open the **Summary** tab for the short version of the job: company, industry and area, the role in one line, what you'll do, requirements, nice-to-haves, concrete benefits, tech stack, and process details. Up to 5 bullets per section, with "Show all".
5. Click **Show on page** next to any result to jump to the sentence it came from.
6. Click **Save for later** to bookmark the job. The first time, pick or create a bookmark folder; change it any time at the bottom of the Criteria tab.

Saved bookmarks get a clean link (LinkedIn search links become `linkedin.com/jobs/view/<id>`, tracking removed) and a name like `✓ Fits · Product Analyst Lead – Yazio`. If a job is already bookmarked, the panel says where, with a Remove button.

Permissions: read the current tab (only after you click), optional access to job boards and hiring tools (asked the first time you press Scan in the panel or allow embedded jobs), show the side panel, store your Criteria, and add bookmarks (Chrome shows this as "Read and change your bookmarks").

Tips:
- On LinkedIn, the job you've opened in the search results is scanned.
- If a site isn't read well, **select the job description text** first, then click the icon.
- Several jobs open? Scan each tab once; switching tabs then shows that tab's results straight away. They're kept only while the panel is open. An unscanned tab shows **Scan this page**.
- On a new tab, press **Scan this page** in the panel. The first time, Chrome asks to let Job Scan read LinkedIn, Greenhouse, Lever and Personio; after that the button works on those sites. On other sites, click the toolbar icon instead (Chrome's rule). Job Scan still only reads a page when you press Scan or the icon.
- Company career pages often show the job in a box from a hiring tool (Ashby, Greenhouse, Lever, Workday…). The first time, the panel asks you to **Allow reading embedded jobs**; after that it reads the job inside the box, and bookmarks keep the company page address.
- Not sure an answer is right? Click the **ⓘ** next to any Fact or Summary chip to see the sentence it came from, and **Show on page** to jump to it.
- The Facts show when the job was **posted** and how old it is. A ≈ means it was estimated from "1 week ago"-style wording; "reposted" means the job was put up again.
- Highlights mark your Must-have (green) and Deal-breaker (red) words in the job and its header. The panel shows how many were found.

## How the Verdict works

- **Doesn't fit**: a Required Criterion is missed, or a Deal-breaker word appears.
- **Partly fits**: a Preferred Criterion is missed, or you're within 2 years of the experience asked.
- **Fits**: everything checked passes.
- **Unknown**: the post doesn't say. It never lowers the Verdict but is counted ("Fits · 2 unknown").

Rules in short:
- **Salary**: passes if the top of the range reaches your minimum. Monthly ×12 (×13 if a 13th salary is mentioned), hourly × 40 h × 52. Other currencies count as Unknown.
- **Languages**: post wording is read as a level ("fluent", "verhandlungssicher" ≈ C1; "native" ≈ C2; "good" ≈ B2; "basic" ≈ A2). Languages marked "a plus" don't count against you.
- **Location**: also checks remote jobs limited to a region ("remote, open to candidates in Germany or Spain").
- **Contract**: full-/part-time and permanent/fixed-term are checked separately. Freelance, internship and working student only pass if you tick them.
- **Deal-breakers**: always shown with the sentence, since "no overtime" also contains "overtime".

## Development

```
npm test                                # Facts, Verdict and bookmark unit tests (Node 20+)
node test/e2e.mjs <chrome> <dir>        # loads the extension in Chrome: scans, highlights, tabs, Save for later
node test/e2e-embed.mjs <chrome> <dir>  # an Ashby job embedded in a careers page, with and without access
```

The browser tests use a copy of the extension with site access added, because automation can't click the toolbar icon. They need Playwright and a Chrome build that allows `--load-extension` (e.g. Chrome for Testing).

Structure:
- `background.js`: opens the side panel on icon click
- `page/reader.js`: injected into the page on click; finds the job text, draws highlights
- `src/facts.js`: reads Facts from the text
- `src/verdict.js`: judges Facts against Criteria
- `src/criteria.js`: Criteria storage
- `src/summary.js`: builds the Summary from the post's sections
- `src/bookmarks.js`: Save for later (folder setting, clean links, bookmark names)
- `src/strings.js`: all interface text, for adding German later
- `sidepanel.*`: the panel UI

See `CHANGELOG.md` for what changed in each version, `CONTEXT.md` for the glossary and `docs/adr/` for decisions. The product requirements document is kept separately: https://claude.ai/artifact/Gb3wnXKWR5yPRYyit86Vgu

# Job Scan

**One click on a job post tells you whether it fits you, and shows the sentence behind every answer.**
A Chrome extension that runs entirely in your browser and stores nothing about the jobs you look at.
I built it for my own job search and use it daily. **[Download v0.7.0](https://github.com/HazarK/job-page-scan-extension/releases/latest)** and install it in about a minute ([how](#install-about-1-minute)).

## The problem

Job posts bury the facts that decide whether to apply (salary, remote or not, language level, visa, contract type) in long text, and every job board lays them out differently. Checking each post against the same personal requirements is slow and repetitive, especially when searching in Germany across English and German posts.

## What it does

- **Verdict in one click:** *Fits*, *Partly fits* or *Doesn't fit*, judged against your own Criteria (salary, work mode, location, experience, languages, visa, contract), each marked Required or Preferred.
- **Summary:** the post cut down to the role, requirements, concrete benefits, tech stack and interview process, in English or German posts.
- **Answers you can check:** every fact has an ⓘ that shows the sentence it was read from, and **Show on page** jumps to it. Must-have and Deal-breaker words are highlighted in the post.

Works on LinkedIn, Personio, Greenhouse, Lever, Ashby and jobs embedded in company career pages, and on any other site with less precision.

<table>
  <tr>
    <td align="center"><img src="docs/images/scan-panel.png" width="320" alt="Job Scan side panel: a Product Manager post rated Fits, with the Criteria it met and the Facts read from the post, each with an ⓘ for its source sentence"></td>
    <td align="center"><img src="docs/images/criteria-panel.png" width="320" alt="Criteria tab: minimum salary, work modes, locations, experience, languages, visa and contract types, each set to Required or Preferred"></td>
  </tr>
  <tr>
    <td align="center"><sub>A scan: Verdict, your Criteria, and the Facts with their sources (ⓘ)</sub></td>
    <td align="center"><sub>Criteria: each one Required or Preferred, saved only in your browser</sub></td>
  </tr>
</table>

## Key product decisions

| Decision | Chosen | Instead of | Why |
| --- | --- | --- | --- |
| How posts are read | Keyword rules | AI | Job text never leaves the browser, and every answer can point to its sentence (see below) |
| What is stored | Your Criteria only | Job history | Privacy by default; history only ever as an opt-in ([ADR 0001](docs/adr/0001-store-nothing-about-job-posts-by-default.md)) |
| Scope | Single job posts | Search result lists | Do one job well before filtering many |
| When the post doesn't say | Counted as Unknown, never lowers the Verdict | Treated as a miss | Many posts leave out salary or visa; a miss would hide good jobs |
| Importance | Required or Preferred per Criterion | All equal | A missing nice-to-have shouldn't rule a job out |

The full reasoning, rules and decision log are in the **[product requirements document](docs/PRD.md)**.

## Why rules, not AI (yet)

Reading with rules keeps every job post on your computer, costs nothing, answers instantly and makes each answer traceable to a sentence. The trade-off is that rules can't read meaning: "no overtime" still contains "overtime", so Deal-breakers always show their sentence for you to judge. The roadmap adds AI as an opt-in **Deep Scan**, preferably with Chrome's on-device model so the text still doesn't leave the browser.

## How it was built

- **Ten releases, each driven by real use** ([changelog](CHANGELOG.md)). For example: LinkedIn's signed-in layout has no title heading and scrambled class names, so v0.5.1–0.5.2 find the job header and location by their shape instead of the page's code.
- **Tested:** 17 unit tests for the Facts, Verdict rules, Summary and bookmarks, plus 2 browser tests that load the extension in Chrome.
- **Privacy and security by design:** no server, no network calls, no third-party libraries; a page is read only after a click. A security review checked for remote code and HTML injection and tested 60,000-character hostile inputs.
- **Shared language:** the same terms are used in the code, the interface and the docs ([glossary](CONTEXT.md)).

---

## Install (about 1 minute)

1. Download **job-scan-0.7.0.zip** from the [latest release](https://github.com/HazarK/job-page-scan-extension/releases/latest) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped `job-scan` folder.
4. Pin it: click the puzzle icon in the toolbar → pin **Job Scan**.

Working on the code instead? Clone this repo and choose its folder in step 3. After changing any file, press the ↻ reload button on the Job Scan card in `chrome://extensions`.

## Use

1. Open a job post (LinkedIn, Personio, Greenhouse, Lever, Ashby, or any company careers page).
2. Click the **Job Scan** icon. The side panel opens and scans that page.
3. Open the **Criteria** tab to set what you need. Each Condition can be *Required* or *Preferred*.
4. Open the **Summary** tab for the short version of the job: company, industry and area, the role in one line, what you'll do, requirements, nice-to-haves, concrete benefits, tech stack, and process details. Up to 5 bullets per section, with "Show all".
5. Click **Show on page** next to any result to jump to the sentence it came from.
6. Click **Save for later** to bookmark the job. The first time, pick or create a bookmark folder; change it any time at the bottom of the Criteria tab.

Saved bookmarks get a clean link (LinkedIn search links become `linkedin.com/jobs/view/<id>`, tracking removed) and a name like `✓ Fits · Product Analyst Lead – Example GmbH`. If a job is already bookmarked, the panel says where, with a Remove button.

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
npm test                                # 17 unit tests: Facts, Verdict rules, Summary, bookmarks (Node 20+)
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

See [`CHANGELOG.md`](CHANGELOG.md) for what changed in each version, [`CONTEXT.md`](CONTEXT.md) for the glossary, [`docs/adr/`](docs/adr/) for decisions and [`docs/PRD.md`](docs/PRD.md) for the product requirements.

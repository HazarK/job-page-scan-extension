# Job Scan — Product Requirements

_Written by Hazar Kamar, 21 Nov 2026, alongside the build. Describes version 0.7.0._

## Overview

Job Scan is a Chrome extension that, when you click it, reads the job post you are looking at and tells you whether it fits you: a Verdict (Fits, Partly fits, Doesn't fit) with the reasons, plus the key facts of the job.

**Problem.** Job posts bury the facts that decide whether to apply (salary, remote or not, language level, visa, contract type) in long text, and every board lays them out differently. Checking each post against the same personal requirements is slow and repetitive.

**Who it's for.** First a personal tool for one job seeker searching in Germany, in English and German posts; built so it can be published on the Chrome Web Store later.

**Status.** Version 0.7.0, loaded unpacked in Chrome. Works on LinkedIn, Personio, Greenhouse, Lever and Ashby, on jobs embedded in company career pages, and on any other site with less precision.

## Goals and non-goals

The goal is a yes/no on a job in one click, without giving up privacy.

**Goals**

- One click on a Job Post gives a Verdict with reasons and the Facts.
- Judge posts against the user's own Criteria, with each Criterion Required or Preferred.
- Read English and German posts.
- Store nothing about the jobs scanned; run entirely in the browser.
- Save a job for later into a bookmark folder the user picks.

**Non-goals (for now)**

- Results Pages: filtering or hiding listings in a search list.
- Red flags ("we're a family", "fast-paced"): dropped by the user.
- AI reading of posts: possible later as an opt-in Deep Scan.
- Job history, application tracking, more than one set of Criteria.
- A German interface (all text kept in one file so it can be added).

## Core concepts

These terms are used the same way in the code, the interface and this document (full glossary: [`CONTEXT.md`](../CONTEXT.md)).

| Term | Meaning |
| --- | --- |
| Job Post | One job listing with its full description. A LinkedIn search with a job open counts as one. |
| Embedded Job Post | A Job Post shown inside a box from a hiring tool (e.g. Ashby) on a company's careers page. |
| Results Page | A list of many jobs. Out of scope. |
| Scan | One reading of the current Job Post, started only by the user. |
| Facts | What a Scan reads from any post: salary, work mode, location, experience, languages, contract, visa, skills. |
| Criteria | The user's requirements: Conditions plus Keywords. The only thing stored. |
| Condition | A Criterion about a fact: minimum salary, work modes, locations, years of experience, languages, visa, contract types. |
| Keyword | A word the user cares about: a Must-have should appear, a Deal-breaker should not. |
| Importance | Required (a miss means Doesn't fit) or Preferred (a miss means at most Partly fits). |
| Unknown | The post doesn't say. Never lowers the Verdict but is counted. |
| Verdict | Fits, Partly fits or Doesn't fit, with reasons and the number of Unknowns. |
| Saved Job | A Chrome bookmark the user created with Save for later. |
| Summary | The post cut down to its sections: company and field, role, responsibilities, requirements, nice-to-haves, benefits, tech, process. |
| Field of Work | The company's Industry and the job's Area, from the page or guessed (≈). |

## User flows

The main flow is four steps from opening a job to its Verdict; from there the user edits Criteria, switches tabs or saves the job.

```mermaid
flowchart TD
    A["Open a job post<br/>On LinkedIn, Ashby, Greenhouse or any site"] --> B["Click the icon or Scan this page<br/>Nothing is read until you do this"]
    B --> C["Panel reads the job<br/>Also the job box inside a careers page"]
    C --> D["Verdict, Criteria results, Facts<br/>Must-haves and Deal-breakers highlighted"]
    D --> E["Edit Criteria<br/>The Verdict updates without a rescan"]
    D --> F["Switch tabs<br/>Each tab keeps its own scan; new tab: Scan"]
    D --> G["Save for later<br/>Bookmark in your chosen folder"]
```

First use adds two one-time steps: setting Criteria (without them the panel shows Facts only) and picking a bookmark folder on the first Save for later. Chrome asks once for site access the first time **Scan this page** or **Allow reading embedded jobs** is pressed.

## Functional requirements

Every Condition is judged pass, near, miss or Unknown; a Required miss or a found Deal-breaker means Doesn't fit, a Preferred miss or a near means Partly fits.

**Condition rules**

| Condition | User sets | Passes when | Unknown when |
| --- | --- | --- | --- |
| Salary | Minimum yearly gross, € | Top of the range reaches the minimum. Monthly ×12 (×13 if a 13th salary is mentioned), hourly × 40 h × 52. Budgets and allowances are ignored. | No salary, or a currency other than euro |
| Work mode | Accepted: Remote, Hybrid, On-site | The post offers one accepted mode. "Work from anywhere 30 days a year" is not Remote. | Not stated |
| Location | Accepted cities, countries, regions | Job location matches, or a remote job is open to an accepted region. Aliases: Munich = München, Germany = Deutschland. | No location found |
| Experience | Your years | You have at least the years asked; up to 2 fewer = near (Partly fits). The highest minimum in the post counts. | No years stated |
| Languages | Each language with A1–C2 level | Your level meets the post's (fluent, verhandlungssicher ≈ C1; native ≈ C2; good ≈ B2; basic ≈ A2). "A plus" never counts against you. | No language required, or no level stated |
| Visa | I need sponsorship | Sponsorship or relocation offered; "must already have the right to work" = miss | Not mentioned |
| Contract | Accepted types | Hours and duration are checked separately; freelance, internship and working student only pass if ticked | Not stated |

**Keywords.** Must-haves (Required or Preferred) pass when found; `*` matches word endings (`Entwickler*`). Deal-breakers always mean Doesn't fit and always show their sentence, since "no overtime" also contains "overtime".

**Facts** are shown for every Job Post, with or without Criteria: posted date, salary, work mode, remote region, location, experience, level, contract, languages, visa, and skills split into required and nice-to-have.

**Posted date.** Shown first in the Facts with the job's age ("20 Nov 2026 · yesterday"). Exact when the page publishes it in its structured job data (Ashby, Greenhouse, Personio and many career sites) or in LinkedIn's date tag; otherwise estimated from "1 week ago" or "vor 3 Tagen" and marked ≈. Reposted jobs are flagged. It is a Fact only and never changes the Verdict.

**Summary tab.** A third tab between Scan and Criteria cuts the post down to what matters, built from its own headings in English and German ("What you'll do", "Dein Profil", "What we offer"):

| Part | Content | Source |
| --- | --- | --- |
| Company and field | Name, industry, company size, job area | LinkedIn company box or the page's job data; otherwise industry and area are guessed (marked ≈) |
| The role | One sentence on what the job is | First "you" sentence of the intro, or the first responsibility |
| What you'll do, Requirements, Nice to have | Bullets, up to 5 each with "Show all"; Must-have and Deal-breaker words marked | The matching sections |
| Benefits | Concrete perks only (vacation days, budgets, equity, 13th salary); "great team" dropped | Benefits section |
| Tech stack & tools | Chips | Skills in the Facts |
| Process & logistics | Interview steps, start date, deadline, contact, documents to send | Process section and matching sentences |

Posts with no clear sections show their first sentences and say so. Like the Facts, the Summary never changes the Verdict.

**Source sentences (ⓘ).** Every line in the Facts and every company chip in the Summary (industry, size, area) has a small ⓘ. Clicking it opens a box with only the sentence the answer was read from, plus Show on page; one box is open at a time, so the panel stays uncluttered. Answers from a page's hidden job data say so instead. Criteria results keep their sentence always visible.

**Highlights.** Must-haves (green) and Deal-breakers (red) are marked in the job text and header, on by default with a switch; the panel reports how many were found. **Show on page** jumps to the sentence behind each result.

**Tabs.** Each tab keeps its own Scan while the panel is open; an unscanned tab offers **Scan this page**.

**Save for later.** Bookmarks the job into a user-chosen folder (pick or create; change anytime). The link is cleaned (LinkedIn becomes `linkedin.com/jobs/view/<id>`, tracking removed); the name is `✓ Fits · Title – Company`. An already-saved job shows its folder and a Remove button.

**Sites.** Tuned for LinkedIn, Personio, Greenhouse, Lever and Ashby; Embedded Job Posts from hiring tools are read after one approval; any other site works from the main content or the user's text selection.

## Privacy, permissions and security

Job Scan sends nothing anywhere and stores only the user's Criteria and bookmark folder; it reads a page only when the user presses Scan or clicks its icon.

**Privacy rule ([decision record 0001](adr/0001-store-nothing-about-job-posts-by-default.md)).** Nothing about any Job Post is stored by default. Any future history or outside AI must be opt-in and off by default. Two amendments: Saved Jobs are allowed because the user creates each one and they live in Chrome's own bookmarks; per-tab results live only in the open panel's memory.

| Permission | Why | When Chrome asks |
| --- | --- | --- |
| activeTab, scripting | Read the current tab after a click | Never (granted by the click) |
| sidePanel | Show results beside the page | Never |
| storage | Keep Criteria and the bookmark folder, on this computer only | Never |
| bookmarks | Save for later | At install ("Read and change your bookmarks") |
| Optional site access: LinkedIn, Greenhouse, Lever, Personio, Ashby, Workday, SmartRecruiters, Recruitee, Join, Workable | Scan button without the toolbar icon; reading Embedded Job Posts | First press of Scan or Allow reading embedded jobs ("Read and change your data on…"; Chrome has no read-only wording) |

**Security review (v0.2, rechecked v0.4).** No network calls, remote code, eval or HTML injection; page text is shown as plain text; Keywords are escaped; hostile 60,000-character inputs parse in under 50 ms. Fixed: links to embedded jobs accept only https links on known hiring-tool domains and open without access back to the panel.

**Accepted risk.** Highlights are written into the page, so the site's own scripts could see which words are highlighted. The user chose to keep highlights on by default; they can be switched off.

## Technical design

A Manifest V3 extension with no server, no network calls and no third-party libraries; all logic runs in the side panel.

```mermaid
flowchart LR
    icon["Toolbar icon<br/>Click = permission to read"] -- click --> bg["background.js<br/>Opens the side panel"]
    bg --> panel
    subgraph page["Web page tab"]
        reader["page/reader.js<br/>Reads the job text<br/>Draws highlights"]
        frame["Embedded job frame<br/>Read the same way"]
    end
    subgraph panel["Side panel · sidepanel.js"]
        facts["facts.js<br/>Reads Facts from text"]
        verdict["verdict.js<br/>Judges Facts vs Criteria"]
        criteria["criteria.js<br/>Loads and saves Criteria"]
        bookmarks["bookmarks.js<br/>Save for later"]
    end
    panel -- "inject, read" --> page
    page -- "job text" --> panel
    criteria --> storage[("chrome.storage.local<br/>Criteria + folder only")]
    bookmarks --> bm[("Chrome bookmarks<br/>Saved Jobs only")]
```

_Everything runs in the browser; nothing leaves it._

The panel injects `page/reader.js` into the page (and any embedded job frame it may read) only after a click; the reader returns text and draws highlights, and Facts and the Verdict are worked out in the panel. `strings.js` holds all interface text.

**Testing.** 17 unit tests (`npm test`) cover Facts, Verdict rules, the Summary, clean links and bookmark names. Two browser tests load the extension in Chrome: `test/e2e.mjs` (Lever- and LinkedIn-style pages, highlights, tabs, Save for later) and `test/e2e-embed.mjs` (an Ashby job embedded in a careers page, with and without access). Browser tests use a copy with site access added, because automation can't click the toolbar icon.

## Known limitations and roadmap

The biggest open risk is that LinkedIn changes its layout again; the signed-in layout was checked against a saved page in v0.5.2.

**Known limitations**

- LinkedIn's signed-in layout has no title heading and scrambled class names, so the header is found by the job title's words and the description by its "About the job" section. If LinkedIn changes again and a scan reads the "whole page", the user can select the text or share a saved page.
- Rules can't read meaning: a negated Deal-breaker still counts (the sentence is shown), unusual salary wording may be missed.
- Results are lost when the panel closes; a rescan is one click.
- Pages that redraw themselves (LinkedIn) may remove highlights.
- On sites outside the optional list, scanning needs the toolbar icon (Chrome's rule).

**Roadmap**

- [x] Verify and tune signed-in LinkedIn with a saved page from the user
- [ ] Deep Scan: opt-in AI reading, preferably Chrome's on-device model
- [ ] Opt-in job history, off by default (decision record 0001)
- [ ] Several named sets of Criteria
- [ ] Subfolders for Saved Jobs (To apply, Applied)
- [ ] Keyboard shortcut for Save for later
- [ ] German interface
- [ ] Chrome Web Store: privacy policy, store listing, packaging without tests

## Decision log and changelog

All versions shipped on 2026-11-21; each one answered a decision or a bug the user raised.

| Version | Change | Why |
| --- | --- | --- |
| 0.7.0 | ⓘ on Facts and Summary chips shows the source sentence on click | Answers aren't always right; check them without cluttering the panel |
| 0.6.0 | Summary tab: company, industry, size, area, role, requirements, benefits, process | Save time reading each post |
| 0.5.2 | Signed-in LinkedIn: header found by the title's words; location, posted date, Hybrid and Full-time read | User's saved page showed no title heading and scrambled class names |
| 0.5.1 | Location read from the line under the job title by its shape, not by class names | Signed-in LinkedIn location was not found |
| 0.5.0 | Posted date and age in the Facts (exact, or ≈ estimated from "x ago") | See how fresh a job is before applying |
| 0.4.1 | Each tab keeps its own Scan while the panel is open | Compare several open jobs; kept in memory only (option a) |
| 0.4.0 | Embedded Job Posts and Ashby support | A company's Ashby job box showed no work mode or contract |
| 0.3.0 | Scan button works after switching tabs; highlights cover the header and report counts | Panel went blank after a tab switch; highlights looked broken |
| 0.2.0 | Save for later to a chosen bookmark folder; link security fix | Saving jobs meant picking a folder every time |
| 0.1.0 | First version: Verdict, Criteria, Facts, highlights | Product interview decisions |

**Key product decisions**

| Decision | Chosen | Instead of |
| --- | --- | --- |
| Audience | Personal first, publish later | Store release first |
| Pages | Job Posts only | Results Pages |
| Storage | Criteria only | Nothing, or job history |
| Reading | Keyword rules | AI |
| Languages | English and German posts, English interface | One language |
| Results view | Side panel | Popup |
| Verdict | Fits / Partly fits / Doesn't fit with reasons | Facts only |
| Importance | Required or Preferred per Criterion | All equal |
| Unknowns | Counted, never lower the Verdict | Treated as a miss |
| Red flags | Removed | Built-in list |
| Highlights | On by default, visible to the page | Off by default |
| Tab results | Panel memory only | Session storage |

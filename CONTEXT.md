# Job Scan

A personal browser tool that, when the user asks, reads the job listing they are looking at and tells them what it says and whether it fits them.

## Glossary

**Job Post**:
A single job listing page showing one full job description. A LinkedIn search with one job opened beside the list counts as that Job Post.
_Avoid_: listing page, ad, vacancy page

**Embedded Job Post**:
A Job Post shown inside a box from a hiring tool (Ashby, Greenhouse, Lever, Workday…) on a company's own careers page. The Scan reads the box; the page's own address is kept for bookmarks.
_Avoid_: iframe job, widget

**Results Page**:
A page listing many jobs at once, such as a search results list on a job board. Out of scope: a Scan never runs on a Results Page.
_Avoid_: search page, job list

**Scan**:
One on-demand reading of the current Job Post, started only by the user clicking. A Scan leaves nothing behind about the Job Post.
_Avoid_: analysis, crawl, check

**Criteria**:
The user's own personal requirements that a Job Post is judged against. Made up of Conditions and Keywords. Criteria are the only thing kept between Scans.
_Avoid_: preferences, settings, filters

**Condition**:
A Criterion about a specific fact of the job: minimum salary, accepted work modes, accepted locations, years of experience, languages spoken, visa needed, accepted contract types. A Condition with several accepted values passes when the Job Post offers at least one of them.
_Avoid_: requirement (clashes with Required), field, filter

**Facts**:
What a Scan reads out of a Job Post regardless of Criteria: posted date, salary, work mode, location, experience, Language Levels, contract type, visa, and the skills and tools mentioned (required vs. nice-to-have). A Scan with no Criteria set shows Facts only, with no Verdict.
_Avoid_: summary, details, metadata

**Posted Date**:
The day the Job Post was published, with its age. Exact when the page states it; estimated (≈) from wording like "1 week ago". A Fact only, never part of the Verdict.
_Avoid_: listing date, age

**Summary**:
A shortened view of a Job Post built from its own sections: the company and its field, the role in one line, responsibilities, requirements, nice-to-haves, concrete benefits, tech stack, and process and logistics. Like the Facts, it never changes the Verdict.
_Avoid_: overview, digest, TL;DR

**Field of Work**:
Two things, kept apart: the company's **Industry** (e.g. Financial Services) and the job's **Area** (e.g. Product, Data & analytics). Each is taken from the page when stated, otherwise guessed and marked ≈.
_Avoid_: sector, category

**Source Sentence**:
The sentence in the Job Post that an answer was read from, shown on request (ⓘ) for Facts and Summary details and always for Criteria results. Some answers come from the page's hidden job data and have no sentence.
_Avoid_: evidence, citation, proof

**Accepted Location**:
A city or region the user is willing to work in. It applies to every Job Post, including remote ones that are limited to a region ("Remote, US only").
_Avoid_: area, place

**Language Level**:
How well a language is spoken, on the A1–C2 scale. The user states their own level per language. Wording in a Job Post ("fluent", "verhandlungssicher", "Grundkenntnisse") is read as a level. A language named with no level is Unknown.
_Avoid_: proficiency, skill level

**Keyword**:
A Criterion that is a word or phrase the user cares about. A **Must-have** should appear in the Job Post. A **Deal-breaker** should not.
_Avoid_: tag, term

**Importance**:
How much a Criterion counts: **Required** (missing it means Doesn't fit) or **Preferred** (missing it means at most Partly fits).
_Avoid_: priority, weight

**Unknown**:
The result for a Criterion when the Job Post doesn't say, e.g. no salary given. An Unknown never lowers the Verdict, but the Verdict always reports how many there were.
_Avoid_: missing, N/A

**Verdict**:
The outcome of a Scan: **Fits**, **Partly fits** or **Doesn't fit**, always shown with the reasons behind it and the number of Unknowns.
_Avoid_: score, rating, match

**Supported Board**:
A job board where the tool knows exactly where the job description sits on a Job Post: LinkedIn, Personio, Greenhouse, Lever and Ashby. Every other site still works, but less reliably.
_Avoid_: integration, supported site

**Saved Job**:
A Job Post the user chose to keep with **Save for later**: a Chrome bookmark in the user's chosen folder, holding the link and a name with the Verdict at the time. It lives in Chrome's bookmarks, not in the tool.
_Avoid_: favourite, shortlist, history

## Relationships

- A **Scan** reads exactly one **Job Post**
- A **Scan** judges the **Job Post** against the user's **Criteria** and produces one **Verdict**
- **Criteria** are made up of **Conditions** and **Keywords**; the user has exactly one set of Criteria
- Every **Condition** and **Must-have** has an **Importance**; a **Deal-breaker** that is found always means **Doesn't fit**
- A **Scan** always shows **Facts** and a **Summary**; it shows a **Verdict** only when **Criteria** exist
- **Criteria** results are worked out from the **Facts** and the Job Post text
- A **Job Post** can be on a **Supported Board** or on any other site, or be an **Embedded Job Post**
- A **Scan** of each open tab is remembered only while the side panel is open
- A **Saved Job** is made only by the user, one **Job Post** at a time

## Example dialogue

> **Dev:** "If the user scans a LinkedIn search, what happens?"
> **Domain expert:** "That's a **Results Page**, not a **Job Post**. The **Scan** tells them to open a single job."

## Flagged ambiguities

- "Filtering" was first used to mean both hiding listings on a **Results Page** and checking one **Job Post** against **Criteria**. Resolved: only the latter is in scope.
- "Stores nothing" means nothing about any **Job Post** is kept. **Criteria** are the deliberate exception. A future saved history may exist only if the user turns it on.
- "Red flags" (warning phrases like "we're a family") are dropped for now and are not part of a **Verdict**.

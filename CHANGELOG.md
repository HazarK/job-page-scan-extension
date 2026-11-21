# Changelog

## 0.7.0 — 2026-11-21
- **ⓘ source sentences:** every line in the Facts and the company chips in the Summary (industry, size, area) have a small ⓘ. Clicking it shows the sentence the answer came from, with **Show on page**; one box is open at a time. Answers taken from a page's hidden job data say so. Criteria results keep their always-visible sentence.

## 0.6.0 — 2026-11-21
- New **Summary** tab: company name, industry, company size and job area; the role in one line; What you'll do, Requirements, Nice to have, concrete Benefits, Tech stack, and Process & logistics (interview steps, start date, deadline, contact, documents to send). Up to 5 bullets per section with "Show all". Must-have and Deal-breaker words are marked. Works from the post's own headings in English and German; posts without clear sections get their first sentences.
- Industry and company size come from LinkedIn's company box or the page's job data; otherwise industry and job area are guessed (marked ≈).

## 0.5.2 — 2026-11-21
- Fixed for LinkedIn's signed-in layout (checked against a saved page from the user): the page has no title heading and scrambled class names, so the job header is now found by the job title's words (from the tab title). Location, company, posted date, Hybrid/Remote and Full-time tags are read from it; the description from LinkedIn's `JobDetails_AboutTheJob` section.

## 0.5.1 — 2026-11-21
- Fixed: on LinkedIn (signed-in layout), the location under the job title was not found. The location is now read from the line under the title by what it looks like ("Berlin, Germany", "Berlin Metropolitan Area", "… (Hybrid)"), not by LinkedIn's class names, on every site.

## 0.5.0 — 2026-11-21
- **Posted** date in the Facts, with the job's age ("20 Nov 2026 · yesterday"). Taken from the page's structured job data (Ashby, Greenhouse, Personio and many career sites) or LinkedIn's date; otherwise estimated from "1 week ago" / "vor 3 Tagen" and marked ≈. Reposted jobs are flagged.

## 0.4.1 — 2026-11-21
- Each tab keeps its own Scan while the side panel is open; switching tabs shows that tab's results. Unscanned tabs show **Scan this page**. Results are dropped when the tab or panel closes (ADR 0001 amendment).
- "Scanned at" time on each result.

## 0.4.0 — 2026-11-21
- Reads Embedded Job Posts (e.g. Ashby boxes on company career pages) after the user allows access once.
- Ashby added as a Supported Board (title, company, location list, employment type, location type).
- Fixed: the "doesn't look like a job post" notice was skipped after a toolbar click.

## 0.3.0 — 2026-11-21
- **Scan this page** button in the panel works after switching tabs (optional access to the job boards, asked once).
- Highlights also cover the job header, and the panel says how many words were highlighted or why none were.

## 0.2.0 — 2026-11-21
- **Save for later**: bookmark a job into a folder the user picks, with a clean link, a name with the Verdict, and a duplicate check.
- "Clear all" asks for a second click instead of a pop-up.
- Security fix: links to embedded jobs only accept https links on known hiring-tool domains and open without access back to the panel.

## 0.1.0 — 2026-11-21
- First version: side panel with Verdict, Criteria results and Facts; Criteria editor; Must-have and Deal-breaker highlights; LinkedIn, Personio, Greenhouse and Lever support.

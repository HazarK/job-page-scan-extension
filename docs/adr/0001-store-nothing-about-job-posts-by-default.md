# Store nothing about Job Posts by default; only Criteria are kept

A Scan reads the current Job Post when the user clicks, shows the Verdict, and keeps nothing about that Job Post afterwards. The user's Criteria are the only thing saved between Scans, and only on the user's own browser. We chose this over keeping nothing at all, because retyping Criteria on every Scan would make the tool tiresome to use. Criteria describe the user, not the jobs they looked at, and they never leave the browser.

## Consequences

- If the tool is ever published, this is a privacy promise to its users. Weakening it later would break their trust.
- Any future job history or saved posts must be an opt-in setting, off by default. Users who never turn it on keep the original guarantee.
- The same rule applies to sending page text to any outside service (e.g. an AI API). It must be opt-in and clearly labelled.

## Amendment: Save for later (bookmarks)

The user can save a Job Post as a bookmark in Chrome's own bookmarks, into a folder they choose. This does not break the promise, because:

- It only happens when the user clicks **Save for later** for that one job. Nothing is saved automatically.
- The bookmark lives in Chrome's bookmarks, which the user sees, edits and deletes like any other bookmark. Job Scan keeps no copy or list of its own.
- A bookmark holds only a link and a name (job title, company, and the Verdict at the time of saving), never the job text.

Job Scan's own storage keeps the Criteria plus one setting: which bookmark folder to save to. Checking whether a job is already saved reads Chrome's bookmarks at that moment and keeps nothing.

## Amendment: one Scan per tab, in memory only

While the side panel is open, it remembers the last Scan of each open tab in its own memory, so switching tabs shows that tab's results. This is never written anywhere and is gone when the tab or the panel closes. Keeping it until Chrome closes (Chrome's session storage) was considered and rejected: it would hold job details outside the panel, for little gain, since a rescan is one click.

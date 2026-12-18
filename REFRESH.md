# Refresh procedure

Step 3 of [ROUTINE.md](ROUTINE.md), the cloud routine that runs every other day at about 2 AM
Central. Every step below exists because skipping it has a specific failure mode. This is the
definitive pass; the same run's crawl (step 1) and discovery sweep (step 2) feed it. How the three
fit together is in [PIPELINE.md](PIPELINE.md).

## 1. Read current state

Load `data/grants.json`, `data/changelog.json`, `data/signals.json` (what the crawl noticed)
and `data/candidates.json` (what discovery found).

## 2. Decide what to re-verify

Priority order:

0. Every entry in `data/signals.json`. `dates_changed` means the sponsor page's set of dates
   moved since the last look — open the page and find out why. `rfp_changed` means an industry
   portal now says something new about a call for proposals; read the added passages, and if a
   time-limited RFP is open, record it as its own record (posted-cycle style) rather than
   editing the standing portal record. `coverage_gap` names a company on the pharma watchlist
   that no record cites — go and find out whether it runs an investigator-research programme
   now; if it does, add it, and if it plainly does not, add a record anyway with
   `confidence: "unverified"` and a note saying so, so the question is not reasked from scratch
   every month. `not_found` is a page returning 404 or 410; see step 4. `blocked` or `unreachable` means
   the script could not read the page — read it yourself. `new_federal_opportunity` is a
   Grants.gov number never seen before — one line of triage each, and record the relevant ones.
1. Anything with a `next_deadline` inside the next 60 days, or already passed. A lapsed date
   is rolled to the next posted cycle or cleared (step 6) on the first run after it passes. The
   crawler stops reading a page once its deadline is behind today, so no signal will bring the
   record back, and the site shows the passed date as "N days ago" until someone does.
2. Anything `confidence: "projected"` or `"unverified"` whose `typical_month` has now arrived.
3. Anything whose `last_verified` is more than 60 days old.
4. **DOD CDMRP BCRP** every run. As of 2026-12-13 FY27 is still unappropriated (CDMRP's BCRP
   funding page lists only FY26, and Grants.gov has no `HT942527BCRP` number). Every FY26 deadline
   has passed: the CDMRP page says "The application submission deadlines for FY26 funding
   opportunities have passed", and the round-2 Breakthrough L1/L2 and Clinical Research Extension
   notices (application 2026-11-18) are closed. Check `cdmrp.health.mil/funding/bcrp` and Grants.gov.
5. **CPRIT** every run at `cprit.texas.gov/funding-opportunities`. The FY27 Cycle 2
   academic-research window has closed: the revised RFAs (rev 9/16/26) give 2026-11-18 as the
   closing date, not the 2026-12-08 held until 2026-12-13. As of 2026-12-13 the listing shows only four open academic RFAs, and the Cycle 2 records (CIA, CPRA, CFSA, CTNA,
   RTAWD, TRTA, TREC) hold `next_deadline: null`, `closed-projected`. RRS, RFT and REI are open
   with continuous receipt 2026-06-23 to 2027-06-21 (revised RFAs R-27.1-*_rev dated 2026-11-21;
   the old RRS, RFT and REI PDF addresses return 404). RRCTA is on its 27.2 cycle (closes
   2027-03-22; the listing's overall window runs to 2027-05-20). No IIRA cycle is posted; the
   FY2028 IIRA cycle is expected around January 2027 with an April deadline, and the next
   academic-research cycle's RFAs are the thing to watch for.

The dated items above are state, not scripture. When one resolves, rewrite it here.

Items 1 to 5 skip a record whose `last_verified` is under three days old unless its
`next_deadline` is within 14 days or has passed. The routine runs every other day, a record read
on the previous run has had no time to change, and the crawler still reads its page every run: a
change raises a signal, and signals (item 0) are never skipped. That keeps each record on roughly
the old Monday and Thursday cadence at about the same cost. A lapsed record is the exception
because the crawler no longer reads it: it stays due on every run until its date is resolved.
ROUTINE.md step 3 builds the list in code.

## 3. Verify against primary sources only

The sponsor's own page, the program announcement PDF, or Grants.gov. Never an aggregator.
A landing page often does not carry dates; the announcement PDF usually does.

Some sponsors refuse plain fetches (CPRIT's landing page, Komen, PCORI return 403). In the cloud
routine read those with `python3 tools/read_page.py <url>` — headless Chromium, which renders the
JavaScript tables a fetch never sees and prints the page's visible text (`--links` adds its links).
From the desktop app, the in-app browser does the same: `mcp__Claude_Browser__navigate`, then
`get_page_text`. A refused fetch is not a reason to skip a record.

Sponsor quirks worth knowing before you conclude a page is empty:

- **Merck MISP** (`misp-investigator-studies.com/areas-of-interest`) forces a country selection
  before it renders anything. Choose United States and continue, then open the Oncology
  therapeutic area; the compound and areas-of-interest list only appears after that. With
  read_page.py that is one command, `--click "United States" --click "<the gate's confirm
  button>" --click "Oncology"`; read the page once without clicks to get the button's label. A
  plain fetch sees navigation labels and nothing else, so the crawler's RFP-line diff on this page
  detects new server-rendered text only; the list itself is a browser read.
- **Gilead** (`.../oncology-rfp-opportunities`) prints "No current opportunities" under both
  "RFP Programs" and "RFP Topics of Interest" when nothing is open. That sentence disappearing is
  the signal that an oncology RFP has been posted.
- **Pfizer Competitive Grants** lists calls in a paginated table on the page itself; the ISR page
  carries only areas of interest and an alert sign-up.
- **CPRIT is mid-migration, and its grants portal cannot be read.** The funding-opportunities
  listing renders in the in-app browser, but `grants.cprit.texas.gov/Grants/FundingOpportunity/...`
  answers "Something went wrong" without a sign-in, so a revised RFA's per-cycle table stays
  unconfirmed - say so on the record rather than inferring a date. **System freeze 2027-01-18 to
  2027-01-31**: CGMS goes dark after 2027-01-17, the GMP is unavailable for those two weeks, and
  access returns 2027-02-01. Contract changes and no-cost extensions are due 2027-01-05, and a
  contract terminating inside the window without an approved extension terminates for good. All
  FY27 applications go through the GMP, so the recruitment cycle 27.4 close of 2027-01-20 falls
  inside a dead system; a January run should check whether CPRIT moved it before trusting it.

Some calls have no page at all. The Mass General KF-CCR Rising Star Lecture is published as a
Google document circulated to cancer centers, which the document itself asks recipients to post
and share; the centre's own site carries the centre but not the call. That document is the
programme announcement, so it is a primary source and belongs in `url` - the rule bars
aggregators, not a sponsor's own circulated announcement. Read the document rather than the
centre's home page when the next cycle comes round, and record in `notes` that the call lives
there, because a future run will otherwise conclude the record has a broken URL.

Set `last_verified` on every record you actually checked, whether or not it changed.

## 4. Detect programs that stopped

A program is retired when the sponsor says so, the grants page is gone with no successor, or
two consecutive cycles pass with no announcement. Do not delete it. Set:

```json
"status": "retired", "retired_on": "YYYY-MM-DD", "retired_reason": "one sentence"
```

A page that merely fails to load is **not** evidence a program stopped, or of anything else.
Change nothing and try again next run; a record that was `verified` stays `verified` through one
refused read. Only when the crawler's signal shows the page failing three runs in a row (its fail
streak) and no other read this run succeeded does the record become `confidence: "unverified"`.

**Rolling industry portals need their own rule.** They have no cycle to miss, so "two consecutive
cycles with no announcement" can never fire. Retire one when its page has returned 404 or 410 on
three consecutive crawler runs, about five days at the every-other-day cadence (the `not_found`
signal carries the streak, and `data/fingerprints.json` records it) *and* a search finds no
successor page. A 403 is not a 404 — blocked is not gone. Companies are acquired and programmes get folded into the acquirer's, so
before retiring, check the acquirer: Seagen's programme now sits inside Pfizer's, for example.

## 5. Look for new opportunities

Search Grants.gov, PCORI, AACR, Conquer Cancer/ASCO, Komen, METAVIVOR, Gateway, Rising Tide,
and the Mary Kay Ash Foundation for: breast cancer, HER2, endocrine resistance, ctDNA/MRD,
antibody-drug conjugates, real-world evidence in oncology, cancer health disparities.

A new record needs **every field an existing record has** — copy one and fill it in. `first_seen`
is today and `status` is `active`. A record missing `fit` renders a blank row rather than an
error, and a record whose `verdict` is not one of the four known values shows an "unknown"
eligibility pill, so neither mistake announces itself.

## 5b. Promote what discovery found

For each entry in `data/candidates.json`:

- `decision: "reject"` — leave it. Never promote, never delete; it stops the same find being
  re-surfaced.
- `decision: "promote"`, or `"pending"` with `verification.real` and `verification.active` true,
  `record.confidence` not `"unverified"`, and either applicant able to apply:
  `verification.eligible_plausible` (the PI), or `verification.fellow_eligible_plausible` with
  `"fellow"` in `record.audience` (a fellow; step 5c) — open `record.url` yourself once more, then
  copy `record` into `grants.json` with `first_seen` set to today and `status: "active"`. A
  candidate written before the fellows route existed has no `fellow_eligible_plausible`; read it
  as false. Set the candidate's `decision` to `"promoted"` and add
  `promoted_on`. Count it in the changelog's `added`.
- anything else stays `"pending"` and is re-examined next pass.
- a `verification.reason` that opens with "Shares its URL with" or "Possible revival of retired
  record" is the merge asking for one more look before promotion. ROUTINE.md step 3 says what to
  check.

Batch the re-verification: split records due for a check into groups and run one agent per group
against primary sources, returning a structured diff. Any date that moved is re-read by a second,
independent agent before it is written. While there, capture enrichment the sponsor posts —
awards made per cycle, success rate, program contact, a recent relevant awardee — into `notes`
or the optional fields `awards_per_cycle`, `success_rate`, `program_contact`.

## 5c. Keep the fellows view fed

The site has two views. `audience` on a record decides which it appears in: `["faculty"]` (the
default when the key is absent), `["fellow"]`, or both. It records **who the sponsor admits**,
not who ought to look at it — so it stays true as the PI's own stage moves.

Discovery fills it on every find (ROUTINE.md step 2): the verifier records who the sponsor
admits, beside the PI's own screen. Set it by hand whenever a run touches a held record whose
eligibility names a trainee:

- A programme that **bars faculty** — "faculty are not eligible", "may not hold any appointment
  designated as faculty", "postdoctoral only", "pre-independent" — is `["fellow"]`. Also set
  `verdict: "ruled-out"`, because the verdict is the PI's and he cannot hold it. Both matter: the
  audience tag keeps it out of his table, the verdict keeps a later run from re-promoting it.
- A **transition award** that takes a final-year fellow *or* a first-year faculty member is
  `["faculty","fellow"]`. Most YIAs are this shape.
- A programme where **the mentor applies for the trainee**, like the Komen ASPIRE supplement, is
  `["faculty","fellow"]`: it belongs in the fellows view because that is where a mentor looks for
  a way to fund a fellow.
- Set `audience_note` to one sentence on why a trainee may apply. The fellows view prints it
  under "Why a fellow can apply", and it is the place to record an eligibility rule that is
  published only in a PDF. Put a citizenship or permanent-residency rule here too: many fellows
  hold visas, and NIH F, K99 and LRP awards exclude them.
- Set `award_type` on every record a fellow may hold. It drives the fellows view's chips:
  `travel` (travel, meeting, abstract, scholar-in-training and unit-visit awards), `research`
  (research and pilot grants), `career` (career-development, young-investigator and transition
  awards), `training` (fellowship salary, training programmes, courses, workshops, and mentor-applied
  supplements). Records that predate the field have none; the site guesses from the program name
  until a run sets it, and ROUTINE.md step 3 backfills them.

Leave `audience` off everything else. An absent key means faculty-only, which is what every
record meant before the view existed, so the default must never change.

**Scope for fellows is pan-cancer.** The PI's own table stays on breast cancer: a pan-cancer
award is `er_her2_fit: "low"` and is scored for the PI as it always was. A fellow's first awards
are mostly society-wide, though, so a trainee award is in scope for any solid-tumor or
hematologic-malignancy project a hematology/oncology fellow could propose: ASCO / Conquer Cancer, AACR, ASH, ESMO, SITC,
ACS, Damon Runyon, NIH. Breast-specific trainee awards still come first. Skip only awards a
medical or hematology/oncology fellow cannot hold (radiation oncology, surgery, pathology,
pediatrics, non-oncology medicine).

**What the view still needs.** Travel and meeting awards are the thinnest axis: the set holds the
Conquer Cancer Merit Award, the AACR Scholar-in-Training family, the two ECOG-ACRIN travel
routes and the ESMO unit visits, and little else. SABCS, ASH and the disease-specific societies
are not represented at all. Discovery now runs two lenses for this, `fellow-travel` (travel,
meeting, abstract and scholar-in-training awards, searched by those names) and `fellow-research`
(trainee research grants, fellowships and transition awards), plus a fellows critic that walks
each major society's awards page; rewrite this paragraph as they fill the gaps. Two faculty-side AACR awards surfaced while adding the travel family and
are not yet held: the AACR Early-Career Scholar and AACR Faculty Scholar in the Field of Cancer
Research awards.

## 6. Keep derived fields in step

When a date moves, two derived values go stale and nothing recomputes them:

- `deadline_status` — must still describe the new dates.
- `fit` — its deadline-proximity term changes when `next_deadline` changes. Re-score the record.

`next_deadline` is the earlier of `loi_deadline` and `full_deadline` **that is still in the
future**. Set it to `null` when both have passed and no new cycle is posted; the site renders
that as "not posted", which is correct. Do not leave a lapsed date in `next_deadline`.

## 7. Update the two top-level fields

Before committing, in `data/grants.json`:

- Set `generated` to today's date. Do this **on every run, even one where nothing changed** — it
  is the only source of the "Data refreshed" date in the site header, so leaving it stale makes a
  freshness-focused site advertise a stale date.
- Set `count` to the exact length of the `grants` array.

The Pages build runs `tools/validate.py`, which asserts `count == len(grants)`; if they
disagree the build fails and the site stays on the previous deploy, so nothing from that run
ships. This is the single most likely way to break the site.

The site header and footer read their totals from the data, so they need no edit. `README.md`
states the record count in prose, though — update it there when the count changes.

## 8. Record the change

**Prepend** one entry to the `entries` array in `data/changelog.json` — newest first. The site
renders `entries[0]` as "Last update" and shows only the first fourteen, so appending would pin
the site to the original build date forever. The routine writes one entry per run, covering the
crawl's date moves and this pass's changes together.

```json
{ "entries": [
  { "date":"YYYY-MM-DD", "kind":"update", "summary":"one sentence",
    "added":0, "changed":0, "retired":0,
    "details":["specific change, old value to new value"] },
  ...
] }
```

State old and new values for any date that moved, so `git log` is readable on its own.

## 9. Commit and push

In the routine this is ROUTINE.md step 5: one commit for the whole run, pushed to GitHub `main`.
Run it exactly as step 5 writes it (the folder prelude, the validation re-run, the push-target
guard, then the push), never as a bare `git push` typed from another folder.

**The push is the deploy.** The GitHub Pages workflow builds GitHub `main` on every push and
publishes https://elkhanany.github.io/breast-cancer-grants/ within minutes (Cloudflare Pages
mirrors it at https://breast-cancer-grants.pages.dev/); a commit that is never pushed changes
nothing that anyone can see. If the push is rejected because `main` moved, rebase once and push
again. Never force-push.

## 10. Report

ROUTINE.md step 6. Anything closing within 30 days. Any date that changed, old and new.
Anything newly posted. Anything previously projected that is now confirmed. If nothing changed
and nothing closes within 30 days, say exactly that in two lines.

---

## Open reconciliation task

**Resolved 2026-12-05, except one pair.** Six mechanisms were entered twice, not the five this
section used to list. All six were found by scanning active records for a shared `url`, which is
the cheap test — a true duplicate pair sits on the same sponsor page. Run it before trusting any
list of pairs here:

```python
from collections import defaultdict
byurl = defaultdict(list)
for g in grants:
    if g["status"] == "active":
        byurl[(g["url"] or "").rstrip("/").lower()].append(g["id"])
groups = {u: ids for u, ids in byurl.items() if len(ids) > 1}
```

Most groups it returns are legitimate: DOD BCRP, PCORI, ESMO, V Foundation and the ARPA-H and
Gateway portals all run several distinct mechanisms off one landing page. Only merge a group
whose records describe the *same* award.

Merged: the Komen Career Catalyst pair, then the five AACR pairs
(`bcrf-aacr-career-development-awards`, `bcrf-lbca-aacr-cda-lobular`,
`aacr-hope-scarves-mbc-innovation-discovery-grant`,
`aacr-lbca-ilc-innovation-discovery-grants` and `bcrf-aacr-nextgen-grant-davidson` were removed,
and their surviving partners now hold the whole mechanism).

Still open, and a judgment call rather than a defect: `genentech-investigator-initiated-studies`
and `genentech-roche-iss` are one rolling ISS portal on one url, but the two records carry
different *plans* — one the general HER2-franchise and giredestrant case, the other the specific
HP-backbone dual submission coordinated with Lilly. Merging them would flatten the distinction
between the portal and a planned submission, so it needs the user's call.

**What the AACR pairs taught, worth applying to any future merge.** The two sides were not a
standing record and a dated record, as this section assumed. They were two ingestion passes: an
"A" pass filed as `category: foundation` with sponsor-scope `focus` tags and a systematically
lower `fit`, and a "B" pass filed as `organization` with angle-overlap tags and a fit 12–28
points higher. Because each pass was internally consistent, the disagreements were invisible
inside either record and only showed up side by side. Three were material:

- `bcrf-aacr-career-development-award` carried `award_usd` 150000 over 2 years. The page says
  **$375,000 over 3 years** — the record understated an open award, whose LOI was 10 days out,
  by $225,000. The duplicate's own notes had flagged the conflict on 2026-11-10 without fixing
  it, which is why a flagged conflict needs a date for when it will be settled.
- `bcrf-aacr-nextgen-davidson` and its duplicate held **opposite** `track_gate` values on one
  award: `requires NON-tenure-track` against `requires tenure-track`. `app.js` resolves a
  `track-gated` verdict from that string, so whichever way the toggle was set one copy read
  eligible and the other ruled out. The page requires a tenure-eligible appointment, so the
  surviving record's value was the wrong one. A `track_gate` that contradicts the record's own
  `eligibility` text is the signal to look for.
- Both lobular records were marked `er_her2_fit: low` on one side and `medium` on the other.
  ILC is overwhelmingly ER+, so `medium` is right; `low` understated it.

So settle every disputed field against the sponsor page and keep neither record whole. Where the
two agree, leave the value alone even if it looks odd — `tier: mid-size` on the NextGen award
survived for that reason. Then update `count` per step 7.

## Open scoring question

`nih-standard-due-dates-reference` is a calendar of NIH standard due dates, not a fundable
mechanism, but it carries `verdict: "eligible"` and `fit: 91`, which ranks it above most real
opportunities under the default best-fit sort. It is genuinely useful as a reference, so it
should not simply be deleted. Either drop its `fit` so it stops competing for the top of the
table, or give reference rows a category of their own. Left as-is pending that call.

# Breast Cancer Grant Runway

A continuously refreshed database of funding for breast cancer translational and clinical
research, weighted toward ER+/HER2+ disease, computational and real-world-data work, and
investigator-initiated trials, with a second view for fellows: the travel, research and career
awards a hematology/oncology trainee can hold, breast-specific and pan-cancer.

**→ [elkhanany.github.io/breast-cancer-grants](https://elkhanany.github.io/breast-cancer-grants/)**

For fellows, this link opens straight to their view:
[elkhanany.github.io/breast-cancer-grants/?view=fellows](https://elkhanany.github.io/breast-cancer-grants/?view=fellows)

440 mechanisms across six funder buckets: government, state, institutional, foundation,
trial funding, and professional organizations. The institutional bucket means this institution
and the Texas Medical Center around it - BCM, Rice, UTHealth, MD Anderson, Baylor St. Luke's -
because the site badges it `Institutional / BCM`. An award run by an academic centre elsewhere
goes under `organization` instead.

The site opens on the **faculty view**, scored for one breast medical oncologist's profile. A
second view, **Fellows & trainees**, holds what a trainee may apply for: travel and meeting
awards, research grants, career development and young investigator awards, and fellowships. Its
scope is wider on purpose. The faculty view stays on breast cancer; the fellows view also takes
the pan-cancer society awards a fellow meets first (ASCO / Conquer Cancer, AACR, ASH, ESMO, SITC,
ACS, NIH), with breast-specific awards still marked and filterable. It is a separate view rather
than a filter because `fit`, `verdict` and the appointment-track screen are all scored for one
faculty profile and none of them transfers to a fellow — see `audience` below.

Industry portals are the awkward case: most are rolling, carry no deadline, and appear and
disappear without notice. Every one of them is re-read on every run, and the crawler also audits
whether each company on a 27-name pharma and diagnostics watchlist is represented at all.

## Why this exists

Grant deadlines move, programs quietly stop, and new calls post off-cycle. A static list of
deadlines is wrong within weeks. This repository is refreshed on a schedule and every change is
committed, so the git history is the audit trail:

```bash
git log -p --follow data/grants.json      # every deadline that ever moved
git log --oneline data/changelog.json     # a readable summary of each refresh
```

## Using the site

**Search** sits at the top of the page; press `/` (or Ctrl/Cmd+K) from anywhere to jump to it. It
covers sponsor, program, eligibility, notes, the fellow-eligibility note, source URL, award text,
flags and announcement numbers — `HT942526BCRPBTA122` finds the DOD record directly. Words match
at the start of a word, so `ASH` finds the American Society of Hematology and not "Washington";
`"young investigator"` in quotes is a phrase; `-pediatric` excludes a word. Matches are
highlighted, and the tiles, timeline and chip counts all follow the search. Under the box it says
where any other matches are: hidden by a filter, only in the other view, among the newly surfaced
finds, or retired, each one click away. The view and the search are kept in the address, so
`?view=fellows&q=travel` is a link you can send.

**Light or dark.** The toggle at the top right switches the theme; without a choice the page
follows the system setting. The choice is stored in your browser only.

Everything else is a filter:

| Control | What it does |
|---|---|
| **Urgency tiles** | Filter to a deadline band. The tiles always sum to the visible set. |
| **Timeline** | Click any dot to filter to that month. |
| **Bucket / angle chips** | Counts are faceted — they show what you would get, given your other filters. |
| **Kind chips** (fellows view) | Travel & meetings, research grants, career development, fellowships & training, and breast-specific only. |
| **BCM track** | Resolves the 20 track-gated awards in both directions. Stored in your browser only. |
| **Column headers** | Click or press Enter to sort. The sort menu stays in step. |

Every active filter appears as a removable token above the table, so an empty result always
explains itself. Rows expand for eligibility, source line, and the sponsor link.

## How it updates

Refreshed **every other day at about 2 AM Central** by one scheduled cloud routine
([ROUTINE.md](ROUTINE.md)): a crawler notices which sponsor pages changed, a discovery sweep looks
for funding the set lacks, and a refresh re-verifies what is due. Discovery runs ten lenses: eight
for the faculty profile, on breast cancer, and two for fellows, pan-cancer (travel and meeting
awards; research, fellowship and career-transition awards), each followed by a critic that asks
what its lenses missed. The research step is not
automated scraping. Each refresh re-reads the sponsor's own page, program announcement PDF, or
Grants.gov, because judging whether a deadline moved or a program ended is not something a
scraper can do reliably.

Each run ends in one commit to `main` on GitHub, and the push is the deploy: the GitHub Pages
workflow (`.github/workflows/pages.yml`) validates the data (`python3 tools/validate.py` and
`node --check app.js`) and republishes
[elkhanany.github.io/breast-cancer-grants](https://elkhanany.github.io/breast-cancer-grants/)
within minutes. Cloudflare Pages builds the same push into a mirror at
[breast-cancer-grants.pages.dev](https://breast-cancer-grants.pages.dev/).

Programs that stop are marked `"status": "retired"` with a date and reason. They are never
deleted, so a discontinued mechanism is not researched again from scratch.

See [REFRESH.md](REFRESH.md) for the exact procedure each refresh follows, and
[PIPELINE.md](PIPELINE.md) for how the three steps fit together.

## Data

`data/grants.json` — one object per mechanism under `grants`, plus top-level `generated` and
`count`, which every refresh must update.

| Field | Meaning |
|---|---|
| `status` | `active` or `retired` |
| `first_seen` / `last_verified` | when the mechanism entered the set, and when its terms were last confirmed |
| `retired_on` / `retired_reason` | set when a program stops |
| `loi_deadline` / `full_deadline` | the two dates as posted; either may be null |
| `next_deadline` | the next actionable date, LOI or full application, whichever comes first. `null` means nothing is currently posted — the majority case |
| `confidence` | `verified` (read on a primary source), `projected` (inferred from the prior cycle), `unverified` (page unreachable) |
| `verdict` | eligibility screen: `eligible`, `needs-check`, `track-gated`, `ruled-out` |
| `track_gate` | why an award is track-gated; the site keys on `requires tenure-track` / `requires NON-tenure-track` |
| `flags` | the specific disqualifying or cautionary criterion |
| `category` | funder bucket, drives the chips |
| `tier` | `early-career`, `mid-size`, `program-large` |
| `audience` | optional; who the sponsor admits. `["faculty"]` (the default when absent), `["fellow"]`, or both. It selects the view, so a fellow-only award leaves the faculty table entirely |
| `audience_note` | optional; one line on why a trainee may apply, with any citizenship rule, shown in the fellows view |
| `award_type` | optional; `travel`, `research`, `career` or `training`. Drives the fellows view's kind chips; when absent the site guesses from the program name |
| `focus` | research-angle tags; four are filterable as chips |
| `er_her2_fit` | `high` / `medium` / `low` disease relevance |
| `fit` | composite score, 0–140: disease relevance, research-angle overlap, award size, deadline proximity, eligibility |

**Always open the `url` before committing effort.** `confidence` records how the date was
obtained, not a guarantee that it still holds.

`audience` is a durable property of the award — who the sponsor will take — not a judgment about
who should look at it today. That matters because the rest of the record is scored for one
person: `verdict` and `track_gate` screen against his appointment, and `fit` weights relevance to
his program. Mixing a trainee award into that model is what let two records read `eligible` for
programmes that bar faculty outright. So the fellows view hides `fit`, disables the eligibility
screen, drops the track toggle, and shows the sponsor's own stage rule instead.

## Running locally

The page fetches its data over http, so opening `index.html` from disk will not work. Serve the
repository root:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>. On Windows use `py -m http.server 8000` if `python` is not on
your PATH.

## Caveats

- Federal timing is unusually unstable right now. FY27 DOD BCRP is not appropriated. NCI no
  longer publishes paylines. NIH stopped posting notices to the NIH Guide in FY2026, so
  Grants.gov is the single official source.
- Records marked `unverified` are usually behind an institutional login. The mechanism is real;
  the timing is not established.
- Five mechanisms are currently entered twice, once as a standing program and once as a specific
  posted cycle. They carry different analysis rather than being straight duplicates. See the
  reconciliation note in [REFRESH.md](REFRESH.md).

## Your settings are private

The appointment-track toggle is stored in your browser's `localStorage` under `bcgr.profile.v1`,
and the light or dark choice under `bcgr.theme.v1`. Neither is ever committed. The data in this
repository is public funding information only.

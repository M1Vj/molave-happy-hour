# Molave Happy Hour Awards

**UI/UX design specification · 14 December 2026 · Mobile web**

The central task is to pick a person you recognize, check who you picked and move on. The interface stays monochrome so the only color on the ballot comes from real portraits. A voter never needs to know a surname, type a room number, or see live standings.

This is a build specification. Measurements, budgets and pilot thresholds are design targets. Examples use fictitious names and counts. Read the title, copy, rooms, roster, eligibility, category order and survey state from data.

## 1. Research findings and design decisions

### The cost of the long ballot

With 60 eligible people, a three-column grid has 20 rows. Across 22 full-roster awards, exhaustive scanning could expose **1,320 cards in 440 rows**. These are upper bounds for that example, not predicted behavior. At 390 CSS px, a 114 px portrait plus 52 px caption and 12 px row gap consumes roughly 178 px per row. A known room with six eligible people cuts the same search to **two rows**. That makes room selection worth permanent space near the question. Keep the entire roster browseable for people who remember only a face.

| Evidence and limits | Decision for Molave |
|---|---|
| In a [visual-search experiment with familiar and unfamiliar faces](https://pubmed.ncbi.nlm.nih.gov/23694681/), familiarity improved performance. [Nielsen’s recognition heuristic](https://media.nngroup.com/media/articles/attachments/Heuristic_Summary_A4_compressed.pdf) favors visible cues over memorization. Neither establishes a minimum portrait size. | Keep the whole face visible in a square crop. Show the familiar name and room below it. Make the entire card selectable. A name dropdown or a carousel would hide most recognition cues. Test at 320 px with real devices. |
| [Research on repeated spatial layouts](https://link.springer.com/article/10.3758/s13423-024-02508-1) finds faster search in learned arrangements. [Pew’s survey guidance](https://www.pewresearch.org/writing-survey-questions/) warns that earlier choices can attract more responses in self-administered surveys. This is a tradeoff, not evidence of an unbiased election. | Shuffle active IDs once per new ballot. Preserve their relative order when moving between awards, narrowing results, revisiting or resuming. Each voter gets an independent order. Never promote prior choices, the voter’s room, or current leaders. |
| [Baymard’s mobile filter observations](https://baymard.com/research-articles/how-to-design-applied-filters) show how hidden filters confuse people about what is available. The research concerns shopping lists, so verify transfer with dormmates. | Keep the selected room visible in the strip, with the result count and a one-action reset above the grid. A new award starts at All. A filtered-out selection remains named in the action bar. |
| A [questionnaire-length review](https://pubmed.ncbi.nlm.nih.gov/22152180/) found lower response rates for longer instruments but could not separate content from length. [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/) recommend one decision per step. | Remove ineligible questions before numbering. Show one award, an accurate denominator, Back and resumable progress. Avoid an invented completion-time promise. |
| [WCAG on input](https://www.w3.org/WAI/WCAG22/Understanding/on-input.html) addresses unexpected changes of context. In a [radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/), arrow keys can change selection. | A tap or arrow changes only the choice. Explicit **Next** costs one extra tap per award but lets people correct a slip without navigating back. Never use a timer, swipe or double-tap to advance. |
| [GOV.UK check answers](https://design-system.service.gov.uk/patterns/check-answers/) recommends targeted changes with previously entered information preserved. | Show a face beside each answer. Change opens just that award and returns to the same review row. Only the final button sends votes. |
| [Google Forms](https://support.google.com/docs/answer/139706?hl=en) separates a response summary from detail and offers CSV. The [UK Government Analysis Function](https://analysisfunction.civilservice.gov.uk/support/communicating-analysis/introduction-to-data-visualisation-e-learning/module-9-pie-charts/) recommends few slices and a meaningful whole. Close values are difficult to compare by angle. | Put ranks and exact counts first. Use a small donut for share, group the tail without losing any votes and expose every nominee in a table. The chart never decides a tie. |

**Pilot before opening.** On a small phone, ask five volunteers to locate a familiar face without text, find another by room, search a nickname, correct a slip, resume and change one review answer. Use consented test portraits and a mock ballot. Observe searches near the beginning and end of a full run. Record only timings, scroll distances, accidental advances and help requests. Aim for 5/5 successful corrections and zero accidental advances. If fewer than four find the room filter unaided, try a visible second row of room buttons before adding a tutorial. If late searches slow down, test a compact room-grouped directory against the stable shuffle and check for room-order bias. This small pilot diagnoses problems. It cannot establish fairness or population-wide success rates.

## 2. Design system

### Surfaces, ink and rhythm

| Token | Value | Use |
|---|---|---|
| paper / canvas | `#FFFFFF` / `#FAFAFA` | Voting page and fields / admin background |
| wash / pressed | `#F4F4F4` / `#EEEEEE` | Skeletons, hovered rows / pressed secondary controls |
| hairline / control | `#DEDEDE` / `#737373` | Decorative dividers / necessary input outlines on white |
| ink / secondary / muted | `#111111` / `#404040` / `#595959` | Headings, selected controls / body / captions and hints |
| inverse / primary hover | `#FFFFFF` / `#292929` | Primary text on ink / hover fill |
| focus / gap | `#111111` / `#FFFFFF` | 2 px external outline with 2 px white separation, including on photos |

Use the same tokens for success, warnings and errors. Pair an outlined check, clock, lock or exclamation with plain text. Errors have a 2 px ink border and a corrective sentence. No colored badges, colored browser accents, gradients, ornamental illustrations, metallic medals, confetti, photographic tints or grayscale filters on faces. Use 20 px monochrome line icons with 1.75 px strokes. Text labels carry the action.

Use **Inter Variable** with system-ui and sans-serif fallbacks. Pair with **ui-monospace, SFMono-Regular, Consolas, monospace** for short progress counters and ranks. Use tabular figures for counts and percentages. Use sentence case and keep the original spelling of names.

| Role | Mobile size / line height | At 768 px and up | Weight and tracking |
|---|---|---|---|
| Welcome title | 32 / 36 | 44 / 48 | 650, −0.035em |
| Award or page heading | 24 / 28 | 32 / 36 | 650, −0.025em |
| Section heading | 20 / 24 | 22 / 28 | 600, −0.015em |
| Body, input, primary action | 16 / 24 | 16 / 24 | 400 body, 600 action |
| Name, table, navigation | 14 / 20 | 14 / 20 | 550 name, 450 table, 600 active |
| Room, hint, counter | 13 / 18 | 13 / 18 | 450, counters 500 |
| KPI | 28 / 32 | 36 / 40 | 600, −0.025em |

Sizes are CSS px at the default root. Implement text in rem with unitless line height. Spacing scale in px is **4, 8, 12, 16, 20, 24, 32, 40, 48, 64**. Use 1 px solid separators, 4 px radius on thumbnails and rank tiles, 6 px on cards, chips, fields and buttons, 10 px on dialogs. Only radio and check indicators are circular. No resting shadow. Floating dialogs use `0 8px 32px rgb(0 0 0 / 12%)` over a 36% black scrim. Sticky edges use a hairline. Hover and press transitions take 100 ms, focus and selection are immediate. No slide transitions between awards.

### Monochrome chart tokens

SVG patterns use a 6 × 6 px repeating tile and 1 px marks unless specified. Keep each key identical in chart, legend and print. The eight tokens form a reusable scale, never an instruction to draw eight adjacent wedges.

| Key | Fill | Pattern |
|---|---|---|
| S1 | `#111111` | Solid |
| S2 | `#303030` | White 45° lines |
| S3 | `#505050` | White dots, 1 px radius |
| S4 | `#707070` | White horizontal lines |
| S5 | `#909090` | Ink vertical lines |
| S6 | `#B0B0B0` | Ink −45° lines |
| S7 | `#D0D0D0` | Ink dots, 1 px radius |
| S8 | `#F0F0F0` | Ink diagonal crosshatch, 8 px tile |

Use S1, S6, S3, S7, S4 in that order for individually named slices. Reserve S8 for the remainder. Reserve S2 and S5 for additional comparison series. Separate wedges with a 1 px white gutter plus 1 px ink contour. Never depend on the contrast of two adjacent grays. Position numbers and labels on paper outside the chart.

## 3. Information architecture and flow

| Surface | Ordered states | Navigation contract |
|---|---|---|
| Voter, `/` | Load survey → closed, resume or welcome → room and role → eligible awards → Review & Submit → receipt | One history entry per forward step. Back restores the previous state. No ballot data, search strings or credentials in URLs. A receipt replaces the live flow and guards against history resubmission. |
| Admin, `/admin` | Passcode → Results → Categories / Occupants & Photos / Survey Settings → Sign out | Four labeled navigation links with the active one underlined and marked current. A query parameter may retain only the section. After authentication restore that section. Load protected data only after authorization. |

### Eligibility is two separate decisions

Map the voter’s **Freshman** to `freshman` and **Bigbrod** to `bigbrod`. Among these two roles only, `non_freshman` matches Bigbrod. Refuse missing or unrecognized roles. Read active categories in ascending `sort_order`, breaking equal positions by immutable ID. Match `voter_eligibility` first. Independently apply `nominee_pool` to active occupants. Room filters only narrow the visible pool. Never infer a rule from a title or the voter's room.

| Example category | Who votes | Who appears | Freshman sees | Bigbrod sees |
|---|---|---|---|---|
| General award | `all` | `all` | Yes | Yes |
| Bigbrod-of-the-Year | `freshman` | `bigbrod` | Yes | No |
| Freshman-of-the-Year | `non_freshman` | `freshman` | No | Yes |

For 20 shared awards and those two specials, each role gets **21** steps. Any other count comes from the same predicate. No hidden step, disabled placeholder or ineligible answer in the submission. Room and role do not identify a person, so the UI cannot enforce a self-vote ban or guarantee one vote per resident.

**Proposed ballot policy.** Require one selection per visible category. No default candidate, skip or abstention. An empty eligible pool is a configuration error. Validate both roles before opening and block an affected ballot with a retry path if data changes. A room-only edit retains choices. Before changing role show how many answers will disappear, offer Cancel, then keep only still-valid pairs and route to the first missing award or review. Recompute position and totals atomically.

### Shared component contracts

The names below describe UI inputs and events. They do not require a particular framework, route structure or database migration.

| Component | Inputs → actions | Invariant |
|---|---|---|
| SurveyShell | settings, availability, pending state → retry, resume, discard | Server state takes priority over cached state. A load failure never means closed. |
| BallotProgress | eligible ID list, current ID, valid answer map → back | Position and completed count are separate. Count only valid responses. |
| RosterFilter | eligible ordered people, query, room → change query, set room, clear filters | Emit a visible subset. Never mutate answers or eligibility. |
| PortraitChoiceGroup | category ID, visible people, chosen ID → choose one ID | Key by immutable person ID. One native radio group per award. No nested buttons. |
| BallotBar | selection summary, mode, pending → reveal choice, next, review, save change | Only the explicit forward action navigates. Guard against two activations during a transition. |
| ReviewList | voter context, ordered eligible categories and answers → change context, edit one, submit | Revalidate against fresh data before sending. A missing answer links to its award. |
| ResultsPanel | snapshot time, category metadata, counts by person → pin slice, expand table | One calculation supplies leaderboard, chart, CSV and print. Never re-rank rounded percentages. |
| EditDialog / ImportPreview | original values, proposed changes, issues → cancel, save, retry failed | Validate before committing. Keep unsaved inputs on failure. Restore focus to the trigger or next surviving row. |

## 4. Voter blueprints

### V1. Entry and profile

Center a single column up to 480 px wide, with 16 px phone gutters and 32 px desktop gutters. Begin 32 px below the safe area on phones, 64 px on desktop. In order show semester, survey title, welcome message, short instructions, disclaimer and the two labeled fields. Use a native **Room no.** select with an empty prompt and configured values, initially 1–10. **I am a** is a two-column radio fieldset with 48 px minimum options, Freshman and Bigbrod. Neither is preselected. Explain “Your role determines which awards you’ll see.” Once both are valid, show the eligible count above the 48 px full-width **Start voting** button.

On invalid Start, retain inputs and focus a linked error summary. While loading, reserve title and form space with static gray blocks. If closed, replace the form with the semester, title, lock icon and “Voting is closed.” Offer **Check again**. A failed request shows “We couldn’t load the ballot” and **Retry**. Do not fetch portraits for a closed ballot.

### V2. Choose one person

Example at 390 px, with the keyboard dismissed. The diagram shows hierarchy. The number of room chips in view depends on the available width.

```text
  ‹ Back                      Award 7 of 21
  ━━━━━━━━━───────────────  6 answered
  Best storyteller
  Who keeps the room listening?

  Search by name or nickname            [×]
  All   1   2   3  [✓4]  5   6   7  …    ›
  Room 4 · 6 of 60            Clear filters

  [ portrait ] [ portrait ] [ portrait ]
  Kai          Jo           Sam
  Room 4       Room 4       Room 4
  [ portrait ] [ portrait ] [ portrait ]
  …
  ─────────────────────────────────────────
  [✓] Kai · Room 4                 [ Next ]
```

**Layout.** Keep one page scroll, without a nested vertically scrolling grid. Size the voter column to at most 960 px including gutters. All ranges use viewport CSS px. The number of columns may drop at large text sizes to keep names understandable.

| Width | Side gutter | Columns | Column / row gap | Example portrait width |
|---|---|---|---|---|
| 320–359 | 12 | 3 | 8 / 12 | 93.3 at 320 |
| 360–599 | 16 | 3 | 8 / 12 | 114 at 390 |
| 600–899 | 24 | 4 | 12 / 16 | 171 at 768 |
| 900 and up | 32 | 5 | 16 / 20 | 166.4 at the cap |

**Sticky regions.** Start with a 48 px Back and progress row, a 3 px progress track filled by valid answers divided by eligible awards, then the full wrapping heading and optional description in normal flow. After the heading leaves view, replace the progress row contents with Back, a compact award title and position. Retain the full heading in the document. Under this row pin the 44 px search field and room strip with 8 px gaps. Keep the status line in flow. Reserve a measured bottom inset for a sticky action bar with 12 px vertical padding, 48 px button and device safe area. No duplicate focusable header. On viewports below 600 px high, with a virtual keyboard, or when pinned regions would occupy over 40% of the visual viewport, let filters and header scroll away. Unpin the footer too if it obstructs input. The focused field and selected card must remain reachable.

**Find someone.** Keep a visible search label, an empty search field and a 44 px clear-query button when populated. Search full name and nickname locally on every completed input, respecting IME composition. Trim, case-fold, normalize accents and spaces in a comparison copy only. All query words must match substrings in the combined fields. Intersect with one room or All, preserving order. No remote requests per keystroke. Keep typing focus, bring the start of the results into view, and announce the result count after 250 ms of quiet.

Use a labeled **Room** strip with All plus each configured number in natural order. Each chip is a 44 × 44 px minimum single-choice control with 4 px gaps. Ink fill and a check identify the active value. On narrow screens keep All visible, show a partial next chip and a 44 px scroll control for overflow. Support horizontal swipe, focus scrolling and keyboard access through the last room. Show the active room in the count line even if scrolled out. Desktop fits the full strip. **Clear filters** resets both controls. Zero matches says “No matches in Room 4” with **Clear filters**. An empty underlying pool instead says “This award has no eligible nominees. Please contact the organizer.” Offer Retry and Back.

**Recognize and choose.** Use edge-to-edge 1:1 images with `object-fit: cover` and `object-position: center top` by default. Preview square crops in admin and allow manual repositioning to protect faces. Keep natural color and avoid overlays on eyes. Below each image reserve at least 52 px for a familiar label and room. Prefer nickname, otherwise full name. For duplicate labels add a surname or full name, then room and an organizer-provided distinguishing label if still ambiguous. Wrap rather than clip distinguishing text. A failed image leaves a same-size initials tile, full name and room, with the choice still available.

The full label activates its radio on release. A vertical pan must never select a card. Selection draws a 2 px inset ink outline with white separation and a 24 px white-on-ink check in the caption corner. Reserve its space before selection. Do not dim other faces, move the chosen person to the top or deselect on a second tap. Replacing a choice updates the footer immediately. The footer shows “Choose one person” and disabled Next until valid, then a 32 px thumbnail, name, room and **Next** at least 96 px wide. Let text wrap and grow the bar. Activating the summary clears restrictive filters and reveals the selected card. If hidden by a filter, explicitly label the summary “Show selection” alongside the name. Keep the chosen ID in the answer map even when its radio is absent. No visible radio is checked until the selection reappears or is replaced.

**Move.** Next persists the answer, clears query and room filter, scrolls to the start and focuses the next heading. The last Next reads **Review answers**. Back restores the previous selection and, within the session, filters and scroll anchor by person ID. On resume, reveal the current choice if any. Never carry a selection into a different award. An edit from review stages changes separately. **Save change** commits them and **Cancel** discards them. Both return focus to the originating row.

### V3. Drafts, review and submission

**Device persistence.** Offer “Save progress on this device” at entry, with a shared-device warning and an in-memory alternative. Default off for shared-device safety. When enabled, write a small versioned localStorage record after each committed selection, profile or step change. Scope it to an opaque survey/run ID and include revision, expiry, room, role, current step, shuffle seed or ordered IDs and the category-to-person ID map. Never store names, photo data, search text, passcodes or session credentials. IDs can still reveal votes to someone with device access. [MDN documents persistence and blocked storage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) and [OWASP describes local storage exposure](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).

Proposed expiry is 24 hours after the last edit or the event’s configured end, whichever comes first. On entry validate shape, run, expiry, current rules and IDs before offering **Resume · 6 of 21 answered** or **Discard and start over**. Confirm discard. Reconcile revisions by immutable ID, explain invalidated choices and revisit missing answers. A reset must invalidate previous runs even if title and semester stay the same. Clear only this draft on discard, expiry, reset, opt-out or confirmed success. If reads or writes fail, keep the in-memory ballot and show “Progress is only available in this tab.” Never claim that a draft has been submitted.

**Review.** Use a 720 px maximum column, heading **Review & Submit**, room and role with Change, then one 64 px minimum row per eligible award. At phone width place the award title above a 40 px portrait, name and room with a right-aligned 44 px Change action. On wider screens align award and nominee side by side. Give each action a unique accessible label such as “Change Best storyteller”. A sticky footer shows valid count and **Submit votes**. Explain finality immediately above it. Missing or invalid rows say “Choose someone” and link to the award. Disable final submission until all rows are valid.

**Send once.** On activation lock submission, announce “Submitting votes…” and reuse one request identity across retries. The server must check open state, duplicate policy, role, room and every eligible pair as one operation. If the response is lost, show “We couldn’t confirm your submission” and reconcile status before retrying the same request. Never generate a new ballot automatically. A confirmed duplicate gets a distinct “A ballot from this device was already received” state. A closure during voting preserves the unsubmitted draft until expiry and offers Check again. A stale ballot returns to affected rows. Only a confirmed success clears the draft and shows a monochrome check, **Votes submitted**, semester and **Done**. No results, fanfare or public receipt containing choices.

**Integration dependencies.** A dependable run ID, ballot revision, idempotent submission result and duplicate-policy signal must come from the application contract. A local draft or editable device marker cannot enforce any of these. Keep retry protection active even when multiple submissions are allowed. Show **Start another ballot** only when that setting permits it.

## 5. Admin blueprints

### A1. Gate and workspace

At `/admin`, center a single 360 px maximum column with 20 px gutters. Show **Happy Hour Awards**, **Admin access**, a labeled masked **Passcode** input, Show/Hide, a full-width **Sign in** button and **Back to voting**. Allow paste, password managers and Enter. No numerical-only keyboard unless the actual passcode format requires it. Keep focus in the field on “Passcode not recognized.” Announce a server-supplied cooldown when applicable. Connection failure offers Retry. An expired session hides results and returns to this gate. Never put a passcode in client configuration, localStorage or URLs. Protect every admin read, export and write at the server.

After sign-in, use a 1200 px maximum shell. At 1024 px and up, use 32 px gutters, a 64 px masthead with title, semester, **Open** or **Closed** in text and Sign out. A 48 px section navigation row sticks to the top. On smaller widths use 16 px gutters and four links in a two-by-two grid in normal flow, allowing labels to wrap. Leave room for a full-width section heading and primary action. Dialogs are up to 520 px wide, bulk previews up to 880 px. At phone width use a full-height sheet with a visible Cancel button, scrollable body and accessible save area.

### A2. Results

```text
  Results                  Updated 19:42    Refresh    CSV    Winners sheet
  Responses                Rooms reporting           Voter roles
  42                       9 / 10                    18 Freshman · 24 Bigbrod
  Responses by room        [ten labeled horizontal bars and exact counts]
  Jump to award [ All award titles in survey order                       ]
  ───────────────────────────────────────────────────────────────────────
  07   Best storyteller                         40 votes · All voters
  #1   [face] Kai   Room 4     12   30.0%        (donut)   1  Kai   12  30.0%
  #2   [face] Jo    Room 2     10   25.0%          40      2  Jo    10  25.0%
  #3   [face] Sam   Room 7      8   20.0%         votes    3  Sam    8  20.0%
                                                           4  Others 10  25.0%
  ▸ All nominees (60)
```

**Snapshot.** Use one consistent result set for the page and exports. State the refresh time with local timezone. Manual Refresh preserves scroll, selected award, pinned slice if still present and expanded tables. If refresh fails, retain the last successful snapshot labeled “Showing results from …” with Retry. Never replace failed data with zeros. On first load show three placeholder figures and a category block. On first-load failure show a page-level Retry. With no submissions, render real zero KPIs and every configured award with “No votes yet”.

**Participation.** Use three equal KPI columns at 768 px and up, separated by hairlines. Below that, put responses and rooms side by side, then role split full width. Count accepted submissions once each. Coverage is distinct configured voter rooms represented divided by configured rooms. Role counts also use voters, never nominees. If multiple submissions are allowed label the metric **Responses**, never **Unique voters** or **Turnout**. Show all configured rooms, including zero, in natural order in a 32 px row per room. Left label 72 px, ink horizontal bar scaled from zero to the largest count, right-aligned value 44 px. All-zero data has blank tracks and printed zeros. Provide the same labels and counts as a semantic table. Missing roster capacity means no room participation percentages.

**Award index.** Render one section per database category in configured order, including zero-vote categories. Keep inactive ones labeled **Inactive**, with historical results intact and out of the current certificate list by default. A native **Jump to award** select and **Go** action focus the requested heading. Add **Back to awards** after each section. Keep all headings and summaries in the document. Defer costly charts until near the viewport. Do not hardcode titles, IDs or a count of 22.

**Award layout.** Use a 24 px top gap, hairline, ordinal, wrapping title, voter eligibility and valid vote count. From 1024 px, split the body into a 52% leaderboard and remaining chart area with 24 px gap. Below that stack leaderboard, donut, legend and disclosure. At 600–1023 px the donut and legend can share a row. Below 600 px center the chart above full-width legend rows. Stretch **All nominees (N)** across both columns.

#### Ranking and denominator

1. Count each valid accepted vote once in its own category. For candidate *i*, share is `100 × votes[i] / sum(category votes)`. Never use total survey responses. A role-restricted category can have a much smaller denominator. Flag inconsistent, missing or duplicate records for investigation and withhold the affected certificate until reconciled.
2. Sort positive counts descending. **Rank = 1 + number of nominees with strictly more votes.** Within a tie order by display name, room then stable ID for presentation only. Show every person with rank ≤ 3, including ties at the boundary. Counts 7, 7, 4, 4, 1 give ranks 1, 1, 3, 3, 5. Both first-place people are co-winners. Never invent a rank 2 or silently break a tie. Zero votes display an em dash for rank and cannot win.
3. Give every ranked row a 32 px rank tile, 44 px square portrait, name and room, integer count and one-decimal share. At 320 px put room under name and percentage under count. Rank 1 uses ink with white text, 2 uses pressed with ink, 3 uses paper with an ink outline. Equal ranks share styling and a visible **Tied** label. One or two positive nominees produce only actual ranks. With none, show “No votes yet” and no chart or winner.
4. Display percentages independently rounded to one decimal. Use raw counts for arcs. A visible note may explain a 99.9% or 100.1% total. For zero denominator display “—” for percentages and omit arcs. A sole positive nominee receives a full ring and 100.0%.

#### Donut, legend and complete list

Use an SVG donut 184 px across on phones, 216 px on desktop, inner diameter 62% of outer. Start at 12 o’clock, clockwise. The center shows category vote count and “votes”. Keep all named segments in leaderboard order, then **Others (N)**. For up to five positive nominees draw each. Above five, use at most four named nominees and group the rest. Move a whole tied group into the remainder if it would cross the cutoff. If more than four people tie for first and there are more than five positive nominees, use a single patterned segment labeled “N nominees tied for first” for that group, plus a remainder only when present. All tied people stay individually visible in the leaderboard and table.

Example with six positive counts **12, 10, 8, 4, 4, 2** and 40 votes gives named slices of 30%, 25%, 20% and Others of 25%. The tied fours stay together. Exclude zero counts from Others. Use the exact sum of member votes, never a difference of displayed rounded percentages.

Each legend row is a full-width button at least 44 px tall with a numbered pattern sample, name or group, count and percentage. Match the adjacent slice by number and pattern. Hovering a wedge or focusing its legend button outlines both and displays a tooltip with name, room where applicable, votes, denominator and share. Tap or click pins the detail, repeat or Escape dismisses it. Keep the tooltip in bounds, hoverable and visible while pointer or focus remains. No essential information depends on a tiny wedge. Use the legend as the single keyboard control set, with `aria-pressed` for pinned state. Activation of a grouped entry also opens its member rows in the full table.

**All nominees** is a native disclosure containing a captioned table with rank, name, room, votes and share, including eligible zero-vote nominees and retained historical vote recipients. Default order matches rank. On phones combine name with room and votes with share into labeled cells. A short textual summary and the table convey the complete chart data per [W3C complex image guidance](https://www.w3.org/WAI/tutorials/images/complex/). Hide duplicate SVG graphics from assistive technology. Never hide the table behind a hover interaction.

### A3. Export and certificates

**Export CSV** downloads aggregate results for the complete snapshot regardless of which panels are open. Use UTF-8, header row, RFC-style quoted fields with doubled embedded quotes and a timestamped filename. One row per category and nominee, with fields `category_id,category_title,active,voter_eligibility,nominee_id,full_name,nickname,room,rank,tied,votes,category_votes,percent`. Use blank rank and percent where undefined. For a category without nominees emit one summary row with blank nominee fields and zero votes. Exclude individual voter choices, device identifiers, passcodes and photo URLs. Treat user-entered spreadsheet text as untrusted and test formula-safe export in the intended spreadsheet reader following [OWASP CSV guidance](https://owasp.org/www-community/attacks/CSV_Injection). Explain any export failure without navigating away.

**Winners sheet** opens an admin-only print preview with event title, semester, generated time, award titles and full certificate names exactly as recorded, plus room, winning count and tie label. Show each co-winner on a separate line. Flag “No winner yet” for empty awards. While open, mark every page **Provisional**. Use A4 portrait, 14 mm margins, 11 pt body, 15 pt headings, black on white, repeated table headers and `break-inside: avoid` on each award where it fits. Suppress site navigation, charts, button chrome, backgrounds and photos. Provide **Print** and **Back to results**. Cancelling print must not change survey state.

### A4. Categories

List position, title, voters, nominee pool, active state and actions. On phones use wrapping rows with a second metadata line and a labeled actions menu. **Add category** and **Edit** use a required trimmed title, optional description, **Who votes?** (Everyone / Freshman / Bigbrod), **Who can be nominated?** (Everyone / Freshman / Bigbrod), and Active. Map Bigbrod voters to `non_freshman` and nominees to `bigbrod`. Show a preview of the affected role paths and eligible nominee count. Block activating an empty pool. Save new items at the end.

Offer drag handles and **Move up / Move down** buttons. Retain focus and announce “Moved to position 4 of 23”. Save order together and revert with Retry if rejected. A stale write prompts reloading current order. **Delete** names the category and requires confirmation. Where votes reference the record, offer **Archive** instead. The scaffold’s cascading foreign keys make a destructive delete unsafe for historical results. Enforce this on the server too.

### A5. Occupants & Photos

Above the list show **Add occupant**, **Paste CSV**, **Upload photos**, a search field, room and role filters, and **Missing photos (N)**. Each row shows a 48 px portrait or initials, full name, nickname, room, role, active state and Edit. On mobile put the metadata below the name. Require full name, valid room and role. Support optional nickname, replace/remove photo, square crop preview and active state. Warn on identical visible identities. Confirm removal of a photo separately. Confirm deletion for unused records only. Archive referenced people so their votes remain legible.

**Roster paste.** Show the header `full_name,nickname,room_no,role` with a fictional example `"Rivera, Alex",Lex,4,freshman`. Parse quoted CSV, accept pasted tab-separated spreadsheet rows, preserve leading text and diacritics, trim outside whitespace and validate configured rooms and roles. Preview line number, values, possible duplicates and field errors. Existing names never trigger an automatic overwrite. Require resolving collisions or explicitly excluding rows. **Import N occupants** confirms exactly the previewed additions. Report imported, skipped and failed counts and preserve only failures for retry. Zero valid rows disables import.

**Photo batch.** A dashed 1 px control-colored drop area includes **Choose photos** for keyboard and touch and accepts multiple files. Display the server’s allowed formats and size limit before selection. Preview supported images with correct orientation, square crop, file name and matched occupant. Reject unsupported or unreadable files individually. Offer manual crop positioning with directional buttons as well as dragging. Remove unnecessary metadata when preparing thumbnails.

1. Remove the final extension, normalize Unicode, case and separator runs, then compare the entire filename stem against the same normalized stable ID, full name or nickname. For example, `alex_rivera.jpg` can suggest “Alex Rivera”. Never infer identity from pixels or choose a fuzzy match.
2. Suggest only one unambiguous match. Flag collisions, multiple files for one person, missing matches and existing photos. Provide a searchable manual assignment with name, room and current portrait. Never overwrite without explicit Replace.
3. Show **Upload N confirmed photos**, per-file progress, completed count, Cancel remaining and Retry failed. Keep successful assignments intact. Show the saved crop back in the roster and refresh the versioned thumbnail.

### A6. Survey Settings

Group **Event details** (title, semester label, welcome message, disclaimer), **Voting** (open/closed, duplicate policy) and a separated **Reset votes** section. Validate required title and semester, preserve unsaved edits, give each save a pending state and announce success only after acknowledgement. Warn before leaving a dirty form.

* **Open voting** previews each role’s award count, empty pools, unresolved identities and missing photos. Empty ballots and empty nominee pools block opening. Missing photos are warnings with a link to the filtered roster. **Close voting** requires confirmation explaining that in-progress ballots cannot submit while closed. Show the server-confirmed state everywhere.
* **Allow multiple submissions from this browser** reflects the configured setting. Default off. Explain that browser-based checks cannot verify identity. Show the expected receipt behavior before saving. A retry of the same submission must never increment the count twice.
* **Reset votes** requires a closed survey. Show the current semester, affected response count, **Export CSV** and the exact consequence. Require typing **RESET** and activating **Delete N responses**. Focus Cancel initially. Recheck the count and closed state on confirmation. A changed count requires another preview. Reset responses and votes together, rotate the run ID, preserve the roster, photos, categories and settings, and remain closed. On uncertain completion refresh server status before any retry.

**Change control.** While voting is open, require closing before eligibility, roster membership, order or duplicate-rule changes. Once votes exist, protect the original meaning of each counted category. Block incompatible changes until a new run or an explicitly confirmed reset. Never silently recalculate who was eligible for a historical vote. Distinguish an archived award from a deleted one. Require an explicit retention decision before discarding historical records.

## 6. Accessibility and performance acceptance

Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). These requirements need implementation and manual verification.

| Area | Acceptance contract |
|---|---|
| Contrast | Normal text ≥ 4.5:1, large text ≥ 3:1, [essential component boundaries and state cues](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) ≥ 3:1. Calculated on white, ink is 18.88:1, muted 7.00:1 and control 4.74:1. Hairlines are decorative only. Verify focus, hover, pressed, errors and forced colors. |
| Touch and reflow | Use **44 × 44 CSS px** minimum action areas throughout, the [enhanced target](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html) above the AA minimum. Use 48 px for primary actions. Provide non-drag alternatives per [WCAG dragging movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements). Support 320 CSS px, 200% text and 400% zoom without page-level horizontal scrolling. Allow two or one column and wrap room controls when zoom demands it. |
| Focus and input | One main heading, skip link, landmarks, fieldsets and legends. Native radios use Tab into/out of the group, arrows between options and Space to choose. Search precedes the roster. Preserve visible focus when filtering. Add scroll padding for both [sticky boundaries](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html). Dialogs contain focus and restore it on exit. Escape cancels a dialog or dismisses [hover/focus details](https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html). |
| Names and feedback | The native label contains the person’s full name, nickname if present, and room. Use empty image alt text when that label supplies the same identity. Use one polite status region for counts and saved feedback. Use linked inline errors, `aria-invalid` and a [focused error summary](https://design-system.service.gov.uk/components/error-summary/). Do not announce every keystroke or photo load. Respect reduced motion and avoid flashing or shimmer. |
| Images | Generate square 128, 256 and 384 px variants, modern formats with a supported fallback. Use responsive `srcset` and `sizes` matching the grid, explicit width and height, aspect ratio and reserved caption space. Load first-viewport portraits eagerly and [lazy-load below the fold](https://web.dev/articles/browser-level-image-lazy-loading) with async decoding. Never fetch all original uploads for the grid. Reuse versioned thumbnails across awards within the permitted cache lifetime. |
| Responsiveness | Filter 60 in-memory records without network or list virtualization. Budget ≤ 100 ms from typing to visible results, ≤ 35 KiB per typical 256 px thumbnail and ≤ 500 KiB total initial portrait transfer at 390 px. Measure actual browser prefetch behavior. Keep admin charts and upload tools out of the voter bundle. Reserve chart dimensions before drawing. |
| Measurement | Target [Core Web Vitals](https://web.dev/articles/vitals) at the 75th percentile by device class, LCP ≤ 2.5 s, INP ≤ 200 ms and CLS ≤ 0.1. Test cold and repeat loads under throttled mobile conditions. A 60-person event may have too little field data for a reliable percentile. Report lab and field data separately. Never log votes, searches, photos or draft contents to analytics. |

### Release scenarios

Use synthetic data first. Exercise 320, 390, 768, 1024 and 1440 px, landscape with the software keyboard, keyboard-only desktop, iOS VoiceOver and Android TalkBack. These scenarios are test requirements, all **not tested** at design handoff.

| Given | When | Then |
|---|---|---|
| 20 shared awards and two opposite-role awards | Start each role, then change role in review | Each path has 21 steps. Only the opposite-role special appears. Invalid answers disappear after confirmation. |
| A 60-person roster, two people called Sam and one broken image | Filter Room 10, search by nickname and clear | Every eligible person remains reachable. Labels disambiguate both Sams. No grid jump or lost selection. |
| A selected card outside the current filter | Tap Show selection, scroll across the card, then press Next twice quickly | The original choice is revealed, scrolling does not vote and only one step advances. |
| Saved progress and a valid run | Reload, resume, change award 3 from review, then return | Relative roster order and valid answers survive. Focus returns to row 3. No other answer changes. |
| Blocked storage, stale run or a closed survey | Attempt to resume or send | The relevant warning appears. An invalid draft cannot submit. No false success is shown. |
| A server-accepted submission with a lost response | Retry the same request | Exactly one accepted response exists. The receipt appears only after reconciliation. |
| Counts 7, 7, 4, 4, 1 and another award with no votes | Inspect rankings, table, CSV and print | Ranks are 1, 1, 3, 3, 5. Both winners print. No zero-vote winner appears. |
| Six tied leaders or a long tail of 60 people | Use hover, keyboard and touch to inspect the donut | At most five slices account for all votes. No tie is split by grouping. Every nominee is in the table. |
| A new category, ambiguous filenames and a quoted CSV name | Reorder, import and upload | Results follow the new order. Commas survive. No ambiguous match or replacement is silently applied. |
| Votes linked to an occupant and a category | Attempt deletion, cancel reset, then test confirmed reset on disposable data | Linked records are protected. Cancel preserves counts. Confirm clears only the run’s votes and responses and leaves voting closed. |
| Screen reader, enlarged text and sticky controls | Complete one ballot and inspect an admin chart without a pointer | All actions have names and visible focus. No focus is trapped beneath a bar. Exact chart data is readable without wedges. |

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install` — install dependencies.
- `npx vercel dev` — run the app **and** the local Vercel serverless function at `/api/chat`. Use this whenever you're touching Cogni-Flow AI or anything that calls the chat API.
- `npm run dev` — Vite only, no API routes. Fine for UI-only work that doesn't touch `/api/chat`.
- `npm run build` — production build to `dist/` (do not edit `dist/` directly).
- `npm run preview` — serve the built bundle for a visual check.

There is no lint or test script configured. Verify changes by running the affected screen with `npx vercel dev` (required when API behavior changes) and, for build-affecting changes, confirming `npm run build` succeeds.

## Architecture

### Dual auth system — know which mode you're in

The app runs in one of two auth modes, decided entirely by whether `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set (`src/supabaseClient.js` exports `supabaseConfigured`):

- **Not configured (default/demo mode):** student accounts live in `localStorage` (`cognibridge_students`, seeded from `demoStudents` in `src/constants.js`), and mentor login is a hardcoded check against `MENTOR_EMAIL`/`MENTOR_PASSWORD` in `src/components/mentor/MentorPortal.jsx`. This is prototype-only — not secure, not multi-device.
- **Configured:** real Supabase Auth drives sign-in; `src/App.jsx` subscribes to `supabase.auth.onAuthStateChange`, then looks up the user's row in `public.profiles` to get `role` (`student` or `mentor`) and routes accordingly. With Supabase configured, the demo credentials stop working. The session is stored per browser tab (`sessionStorage` plus a per-tab storage key in `src/supabaseClient.js`), so a student, mentor and parent can be signed in side by side in different tabs; closing a tab signs that tab out. The Google and Microsoft (Supabase's `azure` provider) buttons both go through `startOAuthSignIn` in `AccessAndAuth.jsx`, which saves the chosen role and provider in sessionStorage for App to enforce and report on return. Each provider must also be enabled in the Supabase dashboard, or its button returns an error.

`src/App.jsx` is the root state machine: it holds `signedIn`, `authRole`, `mentorOpen`, `activeTab`, etc., and branches at the top level between the mentor portal, profile-setup flows, and the main `StudentPage`. When changing auth/session logic, this file is the place to look.

### Routing

React Router (`BrowserRouter` in `src/main.jsx`) owns the URL, but auth is still App state: the URL decides *which page* shows, App state decides *who may see it*. `src/routes.js` maps student tabs to paths (`studentTabPaths`: `/my-learning`, `/sessions`, `/sessions/:id`, `/cogni-flow`, `/journal`, …); App derives `activeTab` and the open session from the URL, and its `setActiveTab` navigates. The mentor and parent portals keep their tab under `/mentor/:tab` and `/parent/:tab` via `useRouteTab`. Gated (`/journal`, `/careers`) or unknown URLs redirect home only after auth has settled, so reloads keep their page. `vercel.json` rewrites non-`/api` paths to `index.html` so deep links work in production. Add a new student page by adding a path to `studentTabPaths` and an entry in App's `pageContent`.

### Feature gating pattern

Features are gated by derived booleans rather than route guards. The Sensory Tracker appears for signed-in students in demo mode using in-memory-only preview data; in Supabase mode it requires a real authenticated student profile. `src/App.jsx` gates both the student nav tab and page content. Follow this pattern when adding features that depend on auth state.

Signed-out visitors only get tabs whose pages work without an account (Home, Sessions, Personality test, Quiet space, Premium Flow, set in `StudentSidebar.jsx`; their phone bar has no room for the personality test, so it's a button on the home page); a tab that would only show a "sign in" wall belongs in the signed-in list. Student-only URLs (`/my-learning`, `/settings`, `/messages`, plus the existing `/journal` and `/careers`) redirect guests home in the gate effect in `App.jsx`.

### Phone layout

At 640px and below the side rails (student, parent, mentor) become a fixed bottom bar whose height is `--rail-h` (set in the phone block of `styles.css`, `0px` otherwise). Pages, toasts and full-height chats (`.wa-shell`, Cogni-Flow) size themselves from that variable, so don't hard-code the bar's height. A signed-in student's bar shows four tabs (`phoneBarTabs` in `StudentSidebar.jsx`) plus a **More** button; the other tabs and the account actions (bell, accessibility, settings, my account, log out) live in `StudentMoreSheet.jsx`, and the rail's own copies of them are hidden at this width. The mentor bar does the same (`MentorNavigation` in `MentorDashboard.jsx`, four tabs plus **More**); both sheets render `shared/RailMoreSheet.jsx`, which owns the open/close, Escape and focus behaviour. The bell's state is lifted into `useStudentNotifications` so the sheet and the rail share one badge and popup. Keep `backdrop-filter` off the bar on phones: it turns the bar into the containing block for `position:fixed` children and hides the student profile menu. When adding phone rules, put them after the base rule they override (equal specificity means the later one wins), and check with a real narrow viewport (360×640 and 390×844) because overflow only shows up there.

### Sensory Tracker (Supabase-backed feature)

`src/studentSensory.js` wraps Supabase table access for sensory check-ins (`sensory_checkins`, `sensory_notifications`, `mentor_student_assignments`, `profiles`) and provides a demo-only in-memory preview when Supabase is not configured. Demo entries are cleared on sign-out/reload and cannot be shared. The schema and row-level security policies are defined in `supabase/migrations/20261008000100_sensory_tracker.sql`: check-ins are private by default; a student must explicitly share a check-in before an assigned mentor can read it; mentor-help notifications are only created for explicit shared requests. Mentors add and remove their own students (`set_my_student()`, up to 7 mentors per student), in Settings or from a notice on their home page; no other UI assigns them. If you touch the Supabase path, read the migration file to understand its RLS policies before changing client queries.

### Parent portal (Supabase only)

Parents sign up from the sign-in modal's Parent tab (`account_type: "parent"` metadata makes the profile trigger create a `parent` role), then link to a child with a one-time code the student creates in Settings (`connect_parent_with_code`). `src/components/parent/` renders the portal with the same collapsible rail as the student shell; `src/parentPortal.js` is its data layer. Parents never query student tables directly: `child_checkins()` returns mood/emotion/energy/comfort/cause ratings only (written notes stay private to the student) and `child_sessions()` returns registrations with attendance and the mentor's 1–5 `attention_level`. Schema: `20261012000300_parent_portal.sql` (links, codes, parent–mentor messages) and `20261012000600_parent_portal.sql` (attention rating and the parent view functions). Parent–teacher messages (`parent_teacher_messages`) show on the parent's Teachers tab and the mentor's Parent messages tab (`/mentor/messages`); both re-read them every 5 seconds while visible, so there's no realtime subscription to maintain. Attendance lives in `session_registrations`; the older `student_learning_activity` table is no longer written by the app.

### Cogni-Flow AI chat

The browser never talks to OpenRouter directly. `src/components/student/flow/flowApi.js` posts to `/api/chat`; `api/chat.js` (a Vercel serverless function) holds `OPENROUTER_API_KEY`/`OPENROUTER_MODEL` server-side and proxies to OpenRouter. The endpoint supports three internal task modes (`chat`, `mcq`, and an internal `translate` used to re-localize chat results): each has its own system-prompt instructions and expects a specific JSON shape back from the model, with fallback handling if the model's output doesn't parse as JSON. When editing prompts or response shape, update both `api/chat.js` (the contract) and `flowApi.js`/`PracticeQuestion.jsx` (the consumers) together — they share an implicit JSON schema that isn't type-checked.

**NCERT passages.** For `chat` and `mcq`, `api/chat.js` calls `search_ncert()` (Postgres full-text search over `public.ncert_passages`, defined in `20261207000100_ncert_passages.sql`) with the student's latest question and adds the top two passages to the system prompt, ranking the student's own class (`user_metadata.student_class`) higher. The excerpts count toward the daily token limit. If the migration isn't applied or nothing matches, the answer is written without them. Passages are loaded by `scripts/ingest-ncert.mjs` from PDFs in the git-ignored `ncert/<class>/<subject>/` folder, using `SUPABASE_SERVICE_ROLE_KEY` on the developer's machine only. Search is English-only, so English-medium books are what to load and a question asked in another script usually finds nothing.

Handwriting analysis also goes through `/api/chat` (`task: "handwriting"`, with an `image` data URL instead of `messages`). The browser side is `classifyHandwritingSample` in `src/handwritingAnalysis.js`: it finds the writing on-device (ink compared with the paper around it, ignoring the sheet's edge against a table), crops to it, and sends that crop. The server asks `OPENROUTER_VISION_MODEL` (no default, so the OpenRouter key is only used with `OPENROUTER_MODEL` unless one is set; the chat model may be text-only) to measure spacing in letter widths and return one of the stored values `Open spacing` / `Balanced spacing` / `Compact spacing` via a strict JSON schema, retrying once on a transient failure. If the API is unreachable or no vision model is set (for example under `npm run dev`) the on-device ink-density check decides instead. Usage is recorded but never blocked by the daily chat limit.

### Google Meet links

The mentor schedule form's "Create Meet link" button calls `createMeetLink` (`src/mentorContent.js`), which posts to `api/meet.js`. That function checks the caller is a signed-in mentor, swaps `GOOGLE_REFRESH_TOKEN` (with `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`) for an access token and calls the Google Meet REST API (`POST /v2/spaces`), so every meeting belongs to one shared Google account. The refresh token comes from signing in once on the OAuth Playground with scope `meetings.space.created`; if the Google Auth Platform app is left in "Testing" it expires after 7 days. Pasting a link by hand still works when the API isn't configured.

### Student activity / stats

`src/studentActivity.js` is a pure, localStorage-backed module (key: `cognibridge_learning_activity:<encoded-email>`) that records self-reported session attendance and derives stats (sessions attended, total learning time, subjects explored, consecutive-day streak) via `calculateStudentStats`. This is independent of the Supabase sensory tracker and exists even in demo mode. It's self-reported and client-side only — not server-verified attendance.

### Screen-break timer

A signed-in student gets a 5-minute screen break after 30 minutes on the site. `src/breakTimer.js` keeps the timer in localStorage (`cognibridge_break_timer:<encoded-email-or-user-id>`), so it spans every page and open tab and a reload doesn't skip a break. It only counts while the tab is visible and the student has interacted in the last 5 minutes, and being away for 5 minutes starts it over. `useBreakTimer` in `src/components/student/BreakLockScreen.jsx` gives a toast 2 minutes ahead, sends a browser notification when the break starts (permission is asked once, on the first click after sign-in) and renders `BreakLockScreen`, which makes `#root` inert and shows a countdown with a new break idea every 30 seconds. App renders `{breakLock}` in each student-facing return, so add it to any new one. It's a nudge, not a secure lock: clearing site data skips it.

### Career Options by stream

`CareerOptionsPage.jsx` has two tabs: "Explore by stream" (default, `CareerStreamExplorer.jsx`) and the older handwriting-gated match quiz. The explorer is a three-step flow (stream → career → roadmap). `careerStreams.js` holds the data (6 streams × 6 careers: ids, icons, skills, entry routes, 1–5 "career mix" ratings) and `careerUniversities.js` lists the universities and institutes for each career, each linking to the institution's own website; entries with `body: true` are regulators or exam portals, shown in a separate "official sites" group. All visible text comes from the i18n catalog by naming convention (`cs_s_<stream>`, `cs_c_<career>` plus `_s`, `_try`, `_r1`–`_r4`, `cs_sk_<skill>`; see the comment at the top of `careerStreams.js`) in `i18nCareerStreams.js` and `i18nCareerPaths*.js`. Course, exam and institution names stay in English in every language on purpose. To add a career: add it to `careerStreams.js`, add its institution ids to `careerUniversities.js`, and add all 10 translations of its seven keys. A student's "dream career" is stored per student in localStorage (`cognibridge_career_dream:<encoded-email>`) and is only a preference. Motion follows `prefers-reduced-motion`, the Accessibility motion setting (`data-motion`) and low-sensory mode (`data-low-sensory`); keep any new animation behind the off-switch blocks at the bottom of `CareerStreamExplorer.css`. Re-check institution links now and then: many `.nic.in`/`.gov.in` sites block bots or non-Indian networks, so a failed check there is not proof a link is wrong, but a domain that doesn't resolve is.

### Skills check (demo)

`/skills-check` is an adult-run screening demo in Hindi and English for reading (dyslexia) and spelling difficulties, with optional number games (dyscalculia) and a checklist for adults that also covers attention and social communication. It never names a condition: each area ends as "nothing to follow up", "check again" or "talk to a specialist". `skillsCheckEnabled` in `App.jsx` turns it off in a production build with Supabase, and there is no nav entry, so open it by URL. Keep it off until the limits have been checked against real assessments.

In each language the child sorts real words from made-up ones, reads aloud for a minute and writes eight dictated words. Then, once, in their strongest language, they match sounds and quickly name letters or pictures. The number games follow if ticked, then the adults' checklist (a teacher always answers; a parent may be absent).

`src/skillsCheck.js` is the scoring (pure, no React), `src/skillsCheckContent.js` holds the words, passages, sound sets, questions and `limits`, and `src/skillsCheckSamples.js` holds made-up children run through the real scoring. **`limits` are starting guesses, not norms.** The rules that cut false alarms live in `summarize`:

- A reading, writing or number referral needs two checks at least 7 days apart that show the same thing, and no other explanation (eyesight or hearing unchecked, missed school, unwell; rushed answers for reading and numbers).
- Reading needs slow reading aloud plus a weak word game or weak spelling, in every language the child has been taught for 2+ years. Weak sounds and naming on their own only give "check again".
- Writing goes by spelling, and an adult has to have noticed it too. Neatness is shown as a hint and never changes a result.
- Attention and social communication come only from adults: at least two "Often" answers at home and two at school, in a single check. Don't score them from the games.

**Dictation photos.** `readDictationPhoto` (`src/handwritingAnalysis.js`) crops the photo and posts it to `api/spelling.js`, where two vision models from different companies copy the words letter by letter (`OPENROUTER_SPELLING_MODELS`, no default, so it is off until set). Such models tend to "fix" a child's spelling, so they are never told which words were dictated: don't add the word list to the request or the prompt. `markDictation` only settles a word when both readings match and both models were sure; the adult decides the rest and can change any of them. With Supabase on, the caller must be signed in and gets 40 photos a day (see Photo limit below). The photo isn't saved.

Screens are in `student/pages/SkillsCheckPage.jsx` and `student/pages/skills/`. Results stay in localStorage (`cognibridge_skills_check`), one child at a time. "Let the app listen" sends the recording to ElevenLabs through `/api/stt`, and the adult can correct the marked words. Labels are muted during tasks (`muteLabels`) so hover read-aloud can't read the test words out. All text is `sk_*` in `i18nSkills.js`.

### Personality test

`/personality` is one test in two parts: 20 questions, then a photo of a page of handwriting. The student gets a short report without scores, and their mentors get the full one. It is on in the live app: anyone can answer the questions, and the handwriting part needs a sign-in. Its pointer to the skills check only shows where that page is on (`skillsCheckEnabled` in `App.jsx`).

**Questions.** They follow the 20-item Mini-IPIP (Big Five, public domain), put in plain words for children and answered yes, maybe or no, which count as 5, 3 and 1 (`answerChoices` in `src/personalityTest.js`, next to the scoring). This version is ours and hasn't been validated in any language, so the scores are a rough guide. Reword a question if it helps, but keep its meaning and direction. The neuroticism scale is turned round and shown as "Calm". The low, middle and high bands are thirds of the scale, not norms.

**Reports.** `studentsSeeHandwriting` in `src/personalityTest.js` decides whether students see the book's notes and page numbers. It is on while people try the site out; turn it off when the owner asks. Mentors always see them.

- When a signed-in student finishes, `src/personalityReports.js` sends the scores and the handwriting reading, never the single answers, to `personality_reports` (`20261230000200_personality_reports.sql`). There is one row per student, replaced by the next test, and row-level security shows it only to the student and the mentors assigned to them.
- If the student has no mentor, `personality_notices()` tells every mentor the name and the date, never the results. Only a mentor who adds the student can open them.
- Notices are on the mentor's home page (`mentor/PersonalityNotices.jsx`), the full report on `/mentor/students/:id` (`mentor/PersonalityReport.jsx`).
- Students are told who gets the results before they finish (`pe_shareNote`). `sent` on the saved result keeps to that: `false` goes out by itself and `true` has arrived. A result without it was finished without that notice (as a visitor, or before there were reports), so it only goes when the student presses the button. Deleting removes the mentors' copy first.

**Handwriting.** It works from a graphology book, kept in the private `graphology/` folder. `rules.json` holds what the book says: a look, its meaning (English and Hindi), the page, the sentence it came from and the trait it goes under, which is our own sorting. `book.txt` holds the book's words, read from pictures of its pages because the PDF has no text. After changing the rules, run `node scripts/check-graphology.mjs`: it checks that every sentence is in the book and that no meaning is on a sensitive topic, and writes `rules-to-check.txt` for the author. Set `"reviewed": true` once they have checked it.

1. `src/handwritingMeasure.js` measures the page in the browser (lean, line direction, margins, heights, gaps, and letter size if the sheet is A4 and its edges show), because vision models judge angles and gaps badly. Fewer than five lines is refused before any AI call.
2. `api/graphology.js` sends a vision model the whole sheet, a close-up, the measurements and the looks, but never the meanings, then fills in the meaning and page itself. Keep it that way: it stops the model making up meanings or picking flattering ones.
3. Pen pressure doesn't show in a photo, so the person answers that. They can also give the letter size.

- **The repo is public and the book is copyrighted, so `graphology/` is git-ignored. Never commit anything from it.** The live site reads the rules from the secret `GRAPHOLOGY_RULES` setting on Vercel instead (Production only). `check-graphology.mjs` packs them into `graphology/rules-packed.txt`, without the book's own sentences. After changing a rule, run `npx vercel env add GRAPHOLOGY_RULES production --sensitive --force < graphology/rules-packed.txt` and redeploy. With neither the folder nor the setting, the page says this part isn't available.
- Each person gets 5 handwriting photos a day (see Photo limit below).
- The limits ("1 to 2 degrees is gentle") are in `describeMeasured`; where the book gives no number they come from measuring its own samples. `check-graphology.mjs` repeats them for the author, so change both together.
- Rules with `skip` never leave the server. `uneven` looks only lead to a kind note, because someone who finds writing hard writes like that for other reasons; `harsh` ones are dropped. That is also why there is no "more" or "less" total per trait: it would lean towards the kind readings.
- Studies haven't found that handwriting shows personality. Keep the `pe_evidence` line wherever the notes show, never let the handwriting change a score, and don't feed it into careers or the skills check.
- The book says nothing about dyslexia, and this reading didn't notice a real dysgraphia sample, so the page points to the skills check instead. Don't add a dyslexia result here.
- The student's page works from a copy on the device: per student in localStorage (`cognibridge_personality:<user id>`), and for a visitor in sessionStorage until the tab closes. Signing in halfway moves a visitor's answers to their account and brings them back to the handwriting part; `App.jsx` holds the first-run handwriting check-in until they leave this page, so the two photos don't get mixed up. The photo isn't saved. All text is `pe_*` in `i18nPersonality.js`, with the mentor's own as `md_pr*` in `i18nMentor.js`; the book's own words are shown in Hindi for Hindi and in English for the other languages.

**A4 sheet (switched off).** `a4SheetEnabled` in `src/personalityTest.js` is off until the owner asks for it. On, the letters are measured against a sheet of A4 in the photo, and their size is only asked when there is none, after the photo. The steps are worded differently too (`pe_write3A4`, `pe_write4A4`, `pe_sheetNote`). Off, a photo is read exactly as it was before this was added (`measureSheetAsA4`), so check both positions after changing anything here.

- `src/a4Sheet.js` looks for four edges whose corners fit 210 × 297 mm seen at a tilt. Its known size gives the scale, and `measureWithSheet` (`src/handwritingAnalysis.js`) redraws the sheet as if seen from straight above. If the sheet is blank, the writing is on other paper beside it, and the area round that is redrawn at the same scale; the AI's pictures leave the blank sheet out. A scan with the shape of A4 counts as the sheet itself.
- A wrong sheet gives a wrong letter size, while a missed one only means asking, so it leans towards missing it. On 136 real photos it wasn't tuned on (SmartDoc 2015) it was never more than 5% off. It found 93 of 96 sheets on ordinary tables, 12 of 25 on a nearly white one and none of 15 on a cluttered desk.
- Paper with the shape of A4 can't be told apart: letters on an A5 page alone come out 1.4 times too big. With two sheets in the photo the bigger one is taken as A4, so a blank A4 sheet beside the page fixes that.
- It hasn't been tried on phone photos of real handwriting yet. In the test photos the sheets were real, but the handwriting was drawn on.

### Photo limit

`api/graphology.js` and `api/spelling.js` call `refusePhoto` (`api/_photoLimit.js`) before every AI call. It checks the sign-in and counts the photo with `claim_ai_photo()` (`20261230000100_ai_photo_limit.sql`), which refuses once that person's daily limit is reached. It has its own count because a photo uses about as many tokens as the chat allows in a whole day. If the count can't be checked, the photo is refused rather than read for free. Use it for any new photo endpoint and add its name to the `kind` check in the table.

### Mindful Corner games

`MindfulCorner.jsx` is only the shell: the sign-in gate, the accessibility panel, the CogniPoints header and the activity list. Every activity is its own component in `src/components/student/pages/mindful/`, listed with its id, URL path, icon, category and i18n keys in `activities.js`, and wired to a component by the `games` map in `MindfulCorner.jsx`. Each game takes `{ settings, t, onComplete, onStatus }`: `onComplete()` awards the day's points once, `onStatus('')` clears the footer note when the student restarts. Adding a game means adding an entry to `activities.js`, a component, the `games` map and a path in `activities.js` — no route change is needed, because `/mindful-corner/:path` is already matched in `routes.js`.

Activities are grouped by `categoryOrder` (Learning, Puzzles, Play, Relax) and the list renders a heading per group, so a new activity only needs an existing `group` value. Two optional flags on an entry change how it is shown: `desktopOnly` hides it from the list on phone widths (`usePhoneWidth`, the same 640px breakpoint as the rest of the app) and `fullScreen` gives it the whole viewport instead of the activity card. The games are written here after MIT-licensed originals (2048, Lights Out, Snake, Simon, pipe puzzles); the credit is in each file's header comment.

Board colours are fixed hex values in `games.css`, not theme variables, so a game looks the same in light and dark; only the surfaces around a board follow the theme. Two specificity traps live there: the app's global pill rule (`:is(button, …):not(#_)`) outranks any class selector, so grid cells set `border-radius` with `!important`, and `.mc-2048-board>span` outranks a bare `.mc-tile-N`, so every tile colour is written as `.mc-2048-board>span.mc-tile-N`.

**Untrusted is embedded, never vendored.** It is CC BY-NC-SA 3.0, so copying its code into this repo would put share-alike and non-commercial terms on the whole project. `UntrustedGame.jsx` iframes `https://untrustedgame.com/` (its own GitHub Pages host, which sets no `X-Frame-Options`) and shows the licence credit. Don't replace that with a local copy of the game.

It is the only `fullScreen` + `desktopOnly` activity: its own page scrolls sideways in anything narrower than the viewport, and its code editor needs a keyboard. `GameScreen` renders a full-screen activity through `createPortal` into `document.body` rather than in place — `.route-transition` (in `StudentPage.jsx`) sets `translate`, which makes it the containing block for `position: fixed` children and would otherwise leave the rail uncovered. The portal re-applies the `.mindful-corner` shell classes so the theme variables still resolve; `theme-dark` is on `document.body`, so dark mode survives the move.

Points live in `mindfulPoints.js` (localStorage) and sync through `mindfulProgress.js` to `student_mindful_progress` in Supabase. That table is defined in `supabase/migrations/20261021000300_student_mindful_progress.sql` but is **not** applied to the live project yet, so the load returns 404 and the sync is skipped; the local copy still works and the error is caught.

Every string in these games goes through `t()`. Activity titles, notes and category names are `mc*` keys in the `catalog` in `i18n.js` (plus the French/German/Spanish `addedLocales` blocks); in-game text is keyed by its English string in `i18nMindful.js`. `mindfulPoints.js` keeps title keys for retired activities so older saved entries still read back in the student's language.

### Component layout

- `src/components/student/` — student-facing shell (`StudentPage.jsx`, `StudentSidebar.jsx`, `StudentTopBar.jsx`) and `pages/` for individual screens (Home, Sessions, Flow, Leaderboard, Settings, SensoryTracker, etc.).
- `src/components/student/flow/` — Cogni-Flow chat UI, split into header/message-list/composer/quick-prompts/MCQ pieces plus `flowApi.js`.
- `src/components/mentor/` — mentor portal (`MentorPortal.jsx` as the login/dashboard switch, `pages/MentorDashboard.jsx`, `pages/MentorLoginPage.jsx`, `SensorySupportInbox.jsx`).
- `src/components/LearningPages.jsx` is a **compatibility re-export shim** — it just re-exports from `src/components/student/pages/*` and `src/components/student/shared/*` under old names (e.g. `StudyPage` is actually `SessionsPage`). Don't add new logic here; add it to the real module under `student/pages/` or `student/shared/` and re-export if something still imports the old name.
- `src/constants.js` holds demo credentials, seed session data, and the subject/language lookup tables used across student and mentor UI.

### Internationalization

`src/i18n.js` exports a flat `catalog` object keyed by string ID, where each value is a fixed-order array of translations (English, Hindi, Bengali, Telugu, Marathi, Tamil, Gujarati, Kannada, Malayalam, Punjabi — see `localeIndexes`), plus a `translate(language, key, values)` lookup used as `t(key)` throughout the app. `src/App.jsx` owns the single `studentLanguage` state that drives `t`, passed down as a prop — there's no context/provider for it. The language selector lives only in the Accessibility panel (`AccessAndAuth.jsx`); the choice is saved in localStorage (`cognibridge_language`) so it survives reloads. When adding new UI strings, add a new catalog entry with all 10 translations rather than hardcoding English text. Note `learningLanguages` (in `constants.js`) extends the 10 Indian languages with French/German for a different purpose (the AI chat's response language) — don't confuse it with the UI's `indianLanguages`/i18n catalog, which only covers the 10.

## Security & Configuration

- Copy `.env.example` to `.env.local` for local secrets. Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` for Cogni-Flow AI. Never expose these through `VITE_`-prefixed variables or commit `.env.local` — only the server-side function may read them.
- `npx vercel dev` never reads `.env.local` for the `api/` functions: they get the project's **Development** settings on Vercel. Vite still reads the `VITE_` values from `.env.local`, and so do scripts run with `node --env-file=.env.local`. Add a server setting with `npx vercel env add NAME development`, or for one run put `NAME=value` in front of `npx vercel dev`.
- Persistent Sensory Tracker entries and mentor sharing need `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`. Demo mode uses only in-memory preview data. Never put a Supabase service-role key in the browser or a `VITE_` variable.
- Treat browser localStorage and the demo auth path as prototype-only — not secure storage for real student records, and not server-verified.

## Coding conventions

Two-space indentation, semicolons, single-quoted JS strings. React components and their files are PascalCase (`StudentPage.jsx`); utilities/hooks are camelCase; CSS files use descriptive names (`flow.css`). Keep student and mentor code in their respective folders. No formatter or linter is configured — match the style of nearby code.

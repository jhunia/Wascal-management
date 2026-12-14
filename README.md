# WASCAL Project Tracker: frontend prototype

An internal web app for WASCAL that tracks projects, deliverables, milestones and funder reports, and **warns people before deadlines are missed**. It works on laptops and phones and can be installed on a phone like an app (PWA).

> **Status: working prototype with a real backend.** A web app (React) talks to an API server (Node + Fastify) that stores everything in a database (SQLite: a file on your computer in development, **Turso** in the cloud when hosted on Vercel, see [§12](#12-build-install-on-phone-deploy)). The **server decides who may see and do what**: confidential projects and details of projects you're not on never reach your browser. Sign-in is still simulated (any @wascal.org address); Microsoft sign-in is the next step (see [§11](#11-whats-left-for-production)).

---

## Contents

1. [Run it](#1-run-it)
2. [Tech stack: what each tool does](#2-tech-stack-what-each-tool-does)
3. [Folder map: where everything is](#3-folder-map-where-everything-is)
4. [How a screen gets its data](#4-how-a-screen-gets-its-data)
5. [Screens → files](#5-screens--files)
6. [The design system (colours, fonts, components)](#6-the-design-system)
7. [Business rules: health and alerts](#7-business-rules-health-and-alerts) · [7b. Who sees what, and who can do what](#7b-who-sees-what-and-who-can-do-what)
8. [Translations (English / French)](#8-translations-english--french)
9. [Demo data](#9-demo-data-seed)
10. [How to… (common changes, step by step)](#10-how-to-common-changes-step-by-step)
11. [What's left for production](#11-whats-left-for-production)
12. [Build, install on phone, deploy](#12-build-install-on-phone-deploy)
13. [Troubleshooting](#13-troubleshooting)
14. [Glossary](#14-glossary)

---

## 1. Run it

Needs **Node.js 22.13 or newer** (`node -v` to check). The database is built into Node, so there is nothing else to install.

```bash
npm install        # first time only: downloads the libraries into node_modules/
npm run db:setup   # first time only: creates the database file and loads the demo data
npm run dev        # starts BOTH the API (port 5190) and the web app (port 5180)
```

Open http://localhost:5180. On the sign-in screen, type any `something@wascal.org` address or click one of the **demo people** to see the app as a different role (see [§7b](#7b-who-sees-what-and-who-can-do-what)).

| Command | What it does |
|---|---|
| `npm run dev` | Starts the API **and** the web app together (labelled `api` and `web` in the terminal). Saving a file reloads the right half automatically. |
| `npm run dev:web` / `npm run dev:api` | Start only one half. |
| `npm run db:reset` | Wipes the database and reloads the demo data (deadlines are re-dated relative to today). Also available in the app: **Settings → Prototype tools → Reset demo data**. |
| `npm run typecheck` | Checks the whole codebase (web + server) for type errors without building. Run it after big changes. |
| `npm run build` | Type-checks both halves, then builds the web app into `dist/`. |

Settings for the server live in `.env` (copied from `.env.example`): database file name, the secret used to sign sign-in tokens, and the API port.

---

## 2. Tech stack: what each tool does

### Web app (the part people see) — `src/`
| Tool | Job in this app |
|---|---|
| **React 18 + TypeScript** | Builds the screens out of components. TypeScript catches mistakes (a misspelled field, a missing value) before you run anything. |
| **Vite** | Dev server and build tool. Also forwards every `/api/…` request to the API server (`vite.config.ts → server.proxy`). |
| **React Router** | Maps URLs to screens (`src/routes.tsx`). |
| **TanStack Query** | Loads data from the API, shows loading states, caches, refreshes after changes (`src/api/hooks.ts`). |
| **CSS Modules + design tokens** | Each component has its own `.module.css`; all colours, fonts and sizes are variables in `src/styles/tokens.css`. No UI library. |
| **i18next** | English and French text (`src/i18n/en.json`, `fr.json`). |
| **date-fns** | Date maths and formatting. |
| **Phosphor Icons** | Icons (phosphoricons.com). |
| **Fontsource (IBM Plex Sans)** | The app's one typeface, bundled so it works offline. |
| **vite-plugin-pwa** | Lets phones install the app and keeps it working with a weak connection. |

### API server (the part that holds the data and the rules) — `server/`
| Tool | Job in this app |
|---|---|
| **Node.js** | Runs the server. |
| **Fastify** | The web server framework: receives `/api/…` requests and sends JSON back. |
| **SQLite (`node:sqlite`, built into Node)** | The database on your computer: one file, `server/db/dev.db`. Plain SQL you can read. |
| **Turso (`@libsql/client`)** | The same SQLite database, **in the cloud**, for the hosted version on Vercel. Used automatically when `TURSO_DATABASE_URL` is set. Same tables, same SQL. |
| **jose** | Signs and checks sign-in tokens (JWT). Later it checks Microsoft's tokens instead. |
| **tsx** | Runs the server's TypeScript directly, and restarts it when you save. |
| **concurrently** | Lets `npm run dev` start the API and the web app together. |

**Shared code:** the data types (`src/types/domain.ts`) and the health rules (`src/lib/health.ts`, `src/lib/day.ts`) are used by **both** halves, so the browser and the server always agree on what "overdue" or "off track" means.

---

## 3. Folder map: where everything is

```
WASCAL-tracker/
├── index.html, vite.config.ts, tsconfig.json, package.json
├── .env / .env.example          Server settings (database file, token secret, API port)
├── public/                      Logo, icon, sign-in photo (from the WASCAL website)
│
├── server/                      ★ THE BACKEND (API + database)
│   ├── src/
│   │   ├── index.ts             Starts the API on port 5190 (development)
│   │   ├── app.ts               Builds the server: routes, errors, and (desktop) serving the pages
│   │   ├── desktop.ts           ★ The Windows desktop app's starting point (see §12)
│   │   ├── access.ts            ★ THE RULES: who may SEE which project (full / limited / none)
│   │   │                          and who may DO what (manage, cancel, see budgets…)
│   │   ├── auth.ts              Sign-in (dev: email → token; later: Microsoft) + "who is asking"
│   │   ├── db.ts                Opens the database (local file or Turso cloud); helpers all() / one() / run() / tx() / batch(), always awaited
│   │   ├── vercel.ts            Entry point when hosted on Vercel (one serverless function for /api/…)
│   │   ├── serialize.ts         Database rows → the Project each person may see (cuts details)
│   │   ├── alerts.ts            Alert rules (due soon, overdue, escalation, off track, stale…)
│   │   └── routes/
│   │       ├── read.ts          GET  /api/… : projects, deadlines, updates, history, alerts
│   │       ├── write.ts         POST/PATCH/DELETE : create & change projects, team, plan, items,
│   │       │                     item status, extensions, evidence, updates
│   │       ├── admin.ts         Sign-in, user roles, programme heads, dev reset
│   │       └── common.ts        projectFor() permission check, History logging, input checks
│   └── db/
│       ├── schema.sql           ★ Every table, with comments (created automatically on start)
│       ├── seed.ts              Loads the demo data (npm run db:reset)
│       ├── seed/                The demo people, programmes, funders, projects, updates
│       └── dev.db               The database file itself (not committed)
│
└── src/                         ★ THE WEB APP
    ├── main.tsx, App.tsx        Start-up and providers (data cache, preferences, sign-in, router)
    ├── routes.tsx               ★ URL → screen table
    ├── types/domain.ts          ★ The data shapes (shared with the server)
    ├── styles/                  tokens.css (★ colours, fonts…) + global.css
    ├── ui/                      ★ The component kit: Button, Card, PageHeader (page title row), Sheet,
    │                              Field, Menu (dropdowns), TagInput, ChipPicker, Notice, signals…
    ├── layout/
    │   ├── AppShell.tsx         Sidebar / top bar / phone tab bar
    │   ├── nav.ts               ★ Menu items and who sees them
    │   ├── Composer.tsx         Opens "Post update" from anywhere
    │   └── ItemPanel.tsx        Opens an item, a new item, or a project's general info from anywhere
    ├── features/                ★ THE SCREENS
    │   ├── auth/                Sign-in
    │   ├── mywork/              My Work
    │   ├── deadlines/           ★ The deadline ALARM: red/amber strip, daily pop-up, tab title,
    │   │                          desktop alert (pressure.ts decides how loud; DeadlineAlarm.tsx shows it)
    │   ├── tour/                The quick welcome tour (first open) + the "How this page works" guides
    │   ├── portfolio/           Overview (leadership dashboard)
    │   ├── projects/            Projects list, project page, Gantt, tabs/, new/ (wizard + templates),
    │   │                          planner/ (Board, Grid, Schedule, Charts: the Planner-style views),
    │   │                          sheets/ (item, status, edit, team, work package, history),
    │   │                          LimitedProjectView.tsx (what non-members see)
    │   ├── archive/             Past projects: page, record sheet, spreadsheet import (csv.ts)
    │   ├── calendar/, alerts/, reports/, updates/, settings/ (Settings + Admin)
    │   └── shared/              Deadline list, deadline radar, project card, layout grids
    ├── api/
    │   ├── client.ts            The HTTP client: adds the sign-in token, turns errors into messages
    │   ├── endpoints.ts         One function per API call (reading)
    │   ├── lifecycle.ts         One function per API call (changing)
    │   └── hooks.ts             useProjects(), useLifecycle()… what screens call
    ├── lib/
    │   ├── health.ts            ★ Health rules (shared with server)
    │   ├── day.ts / dates.ts    Date maths (shared) / date formatting
    │   ├── permissions.ts       Reads the server's answers to decide which buttons to show
    │   ├── countries.ts, cx.ts
    ├── auth/                    AuthContext (sign-in state), RequireAuth
    ├── settings/                PrefsContext (language, notifications)
    └── i18n/                    ★ en.json, fr.json
```

★ = the files you'll most likely edit.

**Rule of thumb:** *looks* → `src/ui/` or the screen's `.module.css` · *words* → `src/i18n/*.json` · *who sees / does what* → `server/src/access.ts` · *health rules* → `src/lib/health.ts` · *a new kind of data* → `server/db/schema.sql` + `src/types/domain.ts` + a route · *new page* → `src/features/` + `src/routes.tsx`.

---

## 4. How a screen gets its data

```
 Screen (e.g. ProjectsPage.tsx)
   │  const { data } = useProjects();
   ▼
 src/api/hooks.ts → endpoints.ts → client.ts      GET /api/projects  (+ sign-in token)
   │                                               (Vite forwards /api to port 5190)
   ▼
 server/src/routes/read.ts
   │  identify(req)            → who is asking (auth.ts)
   │  visibleProjects(viewer)  → load from the database (serialize.ts)
   │  accessTo / projectPermissions → full / limited / none  (access.ts)
   ▼
 JSON with ONLY what this person may see, plus `project.can` = what they may do
```

**Changing data** (e.g. approving a deliverable) goes `useLifecycle().setItemStatus(…)` → `POST /api/projects/:id/items/:itemId/status` → `routes/write.ts`, which checks the rules again, changes the database, writes a History entry, and the screens refresh.

**Two layers of protection:** the browser hides buttons using `project.can` / `user.can`, but the **server is what actually enforces** every rule, so nothing hidden can be reached by typing a URL or calling the API directly.

---

## 5. Screens → files

| Screen | URL | Main file | What's on it |
|---|---|---|---|
| Sign-in | `/sign-in` | `features/auth/SignInPage.tsx` | Email box (only `@wascal.org`), demo personas, EN/FR switch |
| My Work | `/my-work` | `features/mywork/MyWorkPage.tsx` | Date, greeting and one plain sentence ("1 thing is late. Start with the late ones."); a **My tasks / Whole team** switch (your own items, or every open item on your projects whoever owns it); **one list in order of urgency**: Late · This week · Next 30 days · Later (`shared/WorkList.tsx`; no buttons on rows, the whole row opens the item); right side: my projects (health + progress) and latest updates. **Secretaries, leads and deputies** also get **Projects to keep up to date** first (each project they update, the longest without an update on top). Home page for everyone except leadership (`features/mywork/HomeRedirect.tsx`) |
| Overview | `/portfolio` | `features/portfolio/DashboardPage.tsx` | One sentence ("11 active projects worth €11.77M. 7 are on track and 3 need attention."), a programme filter and a **Table / Timeline** switch; **Needs attention** (at-risk / off-track projects with the reason in plain words and the lead); **All projects** table (lead, health, progress with a tick for where it should be, next deadline, **updated** (red after 30 days), budget), problem projects first. Projects nobody updated for 30 days also appear in *Needs attention*. **Leadership's home page.** Timeline = the deadline timeline (`shared/DeadlineStrip.tsx`). Phones: three numbers (on track / at risk / off track) and two lists |
| Projects | `/projects` | `features/projects/ProjectsPage.tsx` | Search, filters, status tabs (cancelled/closed hidden under "All current"), **New project** button |
| New project | `/projects/new` | `features/projects/new/NewProjectPage.tsx` | 5-step wizard: template → basics → plan → funder reports → review |
| Project page | `/projects/:id/:view` | `features/projects/ProjectDetailPage.tsx` | Breadcrumb, title, one meta line (health · status · programme · led by · dates), **More** menu (status report; edit details, change status, change lead, confidential for managers), status notice if on hold/cancelled/closed, then **four tabs**: Summary · Work · Updates · Team & reports |
| ↳ **Summary** (default) | `…/summary` | `tabs/SummaryTab.tsx` | Where it stands (% done, a bar with a tick for where it should be by now, "A little behind: about 70% should be done by now", Late / Next 30 days / Done); Coming up (next 5 items with owners); latest update with *Blocked* / *Next*; About, Key facts, Team. (Old `…/overview` links open this too.) |
| ↳ **Work** → Board | `…/board?group=bucket` | `planner/PlanTab.tsx` → `PlanBoard.tsx` | Planner-style columns of task cards; group by bucket/progress/assigned to/due date; drag to move |
| ↳ Work → Grid | `…/grid` | `planner/PlanGrid.tsx` | All tasks in one sortable table |
| ↳ Work → Schedule | `…/schedule` | `planner/PlanSchedule.tsx` | Month calendar of this plan's tasks |
| ↳ Work → Charts | `…/charts` | `planner/PlanCharts.tsx` | Status doughnut, tasks per bucket, tasks per person |
| ↳ Work → Timeline | `…/timeline` | `tabs/TimelineTab.tsx` → `Gantt.tsx` | Gantt chart of work packages with deliverable/milestone/report markers |
| ↳ Work → Deliverables | `…/deliverables` | `tabs/DeliverablesTab.tsx` | Work packages (add/edit/delete) + every deliverable/milestone/report; add new ones |
| ↳ **Updates** | `…/updates` | `tabs/UpdatesTab.tsx` | The project diary, newest first: team posts **plus important changes** taken from History (spending updated, status changed, lead/team changes, details edited (only the fields that changed), due dates moved, items added/removed, work finished or sent to the funder). *Everything / Team posts* switch. Which changes count: `CHANGE_ACTIONS` in the file |
| ↳ Updates → History | `…/history` | `tabs/HistoryTab.tsx` | Every change: who, what, when (audit trail) |
| ↳ **Team & reports** | `…/team` (or `…/reports`) | `tabs/TeamTab.tsx` + `tabs/ReportsTab.tsx` | Staff (add, remove with reassignment, make lead), partners, countries; then the funder reports (technical/financial/final), add reports |
| Item panel | (sheet, any page) | `features/projects/sheets/ItemSheet.tsx` | Opens when you click any deliverable/report row |
| Project (not on team) | `/projects/:id` | `features/projects/LimitedProjectView.tsx` | General information + key dates only |
| Past projects | `/past-projects` | `features/archive/PastProjectsPage.tsx` | WASCAL's project record: projects from before the tracker (the archive) plus projects closed in it. Search and filters (funder, programme, country, years), **Export track record** (CSV for proposals), **Import** and **Add** for leadership + finance. See *Past projects (archive)* below |
| Calendar | `/calendar` | `features/calendar/CalendarPage.tsx` | Month grid (laptop) / agenda list (phone) |
| Alerts | `/alerts` | `features/alerts/AlertsPage.tsx` | Escalations, overdue, reports due, due soon, stale projects |
| Reports | `/reports?kind=…&project=…` | `features/reports/ReportsPage.tsx` | Printable status report or portfolio summary; Print/PDF; CSV |
| Settings | `/settings` | `features/settings/SettingsPage.tsx` | Language, notification channels, reminder days, prototype tools |
| Admin | `/admin` | `features/settings/AdminPage.tsx` | Users & roles (incl. **Secretary**, and who each secretary *works for*), **Can sign in** (yes / name only), programme heads, alert rules (admins edit, executives look) |
| Post update | (sheet, any page) | `features/updates/PostUpdateSheet.tsx` | Project → deliverable → % slider → summary / blockers / next steps |

The **frame** around all screens (sidebar, top bar, phone tab bar) is `layout/AppShell.tsx`.

---

## 6. The design system

### Look & feel
**"Calm and clear."** The tracker is used by WASCAL's senior leadership and project coordinators, many of whom want something simple and easy to read, not a busy dashboard. It should look like a carefully designed office tool.
- **Soft grey page, white panels:** grey page (`#f5f6f8`), white panels with thin borders instead of heavy shadows, navy-black text. **Light mode only** (by decision: there is no dark theme).
- **One typeface:** **IBM Plex Sans** everywhere, at comfortable sizes (15px body on laptop, 16px on phones). Titles use the same family, just heavier. Numbers use tabular figures (class `mono`) so columns line up.
- **One accent colour:** WASCAL blue `#1d5296` for buttons, links, "you are here" in the menu and the "today" line. Other colours only appear where they mean something.
- **Status colours with meaning:** green (done / on track), amber (due soon / at risk), red (late / off track). Health is shown as a coloured dot plus a word ("● At risk"). Only late and due-this-week items get coloured labels; everything else stays quiet.
- **Crisp shapes:** 6–10px corners, hairline borders, 40px buttons, generous row heights (easy to click and read).
- **Deadline alert:** a slim red (or amber) strip under the top bar on every page except My work (there, the *Late* group at the top of the list is the alert). The My work menu item also shows a red "1 late" badge.
- **Lists, not dashboards:** pages are built from plain rows grouped under clear headings (Late, This week…) rather than tiles and charts. Rows have no buttons: click the row to open it.
- **People first:** "Good morning, Ibrahim", one plain sentence under each title ("1 thing needs you this week"), initials next to every task.

**The frame** (`src/layout/AppShell.tsx`):
- **Sidebar** (left, laptop): WASCAL logo, the menu (My work, Overview, Projects, Past projects, Calendar, What's new, Reports), Settings / Admin, and **you** at the bottom (name, role; click for Settings or Sign out).
- **Top bar** (above every page): search, the **(?)** help button ("How this page works" for the page you are on, plus *Take the tour*; a blue dot shows until you have opened it once on that page), the notifications bell with its count, and **Post update**.
- **Phone** (≤ 960px): the sidebar hides; a slim top bar and a bottom tab bar (My work · Overview for leadership · Projects · More) appear. **Post update** shrinks to a blue pencil button in the top bar, next to the bell (no floating button, so nothing covers the page). On a project's Summary there is also a *Post update* link next to *Latest update*. On narrow phones (≤ 600px) the top bar keeps only the logo, (?), the bell, the pencil and you: search lives on the Projects page.
- **Phone sizes:** list rows use 16px text and titles about 24px, the same as a phone's own settings screens. (The phone in `docs/tracker-redesign-mockups.html` looks big only because it is drawn at real size next to a shrunken laptop.)

### The project page works like Planner
Opening a project shows its **Summary** first; the **Work** tab then opens on the **Board**, exactly like opening a plan in Planner. Code: `src/features/projects/planner/`.

| Planner idea | In the tracker | File |
|---|---|---|
| Plan | A project | `ProjectDetailPage.tsx` |
| Bucket | A work package (plus a **Funder reports** bucket) | `planModel.ts → bucketsOf()` |
| Task | A deliverable, milestone or funder report | `planModel.ts → tasksOf()` |
| Progress: Not started / In progress / Completed | Same three. *Blocked* shows as a coloured label on the card | `planModel.ts → progressGroup()` |
| Round tick to complete | Same as Planner: the task's owner or a manager ticks it and it is *Completed* (no sign-off step); a funder report becomes *Submitted*. Clicking a filled tick asks "Reopen?" (see *Reopen* below) | `planModel.ts → completeAction()`, `canReopen()` |
| Board / Grid / Schedule / Charts views | Same four views, in the Work tab | `PlanBoard.tsx`, `PlanGrid.tsx`, `PlanSchedule.tsx`, `PlanCharts.tsx` |
| Group by Bucket / Progress / Assigned to / Due date | Same, top-right of the Board | `PlanTab.tsx` |
| Filter | *Assigned to me* (**on by default** if you own work in the project, so you land on your own items; off if you own nothing there; your choice is kept while you move between the project's tabs), *Show cancelled* | `PlanTab.tsx`, `planner/useMine.ts` |
| Drag a card to another column | Bucket → moves work package (managers); Progress → changes status (owner or manager); Assigned to → reassigns (managers). Due date is **not** draggable: date changes need a reason, so open the task | `PlanBoard.tsx → drop()` |
| "+ Add task" in a bucket | Same (managers): creates a deliverable owned by you, due at the work package's end | `PlanBoard.tsx → addTask()` |
| Task details pane | Click any card/row: the item panel opens on the right | `layout/ItemPanel.tsx` |

What WASCAL adds on top of Planner: the Summary tab, Timeline (Gantt) and Deliverables views, Updates and History, Team & funder reports, confidentiality, budgets and the audit trail.

The Group-by and filter choices sit in the web address (`?group=progress&mine=1`), so a view can be bookmarked or shared as-is. Colours for the views are in `planner.module.css`.

### Tokens: `src/styles/tokens.css`
Every visual value is a CSS variable. **Change it there and the whole app follows.**

| Token | Meaning |
|---|---|
| `--c-paper`, `--c-paper-2`, `--c-card` | Backgrounds: page (soft grey), sunken / hover, panels (white) |
| `--c-ink`, `--c-ink-2`, `--c-ink-3` | Text: main, secondary, muted |
| `--c-line`, `--c-line-2`, `--c-line-strong` | Borders: panels, row dividers inside a panel, inputs |
| `--c-brand`, `--c-brand-deep`, `--c-brand-soft` | WASCAL blue (links, buttons), deep blue (hover), blue tint (selected items, avatars) |
| `--c-banner` | Deep blue used on the sign-in page |
| `--c-ochre`, `--c-ochre-soft`, `--c-ochre-ink` | Small warm accent, used sparingly (e.g. "submitted" status, funder-report flags) |
| `--c-ok` / `--c-warn` / `--c-risk` / `--c-idle` (+ `-soft`) | Health & status colours |
| `--c-side`, `--c-side-text`, `--c-side-active` | Sidebar colours |
| `--c-on-dark`, `--c-on-dark-2` | Text on the blue sign-in panel |
| `--f-body` (`--f-display`, `--f-mono` point to it) | IBM Plex Sans |
| `--t-xs` … `--t-3xl` | Text sizes |
| `--s-1` … `--s-12` | Spacing (4px steps) |
| `--r-sm/md/lg/pill` | Corner rounding |
| `--side-width`, `--topbar-height`, `--tabbar-height`, `--content-max`, `--gutter` | Layout sizes |

There is **no dark theme**: the app is light mode only, even when the computer or phone is set to dark (`index.html` says `color-scheme: light`).

### Components: `src/ui/`
| Component | Use it for | Example |
|---|---|---|
| `Button`, `ButtonLink` | Actions / links that look like buttons. `variant="accent"` = the main action (solid WASCAL blue) | `<Button variant="primary" icon={<Plus/>}>Add</Button>` |
| `HealthBadge` | Project health (pill; `compact` = dot only) | `<HealthBadge health="at_risk" />` |
| `StatusPill` | Deliverable status | `<StatusPill status="in_progress" />` |
| `DueChip` | When it's due: red if late, amber if ≤7 days, plain date otherwise | `<DueChip due="2026-12-01" />` |
| `PageHeader` | Top of every screen: small grey label, clear title, one plain sentence, buttons on the right. `above` for back links/badges, `children` for extra rows | `<PageHeader eyebrow="…" title="…" lede="…" actions={…} />` |
| `Card` | Panels | `<Card title="…" meta="3" actions={…} flush>…</Card>` |
| `Stat` | Number tiles (clickable with `onClick`) | `<Stat label="Overdue" value={3} tone="risk" />` |
| `ProgressBar` | % bars, optional time marker | `<ProgressBar value={60} marker={45} />` |
| `Segmented` | Small tab switch / filter | see `MyWorkPage.tsx` |
| `Sheet` | Slide-in panel | see `PostUpdateSheet.tsx` |
| `Field` + `TextInput` / `TextArea` / `Select` | Forms | `<Field label="Title"><TextInput/></Field>` |
| `Avatar`, `AvatarStack`, `Tag`, `EmptyState`, `Skeleton(Rows)` | Bits and pieces | |

### Responsive breakpoints
- **≤ 960px**: sidebar hides; phone top bar + bottom tab bar appear (`AppShell.module.css`).
- **≤ 720px**: tables/lists become stacked cards, stat tiles go 2-across, the sheet becomes a bottom sheet.
- **≤ 900px**: the calendar switches from a month grid to an agenda list.

---

## 7. Business rules: health and alerts

### Project health: `src/lib/health.ts → projectHealth()`
| Result | When |
|---|---|
| ⚪ **Not started** | Project is `planned` or its start date is in the future |
| 🔴 **Off track** | A funder report is overdue, **or** 3+ items overdue, **or** a *blocked* item is overdue |
| 🟡 **At risk** | 1–2 items overdue, **or** budget spent % is more than 15 points ahead of time elapsed % |
| 🟢 **On track** | Everything else |

Change the thresholds in that one function and every badge, tile, filter and report follows.

### Alerts: `server/src/alerts.ts`
Generated from the data (the backend will run the same rules nightly):

| Alert | Rule | Who sees it |
|---|---|---|
| Funder report due | report due in ≤ 30 days | lead / owner / project team |
| Due soon | item due in ≤ 7 days | owner or project lead |
| Overdue | past due date | owner or project lead |
| Escalation | overdue > 3 days | programme heads, executives (when not their own item) |
| Project off track | health = red | team + bosses |
| Stale | active project, no update for 30 days | team + bosses |
| Due date changed / Assigned | your date moved, you were given an item (last 14 days) | the owner |
| Due date request | an owner asked to move a due date (until answered) | the lead + deputies |
| Request declined | your request to move a date was declined (last 14 days) | the person who asked |

Only projects you can see in full, and only live ones (active / closing), raise alerts.

### The deadline alarm: `src/features/deadlines/`
Leadership said missed deadlines cost WASCAL money, so deadlines are **deliberately loud**. `pressure.ts → useDeadlinePressure()` decides how loud, from the items **you are responsible for** (you own them, or you lead / deputise the project):

| Level | When | What you get |
|---|---|---|
| 🔴 **Critical** | something is **late** or **due today** | Red strip at the top of **every page** but My work, a red "late" badge on My work in the menu, daily pop-up, **bell turns red and rings**, tab title "(2) late · …" that **blinks** while the tab is in the background, one **desktop notification** a day |
| 🟠 **Warning** | due in the next **3 days**, or a **funder report** due in the next **14 days** | Amber strip on every page but My work + daily pop-up |
| Calm | nothing pressing | Nothing extra |

- **Strip** (`DeadlineBanner`): one line, "1 deadline missed · and 2 due soon", with **See it** going to My work, where the late items are at the top of the list. It stays while something is late (no snooze). It is left off My work itself, because the *Late* group there already says it.
- **Daily pop-up** (`DailyDeadlineCheck`): the first time you open the app each day, "Before you start, Ama…" with every pressing item. It also offers **Alert me on this computer** (turns on desktop notifications in the browser).
- Change the numbers (3 days, 14 days) in `THRESHOLDS` at the top of `pressure.ts`. Wording: `alarm` in the translation files. Animations switch off for people who set "reduce motion" on their device.
- Still to build for production: the same alarm by **email / Teams** every morning (the server would run `alertsFor()` nightly; see §11).

### The welcome tour: `src/features/tour/WelcomeTour.tsx`
The first time someone opens the app (web or desktop), a **quick 4–5 step tour** dims the screen and lights up the real buttons one by one:

1. **Welcome**: what the tracker is for.
2. **The menu**: My work, Projects, Calendar, What's new, Reports in one line each (leadership also hear about the **Overview** and where **New project** is).
3. **Post update**: only for people who are on a project.
4. **The bell**: what's new, and how it turns red and rings when something is late.
5. **You're all set**: where to start, and how to see the tour again.

- It shows **once per person per computer**. **Not now / Skip tour**, **Esc** or the arrow keys work at any time.
- To see it again: the **(?)** button at the top → **Take the tour**, click your name → **Take the tour**, or **Settings → Quick tour**.
- The daily deadline pop-up waits until the tour is closed, so they don't stack.
- The parts it lights up are marked `data-tour="menu" | "post-update" | "bell"` in `AppShell.tsx`. Wording: `tour` in the translation files.

### "How this page works" guides: `src/features/tour/PageGuide.tsx`
The welcome tour is the quick first look; these guides explain **how to actually use** the important pages. They open from the **(?)** button in the top bar, as a side panel with a few numbered points and a *Take the tour* button. A small blue dot on the (?) shows until you have opened the help for that page once (remembered per person per computer). The page is picked from the address (`guideFor()`).

| Page | What the guide explains |
|---|---|
| **My work** | The sentence at the top, the one list (Late → Later), opening an item (status, due-date change), your projects on the right, posting updates |
| **Overview** (leadership) | The sentence at the top, Needs attention (what amber and red mean), the All projects table and its progress tick, the programme filter and Timeline |
| **Projects** | Finding projects, what you can open (full / limited / confidential). Leadership get "how to add a project"; others are told to ask leadership |
| **A project's page** | The four tabs: Summary (progress vs. where it should be), Work (Board/Grid/Schedule/Charts, Timeline, Deliverables), who closes what (owners mark done; funder reports Submitted → Done), Updates & History, Team & reports, and the More menu |
| **Reports** | The two report types, printing / PDF / spreadsheet, and that they're built from live data |

To change the wording, edit `guide.<page>` in `src/i18n/en.json` and `fr.json` (a title plus a list of `{ "h": heading, "p": text }` points). To give another page a guide, add its address to `guideFor()` in `PageGuide.tsx` and its words under `guide.<page>`.

"Read" state is stored in the database (`alert_reads`), so it follows you between laptop and phone.

---

## 7b. Who sees what, and who can do what

All of this is decided on the server in **`server/src/access.ts`**; change the rules there.

**The idea: a tool for WASCAL's top administration, kept up to date by their secretaries.**
- **Leadership** (executives and programme heads) watch everything: every non-confidential project in full, the Overview dashboard (their home page), and the alerts.
- **Secretaries** (role *Secretary*) keep the tracker up to date **on behalf of** the director(s) they work for. Once a month they open each project, check its deadlines and status, and post a short update. They do the **monthly updating** (deadline statuses, progress %, short updates) on every project their director oversees, and edit project details where their director may; **decisions stay with the director** (status, close, cancel, delete, confidential) and **money stays with Finance**. History records it as "Grace Addo **for** Prof. Adjoa Mensah edited…".
- **Money comes from one place: only Finance** changes the budget amount and "spent so far" (*Budget & spending*, in a project's More menu). Everyone else who may see money only reads it.
- **Executives see everything and decide** (change status, close, cancel, reinstate, delete, confidential). They don't edit project details.
- **Project details** (title, dates, funders, countries, partners, team, plan): the **lead/deputy**, the **head of that programme**, and their **secretaries**. **Project leads and deputies** may also do their own monthly updating.
- **Everyone else does not sign in.** Researchers and other staff appear only as names: the person responsible for a deadline. (Sign-in for them says: "This tracker is for WASCAL's top administration…")
- **Freshness:** every project shows when it was last **updated** (any change or progress update by a person). The Overview shows an *Updated* column, and a project nobody has updated for **30 days** goes into *Needs attention* ("figures may be out of date").
- **No approval chains.** Senior staff don't wait on each other inside the tracker: when the person responsible marks work done, it is done. Decisions happen in meetings; the tracker records them. (This matches how the same system is being set up on Microsoft 365.)

### Organisation roles (one per person, set by an admin on the Admin page)
| Role | Who | Main powers |
|---|---|---|
| **Executive** | The Executive Director and directors (leadership) | Create projects; **see all** non-confidential projects; **decide**: change status, cancel / close / reinstate, delete, confidential. No editing of details or money |
| **Programme Head** | Heads of programmes (leadership; linked to their programme on the Admin page) | Create projects; **see all** non-confidential projects; **manage** (details + decisions) their own programme's projects. No money |
| **Finance** | Grants & finance | Sees every non-confidential project in full and is the **only** role that changes money: budget amount and "spent so far". Confidential projects: only if on the team |
| **Secretary** | Executive assistants / programme secretaries (linked on the Admin page to the people they **work for**) | Updates the tracker for their director(s): same view and updating rights, minus decisions (close, cancel, delete, confidential, budget amount). Home page: *Projects to keep up to date*, longest without an update first |
| **Staff** | Everyone else (researchers, IT, comms…) | **Can't sign in**, unless they lead or deputise a live project (then they update it). Otherwise just a name next to the deadlines they're responsible for |
| **Admin** | ICT | Manages users, roles and programme heads. Gets **no** access to project content by being admin (so no Overview either) |

### Roles inside a project (Team tab)
| Role | Can |
|---|---|
| **Lead** | Manage the project: details, plan, team, due dates, progress %, put on hold / resume / start closing |
| **Deputy** | Same as the lead (e.g. while the lead is away) |
| **Member** | Post updates; work on items they own (start, mark done, block, attach evidence). Can't change progress % |

### What each person sees
| You are… | You see |
|---|---|
| On the project's team | **Everything** |
| Leadership: executive or programme head (not confidential) | **Everything** |
| Finance staff (not confidential) | **Everything**, so they can keep spending up to date on every grant |
| A secretary | What their director(s) see (a confidential project only if their director is on its team) |
| Anyone else signed in, project **not** confidential | **Limited**: code, title, summary, lead, programme, funders, dates, countries and its key dates (titles + dates). No progress, health, budget, team, updates, evidence or history. Clicking one of its dates shows this general info only |
| Anyone not on the team, project **confidential** | **Nothing**: it doesn't appear anywhere, and its address answers "not found" (this includes directors) | Whoever makes a project confidential joins its team automatically (as a member), so they keep seeing it and can undo it |

Budgets are shown to the lead/deputy, leadership (and their secretaries) and finance staff, but **only Finance changes them**.

### Safeguards
- **Cancel, close, reinstate** a project and **delete items permanently**: executives and the head of that project's programme only. Leads can put on hold, resume and start closing.
- **Progress %** is moved by whoever does the monthly updating (lead/deputy, programme head, secretaries), never by ordinary members.
- **Funder-report date changes** ask for the funder's approval reference.
- **Owners are always on the team:** giving an item to someone adds them to the team.
- Every change is written to the project's **History**.
- **Due dates:** only the lead/deputy (or leadership) change them. Other owners **ask** (see *Due-date changes* below).

### Creating projects
Only leadership (executives and programme heads) create projects, with the New project wizard. There is no request/approval step: other staff ask leadership directly, as they would in a meeting.

### Project statuses (`server/src/routes/write.ts → NEXT`, mirrored in `StatusSheet.tsx`)
```
planned → active → closing → closed
   │        │  ↑      ↑
   │        ▼  │      │
   └──→ on_hold ──────┘          any of these → cancelled  (and cancelled/closed → active to reinstate)
```
- **On hold / Cancelled / Closed** need a reason, shown on the project page.
- A **Planned** project becomes **Active** by itself on its start date.
- These projects are **inactive**: grey health, no alerts, left out of My Work, the calendar and the portfolio totals. Nothing is deleted.
- The **Projects** page hides cancelled and closed projects under "All current". Their own chips show them.

### Budget and spending
- **Budget** (the total grant) is set when the project is created; leads, deputies and leadership can change it in **Edit details**.
- **Spent so far** is kept up to date by **finance staff** (any non-confidential project, or a confidential one they're on) and executives. Leads/deputies see it but don't change it, so the figure always comes from the books with **More → Update spending** (also a link under *Budget* in the Summary's Key facts). Code: `features/projects/sheets/SpendingSheet.tsx`, server route `POST /api/projects/:id/spending`.
- The real accounts stay in WASCAL's finance system. After the month-end close, finance copies one number into the tracker: the total spent, the **"as of"** date it is valid for, and (optional) **where it comes from** (e.g. "Ledger report PV2H, November close" or a SharePoint link).
- Every update is kept in the `spending_updates` table and shows in the project's **Updates** and **History** ("Kwame Asante updated the spending · €210,000 → €245,000 (as of 30 Nov 2026)"). The project page shows "€245k spent (20%) · as of 30 Nov 2026".
- Who can **see** budgets: leads/deputies, finance staff and leadership. Other team members see "—", and in Updates/History they see "updated the spending" without the amounts (the server leaves them out).
- Spending faster than time passes (more than 15 points ahead) turns the project amber: see *Project health* above.

### Item statuses (deliverables, milestones, funder reports)
```
not_started → in_progress → done      (the owner or a manager marks it done)
                   ↕
                blocked
funder reports: … → submitted (sent to funder) → done (accepted)
any → cancelled (kept for the record, never "late")
```
- Ticking the round check (Board/Grid), pressing **Mark done** in the item panel, or posting an update at 100% all make the item **done**. No sign-off step.
- If someone else closes your item, it shows in your History.

**Reopen (marked done by mistake):** *Reopen* in the item panel (or click the filled tick on the Board/Grid) puts the item back to *In progress*, with an optional reason.
- Deliverables/tasks and *submitted* funder reports (*Undo "submitted"*): the owner or a manager.
- Funder reports the funder **accepted** (done): managers only.
- Logged as "reopened a finished item" in History and the project's **Updates**; if someone else reopens your item you get an *Item reopened* alert. Server rule: `routes/write.ts` → status route.

### Due-date changes (extensions)
"Change due date" in the item panel keeps the **original date**, the **reason** and **who approved it**. The item then shows "Originally due … · moved 1×". Editing an item never changes its date silently. Only managers (lead/deputy, leadership) see it.

**Ask to move due date** (owners who aren't managers):
1. The owner opens the item → *Ask to move due date* → picks a new date and writes why.
2. The lead and deputies get a **Due date request** alert (click it to open the item). The item panel shows the request to everyone on the team.
3. The lead/deputy presses **Approve new date** (the date changes and is recorded like any other change, with them as approver) or **Decline** (optional note). A decline sends the owner a *Request declined* alert.
- One open request per item. If a manager changes the date themselves, the open request is closed.
- So nobody misses one, an open request also shows: as a **Waiting for your decision** box at the top of the project's Summary (managers, with *Approve*), as **Needs your decision** at the top of My work (leads/deputies, all their projects), and as a *Date change asked → 15 Jan* tag on the item wherever it is listed (Summary, Deliverables, Board/Grid label), for the whole team. Code: `shared/DecisionList.tsx`, `shared/AskedTag.tsx`.
- Kept in the `due_requests` table; routes `POST /api/projects/:id/items/:itemId/due-request` and `POST /api/projects/:id/due-requests/:reqId`. Screen: `sheets/ItemSheet.tsx`. Alert rules: `server/src/alerts.ts`.

### Past projects (archive): `features/archive/`, `server/src/routes/archive.ts`
WASCAL's older projects, from before the tracker, kept as a **record** for funder track-record tables, leadership numbers and memory. They live in their own table (`past_projects`), so they can never show up in health, alerts, the Overview or My work. Projects **closed inside the tracker** are listed on the same page automatically (tagged *Closed in the tracker*).
- **What is kept:** code, title, summary, programme, funders, start/end, total budget, countries, partners, lead (typed as a name: many have left), key results, links (final report etc.; files stay in SharePoint), confidential yes/no, who added it. Plus four fields auditors and proposal writers ask for, all optional:
  - **WASCAL's role**: lead / coordinator, partner or subcontractor (a €2M consortium where WASCAL was a partner is not a €2M WASCAL project).
  - **WASCAL's share (€)**: the part WASCAL actually received. Can't be more than the total budget.
  - **Grant / contract number**: as on the contract, so finance and auditors can find it.
  - **Type**: research, training & capacity building, advisory / consultancy, infrastructure, event or other.
  Older databases get these columns added automatically on start (`server/src/db.ts → ADDED_COLUMNS`).
- **Who sees what:** everyone signed in sees the records, role and type; **budgets, WASCAL's share, grant numbers** and **confidential** records only leadership + finance. Filters include role and type.
- **Who adds:** leadership + finance (`manageArchive` in `server/src/access.ts`). Suggested owner of the one-time import: the grants / projects office, with finance checking the budget column and each programme head checking their own list.
- **Import from a spreadsheet:** *Import* → download the template (CSV) → one row per project in Excel → *Save as → CSV UTF-8* → choose the file. The server checks every row first and shows problems per row (missing title, bad dates, unknown programme or country code, code already used, link not starting with https://, role or type not in the list, share not a number or bigger than the budget); nothing is saved until every row is fine. Unknown funders are added as new funders (shown as a warning). Years alone are fine (`2015` → 1 Jan / 31 Dec). Columns: `src/features/archive/csv.ts → TEMPLATE_COLUMNS` (`role` = lead/partner/subcontractor, `kind` = research/capacity/advisory/infrastructure/event/other; French words work too).
- **Export track record:** a CSV of what is on screen (filters applied): project, code, funders, years, programme, WASCAL role, type, countries, lead, total budget + WASCAL share + grant number (if you may see money), results. Tracker-closed projects count as WASCAL-led.

### Team changes
Removing someone lists everything they own (items and work packages they lead) and hands it to a person you choose, so nothing is left without an owner. Their past updates stay under their name. The lead can't be removed; change the lead first.

### Templates for new projects: `features/projects/new/templates.ts`
Blank · Research project · Graduate programme cohort · Event or call. Dates are worked out from the project's start/end. Annual technical + financial reports are added 3 months after each project year, plus final reports.

---

## 8. Translations (English / French)

All interface text lives in **`src/i18n/en.json`** and **`src/i18n/fr.json`**, under the **same keys**.

In code: `const { t } = useTranslation();` then `t('nav.myWork')` → "My Work" / "Mon travail".

- **Variables:** `"lede": "You have {{overdue}} overdue"` → `t('mywork.lede', { overdue: 3 })`
- **Plurals:** write `key_one` and `key_other`, then call `t('key', { count: n })`
- **Dates** follow the language automatically (`lib/dates.ts` picks the date-fns locale)
- **Country names** have EN/FR in `src/lib/countries.ts`

The language can be switched on the sign-in screen and in Settings, and is remembered.

---

## 9. Demo data (seed)

- Loaded by `npm run db:reset` from `server/db/seed/`: 15 fictional staff (plus the real Executive Director's name, for the presentation), 7 programmes, 5 funders, 11 projects with real WASCAL project names (DAS-Clim, NIGERIA4H2, PV2H, COINS…) but **invented** dates, budgets, people and deliverables, and sample updates.
- Deadlines are written relative to the day you reset (`D(-10)` = 10 days ago), so the demo always has overdue and upcoming items.
- **H2-SAHEL is confidential** (team: Dr. Ama Owusu, Dr. Chinedu Okafor). **DAS-CLIM** has a deputy (Moussa Diallo).
- Good people to try: **Prof. Emmanuel Wendsongré Ramdé** (Executive Director: lands on the Overview, decides but doesn't edit; on the WISE-2026, COP31-SE and CICLES-TIX teams with 3 tasks of his own), **Prof. Ibrahim Sawadogo** (Executive), **Dr. Ama Owusu** (Programme Head, Energy & H₂), **Grace Addo** (Secretary to the Executive Director, Prof. Sawadogo and Prof. Mensah: does the monthly updating on every project), **Awa Compaoré** (Secretary to Dr. Owusu and Dr. Kouassi), **Dr. Fatou Ndiaye** (staff who leads DAS-CLIM, so she can sign in), **Kwame Asante** (Finance), **Kossi Agbeko** (Admin). **Esi Boateng** (staff, team member only) can't sign in: try her to see the message.
- 6 invented **past projects** (2012–2023, one confidential) in `server/db/seed/past.ts`.
- Unknown @wascal.org addresses are **not** given an account: an admin adds people (and sets their role) first. Sign-in answers the same for "unknown" and "not allowed", so nobody can test which addresses exist.

---

## 10. How to… (common changes, step by step)

### Change a colour
1. Open `src/styles/tokens.css`.
2. Edit the value, e.g. `--c-brand: #1d5296;` → `#1a4a88;`.

### Change the font
The whole app uses IBM Plex Sans (`--f-body`). To change it:
1. `npm install @fontsource/<font-name>` and import its weights in `src/main.tsx` (in place of the four IBM Plex Sans imports).
2. Put its family name first in `--f-body` in `src/styles/tokens.css` (the font family name is shown on fontsource.org). To give titles a different font, set `--f-display` to it.
3. Remove the old import if nothing uses it any more.

### Keep the app in step with the WASCAL website
The brand blue, ochre and logo come from the website. If the website's colours change, copy the new values from the website's `src/styles/global.css` (`--blue`, `--blue-deep`, `--ochre`, `--surface`, …) into the matching tokens here (`--c-brand`, `--c-banner`/`--c-brand-deep`, `--c-ochre`, `--c-paper`, …). If the logo changes, replace `public/wascal-logo.png`.

### Change some wording
Search for the text in `src/i18n/en.json`, edit it, and do the same in `fr.json`.

### Restyle one component everywhere (e.g. all cards)
Edit `src/ui/Surface.module.css` → `.card`. For buttons use `Button.module.css`, and so on.

### Restyle one screen only
Edit that screen's own `.module.css` next to its `.tsx` (e.g. `features/portfolio/DashboardPage.module.css`). The plain grouped lists on My work, Overview and the project Summary share `features/shared/WorkList.module.css`.

### Add a new page
1. Create `src/features/<area>/<Name>Page.tsx`:
   ```tsx
   import { useTranslation } from 'react-i18next';
   import { PageHeader, Card } from '@/ui';
   export function BudgetPage() {
     const { t } = useTranslation();
     return (<><PageHeader title={t('budget.title')} /><Card>…</Card></>);
   }
   ```
2. Register it in `src/routes.tsx`: `{ path: 'budget', element: <BudgetPage /> },`
3. (Optional) add a menu item in `src/layout/nav.ts` with a Phosphor icon.
4. Add the text keys (`budget.title`, `nav.budget`) to both `en.json` and `fr.json`.

### Add / reorder / hide a menu item
Edit `src/layout/nav.ts`. `mobile: true` puts it in the phone bottom bar (keep it to 4). `roles: ['admin']` hides it from everyone else.

### Add a field to projects (e.g. "contract number")
1. **Database:** add the column in `server/db/schema.sql` (for an existing database also run once: `ALTER TABLE projects ADD COLUMN contractNo TEXT;`, or simply `npm run db:reset`).
2. **Types:** add `contractNo?: string` to `Project` in `src/types/domain.ts`.
3. **Server:** read it in `server/src/serialize.ts` (`loadProjects` + `toProject`) and save it in `server/src/routes/write.ts` (create + PATCH).
4. **Screen:** show/edit it (e.g. `ProjectDetailPage.tsx` facts, `EditProjectSheet.tsx`), and add the label to both translation files.
`npm run typecheck` points at anything you missed.

### Add a demo project
Copy one of the functions in `server/db/seed/projects.ts`, change the values, add it to `buildProjects()`, then `npm run db:reset`.

### Look inside the database
The file is `server/db/dev.db`. Open it with any SQLite viewer (e.g. "DB Browser for SQLite", or the SQLite extension for VS Code). Table meanings are in `server/db/schema.sql`.

### Add an API endpoint
Add a route in `server/src/routes/read.ts` (reading) or `write.ts` (changing): `identify(req)` first, then check permission with `projectFor(…)` or `userPermissions(…)`, then `await all()/one()/run()` with `?` parameters (always `await` them: the cloud database answers over the internet), then `log(…)` for History. Add the matching function in `src/api/endpoints.ts` / `lifecycle.ts`.

### Change who can do what (or who sees what)
Edit `server/src/access.ts`. The server enforces it on every request **and** sends the answers to the browser (`project.can`, `user.can`), so the buttons update by themselves. `src/lib/permissions.ts` only reads those answers.

### Change which status can follow which
Edit `NEXT` (allowed next statuses) and `NEEDS_REASON` at the top of `features/projects/sheets/StatusSheet.tsx`, and the explanations under `statusSheet` in the translation files.

### Add or change a project template
Edit `TEMPLATES` in `features/projects/new/templates.ts` (work packages, deliverables, report pattern). Add its name and description under `newProject.tpl.<id>` in `en.json` and `fr.json`.

### Change the health rules or alert rules
Health: `src/lib/health.ts → projectHealth()`. Alerts: `src/api/endpoints.ts → getAlerts()`. Lead-time chips in Settings: `LEAD_OPTIONS` in `SettingsPage.tsx`.

### Change the app name / icon / phone theme colour
`vite.config.ts` (PWA manifest: name, colours, icon), `index.html` (`<title>`, theme-color), `public/favicon.png`. For phone installs, add a 192×192 and a 512×512 PNG icon to the manifest (the current favicon is only 64×64).

### Remove the prototype-only bits (when going live)
- Sign-in demo people: `features/auth/SignInPage.tsx` + `GET /api/auth/demo-users` (already off when `NODE_ENV=production`)
- Settings → "Prototype tools": `features/settings/SettingsPage.tsx` + `POST /api/dev/reset` (off in production)
- `POST /api/auth/dev-login` (off in production; replaced by Microsoft sign-in)

---

## 11. What's left for production

1. **Microsoft sign-in (Entra ID).** WASCAL's email runs on Microsoft 365. In the browser, use `@azure/msal-react` to sign in and send Microsoft's token; in `server/src/auth.ts → identify()`, verify it with jose's `createRemoteJWKSet` against WASCAL's tenant and look the person up by email. WASCAL IT must register the app.
2. **Database.** The hosted version already uses a cloud database (Turso, see §12). For a WASCAL-owned server later, PostgreSQL also works: replace the "cloud driver" in `server/src/db.ts` with a `pg` pool exposing the same `all / one / run / tx / batch` helpers (placeholders `?` → `$1, $2…`).
3. **Notifications.** Run `alertsFor()` (server/src/alerts.ts) nightly for everyone and send email via Microsoft Graph / push via Web Push; weekly digest on Mondays.
4. **Hosting.** The demo is ready for **Vercel + Turso** (§12). Before real use: Microsoft sign-in (point 1), then turn `DEMO_MODE` off.
5. Still open from the gap list: Excel import, recurring deadlines, leave/delegation beyond deputies, Board/SAC pack, per-funder views, automated tests.

### Security: what is in place, and what isn't yet
Checked December 2026 by reading the server and attacking a running copy (SQL injection, forged sign-in tokens, opening other people's or confidential projects by address, raising your own role). None of these worked.
- **Database:** every query uses `?` placeholders, so what people type is only ever data, never part of a command. Keep it that way: never build SQL by gluing in text that came from a request.
- **Sign-in tokens:** signed with `JWT_SECRET`, valid 12 hours. The hosted version refuses to start without `JWT_SECRET` (`server/src/vercel.ts`). Deactivated people are shut out on their next click.
- **Access:** every route checks `server/src/access.ts` on the server; the browser only hides buttons. Confidential projects answer "not found" to outsiders. Admins can't change their own role or lock themselves out.
- **Links** (evidence, past-project reports) must start with `http://` or `https://`, so a link can't run code.
- **Spreadsheet exports** (`src/features/archive/csv.ts → csvCell`): text starting with `= + - @` gets a leading `'`, so a "formula" typed into a title can't run when someone opens the export in Excel.
- **Security headers** on every page and answer (`server/src/app.ts → SECURITY_HEADERS`, and the same list plus HSTS in `scripts/build-vercel.mjs`): no showing the app inside another site's frame, no file-type guessing, no camera/microphone/location.
- **Request size:** more than 1 MB at once is refused (`tooLarge`).
- **Not yet:** the demo sign-in has **no password**. Anyone with the link and the access code can sign in as any demo person, including an executive. Fine for fake demo data; real data needs Microsoft sign-in first (point 1). `npm audit` also lists a few advisories in browser libraries (zod, i18next, react-router); low risk, update them when convenient.

---

## 12. Build, install on phone, deploy

- `npm run build` creates `dist/`, a static site that any static host can serve (Azure Static Web Apps, Vercel, Netlify, or an IIS/nginx server at WASCAL).
- **Single-page app routing:** the host must send every unknown path to `index.html` (e.g. `/projects/p-pv2h` → `index.html`). On Azure Static Web Apps or Vercel, this is a one-line "fallback/rewrite" rule.
- **Install on a phone:** open the site in Chrome (Android) → menu → *Install app*. On iPhone, open it in Safari → Share → *Add to Home Screen*. The PWA must be served over **HTTPS** to be installable (localhost is the exception).

### Hosting on Vercel (the online demo)
Anyone with the link **and the access code** can open the app in a browser, on any computer or phone. Nothing to install.

**How it fits together**
| Part | Where it runs |
|---|---|
| The pages (`dist/`) | Vercel's servers, as plain files |
| The server (`/api/…`) | A Vercel **serverless function** (`server/src/vercel.ts`): it starts when someone uses the app and pauses when nobody does |
| The data | **Turso**, a cloud SQLite database. Vercel's own disk forgets everything, so the data can't live there |

`npm run build:vercel` (`scripts/build-vercel.mjs`) makes `.vercel/output/` in Vercel's "Build Output" format: the pages, the server bundled into one file, and the routing (real files → pages, `/api/…` → server, everything else → the app). Vercel runs this itself on every deploy (`vercel.json`).

**One-time setup**
1. **Turso** (turso.tech, free plan): create a database (pick a region close to West Africa, e.g. Frankfurt or London). Copy its **URL** (`libsql://….turso.io`) and create a **token**.
2. **Vercel** (vercel.com, free "Hobby" plan): *Add New → Project → Import* the GitHub repo `Wascal-management`. Leave the build settings as they are (`vercel.json` sets them).
3. In Vercel → the project → **Settings → Environment Variables**, add:

| Name | Value |
|---|---|
| `TURSO_DATABASE_URL` | the Turso URL |
| `TURSO_AUTH_TOKEN` | the Turso token |
| `JWT_SECRET` | a long random text (it signs sign-in tokens; never share it) |
| `DEMO_MODE` | `1` (demo sign-in on, until Microsoft sign-in exists) |
| `DEMO_ACCESS_CODE` | the code people must type to get in (send it separately from the link) |

4. **Deploy** (or *Redeploy* after changing a setting). The first visit creates the tables and loads the demo data automatically.

After that, **every push to GitHub `main` redeploys the site by itself**.

**Good to know**
- Without `TURSO_DATABASE_URL` or `JWT_SECRET`, the server answers `notConfigured` and names what's missing.
- **Settings → Reset demo data** works online too and resets it **for everyone**.
- The access code is checked by the server, ignores capitals and spaces, and wrong guesses are slowed down. It keeps out people who only have the link; it is not a replacement for Microsoft sign-in.
- Test the hosted build on your laptop without Vercel: build with `npm run build:vercel`, then point `TURSO_DATABASE_URL` at a local file (`file:…/test.db`). The server takes the same "cloud" code path.

### Windows desktop app (for demos and testing)
```
npm run build:desktop              # full build (≈1–2 min)
npm run build:desktop -- --skip-web   # only the server changed: reuse dist/
```
Result in `release/` (not saved in git):
- `release/WASCAL-Tracker/`: **`WASCAL Tracker.exe`**, `resources/` (the pages + database schema) and **`How to use.txt`**
- `release/WASCAL-Tracker.zip`: the same folder zipped (≈35 MB) to send by OneDrive, Teams or USB stick

**How it works:** Node's built-in "single executable" feature puts the whole server (bundled into one file by esbuild) inside a copy of `node.exe`, using the small `postject` tool. No Electron, no installer. When someone double-clicks it (`server/src/desktop.ts`):
1. It keeps its data in `%LOCALAPPDATA%\WASCAL-Tracker\` and loads the **demo data on the first run** (delete that folder to start fresh).
2. It starts the server on `http://127.0.0.1:5199` (any free port if that's busy). Nothing is reachable from other computers.
3. It opens the app in **its own window** using Microsoft Edge's app mode (no address bar or tabs), falling back to the default browser.
4. The engine runs **silently in the background**: there is no black console window (the build marks the .exe as a windowed program), so it can't be stopped by accident while the app is open.
5. While the window is open, the page checks in every 30 seconds (`src/lib/desktop.ts`). After the window closes and 3 quiet minutes pass, the engine stops by itself. Opening the .exe again while it runs just opens another window.
6. What the engine did is written to `%LOCALAPPDATA%\WASCAL-Tracker\WASCAL-Tracker.log`; if it can't start, a message box says why.

**Good to know**
- The first time, Windows SmartScreen says *"Windows protected your PC"* → **More info → Run anyway**, because the .exe isn't signed with a WASCAL code-signing certificate. For wider use, sign it (WASCAL IT can provide a certificate) or host the web version instead.
- Sign-in uses the **demo people** (no Microsoft sign-in in this build).
- Build it on Windows with the same Node version you develop with (Node 22+). The steps are in `scripts/build-desktop.mjs`.
- `WASCAL_NO_WINDOW=1` starts only the server (used to test the build).
- **Android (.apk) is a different route:** it would need the Android build tools and a hosted server for the phone to talk to. For phones, hosting the web version and using *Install app* is simpler.

---

## 13. Troubleshooting

| Problem | Fix |
|---|---|
| "Can't reach the server" | The API isn't running. Use `npm run dev` (starts both). Check the `api` lines in the terminal for errors. |
| Data looks wrong / want a fresh start | `npm run db:reset` (or Settings → Reset demo data). |
| A person sees too much / too little | The rule is in `server/src/access.ts`. Check their role (Admin page) and whether they're on the team. |
| `npm run dev` says the port is in use | Another dev server is running. Close it, or change `server.port` in `vite.config.ts`. |
| Page is blank | Open the browser console (F12). A red error names the file and line. |
| "Cannot find module '@/…'" | Check the path under `src/` (the `@` means `src/`). File names are case-sensitive on deployment servers. |
| Text shows as `nav.something` | That key is missing from `en.json`/`fr.json`, or is misspelled. |
| The app looks old after a change (built version) | The PWA cached it. Hard-refresh (Ctrl+Shift+R) or close all tabs of the app. |
| Type errors after editing | Run `npm run typecheck` and read the first error: it gives the file, line and what's wrong. |

---

## 14. Glossary

| Term | Meaning here |
|---|---|
| **Project** | Anything with deadlines: a research project, a graduate cohort, a service, an event/call |
| **Work package (WP)** | A group of deliverables with its own lead and dates |
| **Deliverable** | Something to hand in (report, dataset, model, workshop…) with a due date |
| **Milestone** | A key deliverable/moment (shown as ◆) |
| **Funder report** | A technical/financial/final report owed to the funder (shown as ■) |
| **Update** | A short dated progress note by a team member |
| **Health** | Green/amber/red signal calculated from deadlines and budget (§7) |
| **Escalation** | Overdue item pushed up to programme heads/management |
| **Component** | A reusable piece of UI (a function returning JSX) |
| **Hook** | A `useSomething()` function that gives a component data or abilities |
| **Token** | A named design value (CSS variable) in `tokens.css` |
| **PWA** | Progressive Web App: a website that can be installed and work offline |

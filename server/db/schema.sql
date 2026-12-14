-- ============================================================================
-- DATABASE SCHEMA: every table the tracker stores.
-- Runs automatically when the server starts (CREATE TABLE IF NOT EXISTS),
-- so a new database file sets itself up.
--
-- Development: SQLite (built into Node, nothing to install), one file:
-- server/db/dev.db.  Production: the same tables work in PostgreSQL
-- (change INTEGER booleans to BOOLEAN; TEXT dates can stay TEXT or DATE).
--
-- Conventions: dates are 'YYYY-MM-DD' text (deadlines are whole days),
-- true/false are 0/1, lists (countries, partners) are JSON text.
-- ============================================================================

-- A person with a @wascal.org account.
-- role = organisation role: admin | executive | programme_head | finance | staff
CREATE TABLE IF NOT EXISTS users (
  id       TEXT PRIMARY KEY,
  email    TEXT NOT NULL UNIQUE,
  name     TEXT NOT NULL,
  title    TEXT NOT NULL DEFAULT '',
  unit     TEXT NOT NULL DEFAULT '',
  role     TEXT NOT NULL DEFAULT 'staff',
  country  TEXT NOT NULL DEFAULT 'GH',
  active   INTEGER NOT NULL DEFAULT 1
);

-- kind = research | graduate | service | event
CREATE TABLE IF NOT EXISTS programmes (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  short TEXT NOT NULL,
  kind  TEXT NOT NULL
);

-- Which programme heads oversee which programme.
CREATE TABLE IF NOT EXISTS programme_heads (
  programmeId TEXT NOT NULL REFERENCES programmes(id) ON DELETE CASCADE,
  userId      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (programmeId, userId)
);

-- Funders are created on the fly when someone types a new name.
CREATE TABLE IF NOT EXISTS funders (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  short TEXT NOT NULL
);

-- status = planned | active | on_hold | closing | closed | cancelled
CREATE TABLE IF NOT EXISTS projects (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL UNIQUE,
  title           TEXT NOT NULL,
  summary         TEXT NOT NULL DEFAULT '',
  programmeId     TEXT NOT NULL REFERENCES programmes(id),
  status          TEXT NOT NULL DEFAULT 'planned',
  statusReason    TEXT,
  statusChangedOn TEXT,
  confidential    INTEGER NOT NULL DEFAULT 0,
  startDate       TEXT NOT NULL,
  endDate         TEXT NOT NULL,
  budgetEUR       INTEGER NOT NULL DEFAULT 0,
  spentEUR        INTEGER NOT NULL DEFAULT 0,
  countries       TEXT NOT NULL DEFAULT '[]',
  partners        TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS project_funders (
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  funderId  TEXT NOT NULL REFERENCES funders(id),
  PRIMARY KEY (projectId, funderId)
);

-- Who is on a project and in which role: lead | deputy | member
CREATE TABLE IF NOT EXISTS memberships (
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  userId    TEXT NOT NULL REFERENCES users(id),
  role      TEXT NOT NULL DEFAULT 'member',
  PRIMARY KEY (projectId, userId)
);

CREATE TABLE IF NOT EXISTS work_packages (
  id        TEXT PRIMARY KEY,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  code      TEXT NOT NULL,
  title     TEXT NOT NULL,
  leadId    TEXT NOT NULL,
  startDate TEXT NOT NULL,
  endDate   TEXT NOT NULL
);

-- Deliverables, milestones AND funder reports live in one table.
-- itemType = deliverable | report
-- type     = deliverable type (report, dataset…) or report kind (technical, financial, final)
-- status   = not_started | in_progress | review | submitted | done | blocked | cancelled
CREATE TABLE IF NOT EXISTS items (
  id            TEXT PRIMARY KEY,
  projectId     TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  itemType      TEXT NOT NULL,
  code          TEXT NOT NULL DEFAULT '',
  title         TEXT NOT NULL,
  type          TEXT NOT NULL,
  workPackageId TEXT,
  ownerId       TEXT NOT NULL,
  due           TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'not_started',
  progress      INTEGER NOT NULL DEFAULT 0,
  isMilestone   INTEGER NOT NULL DEFAULT 0,
  completedOn   TEXT,
  submittedOn   TEXT
);

-- A due-date change: keeps the original date, the reason and who approved it.
CREATE TABLE IF NOT EXISTS extensions (
  id         TEXT PRIMARY KEY,
  itemId     TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  fromDate   TEXT NOT NULL,
  toDate     TEXT NOT NULL,
  reason     TEXT NOT NULL,
  funderRef  TEXT,            -- funder reports: reference to the funder's approval
  approvedBy TEXT NOT NULL,
  date       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence (
  id      TEXT PRIMARY KEY,
  itemId  TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  label   TEXT NOT NULL,
  url     TEXT NOT NULL,
  addedBy TEXT NOT NULL,
  date    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS updates (
  id            TEXT PRIMARY KEY,
  projectId     TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  authorId      TEXT NOT NULL,
  date          TEXT NOT NULL,
  summary       TEXT NOT NULL,
  blockers      TEXT,
  nextSteps     TEXT,
  deliverableId TEXT,
  newProgress   INTEGER
);

-- The audit trail behind each project's History tab. Never edited.
-- targetId = the person an entry concerns (new owner, returned-to owner…), used for alerts
CREATE TABLE IF NOT EXISTS activity (
  id        TEXT PRIMARY KEY,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  itemId    TEXT,
  actorId   TEXT NOT NULL,
  at        TEXT NOT NULL,
  action    TEXT NOT NULL,
  detail    TEXT,
  targetId  TEXT,
  onBehalfOf TEXT          -- a secretary's change: the director it was done for
);

-- SECRETARIES (role 'assistant'): which directors / heads each one works for.
-- They update the tracker ON BEHALF of these people (see server/src/access.ts).
CREATE TABLE IF NOT EXISTS assistants (
  assistantId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leaderId    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (assistantId, leaderId)
);

-- "Spent so far" updates from finance (Update spending): one row per update,
-- newest = the figure shown. The project's spentEUR holds the latest amount.
-- asOf = the month-end (or other date) the figure comes from, e.g. the books
-- closed on 30 Nov; note = where it came from (ledger report, SharePoint link).
CREATE TABLE IF NOT EXISTS spending_updates (
  id        TEXT PRIMARY KEY,
  projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  amountEUR INTEGER NOT NULL,
  asOf      TEXT NOT NULL,
  note      TEXT,
  byId      TEXT NOT NULL,
  at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_spending_project ON spending_updates(projectId);

-- "Ask to move due date": an owner who isn't a manager asks; the lead or
-- deputy approves (the date then changes and an extension is recorded) or
-- declines. status: pending | approved | declined
CREATE TABLE IF NOT EXISTS due_requests (
  id          TEXT PRIMARY KEY,
  projectId   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  itemId      TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  fromDate    TEXT NOT NULL,
  toDate      TEXT NOT NULL,
  reason      TEXT NOT NULL,
  byId        TEXT NOT NULL,
  at          TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending',
  decidedBy   TEXT,
  decidedAt   TEXT,
  decisionNote TEXT
);
CREATE INDEX IF NOT EXISTS idx_due_requests_item ON due_requests(itemId);

-- Which alerts a person has marked as read.
CREATE TABLE IF NOT EXISTS alert_reads (
  userId  TEXT NOT NULL,
  alertId TEXT NOT NULL,
  PRIMARY KEY (userId, alertId)
);

CREATE INDEX IF NOT EXISTS idx_items_project ON items(projectId);
CREATE INDEX IF NOT EXISTS idx_members_user ON memberships(userId);
CREATE INDEX IF NOT EXISTS idx_activity_project ON activity(projectId);
CREATE INDEX IF NOT EXISTS idx_updates_project ON updates(projectId);

-- PAST PROJECTS (archive): WASCAL projects from before the tracker, kept as a
-- record (no tasks, deadlines, health or alerts). Lists are JSON arrays.
-- leadName is free text because many leads have left WASCAL.
CREATE TABLE IF NOT EXISTS past_projects (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL DEFAULT '',
  title        TEXT NOT NULL,
  summary      TEXT NOT NULL DEFAULT '',
  programmeId  TEXT REFERENCES programmes(id),
  funderIds    TEXT NOT NULL DEFAULT '[]',
  startDate    TEXT NOT NULL,
  endDate      TEXT NOT NULL,
  budgetEUR    INTEGER NOT NULL DEFAULT 0,
  countries    TEXT NOT NULL DEFAULT '[]',
  partners     TEXT NOT NULL DEFAULT '[]',
  leadName     TEXT NOT NULL DEFAULT '',
  results      TEXT NOT NULL DEFAULT '',
  links        TEXT NOT NULL DEFAULT '[]',
  confidential INTEGER NOT NULL DEFAULT 0,
  role         TEXT NOT NULL DEFAULT '',   -- WASCAL's role: lead | partner | subcontractor
  wascalShareEUR INTEGER NOT NULL DEFAULT 0, -- WASCAL's part of the budget (0 = not known)
  grantNumber  TEXT NOT NULL DEFAULT '',   -- grant / contract number (finance, audits)
  kind         TEXT NOT NULL DEFAULT '',   -- research | capacity | advisory | infrastructure | event | other
  addedBy      TEXT NOT NULL,
  addedAt      TEXT NOT NULL
);

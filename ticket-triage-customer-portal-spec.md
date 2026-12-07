# Customer Portal and Public Website: Build Specification (v3 addendum)

> **How to use this file:** This is an **addendum** to `ticket-triage-spec-v2.md`. The backend and the agent workspace already exist and work. Give this file to your AI coding assistant and say: *"Read this spec and the existing code first. Apply it on top of the current project. Start with Portal Phase P1."* After each phase passes its acceptance checks, say *"Continue with Portal Phase P2"* and so on.

---

## 0. Rules for the AI assistant (read first)

1. **Inspect the existing repository first** (entities, migrations, security config, routes, design tokens). Build on it. Do **not** rewrite working backend or agent-workspace code; change it only where this spec says so.
2. All database changes go in **new Flyway migrations**. Never edit old migrations.
3. Work **phase by phase** (Section 18). After every phase `docker compose up --build` must work from a clean clone and the phase's acceptance checks must pass.
4. **Privacy is the top rule:** a requester must never receive AI output, internal notes, team routing details, other people's tickets, or any internal field. Enforce it on the **server** with separate response DTOs, not in the UI (Section 10).
5. **Keep it simple.** No email infrastructure in the MVP (in-app notifications only), no SLA timers, no custom fields, no organisations. Anything marked COULD is skipped unless asked.
6. **UI rules:** follow Section 11 exactly. The public site and portal are **light theme only**. Do not ship the default look of a component library. Every page needs loading, empty and error states. If you can run a browser (e.g. Playwright), screenshot each page at desktop and phone width, critique it against Section 11, and fix what is off.
7. Use the **real copy** in Section 12. Do not write lorem ipsum or invent statistics, customer logos or testimonials.
8. Code quality: package-by-feature, Java records for DTOs, constructor injection, short comments on non-obvious logic (visibility rules, status transitions, upload handling).
9. Commit after each phase with a clear message and update `README.md` and the screenshots.

---

## 1. Why this addendum

**Problem found in the current build:** the requester only has a bare "create ticket" form. They cannot see the status of what they raised, cannot talk to the support team, and the page looks plain. This is because requesters have no account, so the system cannot know whose tickets are whose.

**Solution:**
1. Requesters get **accounts** (register, sign in).
2. A new **public website** (home, services, help center, contact) with an attractive light design.
3. A **customer portal** behind login: raise a request, see **My requests**, track status, **comment** back and forth with the support team, attach files, reopen, rate the support.
4. The agent workspace gets a **conversation** area (public reply vs internal note) so the team can answer.

### 1.1 Before and after

| Topic | Before (v2) | After (v3) |
|-------|-------------|------------|
| Requester identity | None (public form with name and email) | Registered user with role `REQUESTER` |
| Raising a ticket | Anonymous `/submit` | Signed in, `/portal/new` |
| After raising | Only a ticket number | My requests list, status tracker, activity, comments |
| Talking to the team | Not possible | Comment thread with public replies; agents also have internal notes |
| Statuses | 8 internal statuses | Adds `WAITING_ON_CUSTOMER`, `CLOSED`, `CANCELLED`; customers see simple friendly labels |
| Home page | None | Public website with navbar, services, help center, contact |
| Theme | Agent app: light and dark | Public site and portal: **light only**; agent app unchanged |

### 1.2 Which Jira features we copy (and which we skip)

| Jira Service Management feature | Our version | Pri |
|---------------------------------|-------------|-----|
| Customer portal home with search | Public home with help search | MUST |
| "My requests" list with tabs and search | `/portal` | MUST |
| Request detail with activity feed | Detail page with tracker, timeline, comments | MUST |
| Customer comments and agent replies | Public comments both ways | MUST |
| Internal notes (agents only) | Comment visibility `INTERNAL` | MUST |
| "Waiting for customer" status | `WAITING_ON_CUSTOMER` shown as "Waiting for you" | MUST |
| Resolve, reopen, close | Confirm resolved, reopen within 14 days, auto-close | MUST |
| Cancel request | Requester can cancel before it is resolved | MUST |
| Attachments (paste a screenshot) | Images, PDFs, text and logs, 5 MB each | SHOULD |
| In-app notifications | Bell with unread count | SHOULD |
| Satisfaction rating | 1 to 5 stars after resolution | SHOULD |
| Knowledge base suggestions while typing | Help articles with AI (semantic) search | SHOULD |
| Service announcements banner | Admin-managed notice | SHOULD |
| Share request with colleagues | Skipped for now | COULD |
| Email notifications / email-in | Skipped (Mailpit option in Section 15) | COULD |
| Request types, custom fields, organisations, SLAs, approvals | **Skipped**: AI categorizes, so the customer does not pick a type | Skip |

---

## 2. Roles and what each can see

| Role | Login | Area |
|------|-------|------|
| **Visitor** (not signed in) | No | Public website: home, services, help center, contact, sign in, sign up. **Cannot raise a request.** |
| **Requester** | Yes (`REQUESTER`) | Public website + customer portal `/portal/**` |
| Agent, Team lead, Admin | Yes | Agent workspace `/app/**` (as in v2) |

### 2.1 What a requester sees

| Visible to the requester | Never visible to the requester |
|--------------------------|--------------------------------|
| Their own requests only (title, description, impact, attachments) | Other people's requests |
| Customer-friendly status and the tracker | Internal status, AI category, priority, urgency, sentiment, confidence |
| Public comments (theirs and the support team's) | Internal notes |
| First name of the person handling it ("Priya") | Team routing, assignee workload, similar or duplicate tickets, suggested resolutions, evaluation data |
| Their own satisfaction rating | Feedback and override history |

If someone asks for a request that is not theirs, the API answers **404** (not 403), so ids cannot be guessed.

---

## 3. Sitemap and routes

| Route | Page | Access |
|-------|------|--------|
| `/` | Home (all sections in Section 12.1) | Public |
| `/#services` | Services section of home (navbar link scrolls here) | Public |
| `/help` | Help center: search, topics, popular articles | Public |
| `/help/:slug` | Article page | Public |
| `/contact` | Contact page | Public |
| `/login`, `/signup` | Authentication | Public |
| `/portal` | **My requests** | Requester |
| `/portal/new` | **Raise a request** | Requester |
| `/portal/requests/:id` | **Request detail** | Requester (owner only) |
| `/portal/account` | Profile and password | Requester |
| `/app/tickets`, `/app/tickets/:id`, `/app/search`, `/app/team`, `/app/analytics`, `/app/admin/*` | Agent workspace | Agent, Team lead, Admin |

**Route migration (existing agent pages move under `/app`):**

| Old | New |
|-----|-----|
| `/tickets` | `/app/tickets` |
| `/tickets/:id` | `/app/tickets/:id` |
| `/search`, `/team`, `/analytics`, `/admin/*` | same paths prefixed with `/app` |
| `/submit` (public form) | **Removed.** Redirects to `/portal/new` (login required) |
| `/tickets/new` (in-app) | `/app/tickets/new`, kept for agents creating a ticket for someone (requester left empty) |

After login: `REQUESTER` goes to `/portal` (or to the page they were trying to open), all other roles go to `/app/tickets`. Opening an area you do not belong to redirects to your own home.

---

## 4. Customer journeys

**Journey 1: first request**
1. Visitor lands on `/`, reads the page, clicks **Raise a request**.
2. Not signed in, so they are sent to `/signup` (with a note "Create an account to raise and track requests"), create the account, and return automatically to `/portal/new`.
3. They describe the problem (while typing, **suggested help articles** appear), choose the impact, optionally attach a screenshot, and click **Send request**.
4. Confirmation screen shows the reference number and the tracker at "Received". Behind the scenes the existing AI triage runs (v2).

**Journey 2: following up**
1. A bell notification says "Priya replied to #1042". The requester opens the request.
2. The tracker shows "In progress"; the activity shows Priya's question and a banner "We need more information from you" (status "Waiting for you").
3. They reply with a screenshot. Status returns to "In progress" and the agent is notified.

**Journey 3: resolution**
1. The agent resolves with a public message. The requester sees "Resolved" and a card: "Did this solve your problem?" with **Yes, close it** and **No, reopen**, then a 1 to 5 star rating.
2. If nothing happens for 7 days the request closes automatically.

**Journey 4: change of mind**
The requester clicks **Cancel request** before it is resolved. The tracker is replaced by a grey "Cancelled" bar and the agent is notified.

---

## 5. Functional requirements

Priority: **MUST** = MVP, **SHOULD** = do if time, **COULD** = skip unless asked.

### 5.1 Public website

| ID | Requirement | Pri |
|----|-------------|-----|
| W1 | Home page with the sections and copy in Section 12.1 | MUST |
| W2 | Sticky navbar: logo, Home, Services (scrolls to section), Help center, Contact; right side shows **Sign in** and **Get started** for visitors, or **My requests**, **Raise a request**, notification bell and avatar menu for signed-in requesters | MUST |
| W3 | Footer with support links, contact details and legal placeholders | MUST |
| W4 | Contact page with email, phone, support hours, and a clear "Raise a request" call to action (no contact form, to avoid a spam surface) | MUST |
| W5 | Service notice banner (admin-managed) at the top of the home page and the portal | SHOULD |
| W6 | Responsive from 360px phones to wide desktops; per-page `<title>` and meta description | MUST |

### 5.2 Accounts

| ID | Requirement | Pri |
|----|-------------|-----|
| U1 | Sign up with full name, email, password (at least 10 characters); creates a `REQUESTER` and signs in | MUST |
| U2 | Sign in; generic error "Email or password is incorrect"; redirect back to the page they wanted | MUST |
| U3 | Account page: change name, change password, sign out | MUST |
| U4 | Lock sign-in for 15 minutes after 5 failed attempts for the same email | SHOULD |
| U5 | Forgot password by email (needs SMTP; use Mailpit in Docker for development) | COULD |
| U6 | Email verification | COULD |

### 5.3 Requests (portal)

| ID | Requirement | Pri |
|----|-------------|-----|
| R1 | **Raise a request**: title (max 200), description (max 5000), impact, optional attachments. Only signed-in requesters. The ticket links to `requester_id`, and name and email are copied from the account | MUST |
| R2 | Impact options: *Just a question*, *Minor problem*, *Blocking my work*, *Affecting many people*. Stored as `impact`. It is **a hint only**: the AI and rules still decide priority, and the LLM prompt treats it as untrusted input | SHOULD |
| R3 | **My requests** list with tabs (Open, Waiting for you, Resolved, All), search by title or number, sort by last update, pagination, counts on tabs | MUST |
| R4 | **Request detail** with the status tracker, description, activity timeline, comment box and a details side card | MUST |
| R5 | Cancel a request until it is resolved | MUST |
| R6 | Confirm resolved ("Yes, close it") and Reopen (within `REOPEN_DAYS`, default 14) | MUST |
| R7 | Draft autosave on the raise form (browser storage, cleared on send) | SHOULD |
| R8 | Double-submit protection and clear validation messages | MUST |
| R9 | Requester sees only their own requests (404 otherwise) | MUST |

### 5.4 Comments and activity

| ID | Requirement | Pri |
|----|-------------|-----|
| C1 | Requester and agents can add **public comments** (plain text with light markdown: bold, lists, links, code; no raw HTML) | MUST |
| C2 | Agents can add **internal notes** that never reach the requester | MUST |
| C3 | When an agent replies publicly they can tick **Wait for customer**, which sets `WAITING_ON_CUSTOMER`; the requester's next reply moves it back to `IN_PROGRESS` | MUST |
| C4 | A requester comment on a `RESOLVED` request reopens it (same as the Reopen button) | MUST |
| C5 | Activity timeline shows comments plus customer-visible events (created, status changes with friendly labels, resolved, reopened, cancelled, closed). Internal events (triage, routing, category changes) are agent-only | MUST |
| C6 | Comments cannot be edited or deleted by requesters in the MVP (keeps the record honest) | MUST |
| C7 | `Ctrl/Cmd+Enter` sends | SHOULD |

### 5.5 Attachments

| ID | Requirement | Pri |
|----|-------------|-----|
| A1 | Attach files to a new request or a comment: drag and drop, file picker, **paste a screenshot** | SHOULD |
| A2 | Allowed: png, jpg, gif, webp, pdf, txt, log, csv, json. Max 5 MB per file, max 5 files per message. Validated by extension **and** real content type | SHOULD |
| A3 | Files are stored on a Docker volume under random names; downloads go through an authenticated endpoint that checks access | SHOULD |
| A4 | Image attachments show as thumbnails; others as a file chip with name and size | SHOULD |

### 5.6 Notifications

| ID | Requirement | Pri |
|----|-------------|-----|
| N1 | Bell with unread count; list of the latest 20; mark one or all as read; each item links to its request | SHOULD |
| N2 | Requester is notified when: an agent replies, the request is **waiting for them**, or it is resolved | SHOULD |
| N3 | Agents are notified when a requester replies or reopens (the assignee; if nobody is assigned, the team lead(s) of the team); queue gets a filter **Customer replied** | SHOULD |
| N4 | Client polls every 20 seconds (server-sent events COULD) | SHOULD |
| N5 | Email notifications | COULD |

### 5.7 Satisfaction rating

| ID | Requirement | Pri |
|----|-------------|-----|
| S1 | After `RESOLVED` or `CLOSED`, the requester can give 1 to 5 stars and an optional comment, once | SHOULD |
| S2 | Admin analytics shows average rating, count, and recent low ratings with the request link | SHOULD |

### 5.8 Help center

| ID | Requirement | Pri |
|----|-------------|-----|
| H1 | About 12 seeded help articles for the fictional product AcmeCloud, in 5 topics: Getting started, Login and access, Billing, Integrations and API, Troubleshooting | MUST |
| H2 | Help center page: large search, topic filter, popular articles; article page with markdown body, breadcrumb, "Was this helpful?" (yes or no counters) and a "Still need help? Raise a request" card | MUST |
| H3 | **Semantic search** over articles (embeddings in pgvector, same models as v2), with keyword full-text as fallback | SHOULD |
| H4 | **Suggested articles** while the requester types the title on the raise form (debounced, top 3, similarity threshold), with "This answered my question" shortcut that skips submitting | SHOULD |
| H5 | Admin can create, edit and publish articles; saving queues an embedding job (`article.embed` queue, same worker) | SHOULD |
| H6 | "Publish as article" from a resolved ticket (agent rewrites the text first; never exposes the original ticket) | COULD |

Articles are **separate from tickets on purpose**: showing other customers' resolved tickets would leak private information.

### 5.9 Agent workspace changes

| ID | Requirement | Pri |
|----|-------------|-----|
| G1 | Ticket detail gets a **Conversation** tab: public comments and internal notes in one thread (internal notes visibly marked, tinted), composer with a switch **Reply to customer / Internal note**, checkbox **Wait for customer**, attachments | MUST |
| G2 | Resolve dialog has **Message to customer** (required, posted as a public comment) and **Internal resolution notes** (kept for similar-ticket suggestions as in v2) | MUST |
| G3 | Requester shown as a person (name, email, link to their other requests, count of open requests) instead of free text | SHOULD |
| G4 | Queue filter and badge **Customer replied** (`customer_reply_pending=true`); cleared when an agent replies | SHOULD |
| G5 | Agent bell notifications (N3) | SHOULD |
| G6 | Resolving a primary ticket also resolves its linked duplicates with the same public message | SHOULD |
| G7 | Agents can still create a ticket on behalf of someone (requester empty) | COULD |

### 5.10 Admin

| ID | Requirement | Pri |
|----|-------------|-----|
| M1 | Announcements: create, activate, end (severity Info, Warning, Incident) | SHOULD |
| M2 | Help article management (H5) | SHOULD |
| M3 | Ratings overview (S2) | SHOULD |

---

## 6. Status model

### 6.1 Internal statuses (v2 plus three new)

`NEW`, `TRIAGING`, `NEEDS_REVIEW`, `ROUTED`, `IN_PROGRESS`, **`WAITING_ON_CUSTOMER`**, `RESOLVED`, **`CLOSED`**, **`CANCELLED`**, `DUPLICATE`, `TRIAGE_FAILED`

### 6.2 What the customer sees

| Internal status | Customer code | Customer label | Tracker step |
|-----------------|---------------|----------------|--------------|
| `NEW`, `TRIAGING`, `NEEDS_REVIEW`, `TRIAGE_FAILED` | `RECEIVED` | Received | 1 |
| `ROUTED` | `WITH_TEAM` | With our team | 2 |
| `IN_PROGRESS` | `IN_PROGRESS` | In progress | 3 |
| `WAITING_ON_CUSTOMER` | `WAITING_ON_YOU` | Waiting for you | 3 (amber tag) |
| `RESOLVED` | `RESOLVED` | Resolved | 4 |
| `CLOSED` | `CLOSED` | Closed | 4 (all complete, grey) |
| `CANCELLED` | `CANCELLED` | Cancelled | tracker replaced by a grey bar |
| `DUPLICATE` | `LINKED` | Same issue as another request | 3 with a note: "We are already working on this issue. Updates appear here." |

The server computes the code, label and step. The UI never maps internal statuses itself, and internal status names never leave the server in portal responses.

### 6.3 New transitions

| From | Event | To |
|------|-------|----|
| `IN_PROGRESS` | Agent public reply with **Wait for customer** | `WAITING_ON_CUSTOMER` |
| `WAITING_ON_CUSTOMER` | Requester replies | `IN_PROGRESS` (sets `customer_reply_pending`) |
| `RESOLVED` | Requester clicks **Yes, close it** | `CLOSED` |
| `RESOLVED` | Requester reopens or comments, within `REOPEN_DAYS` | `IN_PROGRESS` if it has an assignee, else `ROUTED`; `reopen_count + 1` |
| `RESOLVED` | No response for `AUTO_CLOSE_DAYS` (default 7) | `CLOSED` (scheduled job, API profile) |
| any status before `RESOLVED` | Requester cancels | `CANCELLED` |
| `RESOLVED` / `CLOSED` | Reopen after `REOPEN_DAYS` | Not allowed: the page says "This request is closed. Raise a new request." with a prefilled link |

Requester comments in `NEW`, `TRIAGING`, `NEEDS_REVIEW`, `ROUTED` do not change the status; they are stored and the agents are notified. Requester comments do **not** re-run AI triage (agents can click **Run triage again**).

---

## 7. Database changes

New Flyway migration(s). Check the real constraint names in the existing schema before dropping them.

```sql
-- Vxx__customer_portal.sql

-- 1) Requesters are real users
ALTER TABLE users DROP CONSTRAINT users_role_check;   -- verify the actual name
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('ADMIN','TEAM_LEAD','AGENT','REQUESTER'));   -- team_id stays NULL for ADMIN and REQUESTER
ALTER TABLE users ADD COLUMN failed_logins INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until TIMESTAMPTZ;

-- 2) Tickets know their requester and the customer-facing facts
ALTER TABLE tickets ADD COLUMN requester_id BIGINT REFERENCES users(id);   -- NULL for seed tickets
ALTER TABLE tickets ADD COLUMN impact VARCHAR(10)
  CHECK (impact IN ('QUESTION','MINOR','BLOCKING','WIDESPREAD'));
ALTER TABLE tickets ADD COLUMN closed_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN reopen_count INT NOT NULL DEFAULT 0;
ALTER TABLE tickets ADD COLUMN last_public_activity_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE tickets ADD COLUMN customer_reply_pending BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX idx_tickets_requester ON tickets(requester_id, last_public_activity_at DESC);

ALTER TABLE tickets DROP CONSTRAINT tickets_status_check;     -- verify the actual name
ALTER TABLE tickets ADD CONSTRAINT tickets_status_check CHECK (status IN (
  'NEW','TRIAGING','NEEDS_REVIEW','ROUTED','IN_PROGRESS','WAITING_ON_CUSTOMER',
  'RESOLVED','CLOSED','CANCELLED','DUPLICATE','TRIAGE_FAILED'));

-- 3) Conversation
CREATE TABLE ticket_comments (
  id          BIGSERIAL PRIMARY KEY,
  ticket_id   BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id   BIGINT NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  visibility  VARCHAR(8) NOT NULL DEFAULT 'PUBLIC' CHECK (visibility IN ('PUBLIC','INTERNAL')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_comments_ticket ON ticket_comments(ticket_id, created_at);

-- Activity log for both sides. customer_visible decides what a requester may see.
CREATE TABLE ticket_events (
  id               BIGSERIAL PRIMARY KEY,
  ticket_id        BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  type             VARCHAR(30) NOT NULL,   -- CREATED, STATUS_CHANGED, COMMENT_ADDED, ASSIGNED, TEAM_CHANGED,
                                           -- TRIAGED, CATEGORY_CHANGED, RESOLVED, REOPENED, CANCELLED, CLOSED, RATED
  actor_id         BIGINT REFERENCES users(id),     -- NULL = system or AI
  customer_visible BOOLEAN NOT NULL DEFAULT FALSE,
  data             JSONB NOT NULL DEFAULT '{}',     -- e.g. {"from":"IN_PROGRESS","to":"WAITING_ON_CUSTOMER"}
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_events_ticket ON ticket_events(ticket_id, created_at);

-- 4) Attachments (files live on disk, metadata here)
CREATE TABLE attachments (
  id           BIGSERIAL PRIMARY KEY,
  ticket_id    BIGINT REFERENCES tickets(id) ON DELETE CASCADE,    -- set when the message is sent
  comment_id   BIGINT REFERENCES ticket_comments(id) ON DELETE CASCADE,
  uploader_id  BIGINT NOT NULL REFERENCES users(id),
  file_name    VARCHAR(200) NOT NULL,     -- sanitized original name, display only
  storage_name VARCHAR(80)  NOT NULL,     -- random uuid on disk, never user-controlled
  content_type VARCHAR(100) NOT NULL,
  size_bytes   BIGINT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);   -- uploads not linked to a ticket within 1 hour are deleted by a scheduled job

-- 5) Notifications and ratings
CREATE TABLE notifications (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_id  BIGINT REFERENCES tickets(id) ON DELETE CASCADE,
  type       VARCHAR(30) NOT NULL,   -- AGENT_REPLIED, WAITING_ON_YOU, RESOLVED, CUSTOMER_REPLIED, REOPENED, CANCELLED
  message    VARCHAR(200) NOT NULL,  -- never contains internal information
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications(user_id, read_at, created_at DESC);

CREATE TABLE csat_ratings (
  ticket_id  BIGINT PRIMARY KEY REFERENCES tickets(id) ON DELETE CASCADE,
  rating     SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6) Help center
CREATE TABLE help_articles (
  id          BIGSERIAL PRIMARY KEY,
  slug        VARCHAR(120) NOT NULL UNIQUE,
  title       VARCHAR(200) NOT NULL,
  summary     VARCHAR(300) NOT NULL,
  body_md     TEXT NOT NULL,
  topic       VARCHAR(20) NOT NULL
    CHECK (topic IN ('GETTING_STARTED','LOGIN_ACCESS','BILLING','INTEGRATIONS','TROUBLESHOOTING')),
  published   BOOLEAN NOT NULL DEFAULT TRUE,
  helpful_yes INT NOT NULL DEFAULT 0,
  helpful_no  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_articles_fts ON help_articles
  USING gin (to_tsvector('english', title || ' ' || summary || ' ' || body_md));

CREATE TABLE help_article_embeddings (
  article_id BIGINT PRIMARY KEY REFERENCES help_articles(id) ON DELETE CASCADE,
  embedding  vector(768) NOT NULL,          -- same model and dimension as ticket_embeddings
  model      VARCHAR(80) NOT NULL
);
CREATE INDEX idx_article_embeddings_hnsw
  ON help_article_embeddings USING hnsw (embedding vector_cosine_ops);

-- 7) Service notices
CREATE TABLE announcements (
  id         BIGSERIAL PRIMARY KEY,
  message    VARCHAR(300) NOT NULL,
  severity   VARCHAR(10) NOT NULL CHECK (severity IN ('INFO','WARNING','INCIDENT')),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ
);
```

**Existing data:** seed tickets keep `requester_id = NULL`. Do **not** auto-link old tickets to new accounts by matching email (without email verification that would let someone read another person's ticket).

**Seed data for a lively first run:** 3 demo requesters (e.g. `ravi@customer.test`, `anu@customer.test`, `sam@customer.test`, dev password in README) with 10 to 12 requests in different states (Received, With our team, In progress, Waiting for you, Resolved, Closed) and short comment threads, plus about 12 help articles (`help_articles.csv`, embedded through the queue at startup).

---

## 8. REST API

All under `/api`. Portal endpoints require role `REQUESTER`; agent endpoints from v2 must **reject** `REQUESTER` with 403.

### 8.1 Auth and account

| Method | Path | Notes |
|--------|------|-------|
| POST | `/auth/register` | `{fullName, email, password}`; creates `REQUESTER`; returns token; rate-limited |
| POST | `/auth/login` | Existing; add lockout counters (U4); token expiry `JWT_EXPIRY_HOURS` (default 12) |
| GET / PATCH | `/me` | Profile; `PATCH {fullName}` |
| POST | `/me/password` | `{currentPassword, newPassword}` |

### 8.2 Portal (requester)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/portal/requests` | Create. `{title, description, impact?, attachmentIds?}`. Saves with `requester_id`, writes a `CREATED` event, publishes the existing after-commit triage message |
| GET | `/portal/requests?tab=open\|waiting\|resolved\|all&q=&page=&size=&sort=` | Own requests, newest activity first |
| GET | `/portal/requests/summary` | Counts for the tabs |
| GET | `/portal/requests/{id}` | Detail view (shape below). 404 if not the owner |
| POST | `/portal/requests/{id}/comments` | `{body, attachmentIds?}` |
| POST | `/portal/requests/{id}/cancel` | Until resolved |
| POST | `/portal/requests/{id}/confirm-resolved` | `RESOLVED` to `CLOSED` |
| POST | `/portal/requests/{id}/reopen` | Within `REOPEN_DAYS` |
| POST | `/portal/requests/{id}/rating` | `{rating, comment?}`, once |
| POST | `/portal/attachments` | Multipart upload; returns `{id, fileName, size, contentType}` |
| GET | `/portal/attachments/{id}` | Download; access check; `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` |
| GET | `/portal/notifications` | Latest 20 plus unread count |
| POST | `/portal/notifications/{id}/read`, `/portal/notifications/read-all` | |

**`PortalRequestView` (the only shape a requester ever receives):**

```json
{
  "id": 1042,
  "title": "Can't sign in after changing my password",
  "description": "...",
  "impact": "BLOCKING",
  "status": { "code": "WAITING_ON_YOU", "label": "Waiting for you" },
  "tracker": [
    { "key": "RECEIVED",    "label": "Received",      "state": "done",    "reachedAt": "2026-12-07T10:02:00Z" },
    { "key": "WITH_TEAM",   "label": "With our team", "state": "done",    "reachedAt": "2026-12-07T10:02:20Z" },
    { "key": "IN_PROGRESS", "label": "In progress",   "state": "current", "reachedAt": "2026-12-07T10:40:00Z", "tag": "Waiting for you" },
    { "key": "RESOLVED",    "label": "Resolved",      "state": "upcoming" }
  ],
  "createdAt": "...", "updatedAt": "...",
  "handledBy": "Priya",
  "allowedActions": ["COMMENT", "CANCEL"],
  "timeline": [
    { "type": "COMMENT", "at": "...", "author": { "name": "Priya", "role": "SUPPORT" },
      "body": "Which browser are you using?", "attachments": [] },
    { "type": "STATUS", "at": "...", "label": "Waiting for you" }
  ],
  "rating": null
}
```

`allowedActions` is calculated by the server from status, ownership and dates (for example `CONFIRM_RESOLVED`, `REOPEN`, `RATE`). The UI shows only the buttons that appear in the list.

### 8.3 Public (no login)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/public/announcements/active` | Current service notices |
| GET | `/public/help/articles?topic=&q=` | List and keyword search |
| GET | `/public/help/articles/{slug}` | One article |
| GET | `/public/help/search?q=` | Semantic search (falls back to keyword if the embedding service is down) |
| GET | `/public/help/suggest?q=` | Top 3 for the raise form (needs login or is rate-limited) |
| POST | `/public/help/articles/{slug}/feedback` | `{helpful: true\|false}` |

`POST /public/tickets` (anonymous ticket creation) is **removed**. If you want a switch, keep it behind `GUEST_TICKETS_ENABLED=false`.

### 8.4 Agent side additions

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/tickets/{id}/conversation` | Public comments, internal notes and all events |
| POST | `/tickets/{id}/comments` | `{body, visibility: PUBLIC\|INTERNAL, waitForCustomer?: boolean, attachmentIds?}` |
| POST | `/tickets/{id}/resolve` | Changed: `{customerMessage (required), resolutionNotes?}` |
| GET | `/tickets?customerReplied=true` | New filter |
| GET | `/admin/announcements`, POST/PUT/DELETE | Manage notices |
| GET | `/admin/help/articles`, POST/PUT/DELETE | Manage articles (queues `article.embed`) |
| GET | `/admin/csat/summary` | Average rating, count, latest low ratings |

---

## 9. Backend behaviour notes

- **Events:** every status change, comment, resolve, reopen, cancel and close writes a `ticket_events` row in the same transaction. `customer_visible` is true only for created, customer-facing status changes, public comments, resolved, reopened, cancelled and closed.
- **Last update:** update `tickets.last_public_activity_at` on any customer-visible event. The portal list sorts by it.
- **Notifications** are created in the same transaction as the event that causes them.
- **`customer_reply_pending`:** set to true on a requester comment, false when an agent replies publicly.
- **LLM prompt:** when `impact` exists, add it to the user message as "The customer says the impact is: BLOCKING (unverified hint)". The system prompt still says ticket text and hints are data, not instructions.
- **Scheduled jobs (api profile):** auto-close resolved requests (`AUTO_CLOSE_DAYS`), delete orphan uploads, unlock expired lockouts.
- **Embedding jobs:** help articles reuse the RabbitMQ worker with a new `article.embed` queue and the same retry and dead-letter rules as v2.

---

## 10. Security and privacy requirements

| Risk | Requirement |
|------|-------------|
| Seeing other people's tickets (IDOR) | Every portal query filters by `requester_id = currentUser`; foreign ids return 404; tests for list, detail, comments, attachments, rating, cancel |
| Leaking internal data | Portal controllers return only `PortalRequestView` and related DTOs. Never serialize `Ticket` entities or agent DTOs to a requester. Internal comments and events are excluded in the query, not filtered in the UI |
| Role confusion | Method-level security: agent endpoints reject `REQUESTER`; portal endpoints reject staff roles |
| Uploads | Allowlist of types, content sniffing (e.g. Apache Tika), size limits, random storage names, files outside the web root, no execution, download as attachment with `nosniff` |
| XSS | Render comments with `react-markdown` **without** raw HTML; sanitize links (`rel="noopener noreferrer"`); never use `dangerouslySetInnerHTML` for user content |
| Brute force and abuse | Login lockout, per-IP rate limits on register, login, upload and public help search, request body limits |
| Passwords and tokens | BCrypt, minimum length 10, generic login error, JWT secret from environment, token expiry |
| Account enumeration | Login errors stay generic. Register may say "That email is already registered" (acceptable trade-off) |
| Notifications | Messages must not contain internal information (no category, priority or team names) |

---

## 11. UI design system for the public website and portal

This applies to `/`, `/help/**`, `/contact`, `/login`, `/signup` and `/portal/**`. The agent workspace keeps the v2 design system.

### 11.1 Design plan

**Subject and audience:** a support site for AcmeCloud customers. They arrive worried or annoyed ("my login is broken", "I was charged twice"). **Primary job:** get help fast, and know exactly where the request stands, so people stop wondering and stop sending follow-ups.

**Direction:** *friendly and reassuring, light and airy*. The look should feel like a well-run help desk that is on your side: warm, clear, never corporate or cold.

**The memorable element (spend the boldness here): the request tracker.** Like a parcel tracker, every request shows a four-step line: Received, With our team, In progress, Resolved. It is on the hero, on the "how it works" section, and on every request page, so customers learn the one idea of the product from the first second. Everything else stays quiet.

**Review of the first plan (changes made to avoid generic results):**

| First idea | Problem | Changed to |
|------------|---------|------------|
| Cream background, serif headline, clay accent | The most common generated look | Cool white background, a characterful grotesque for headings, teal brand colour with a warm yellow highlight |
| Three identical rounded cards for services, same shadow | Template look | An uneven **bento layout** with different tile sizes and flat tints, no shadows |
| Hero with big numbers and gradient glow | Default hero, and would need invented numbers | Hero shows the **live-looking tracker on ticket-shaped request cards**, built in CSS, no stats |
| Fade-and-slide-up on every section | Scattered motion | **One** orchestrated moment: the hero tracker plays once on load |
| Numbered markers and small caps labels everywhere | Template chrome | Numbers only where the content is a real sequence (How it works); no all-caps labels |
| One radius for everything | No hierarchy | Three radii by role (pills, inputs, large surfaces) |

### 11.2 Tokens (light only)

Set `color-scheme: light` and ignore `prefers-color-scheme: dark` in this area. No theme toggle here. Scope the tokens with `data-area="portal"` so the agent app keeps its own.

| Token | Hex | Use |
|-------|-----|-----|
| `canvas` | `#F7FAFB` | Page background (cool white) |
| `surface` | `#FFFFFF` | Navbar, forms, request cards |
| `ink` | `#12222D` | Text and headings (deep blue-slate, not pure black) |
| `ink-soft` | `#4A5B68` | Secondary text |
| `line` | `#E1E8EC` | Borders and dividers |
| `brand` | `#0B7A75` | Primary buttons, links, focus ring, completed tracker steps (hover `#096560`) |
| `brand-deep` | `#07514E` | Headings on tinted bands, pressed state |
| `brand-soft` | `#E1F3F1` | Tint bands and tiles |
| `sun` | `#FFB020` | Small highlights only: stars, the current-step marker, the "Waiting for you" accent |
| `sun-soft` | `#FFF1CF` | Waiting-for-you background |
| `sky-soft` | `#E3EEFF` | Second tint for bento tiles and the "With our team" status |
| `danger` | `#B3261E` | Errors |

**Status pills** (text on tint; always with the label text and an icon; verify contrast of at least 4.5:1):

| Status | Text | Background |
|--------|------|------------|
| Received | `#566877` | `#EAF0F4` |
| With our team | `#1F5FCC` | `#E3EEFF` |
| In progress | `#0B6E69` | `#E1F3F1` |
| Waiting for you | `#8A5300` | `#FFF1CF` |
| Resolved | `#1F7A4A` | `#E2F5EA` |
| Closed, Cancelled | `#5E6B76` | `#EEF1F3` |

### 11.3 Typography

| Role | Font | Notes |
|------|------|-------|
| Headings and hero | **Bricolage Grotesque** (variable, self-hosted via `@fontsource-variable`) | Friendly, characterful grotesque. Weight 700 to 800, tight tracking (-0.02em), line-height 1.1 |
| Body and UI | **Atkinson Hyperlegible Next** (same as the agent app, so the brand feels connected) | Weight 400 and 500, line-height 1.6 |
| Fallback | Self-hosted **Public Sans** for body, a system sans stack for headings | If a package is unavailable |

Scale (use `clamp()` for headings): hero 48 to 60, page title 36, section title 28, card title 20, body 17 on marketing pages and 16 in the portal, small 14. Line length at most 70 characters. Use tabular numerals for reference numbers and times. Sentence case everywhere; **no all-caps labels, no tiny labels above headings, no single accented word in a headline**.

### 11.4 Shape, space and depth

- 8px spacing grid, content width 1200px, 12 columns, generous section spacing (96px desktop, 64px phone).
- **Left-aligned** text throughout; centre only empty states and the success screen.
- Three radii with meaning: **pills (999px)** for status and chips, **10px** for inputs and buttons, **16px** for big surfaces (bento tiles, hero cards, forms).
- Depth: flat colour and 1px `line` borders by default. One soft shadow only for floating things (dropdowns, notification panel, the navbar once the page scrolls).
- No gradients as decoration. Colour comes from flat tint bands (`brand-soft`, `sky-soft`, `sun-soft`) and one shape idea: **ticket-shaped cards** (small notches on the sides) used only on the hero and on the request-received screen.

### 11.5 The request tracker (signature component)

- Four nodes on a line: **Received, With our team, In progress, Resolved**, with the reached time under each completed step.
- **Done:** filled `brand` circle with a check. **Current:** larger circle with a `sun` ring and the status label in bold. **Upcoming:** outlined grey circle.
- "Waiting for you": the current node stays on "In progress" and shows an amber pill "Waiting for you" next to its label.
- "Closed": all four nodes done, line turns grey. "Cancelled": the tracker is replaced by a slim grey bar with the cancel date.
- Mobile: vertical layout with the same states.
- Accessibility: an ordered list (`<ol>`), `aria-current="step"` on the current step, and a text summary ("Step 3 of 4: In progress") so colour is never the only cue.
- Motion: when the status changes while the page is open, the line fills to the new step (about 500 ms) so the person sees what changed. With reduced motion, it just updates.

### 11.6 Components

Navbar, Footer, Hero (with tracker cards), HelpSearch, ServiceTile, StepList, ArticleRow, Accordion, AnnouncementBanner, StatusPill, RequestTracker, RequestRow, ImpactPicker (four radio cards), Timeline, CommentBubble, Composer, AttachmentChip, NotificationBell, RatingStars, EmptyState, Skeleton, Toast. Build primitives with Radix or shadcn/ui for accessible behaviour, then restyle with these tokens; the default shadcn look must not show through.

### 11.7 Motion

- **One orchestrated moment:** on the home page the hero's request card moves through the tracker steps once (about 2.4 seconds) and rests on "In progress". Nothing else on the page animates on its own. No scroll-triggered fade-ups, no parallax, no hover lifts on every card.
- Motion that answers an action is welcome: accordion open, composer send (the new comment slides in), toast, tracker fill, dropdowns.
- Honour `prefers-reduced-motion` (static end state).

### 11.8 Accessibility and quality floor

- Visible keyboard focus (2px `brand` ring with offset), skip-to-content link, landmarks (`header`, `nav`, `main`, `footer`), labels on every field, an error summary on long forms.
- Contrast of at least 4.5:1; status is always text plus icon, never colour alone.
- Tap targets of at least 44px; works from 360px.
- Real `<button>` and `<a>` elements, `aria-live="polite"` for toasts and new comments.
- Lighthouse accessibility 95 or more and performance 85 or more on `/`, `/help`, `/portal`.

---

## 12. Page specifications and copy

Product name used in copy: **AcmeCloud Support** (rename freely). Replace the placeholder contact details before showing the site to anyone.

### 12.1 Home page (`/`)

Sections in order:

**1. Navbar (sticky).** Logo and name on the left; links Home, Services, Help center, Contact; right side **Sign in** (text button) and **Get started** (primary). Signed-in: My requests, **Raise a request**, bell, avatar. Becomes a menu button on phones.

**2. Hero.**

```
+------------------------------------------------------------------------------+
| AcmeCloud Support        Home  Services  Help center  Contact   Sign in [Get started]
+------------------------------------------------------------------------------+
|                                                                              |
|  Get help, and see exactly              +----------------------------+       |
|  where your request stands              | Can't sign in after changing|       |
|                                         | my password                 |       |
|  Tell us what is wrong. We send it      | (o)----(o)----(O)-----( )   |       |
|  to the right team, and you follow      | Received With  In     Resolved     |
|  every update in one place.             +--------------+-------------+       |
|                                           +------------+---------------+     |
|  [ Search help articles, for example:     | Charged twice this month  |     |
|    reset my password          ] [Search]  | (o)----(O)----( )----( )  |     |
|                                           +---------------------------+     |
|  [Raise a request]  Track my requests                                        |
|  Popular: Sign-in problems  Invoices and billing  API keys  Slow or down     |
+------------------------------------------------------------------------------+
```

- Headline: "Get help, and see exactly where your request stands"
- Subtext: "Tell us what is wrong. We send it to the right team, and you follow every update in one place."
- Search placeholder: "Search help articles, for example: reset my password"
- Buttons: **Raise a request** (primary) and **Track my requests** (secondary; signed-out visitors go to sign in first)
- Popular topic chips: "Sign-in problems", "Invoices and billing", "API keys", "Slow or down" (link to help center results)
- Right side: two overlapping ticket-shaped request cards, decorative (`aria-hidden`), containing the tracker. Sample titles: "Can't sign in after changing my password", "Charged twice this month". The one-time animation plays on the first card.

**3. Service notice strip** (only when an announcement is active; otherwise a quiet line "All systems are working normally" is **not** shown, to avoid claiming something we do not monitor).

**4. Services** (`id="services"`), heading **"What we can help with"**, bento layout:

```
+-----------------------------+------------------+
| Report a problem  (large)   | Billing and      |
| tint: brand-soft            | payments (sky)   |
+--------------+--------------+------------------+
| Account and  | Integrations | Ideas and        |
| access (sun) | and API (sky)| feedback (brand) |
+--------------+--------------+------------------+
```

| Tile | Text |
|------|------|
| Report a problem | "Something is broken, slow or unavailable. Tell us what you see and we start right away." |
| Billing and payments | "Questions about invoices, refunds, plans, or a charge you do not recognise." |
| Account and access | "Passwords, sign-in, permissions and team members." |
| Integrations and API | "Connect AcmeCloud to your tools, and get help with API keys and webhooks." |
| Ideas and feedback | "Missing something? Tell us what would make AcmeCloud better." |

Each tile: icon, title, text, and two plain links: "See help articles" (opens help center filtered by topic) and "Raise a request". No decorative arrows.

**5. How it works** (a true sequence, so numbers are fine), heading **"From problem to solution"**. Left: three steps; right: the tracker component shown at "In progress".

| Step | Title | Text |
|------|-------|------|
| 1 | Raise a request | "Sign in and describe the problem. Add a screenshot if it helps." |
| 2 | We route it | "Our system reads your request, picks the right team and flags anything urgent. A person checks whatever it is unsure about." |
| 3 | Follow along | "See every status change, reply to our team and attach files on the request page." |

**6. What you can expect** (three plain commitments, no statistics), heading **"What you can expect"**:
- "A reference number for every request."
- "Every update in one place: on the request page and in the bell menu."
- "A person reviews anything the system is not sure about."

**7. Popular help articles:** heading "Popular help articles"; list of 6 `ArticleRow` items (title, one-line summary), plus a text link "Browse the help center".

**8. FAQ** (accordion, heading **"Questions we hear often"**):

| Question | Answer |
|----------|--------|
| Do I need an account to raise a request? | "Yes. An account lets you follow your request, reply to our team and see your earlier requests." |
| How quickly will someone reply? | "Our team works Monday to Friday, 9:00 to 18:00 IST. Requests marked 'Blocking my work' or 'Affecting many people' are looked at first." |
| What does "Waiting for you" mean? | "Our team asked you a question. Reply on the request page and we will continue." |
| Can I add screenshots or files? | "Yes. Images, PDFs, text and log files, up to 5 MB each." |
| How do I reopen a request? | "Open the request and choose Reopen within 14 days of the resolution." |
| Who can see my request? | "Only you and our support team." |

**9. Closing band** (flat `brand-soft` band): heading "Still stuck?", text "Raise a request and we will take it from here.", button **Raise a request**.

**10. Footer:** columns Support (Raise a request, My requests, Help center), Company (Services, Contact), Legal (Privacy, Terms, placeholders). Contact line and copyright "© 2026 AcmeCloud". No newsletter box.

### 12.2 Contact page (`/contact`)

Left: heading "Contact us", text "The fastest way to get help is to raise a request, because you can follow it and reply in one place." with a primary button. Right: a details block.

| Item | Placeholder text |
|------|------------------|
| Email | support@acmecloud.example |
| Phone | +91 00000 00000 |
| Hours | Monday to Friday, 9:00 to 18:00 IST |
| Address | AcmeCloud, 1 Example Street, Mumbai (placeholder) |

Below: a short note "Something urgent? Choose 'Blocking my work' or 'Affecting many people' when you raise the request so we see it first." and three popular help articles.

### 12.3 Sign in and sign up

Split layout: form on the left (max width 420px), on the right a `brand-soft` panel with the tracker and three short benefits ("Follow every request", "Reply to our team", "Keep your history in one place").

- **Sign up:** full name, email, password (show/hide, live rule hint "At least 10 characters"), button **Create account**. Link: "Already have an account? Sign in".
- **Sign in:** email, password, button **Sign in**. Link: "New here? Create an account".
- Errors appear under the field in plain words; the form keeps what the person typed.

### 12.4 Help center (`/help`, `/help/:slug`)

- Header with a large search field; below it topic filters (Getting started, Login and access, Billing, Integrations and API, Troubleshooting) as pills.
- Results: article rows with title, summary, topic pill; empty state: "No close matches. Try describing the problem in different words, or raise a request."
- Article page: breadcrumb, title, last updated, markdown body (max 70 characters per line), "Was this helpful?" with **Yes** and **No** buttons (then "Thanks for the feedback"), and a card "Still need help? Raise a request".

### 12.5 My requests (`/portal`)

```
+------------------------------------------------------------------+
| Your requests                                  [ Raise a request ]|
| [ Search your requests ...............]      Sort: Last updated v |
| Open 3 | Waiting for you 1 | Resolved 4 | All 9                  |
+------------------------------------------------------------------+
|#| #1042  Can't sign in after changing my password  [Waiting for you]
|#| Priya asked: "Which browser are you using?"          Reply  2 h ago
+------------------------------------------------------------------+
|  #1038  Charged twice this month                      [In progress]
|  Updated yesterday                                                |
+------------------------------------------------------------------+
  # = amber edge on rows that need the customer
```

- Row: reference number, title, status pill, one-line latest public activity ("Priya replied", "You sent a message"), time. Rows that are **Waiting for you** get an amber edge and a **Reply** button, and sort to the top of the Open tab.
- Tabs show counts. The search filters title and number.
- Empty state (no requests): "No requests yet. When you raise one, you can follow it here." and a **Raise a request** button.

### 12.6 Raise a request (`/portal/new`)

```
+------------------------------------------+-------------------------------+
| Raise a request                          | These articles might help     |
|                                          |  Reset your password          |
| Summary                                  |  Fix "session expired"        |
| [ What is the problem? ................ ]|  Sign in with SSO             |
|                                          | (updates while you type)      |
| Details                                  |                               |
| [ What happened? What did you expect?  ] |                               |
| [                                      ] |                               |
|                                          |                               |
| How is this affecting you?               |                               |
| ( ) Just a question   ( ) Minor problem  |                               |
| ( ) Blocking my work  ( ) Many people    |                               |
|                                          |                               |
| Attachments [ drop files or paste a screenshot ]                         |
|                                 [Send request]                           |
+------------------------------------------+-------------------------------+
```

- Impact uses four radio cards with one-line descriptions; default "Minor problem".
- The suggested articles panel updates after a short pause while typing the summary. If an article is a strong match, show an inline card above the form: "This article may answer your question" with **Read the article** and **No, continue**. Never block the submission.
- Draft autosave; character counters near limits; **Send request** disables while sending.
- **Success screen** (centred, ticket-shaped card): "We received your request", "Your reference number is #1042", tracker at "Received", three bullets "What happens next" (we route it to the right team, you will see updates here and in the bell menu, reply any time on the request page), buttons **View request** and **Raise another request**. No category, priority or team is shown anywhere.

### 12.7 Request detail (`/portal/requests/:id`)

```
+------------------------------------------------------------------------+
| < Your requests                                                        |
| #1042  Can't sign in after changing my password        [Waiting for you]|
| (o)------(o)------(O)------( )         Step 3 of 4: In progress        |
| Received  With our   In progress  Resolved                             |
|          team        + Waiting for you                                 |
+---------------------------------------------+--------------------------+
| ! We need more information from you         | Details                  |
|   Reply below so we can continue.           |  Status  Waiting for you |
|                                             |  Reference #1042         |
| Activity                                    |  Created  Dec 7, 10:02   |
|  (R) You  10:02                             |  Updated  2 hours ago    |
|      Since this morning I get "session      |  Handled by  Priya       |
|      expired" ...                           |  Impact  Blocking my work|
|  (P) Priya, Support team  10:40             |                          |
|      Which browser are you using?           | [Cancel request]         |
|  - Status changed to In progress  10:40     |                          |
|  [ Write a reply ........................ ] |                          |
|  [Attach]                      [Send reply] |                          |
+---------------------------------------------+--------------------------+
```

- Header: back link, reference, title, status pill, then the tracker.
- When the status is "Waiting for you", show an amber banner and focus the composer from its button.
- **Activity:** the description is the first item. Comments show avatar initials, name, a "Support team" tag for staff, time and body (markdown-lite), attachments as thumbnails or chips. Status changes appear as slim muted lines in the thread. New comments slide in after sending (optimistic).
- **Composer:** textarea, **Attach** (also paste and drop), **Send reply**, `Ctrl/Cmd+Enter`. When the request is cancelled or closed, the composer is replaced by a note and, where allowed, **Reopen**.
- **Resolved:** a card "Did this solve your problem?" with **Yes, close it** and **No, reopen**; after closing, a star rating card ("How was our support?", optional comment, **Send rating**).
- **Side card:** Details as above. Actions come only from `allowedActions` (Cancel request, Reopen, Yes close it).
- Polling every 10 seconds while the page is open, or immediately after the person sends something.

### 12.8 Account (`/portal/account`)

Name field, email (read-only), change password section, **Sign out**.

### 12.9 Notification bell

Dropdown panel of the latest 20 items, unread dot, text such as "Priya replied to #1042", "#1042 is waiting for you", "#1042 was resolved", relative time, **Mark all as read**. Clicking opens the request and marks it read. Empty: "You are all caught up."

---

## 13. Microcopy and states

Plain words, sentence case, active voice. A button says exactly what it does and the toast repeats the verb.

| Place | Text |
|-------|------|
| Buttons | "Raise a request", "Send request", "Send reply", "Cancel request", "Yes, close it", "Reopen request", "Create account", "Sign in", "Send rating" |
| Toasts | "Request sent", "Reply sent", "Request cancelled", "Request reopened", "Thanks for your rating" |
| Empty: no requests | "No requests yet. When you raise one, you can follow it here." |
| Empty: no open requests | "Nothing open right now. Your resolved requests are in the Resolved tab." |
| Empty: search | "No requests match your search." |
| Waiting banner | "We need more information from you. Reply below so we can continue." |
| Resolved card | "Did this solve your problem?" |
| Closed note | "This request is closed. If you still need help, raise a new request." |
| Validation | "Add a short summary so we can find your request." / "At least 10 characters." / "Files can be up to 5 MB." |
| Upload rejected | "That file type is not supported. Use an image, PDF, text or log file." |
| Network error | "We could not reach the server. Check your connection and try again." (with **Try again**) |
| Not found | "We could not find that request. It may belong to another account." |
| Locked sign-in | "Too many attempts. Try again in 15 minutes." |

Errors say what happened and what to do. They never apologise and never say only "Something went wrong".

---

## 14. Agent workspace changes (details for G1 to G6)

- **Conversation tab** on the ticket detail page, next to the existing AI panel: a thread with public comments (neutral) and internal notes (tinted `ai-soft`-like amber background with a lock icon and the label "Internal note, not visible to the customer"). Timeline events appear as slim lines.
- **Composer** with a segmented control **Reply to customer** and **Internal note**. In reply mode a checkbox **Wait for customer** and the sentence "The customer will be notified". Attachments supported.
- **Resolve** opens a dialog: **Message to customer** (required, prefilled with the suggested reply if one exists), **Internal resolution notes** (optional, feeds suggested resolutions as before).
- **Requester card** at the top of the detail page: name, email, open request count, link to their other requests.
- **Queue:** filter and small badge "Customer replied"; the bell shows replies and reopen events.
- All of this keeps the v2 design (calm control room, light and dark).

---

## 15. Docker and configuration changes

```yaml
# docker-compose.yml additions
services:
  api:
    volumes: [uploads:/data/uploads]          # attachments survive restarts
    environment:
      UPLOAD_DIR: /data/uploads
      MAX_FILE_MB: ${MAX_FILE_MB}
      MAX_FILES_PER_MESSAGE: ${MAX_FILES_PER_MESSAGE}
      REOPEN_DAYS: ${REOPEN_DAYS}
      AUTO_CLOSE_DAYS: ${AUTO_CLOSE_DAYS}
      JWT_EXPIRY_HOURS: ${JWT_EXPIRY_HOURS}
      LOGIN_MAX_ATTEMPTS: ${LOGIN_MAX_ATTEMPTS}
      GUEST_TICKETS_ENABLED: "false"

  # COULD: catch emails in development (for forgot-password / email notifications)
  # mailpit:
  #   image: axllent/mailpit
  #   ports: ["8025:8025", "1025:1025"]       # UI at http://localhost:8025

volumes:
  uploads:
```

```nginx
# frontend/nginx.conf: allow file uploads through the proxy
location /api/ {
  client_max_body_size 25m;          # default 1m would reject screenshots
  proxy_pass http://api:8080;
  proxy_read_timeout 60s;
}
```

**New `.env.example` lines:**

```
MAX_FILE_MB=5
MAX_FILES_PER_MESSAGE=5
REOPEN_DAYS=14
AUTO_CLOSE_DAYS=7
JWT_EXPIRY_HOURS=12
LOGIN_MAX_ATTEMPTS=5
```

Also set Spring's `spring.servlet.multipart.max-file-size` and `max-request-size` from the same values. Make sure the `worker` container does not need the `uploads` volume.

**Frontend additions:** `react-markdown` + `remark-gfm` (no raw HTML), `@fontsource-variable/bricolage-grotesque`, existing Tailwind, Radix/shadcn, TanStack Query, react-hook-form, zod. Use `Intl.RelativeTimeFormat` for "2 hours ago". Suggested folders:

```
frontend/src/
├── areas/
│   ├── site/        # Home, Contact, Help, Login, Signup, site layout (navbar, footer)
│   ├── portal/      # MyRequests, RaiseRequest, RequestDetail, Account, portal layout
│   └── app/         # existing agent workspace (moved here)
├── components/portal/   # RequestTracker, StatusPill, Timeline, Composer, ImpactPicker, NotificationBell ...
├── styles/tokens.portal.css   # Section 11.2 (scoped with [data-area="portal"])
└── styles/tokens.app.css      # existing agent tokens
```

---

## 16. Testing

| Type | What |
|------|------|
| **Security (must pass)** | Requester A cannot read, comment on, cancel, rate or download from requester B's request (404). Internal notes and events never appear in any portal response, even when ids are guessed. A requester token gets 403 on every agent endpoint; staff tokens get 403 on portal endpoints. Uploads reject wrong types, oversize files and disguised files |
| Unit | Customer status mapping and tracker states; allowed actions per status and date; transitions (wait for customer, reply, resolve, reopen, auto-close, cancel); notification creation rules; login lockout |
| Integration | Register, sign in, raise request, triage runs (AI layer mocked), agent replies, requester replies, resolve, confirm, rating; attachment upload and download; auto-close job; article embedding through the queue |
| Frontend | RequestTracker for each status (including Waiting, Closed, Cancelled), request list tabs, composer send and error, raise form validation and suggested articles, route guards (visitor, requester, staff) |
| Accessibility and responsive | Lighthouse (or axe) on `/`, `/help`, `/portal`, `/portal/requests/:id`; check 360px, 768px and 1280px widths |

---

## 17. Repository notes for the AI assistant

- Keep portal code in its own packages (`portal`, `comment`, `attachment`, `notification`, `help`, `announcement`) so the agent code stays untouched where possible.
- Reuse the existing event publisher and RabbitMQ setup for triage and article embedding.
- Reuse `EmbeddingService` for help-article search; do **not** reuse the ticket tables for help search.
- Update `README.md` with the new routes, demo accounts and screenshots of the home page, My requests and Request detail.

---

## 18. Build phases and acceptance criteria

### Portal Phase P1: Foundation (accounts, data, access rules)
Migrations from Section 7, `REQUESTER` role, register and login with lockout, `/me` endpoints, route restructure (agent pages under `/app`, redirects, route guards), portal and agent security rules, removal of anonymous ticket creation, portal tokens and layouts (navbar and footer shell, light theme), seed demo requesters.
**Accept when:** a new user can register and sign in; a requester opens `/portal` (empty shell) and cannot open `/app/**`; staff cannot open `/portal/**`; old `/submit` redirects to the login-protected raise page; **IDOR and role tests pass**.

### Portal Phase P2: Public website and help center
Home page with all sections and copy (Section 12.1), contact page, sign in and sign up pages in the new design, announcements banner, help center (list, topic filter, article page, keyword search, helpful counters), seeded help articles, responsive layouts, the hero tracker animation.
**Accept when:** the home page matches Section 11 and 12 on desktop and phone; navbar links work (Services scrolls to the section); the help center lists and searches articles; the hero animation plays once and respects reduced motion; Lighthouse targets are met on `/`.

### Portal Phase P3: Raise, track and talk
Raise a request, My requests (tabs, search, counts), Request detail with tracker, timeline and composer, events and comments tables, customer status mapping, `WAITING_ON_CUSTOMER` and `CANCELLED`, agent Conversation tab (public reply and internal note, wait for customer), new resolve dialog, requester card, `customer_reply_pending` filter.
**Accept when:** a requester raises a request and sees it in My requests with the tracker; an agent replies and sets "Wait for customer", the requester sees "Waiting for you" and replies, status returns to "In progress"; internal notes never reach the requester; cancel works; the AI triage from v2 still runs and the requester sees none of its output.

### Portal Phase P4: Attachments, notifications, reopen and ratings
Uploads with validation and secure download, paste screenshots, notification bell for requesters and agents, confirm resolved, reopen, auto-close job, impact picker feeding the LLM hint, satisfaction rating and admin summary.
**Accept when:** screenshots attach and display; bell shows new replies within 20 seconds; resolving then reopening within 14 days works and beyond 14 days is blocked with the closed note; a resolved request closes by itself after the configured days (test with a short setting); a rating can be sent once.

### Portal Phase P5: AI help and polish
Article embeddings through the queue, semantic help search with keyword fallback, suggested articles on the raise form with the "This answered my question" shortcut, article and announcement management for admins, duplicate resolution on primary resolve (G6), draft autosave, accessibility and responsive pass, tests (Section 16), README screenshots and demo GIF.
**Accept when:** searching "can't log in" finds the right articles without keyword overlap; typing a summary on the raise form shows relevant articles; admins can publish an article and it becomes searchable within a minute; all Section 16 tests pass; the quality floor in Section 11.8 is met.

---

## 19. Demo script (3 to 4 minutes)

1. Open `/` as a visitor. Show the hero tracker animation, the Services section and the help search. Search "sign in problem" and open an article.
2. Click **Raise a request**. Sign up as a new user. You land on the raise form; type a summary and watch suggested articles appear; pick "Blocking my work", paste a screenshot, **Send request**.
3. Show the success screen and then **My requests** with the tracker at "Received", then "With our team" after a few seconds.
4. Switch to the agent workspace (second browser window). Show the AI panel (category, evidence strip, team) and the new **Conversation** tab. Send an **internal note**, then a **public reply** with **Wait for customer**.
5. Back in the portal: the bell shows the reply, the request says "Waiting for you". Reply with an attachment.
6. As the agent, **Resolve** with a message to the customer. In the portal: "Did this solve your problem?", **Yes, close it**, rate 5 stars.
7. Open the admin analytics: average rating and the deflection of articles.

---

## 20. Resume and interview additions

**Extra resume bullets (use your real numbers):**
- Built a customer portal and public site (React, TypeScript, Spring Boot) with registration, request tracking, threaded comments with public and internal visibility, attachments, notifications and satisfaction ratings.
- Enforced tenant-style data isolation: server-side ownership checks, role-separated APIs and customer-safe DTOs, verified with automated IDOR and visibility tests.
- Added AI-powered help search and article suggestions (pgvector embeddings) to deflect tickets before they are raised.
- Designed an accessible, responsive light-theme UI with a parcel-style request tracker that turns internal workflow states into plain customer language.

**Interview questions to be ready for:**

| Question | Short answer |
|----------|--------------|
| Why make requesters log in? | So tickets belong to someone: tracking, conversation, privacy and a history. Guest tickets cannot be tracked securely |
| How do you stop one customer seeing another's ticket? | Every portal query filters by the requester id, foreign ids return 404, and there are automated tests for each endpoint |
| How do you keep internal notes private? | Visibility is stored per comment and filtered in the database query, and the portal uses separate DTOs. The UI is never the security boundary |
| Why do customers see different status names? | Internal states (triage, routing) are meaningless to them. The server maps them to five plain statuses and a tracker |
| Why is there a "Waiting for you" status? | It stops the clock on our side, tells the customer an action is needed, and lets agents filter work that is blocked on the customer |
| Why separate help articles from tickets? | Showing resolved tickets would leak other customers' data, so articles are curated and published on purpose |
| How do uploads stay safe? | Type allowlist plus content sniffing, size limits, random storage names, files outside the web root, authenticated download as an attachment with `nosniff` |
| How do notifications work without email? | Rows in a notifications table created in the same transaction as the event; the client polls. Email or server-sent events would be the next step |
| Why a tracker and not just a status label? | A familiar parcel-style picture answers "where is my request?" at a glance and cuts follow-up messages |
| What would you do next? | Email notifications, server-sent events, sharing with colleagues, SLA reminders, and a knowledge base built from resolved tickets |

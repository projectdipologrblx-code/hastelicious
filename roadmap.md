# Hastelicious — Six-Phase Development Roadmap

## Phase 1 — Database & Project Foundation
**Goal:** establish the data model, architecture, privacy boundaries, and Cloudflare project foundation before feature implementation.

- Confirmed stack: Cloudflare Workers + D1 + Durable Objects; R2 remains disabled/commented out.
- Design entities, relationships, foreign keys, unique constraints, indexes, and migrations.
- Define native accounts, credentials, sessions, recovery flow, profiles, preset avatars, posts, comments, reactions, follows/discovery if approved, room/member metadata, moderation events/rules, reports/inbox, owner roles, and settings.
- Define sequential account IDs from `1` through `9,999,999`, permanent and never reused, with concurrency-safe allocation.
- Define UTC timestamp storage and IANA time-zone display conversion.
- Define ephemeral chat expiry, cleanup, and no-message-body-in-D1 rule.
- Define report categories, targets, duplicate handling, owner-only inbox, status workflow, evidence policy, and retention.
- Establish migrations and local development setup.

**Deliverables:** documented schema, SQL migrations, architecture notes, project scaffold, and privacy/retention decisions.

**Exit gate:** user reviews and approves the database foundation before Phase 2.

## Phase 2 — Visual Design & UI Approval
**Goal:** build the actual responsive frontend in the existing project structure before backend feature implementation. This is the production-intended frontend, not a disposable prototype.

- Use mock data and build all planned screens.
- Include homepage/navigation, login/registration, member profile, text-only feed, composer, reaction picker and breakdown, comments/replies, chat, report flow, owner report inbox, appearance settings, and owner dashboard.
- Include Universal plus Cherry Blossom, Golden Hour, Sunset Glow, Lavender Dream, and Royal Rose; Light/Dark/System modes.
- Buttons and forms are visual placeholders. Preview-only interactions are permitted.
- No real authentication, database writes, API integrations, or production actions.
- Mobile-first, fluid scaling, adaptive layouts, dynamic resolution handling, and desktop/tablet/mobile compatibility.

**Deliverable:** complete, reusable frontend implementation using mock data and a service boundary designed for later backend integration.

**Exit gate:** user inspects and approves the Phase 2 frontend before Phase 2.5.

## Phase 2.5 — UI Refinement & Frontend Completion
**Goal:** refine and complete the Phase 2 frontend experience before backend integration, addressing important loading, navigation-through-content, connectivity, evidence-presentation, and usability states.

- Define the recovery PIN as exactly six numeric digits. The frontend should reflect this format; secure hashing, attempt limits, and temporary lockouts are enforced when the recovery flow is implemented in Phase 3.
- Add polished loading states: skeleton placeholders for feeds, profiles, and other content; inline spinners for actions; and indicators for progressive loading. Avoid unnecessary full-screen loading screens.
- Refine progressive content loading around cursor-based pagination: 15 initial feed posts and 10 initial comments, with duplicate-entry prevention. Phase 2.5 covers the frontend experience and integration contract; server-side pagination is implemented with the relevant backend features in Phase 3.
- Add offline and connection-loss experiences: connectivity detection, a clear offline indicator, graceful failure/retry behavior, and selective browser caching of static assets and appropriate public resources. Do not cache private information unnecessarily or cache ephemeral chat messages as offline history.
- Present reported chat evidence in the owner inbox as a **Message Evidence Snapshot**: a lightweight representation of only the reported message, including sender identity and timestamp, never the entire conversation. Actual evidence capture, secure handling, and report processing are implemented with the relevant backend reporting functionality, not as a frontend-only substitute.
- Add consistent error, retry, and empty states.
- Refine responsive behavior, accessibility, and UI consistency across supported device sizes and input methods.
- Keep browser caching separate from server-side responsibilities: Workers handle application logic/API requests, D1 stores persistent relational data, and Durable Objects handle server-side real-time chat coordination and ephemeral message handling.

**Deliverable:** refined, accessible frontend with defined loading, pagination, offline, evidence-presentation, error, and empty-state behavior, ready for backend integration.

**Exit gate:** user reviews and approves the refined frontend before Phase 3.

## Phase 3 — Core Platform & Native Authentication
**Goal:** implement core accounts and social features against the approved prototype.

- Native username/password registration and login.
- Approved recovery PIN flow and secure session handling.
- Permanent sequential profile IDs and `/user/{id}` routes.
- Profiles and preset SVG avatars.
- Text-only posts, editing/deleting, comments, replies.
- Six reaction types, one reaction per member/post, top-three display and full breakdown.
- Approved member discovery/follow features.
- Server-side authorization, validation, and consistency.

**Deliverable:** functional core platform.

**Exit gate:** agreed core flows pass tests and user review.

## Phase 4 — Community & Ephemeral Chat
**Goal:** implement persistent room membership with ephemeral message contents.

- Durable Object-backed live chat and connection coordination.
- Membership, reconnects, delivery, and error handling.
- Approved server-authoritative expiration and cleanup.
- D1 stores room/member metadata only; no persistent chat bodies.
- Localized timestamp display without changing actual expiry deadlines.

**Deliverable:** functional chat with verified retention behavior.

**Exit gate:** user approves chat behavior and privacy/expiry validation.

## Phase 5 — Advanced Integrations & Moderation
**Goal:** add optional external integrations and flag-only moderation.

- Optional third-party login providers selected by user; link to existing native accounts securely.
- Native login remains available.
- Multilingual language-context detection.
- Flag-only behavior; no automatic punishment or blocking.
- Owner dashboard and private report inbox/controls.
- Aggregate moderation statistics without message-body retention.
- Minimal data collection, restricted access, documented retention, false-positive awareness.

**Deliverable:** approved integrations and moderation/owner tools.

**Exit gate:** user approves behavior and privacy controls.

## Phase 6 — Integration & Finalization
**Goal:** prepare an approved production release.

- Cross-module integration.
- Security review of auth, sessions, authorization, IDs, and data access.
- Validate reaction/comment consistency, reporting permissions, and deletion behavior.
- Validate chat expiry, cleanup, reconnection, and privacy guarantees.
- Review moderation accuracy and false positives.
- Test mobile, tablet, desktop, and supported browsers.
- Accessibility, performance, error handling, privacy review, and deployment checklist.
- Deploy only with explicit user approval.

**Deliverable:** release candidate, test report, known limitations, deployment checklist.

**Exit gate:** user approves production readiness and deployment.

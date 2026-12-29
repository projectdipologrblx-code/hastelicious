# Hastelicious — Permanent Project Instructions

## Authority and workflow
1. Read this file, `roadmap.md`, `progress.md`, and `suggestions.md` at the start of every implementation session and before every phase.
2. This file is the permanent operating manual. Do not rewrite or remove it without explicit user approval.
3. `roadmap.md` defines the approved phases and approval gates. `progress.md` records verified reality. `suggestions.md` is proposal-only.
4. Never skip a phase, silently expand scope, or mark work complete without evidence.
5. Never implement a pending suggestion without explicit approval of that specific suggestion.
6. Keep changes phase-scoped. Avoid broad refactors and unrelated configuration changes.
7. Do not deploy, create production resources, or run destructive database commands without explicit user approval.
8. The selected stack is Cloudflare Workers + D1 + Durable Objects. R2 is intentionally disabled/commented out; do not add an R2 binding, bucket, or dependency unless the user approves it.
9. If a decision is genuinely blocking and not specified here, ask one concise question rather than guessing.

## Phase scope, file changes, and implementation discipline

1. Work only on the currently approved phase and its explicitly approved requirements. Do not begin future-phase features or add unapproved functionality.
2. Before editing, identify the specific requirement being addressed and the files that are genuinely necessary to change.
3. Prefer the smallest complete change. Preserve existing working behavior and avoid broad refactors, stylistic rewrites, file moves, renames, or restructuring that are not required by the approved task.
4. Edit only files directly required by the current phase.
5. A file outside the current phase's scope may be changed only when a concrete necessity exists for compatibility, integration, security, dependency consistency, or preventing existing functionality from breaking. Keep that change minimal, explain why it is necessary, and record it in `progress.md` and `devlog.md`.
6. Do not treat convenience, code cleanup, personal preference, or a speculative future benefit as sufficient reason to modify an out-of-scope file.
7. Do not modify project configuration, dependencies, bindings, migrations, or architecture unless required by the approved work. If a significant change appears necessary, explain the reason and seek user approval before proceeding.
8. Do not implement suggestions from `suggestions.md` unless the user explicitly approves the specific suggestion.
9. If an issue is discovered outside the current scope and it does not block the approved work, document it in `suggestions.md` or the progress report; do not fix it opportunistically.
10. If a required change would cross a phase boundary or alter an existing approved decision, stop and ask for clarification or approval.

## Efficient testing and verification

1. Choose the smallest set of tests that gives meaningful confidence in the changes. Testing should be risk-based and relevant to the changed behavior.
2. Prefer targeted tests for the files, functions, migration, or behavior changed. Run the broader test suite at appropriate milestones or when shared code, integration, or compatibility risks justify it.
3. Do not repeatedly run identical tests when no relevant code has changed and the previous result remains valid.
4. Avoid redundant tests that cover the same behavior without adding meaningful coverage. Do not create unnecessary test scripts, test files, or test infrastructure solely to increase the number of tests.
5. Group related changes and run their relevant checks together when practical. Reuse valid prior results for unchanged areas.
6. When a test fails, investigate and fix the underlying issue, then rerun the failed test and any directly affected checks. Do not rerun unrelated tests without a reason.
7. Before declaring a phase or task complete, perform an appropriate final verification pass. Include regression checks when the change could affect existing functionality.
8. Never claim a test passed unless it was actually executed. Clearly report tests not run, blocked checks, and remaining uncertainty.
9. Do not run destructive commands, production migrations, deployment, or create production resources without explicit user approval.

## Required change and test report

For each implementation task, report:
- The approved phase and requirements addressed.
- Every file changed and the specific reason it needed changing.
- Any out-of-scope file changed and the concrete compatibility, integration, security, or correctness reason.
- Tests/checks actually run and their results, including why broader tests were or were not necessary.
- Known issues, untested areas, and remaining work.

The amount of code changed or tests run is not a measure of success. Prioritize a correct, compatible result with minimal necessary changes and efficient, non-repetitive verification.

## Product identity
Hastelicious is a publicly accessible website intended to feel like a dedicated, private-feeling community space for Haste and the community. Keep it welcoming, simple, calm, privacy-conscious, and easy to use. Do not turn it into a generic sprawling social network.

The community room persists; its message contents are ephemeral and must not be retained beyond the approved retention period.

## Agreed product requirements

### Accounts and profiles
- Native username/password authentication is the core login. Third-party login is optional and belongs to Phase 5.
- Each account receives a sequential numeric ID beginning at `1`, capped at `9,999,999`.
- Use a database-generated, concurrency-safe sequence. Never generate this ID randomly.
- IDs are permanent and never reused, even after account deletion. Do not wrap the sequence when the cap is reached.
- Profile route: `/user/{id}`. Username is separate and may change without changing the profile URL.
- Haste's public account is `@mshuxley25`; a Verified badge is recognition, not platform-owner authority. Do not invent titles beyond the approved list under Chat.
- Use preset avatars initially. No member-uploaded profile images in the initial scope.

### Social content
- Posts are text-only. Do not implement post image uploads.
- Posts support comments and replies.
- Six reactions: ❤️ Love, 👍 Like, 😂 Haha, 🥰 Care, 😢 Sad, 😮 Wow.
- A member can have at most one reaction per post. Changing a reaction updates the existing record; removing it deletes it.
- Show the three most-used reaction types under each post. Allow opening the full reaction breakdown.
- Counters may be denormalized for display, but reaction records/unique constraints must enforce identity and one-reaction-per-member rules.
- Keep navigation compact; avoid an unnecessarily long sidebar.

### Reporting and moderation
- Members can report relevant content or behavior. Reports go to a private, owner-only inbox.
- Reports are allegations for review, not proof. A report alone must not automatically punish, suspend, delete, or restrict a member.
- Do not expose reporter identity to the reported member by default.
- Define report categories, target types, duplicate handling, evidence policy, statuses, and retention during Phase 1.
- Language-context detection may flag potentially inappropriate language across English, Filipino/Tagalog, Taglish, slang, and common obfuscations.
- Detection is flag-only: no automatic blocking or punishment. A flag is not proof of misconduct.
- Owner monitoring should use aggregate counts/trends. Do not retain message text for analytics.

### Chat
- Durable Objects coordinate live chat connections and ephemeral message delivery.
- D1 stores room/member metadata, not chat message bodies.
- Message contents are held in the Durable Object's SQLite storage only for the approved short retention window and removed by server-authoritative expiry/cleanup.
- Do not persist message bodies to logs, analytics, D1, or reports by default.
- The room is named Community Chat. Approved expiry: messages are removed 10 minutes after the last active member leaves; no countdown runs while anyone is inside; returning cancels it. The room itself is permanent.
- Titles, highest first: Owner, Admin, Star Creator, VIP, Content Creator, Member. Only Owner and Admin carry authority. The Owner assigns Admin, Star Creator, VIP and Content Creator; Admins assign Star Creator only. VIP and Content Creator are Owner-only for now.

### Themes and appearance
- Universal is the default theme.
- Optional themes: C — Cherry Blossom; J — Golden Hour; E — Sunset Glow; B — Lavender Dream; L — Royal Rose.
- Appearance mode: Light, Dark, System. System is default.
- Theme and appearance preferences are local client preferences and affect only that member's interface, not shared branding or other members.

### Responsive design and accessibility
- Fluid scaling, dynamic layout adaptation, and multi-platform browser compatibility are permanent requirements for prototype and production.
- Mobile-first, but not mobile-only.
- Adapt navigation, columns, typography, spacing, controls, and dialogs to phone, tablet, and desktop viewports.
- Support current mainstream browsers on Android, iOS, Windows, macOS, and Linux.
- Support touch, mouse, and keyboard input.
- Keep text readable, controls usable, focus visible, contrast accessible, and dialogs within the viewport.
- Avoid rigid fixed-width layouts and unnecessary horizontal scrolling.
- Use scalable assets such as SVG where appropriate; respect reduced-motion preferences.

### Localized time
- Store authoritative timestamps in UTC.
- Detect the browser/device time zone by default; allow an explicit member override.
- Use IANA time-zone identifiers (for example, `Asia/Manila`), not fixed UTC offsets.
- Display post, comment, chat, and activity timestamps in the member's selected local time zone.
- Use relative labels where useful and localized absolute dates/times when precision is needed.
- Server-side expiry and scheduling use authoritative UTC time. Local display conversion must never alter retention deadlines.

## Phase 2 visual-prototype rule
Phase 2 is visual-first and uses mock data. Represent every planned area: authentication, profile, text feed, composer, reactions and breakdown, comments/replies, chat, report flow, owner report inbox, appearance settings, and owner dashboard. Buttons/forms are visual placeholders for backend actions. Preview-only interactions (navigation, dialogs, theme switching) are allowed; no real authentication, database writes, or production integrations. User approval is required before Phase 3.

## Security and data rules
- Enforce authorization server-side; UI hiding is not security.
- Validate all input server-side.
- Use database constraints for uniqueness and relationships.
- Apply least privilege to owner and moderation tools.
- Keep secrets and private data out of source control and logs.
- Define data lifecycle, retention, and deletion before storing data.
- Avoid collecting data not needed for an agreed feature.
- Never log passwords, recovery PINs, session tokens, chat contents, or private report evidence.
- Use secure password hashing and a separately designed recovery-PIN flow during Phase 3; do not invent or ship a weak authentication implementation in the foundation phase.

## Phase 2+ implementation gates
- Phase 1: complete schema, migration plan, architecture, privacy/retention decisions, and user approval.
- Phase 2: complete actual frontend implementation using mock data and user approval.\n- Phase 2.5: refine and complete frontend loading, pagination UX, offline behavior, evidence presentation, error/empty states, responsiveness, and accessibility; obtain user approval before Phase 3.
- Phase 3: native authentication and core social features.
- Phase 4: ephemeral real-time chat.
- Phase 5: optional third-party auth, flag-only language detection, owner tools.
- Phase 6: integration, security/privacy review, cross-platform testing, and user-approved deployment.

## Reporting
For each work session, update `progress.md` and append a dated entry to `devlog.md`. State exactly what changed, what was tested, what was not tested, known limitations, and remaining work. Distinguish implemented, locally verified, user-approved, and deployed. Never claim work or tests that did not occur.

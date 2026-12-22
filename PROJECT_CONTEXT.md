# Meridian Project Context

## Current State

- Repository root initialized at `D:\Work\Meridian`
- Git repository initialized
- Approved top-level directory structure created and tracked:
  - `apps/web`
  - `apps/api`
  - `apps/worker`
  - `packages/contracts`
  - `tests/integration`
  - `tests/contract`
  - `tests/e2e`
  - `tests/golden`
  - `tests/security`
  - `infra`
  - `scripts`
- State files initialized:
  - `AGENTS.md`
  - `PROJECT_CONTEXT.md`
  - `DECISIONS.md`
  - `TODO.md`
  - `API_CONTRACT.md`
- Phase 0.1 workspace bootstrap initialized:
  - root `package.json` with `npm` workspaces
  - workspace package manifests for `apps/web`, `apps/api`, `apps/worker`, and `packages/contracts`
  - shared `tsconfig.base.json`
  - root lint and formatting baseline
  - root `.gitignore` and `.editorconfig`
  - root `.env.example`
- Phase 0.2 runtime skeleton initialized:
  - `apps/web` Next.js presentation shell
  - `apps/api` Node.js runtime shell
  - `apps/worker` worker runtime shell
  - `packages/contracts` transport contract package scaffold
  - baseline request context, error envelope, and structured logging conventions
  - operational `health` and `ready` routes in the API shell
  - workspace dependencies installed and lockfile created
- Phase 0.3 delivery baseline initialized:
  - root lint, typecheck, and verification scripts
  - integration and contract test runners
  - bootstrap operational tests for `health` and `ready`
  - CI workflow baseline under `.github/workflows/ci.yml`
  - delivery and testing documentation under `infra` and `tests`
- Phase 1.1 auth core implemented:
  - auth request and response contracts added to `API_CONTRACT.md`
  - PostgreSQL-backed auth persistence for `users`, `sessions`, and `auth_challenge_tokens`
  - signup, email verification, login, logout, current-session, and password reset routes implemented in the Node API
  - auth transport contracts added to `packages/contracts`
  - auth unit, integration, and contract coverage added
  - signup email verification and password-reset delivery now use an abstract email boundary with `ConsoleEmailService` in non-production and `NoopEmailService` in production
  - signup verification and password-reset requests now generate public delivery links while keeping the public API response bodies enumeration-safe
  - For private staging only, set `APP_ENV=staging`, `ENABLE_DEBUG_EMAIL_LINKS=true` and `DEBUG_EMAIL_ALLOWLIST` (comma-separated disposable addresses). Keep `NODE_ENV=production`, use a separate database and set `WEB_ORIGIN` to the staging frontend. Anyone registering an unused allowlisted address can verify it. Platform admins are excluded. Disable the flag after testing.
  - auth challenge tokens now use `used_at` as the one-time-use marker shared by email verification and password-reset flows
  - private Platform Admin operator accounts are seeded with a private script that creates verified users without going through the public signup flow
- Phase 1.2 organization onboarding implemented:
  - organization and membership persistence added
  - session-bound active organization selection added
  - organization creation, list, current, and selection routes implemented in the Node API
  - onboarding presentation flow added in `apps/web`
  - onboarding unit, integration, contract, and end-to-end coverage added
  - credentialed browser-to-API CORS baseline added for the Next.js frontend origin
- Phase 2.1 memberships and RBAC implemented:
  - fixed membership role policy added
  - membership list, detail, role update, and deactivation routes implemented in the Node API
  - organization-admin role enforcement added for team management
  - team management presentation flow added in `apps/web`
  - membership unit, integration, contract, security, and end-to-end coverage added
- Phase 2.2 work-account provisioning and team administration implemented:
  - direct employee account provisioning endpoint added in the Node API
  - manager assignment and manager removal endpoints added in the Node API
  - first-login password-setup token returned from direct provisioning flow
  - membership responses extended with nullable manager summary data
  - unauthorized-access regression coverage added for provisioning and team assignment operations
- Phase 3.1 publisher records implemented:
  - publisher persistence and migration added
  - publisher create, list, detail, update, archive, and restore routes implemented in the Node API
  - publisher transport contracts added to `packages/contracts`
  - publisher list and form presentation flow added in `apps/web`
  - publisher unit, integration, contract, security, tenant-isolation, and end-to-end coverage added
- Phase 3.2 advertiser records implemented:
  - advertiser persistence and migration added
  - advertiser create, list, detail, update, archive, and restore routes implemented in the Node API
  - advertiser transport contracts added to `packages/contracts`
  - advertiser list and form presentation flow added in `apps/web`
  - advertiser unit, integration, contract, security, tenant-isolation, and end-to-end coverage added
- Phase 4.1 offer core implemented:
  - offer persistence and migration added
  - offer create, list, detail, update, activate, pause, resume, archive, and restore routes implemented in the Node API
  - mandatory advertiser ownership and advertiser-scoped duplicate blocking enforced
  - explicit offer event definitions implemented with `event_code`, `event_name`, and `advertiser_payout`
  - offer transport contracts added to `packages/contracts`
  - offer list, detail, create, edit, and lifecycle presentation flow added in `apps/web`
  - offer unit, integration, contract, security, tenant-isolation, and end-to-end coverage added
- Phase 4.2 offer assignments and publisher controls implemented:
  - publisher tier fields and publisher postback controls added to publisher persistence and routes
  - organization-owned publisher tier percentage settings implemented and seeded at organization creation
  - offer assignment persistence and migration added
  - offer assignment create, list, detail, update, pause, resume, archive, restore, and tracking-link routes implemented in the Node API
  - one non-archived `Offer + Publisher` assignment-pair rule enforced with restore-conflict validation
  - assignment-level conversion visibility, postback percent, and event-scoped fixed payout overrides implemented
  - publisher postback percent plus assignment postback percent now resolve effective postback via `MIN(...)`
  - offer assignment transport contracts added to `packages/contracts`
  - publisher controls and offer assignment presentation flows added in `apps/web`
  - offer assignment and publisher-control unit, integration, contract, security, tenant-isolation, and end-to-end coverage added
  - withdrawn MVP viewer-specific offer visibility removed from offer persistence, contracts, routes, web UI, and tests
- Phase 5.1 tracking infrastructure implemented:
  - assignment-owned redirect URLs added to offer assignments
  - public `/t/{tracking_token}` click-ingest and redirect route implemented
  - tracking resolution now derives organization, offer, publisher, advertiser, and assignment context only from the resolved token
  - click persistence and migration added with immutable `clk_*` public IDs
  - internal click list and detail routes implemented in the Node API
  - click unit, integration, contract, security, tenant-isolation, and end-to-end coverage added
- Phase 5.2 privacy-boundary hardening implemented:
  - raw IP removed from durable click storage and replaced with hashed IP only
  - raw query persistence removed from durable click storage
  - approved attribution persistence narrowed to `sub1`-`sub5` and `utm_*` only
  - click detail contracts updated to expose hashed IP plus whitelisted attribution only
  - tracking unit, integration, contract, security, tenant-isolation, and end-to-end coverage updated for the privacy boundary
- Phase 6.1 conversion intake implemented:
  - public `POST /conversions/ingest`, `GET /gpixel`, and `GET /goal` routes added
  - all three public entry surfaces normalize into one shared conversion-ingestion service
  - advertiser-scoped dedupe implemented across all public conversion surfaces
  - exact click lookup chain implemented with `click_id` priority and `sub1`-`sub5` fallback
  - valid unmatched or conflicting conversions now persist as `rejected`
  - duplicate-event requests return the existing conversion without creating a second row
  - internal conversion list and detail routes implemented with RBAC and tenant isolation
  - conversion unit, integration, contract, security, tenant-isolation, and end-to-end coverage added
- Phase 6.2 attribution and reprocessing implemented:
  - valid conversion ingest now finalizes synchronously in the request path
  - finalized conversions now snapshot immutable financial, visibility, postback, identity, and source-diagnostic fields
  - publisher payout resolution now snapshots `assignment_override` or `publisher_tier` as the effective publisher payout source
  - internal `POST /conversions/{conversion_id}/reprocess` route added for owner/admin-only manual reprocessing
  - manual reprocessing supports `rejected -> finalized` and `finalized -> finalized` only
  - `finalized -> rejected` is denied
  - manual finalized snapshot replacement overwrites the current snapshot in place and preserves historical before/after state through audit logs
  - conversion unit, integration, contract, security, tenant-isolation, and end-to-end coverage updated for synchronous finalization and reprocessing
- Phase 7.1 payout architecture reviewed and frozen before implementation:
  - `PayoutBatch` owns many conversion-granular `Payout` rows
  - one finalized conversion may belong to zero or exactly one persisted payout row
  - database-level uniqueness on `payouts.conversion_id` is the safety boundary that prevents duplicate payment
  - payout rows snapshot identity, financial, and finalized conversion facts at batch creation
  - manual batch preview remains non-persistent
  - manual batch creation snapshots data atomically
  - batch lifecycle is frozen as `draft -> approved -> exported -> reconciled`
  - draft batches may be deleted before approval; approved, exported, and reconciled batches are locked
  - conversion reprocessing is blocked once a conversion belongs to any persisted payout row
  - exported batches preserve financial truth; export is operational status only
  - reconciliation is full-batch only in MVP
- Phase 7 payout backend implemented:
  - payout batch preview, creation, list, detail, and draft deletion routes implemented
  - payout list and detail routes implemented
  - payout approval, export, and reconciliation routes implemented
  - payout rows now snapshot conversion identity, financial facts, and finalized conversion facts at batch creation
  - duplicate-payment protection is enforced through one persisted payout row per finalized conversion
  - manual conversion reprocessing is now blocked whenever a conversion already belongs to any persisted payout row
  - payout lifecycle audit logs are now written for batch creation, draft deletion, approval, export, and reconciliation
- Phase 7.2 payout adjustment flow implemented:
  - append-only payout adjustment records added with immutable `adj_*` public IDs
  - payout adjustment create, list, and detail routes implemented
  - payout adjustments are now rejected for payout rows in draft batches so draft batch deletion cannot indirectly erase adjustment history
  - payout detail now exposes original payout, effective payout, and immutable adjustment history
  - payout batch reads now distinguish immutable `original_publisher_total` from derived `effective_publisher_total`
  - payout batch and payout read models now surface adjustment-derived effective publisher payout without mutating historical payout rows
  - payout adjustment create attempts are audit logged, including schema-invalid requests, RBAC-denied attempts, and business failures
  - payout adjustment UI added as the minimum payout management surface
  - payout adjustment golden-data coverage added
- Phase 8 reporting architecture reviewed and frozen before implementation:
  - reporting is read-only and remains a projection over authoritative tracking, conversion, payout, and adjustment records
  - traffic reporting is driven by `clicked_at`
  - conversion received and rejected metrics are driven by `received_at`
  - conversion finalized and conversion-financial metrics are driven by `finalized_at`
  - payout batch operational metrics are driven by `approved_at`, `exported_at`, and `reconciled_at`
  - reporting must expose original publisher payout totals, adjustment totals, and effective publisher payout totals separately
  - reporting visibility is allowed for `owner`, `admin`, `manager`, and `analyst`, and denied for `viewer`
  - MVP reporting uses live PostgreSQL queries and excludes Redis, OLAP engines, and background aggregation
  - CSV is the only approved MVP report export format
- Phase 8.1 reporting implemented:
  - `GET /reports/traffic`, `GET /reports/conversions`, `GET /reports/financial`, and `GET /reports/payout-batches` implemented in the Node API
  - reporting remains read-only and derives only from authoritative click, conversion, payout, and adjustment facts
  - traffic reports expose `click_count` and distinct non-null hashed-IP `unique_click_count`
  - conversion reports expose received, finalized, rejected, and uncapped `event_conversion_rate`
  - financial reports expose advertiser totals, original publisher totals, adjustment totals, effective publisher totals, `earnings_per_click`, and `effective_earnings_per_click`
  - payout-batch reports expose approved, exported, and reconciled operational counts
  - day and month grouping implemented across the approved reporting time axes
  - publisher, advertiser, offer, event-type, and batch dimensions implemented at the approved MVP scope
  - CSV export implemented directly on the four reporting endpoints
  - simple read-only reporting table screens added in `apps/web`
  - reporting unit, integration, contract, security, end-to-end, and golden-data coverage added
- Phase 8.2 remaining UI scope reviewed and frozen before implementation:
  - date-range filters
  - bucket-selection controls
  - dimension-selection controls
  - column sorting
  - pagination with page size and page navigation
  - direct CSV download buttons only
  - no report export jobs or export-status screens
- Phase 8.2 reporting UI refinement implemented:
  - the existing four reporting endpoints now accept date-range, sorting, and pagination query parameters
  - report screens now support start date, end date, bucket selection, dimension selection, column sorting, page size, and previous/next pagination
  - report JSON responses now expose explicit `filters`, `sorting`, and `pagination` metadata
  - direct CSV download buttons remain the only export UX
  - CSV downloads respect active filters and sorting while intentionally bypassing pagination
  - no new reporting endpoints, export jobs, export-status entities, async exports, queues, charts, or dashboard widgets were introduced
  - reporting unit, integration, contract, security, end-to-end, and golden-data coverage were extended for filters, sorting, pagination, CSV, and deterministic fixtures
- Phase 9.1 billing and subscription architecture reviewed and frozen before implementation:
  - billing remains organization-scoped with exactly one current subscription per organization in steady state
  - plans are platform-owned catalog records shared across organizations and are not tenant-owned
  - subscriptions use the minimum lifecycle states `trialing`, `active`, `suspended`, `cancelled`, and `expired`
  - trial is a subscription state, not a separate entity, and only one trial window is approved per organization in MVP
  - no automatic grace-period engine exists in MVP
  - entitlements are derived from subscription status plus assigned plan and are not independent customer-managed billing records
  - usage is bounded to future organization-scoped entitlement checks and is not a metered pricing engine
  - owner and admin may read billing state; manual subscription and plan mutations remain `Platform Admin` only in MVP
  - expiry never deletes tenant data or rewrites historical tracking, conversion, payout, adjustment, or reporting facts
  - future Stripe integration is explicitly bounded as an external reference and synchronization layer, not a replacement for Meridian-owned identifiers or state
  - Phase 12 architecture review refined billing lifecycle ownership:
    - system-owned lifecycle mutations cover bootstrap, future payment synchronization, renewal, natural cancellation, natural expiry, and payment-driven reactivation
    - `Platform Admin` remains the exception and override path for trial extension, custom deals, support recovery, and corruption repair
  - Phase 12 architecture review froze one platform currency for MVP:
    - `USD` only
    - no multi-currency or FX model exists in MVP
- Phase 9.1 billing core implemented:
  - plan catalog and subscription persistence added through `plans` and `subscriptions`
  - one current subscription per organization is enforced with database uniqueness on `subscriptions.organization_id`
  - immutable `pln_*` plan IDs and `sub_*` subscription IDs implemented
  - `GET /billing/subscription`, `GET /billing/plans`, `GET /billing/entitlements`, `GET /billing/usage`, and `PATCH /billing/subscription` implemented in the Node API
  - owner and admin billing reads implemented; manager, analyst, and viewer remain denied
  - manual billing mutation remains `Platform Admin` only and is currently implemented through the internal `PLATFORM_ADMIN_EMAILS` allowlist plus active organization membership resolution
  - Phase 12 architecture review froze initial subscription bootstrap as a system-owned organization-creation operation rather than a billing-read side effect
  - the current lazy first-billing-read initialization behavior is now treated as architecture drift that must be corrected in a later implementation slice
  - entitlements are implemented as read-only projections from subscription status plus assigned plan
  - usage is implemented as an organization-scoped placeholder read model and does not meter clicks, conversions, payouts, or adjustments
  - read-only billing screens added in `apps/web`
  - billing unit, integration, contract, security, and end-to-end coverage added
- Phase 9.2 entitlements, usage, and gating implemented:
  - entitlements are evaluated from current subscription, assigned plan, and current time
  - inactive subscription states move the tenant into read-only application access rather than deleting or hiding historical data
  - owner/admin billing reads remain available in all subscription states
  - server-side billing gating is applied only to authenticated organization-scoped write endpoints
  - public click and conversion ingest surfaces remain on their existing tracking and attribution rules in MVP and are not newly gated by billing enforcement
  - usage remains an informational organization-scoped read model only and is not a pricing engine or metered-billing surface
  - billing UI now surfaces subscription state, entitlement projection, and usage information without adding self-service mutation
- Phase 10.2 security hardening implemented:
  - configurable fixed-window rate limiting added for public ingest and public auth challenge routes
  - repeated failed-login throttling added without changing invalid-credential disclosure behavior
  - password-reset request throttling added without disclosing whether an email exists
  - trusted-origin CSRF validation added for authenticated browser mutation routes
  - security middleware centralized rate limiting, throttling, CSRF checks, and structured security warning logs without adding business logic
  - public click ingest, public conversion ingest, health, readiness, and public auth challenge routes remain outside CSRF enforcement
  - unit, integration, contract, security, and full regression coverage updated for the hardening slice
- Phase 11.1 internal operations architecture reviewed and frozen:
  - internal operations are Meridian-owned cross-tenant support surfaces
  - internal operations are `Platform Admin` only and are separate from tenant owner/admin authority
  - the internal operations module is read-only in MVP
  - `PlatformActor` is separate from `OrganizationActor`, is not organization-scoped, and does not require `active_organization_id`
  - internal operations must not create fake tenant context or widen tenant services
  - exact public-ID lookup is the authoritative investigation path
  - global search is approved as a read-only discovery surface only
  - organizations and users receive support-oriented list views
  - all supported internal domains receive exact-detail lookup by public ID
  - every internal lookup must create a privileged-access audit record
  - privileged-access audits are platform-only, never tenant-visible, and must record success, not-found, empty-result, and denied-access outcomes
  - internal operations must use dedicated internal read repositories and approved projections; secret-bearing fields are excluded
  - internal search is the only approved cross-tenant exception to normal organization-scoped search rules and must remain bounded, minimal, and non-analytic
  - internal operations must remain inside explicit `/internal/*` endpoints with bounded endpoint-specific response shapes; wildcard admin surfaces, query DSLs, GraphQL, bulk actions, and export behaviors are excluded
- Conversion-attribution architecture reviewed and frozen before Phase 5.2 and Phase 6 implementation:
  - one click may legitimately produce many conversions
  - conversions use immutable `cnv_*` public IDs
  - duplicate protection is advertiser-event-driven and idempotency-based
  - minimum lifecycle states are `received`, `finalized`, and `rejected`
  - minimum timestamp model is `occurred_at`, `received_at`, and `finalized_at`
  - supported conversion sources include advertiser postbacks plus legacy public `/gpixel` and `/goal` callback surfaces
  - conversion source is not attribution authority
  - `/gpixel` and `/goal` must remain thin public aliases over one shared conversion-ingestion service
  - minimum click lookup order is `click_id`, then exact `sub1`-`sub5` matching in priority order
  - dedupe uniqueness is advertiser-scoped and does not vary by public entry surface
  - all public conversion-entry surfaces require `advertiser_id` as the minimum source-scoping input
  - `event_type` resolves against offer event definitions and unknown event types are rejected
  - structurally valid but unattributable conversions persist as `rejected`; invalid payloads do not persist
  - duplicate-event outcomes do not create a second conversion row
  - finalized conversions must snapshot identity, financial, visibility, and postback inputs and outcomes
  - Phase 6.2 finalization is frozen as immediate synchronous finalization in the ingest path, not background finalization
  - manual reprocessing is allowed only as an explicit internal operational action
  - manual reprocessing may move `rejected -> finalized` or replace a `finalized` snapshot in place, but does not permit `finalized -> rejected`

## Implementation State

- Business modules are implemented through Phase 8.2 across publishers, advertisers, offers, offer assignments, tracking, conversions, payouts, payout adjustments, and reporting
- Billing modules are implemented through Phase 9.2 subscription, entitlement evaluation, usage reporting, and write-gating enforcement
- Organization-scoped billing gating is now active only on authenticated write routes; historical reads remain unchanged
- Audit logging now includes dedicated read APIs, filtering, pagination, and an organization-scoped audit UI for owner/admin investigation
- Payout backend is implemented for Phase 7 core batching and lifecycle flows
- Reporting backend and refined read-only reporting UI are implemented through Phase 8.2
- Authentication core is implemented for Phase 1.1
- Organization onboarding is implemented for Phase 1.2
- Membership administration and RBAC are implemented for Phase 2.1
- Direct employee account provisioning and manager-team assignment are implemented for Phase 2.2
- Publisher records are implemented for Phase 3.1
- Advertiser records are implemented for Phase 3.2
- Offer core is implemented for Phase 4.1
- Offer assignments and publisher controls are implemented for Phase 4.2
- Tracking infrastructure is implemented for Phase 5.1
- Conversion intake is implemented for Phase 6.1
- Conversion attribution finalization and manual reprocessing are implemented for Phase 6.2 backend scope
- Initial database migrations exist for auth, organizations, memberships, and session-bound active organization selection
- Initial database migrations exist for auth, organizations, memberships, session-bound active organization selection, membership manager assignment, and publishers
- Initial database migrations exist for auth, organizations, memberships, session-bound active organization selection, membership manager assignment, publishers, and advertisers
- Phase 0.1 bootstrap is complete
- Phase 0.2 runtime skeleton is complete
- Phase 0.3 delivery baseline is complete
- Phase 1.1 auth core is complete
- Phase 1.2 organization onboarding is complete
- Phase 2.1 membership and RBAC is complete
- Phase 2.2 work-account provisioning and team administration is complete
- Phase 3.1 publisher records is complete
- Phase 3.2 advertiser records is complete
- Phase 4.1 offer core is complete
- Phase 4.2 offer assignments and publisher controls is complete
- Phase 5.1 tracking infrastructure is complete
- Phase 5.2 click metadata privacy boundary is complete
- Phase 6.1 conversion intake is complete
- Phase 6.2 backend attribution and reprocessing is complete
- Phase 7 payout backend is implemented through adjustment flow:
  - payout calculation, preview, creation, reads, lifecycle transitions, and payout adjustments implemented
  - payout management UI is implemented at the minimum scope
- Workspace build validation passed
- Direct TypeScript validation passed for `web`, `api`, `worker`, and `contracts`
- Lint validation passed
- Integration validation passed for `GET /health` and `GET /ready`
- Contract validation passed for `GET /health` and `GET /ready`
- Unit validation passed for auth service behavior
- Integration validation passed for auth signup, verification, login, logout, session, and password reset flows
- Contract validation passed for implemented auth endpoints
- Unit validation passed for organization service behavior
- Integration validation passed for organization onboarding routes
- Contract validation passed for implemented organization endpoints
- End-to-end validation passed for authenticated organization onboarding
- Unit validation passed for membership service behavior
- Integration validation passed for membership and role-management routes
- Contract validation passed for implemented membership endpoints
- Security validation passed for RBAC restrictions
- End-to-end validation passed for team management flows
- Post-rollback validation passed after removing partial Phase 2.2 invite work:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - existing unit, integration, contract, security, and end-to-end suites
- Post-implementation validation passed for Phase 2.2 direct work-account provisioning:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 3.1 validation passed for publisher records:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 3.2 validation passed for advertiser records:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 4.1 validation passed for offer core:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 4.2 validation passed for offer assignments and publisher controls:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 5.1 validation passed for tracking infrastructure:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 5.2 validation passed for click metadata privacy hardening:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 6.1 validation passed for conversion intake:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, tenant-isolation, and end-to-end suites
- Phase 6.2 validation passed for synchronous finalization and manual reprocessing:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, tenant-isolation, and end-to-end suites
- Phase 7 payout validation passed for preview, creation, reads, draft deletion, approval, export, reconciliation, duplicate-payment safety, and reprocessing blocking:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, tenant-isolation, and end-to-end suites
- Post-Phase-4 visibility simplification validation passed:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, and end-to-end suites
- Phase 8.1 and 8.2 reporting validation passed:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, end-to-end, and golden-data suites
- Phase 9.1 and 9.2 billing validation passed:
  - direct TypeScript validation
  - lint validation
  - workspace build validation
  - unit, integration, contract, security, end-to-end, and golden-data suites

## Approved MVP Scope

- Agency SaaS only
- Core concepts:
  - Organization
  - User
  - Membership
  - Session
  - AuthChallengeToken
  - PublisherRecord
  - AdvertiserRecord
  - Offer
  - OfferAssignment
  - Click
  - Conversion
  - Payout
  - PayoutBatch
  - ReportAggregate
  - Subscription
  - Entitlement
  - AuditLog

## Out Of Scope

- Publisher Organizations
- Advertiser Organizations
- Advertiser Portals
- Business Profiles
- Claim or verification systems
- Relationship layer
- Cross-tenant identity resolution

## Approved Architecture Summary

- `Organization` is the root tenant
- All business data is tenant scoped
- `Next.js` is the frontend presentation layer only
- `Node.js` API owns business logic, authorization, tracking, conversions, payouts, billing, and reporting logic
- Background work runs in a separate worker process
- `PostgreSQL` is the system database
- `API_CONTRACT.md` is the source of truth for frontend/backend communication

## Completed Planning Phases

- Phase 0.5: Domain Modeling and Database Design Freeze
- Phase 0.6: API Contract Design Freeze
- Phase 0.7: Project Bootstrap Specification Freeze

## Active Phase

- Phase 5.1 complete
- Phase 5.2 click metadata privacy boundary complete
- Phase 6.1 conversion intake complete
- Phase 6.2 backend complete with remaining UI and golden-data follow-up tasks still open
- Phase 7 payout backend implemented through batch lifecycle operations
- Phase 8.1 reporting complete
- Phase 8.2 reporting UI refinement complete
- Phase 9.1 billing core complete
- Phase 9.2 entitlement evaluation, usage reporting, and server-side write gating complete
- Phase 10.1 audit read APIs and audit UI complete
- Phase 10.2 security hardening complete
- Phase 11.1 internal operations complete
- Dedicated pre-Phase-12 UI professionalization slice complete:
  - shared `apps/web/components` foundation added for page headers, cards, states, badges, pagination, search, dialogs, and toolbars
  - shared web shell added with sidebar navigation, top bar, active page highlighting, user context, and organization display
  - public landing page added at `/` with login and registration entry points
  - authenticated workspace home remains a professional module-entry surface behind the shell
  - public landing page now follows the sample marketing layout with a dark hero, product preview, trust row, feature grid, CTA band, and footer
  - public marketing navigation now includes desktop mega-menu and dropdown behavior for Product, Features, Solutions, Resources, and About
  - billing, audit, and internal operations screens refactored onto the shared UI primitives
  - global web styling standardized for spacing, cards, typography, tables, buttons, and responsive desktop/tablet behavior
  - the Next.js ESLint plugin warning is now resolved and `npm run build` completes cleanly
- Netlify builds read `NEXT_PUBLIC_API_BASE_URL` from the site environment. Next.js proxies browser requests from `/api` to the configured API origin so session cookies stay first-party. Keep the frontend origin in the backend CORS allowlist. Rebuild after changes.
- The workspace Dashboard lives at `/dashboard`. Login routes by the server-provided `user.platform_admin` flag. Organizations appears above Dashboard and links to `/onboarding` for workspace selection.
- The authenticated session returns the same platform_admin flag. Workspace navigation and direct Internal visits require an affirmative flag. Internal APIs independently enforce the platform allowlist.
- Dashboard totals use UTC days from the traffic and conversion reports. The conversion rate divides finalized events by clicks over the selected period.
- Workspace directories filter loaded records by text and open details and forms in side panels. Status filtering and permissions remain API-driven. Onboarding updates the active organization in the shared header.
- Migration 018 adds optional advertiser billing details, publisher location and offer campaign fields. The workspace displays these in creation, editing and record details.
- Migration 019 adds optional profile metadata. Directory tools provide filters, customizable columns, CSV templates and create-only imports. Test offer labels do not isolate traffic. Only use test organizations for simulated traffic.
- Directory search includes billing contact and email, publisher country and time zone, offer category, goal type, tracking slug, external source and campaign ID. Goal type describes the campaign while event definitions govern conversions.
- Finance pages share responsive panels. Reports retain separate grouping and pagination per report, audit details open in a dialog, and Internal uses platform directory counts and lookups.
- The API now falls back to Railway's injected `PORT` so production health checks can bind correctly
- Phase 7.2 payout adjustment architecture has been reviewed and frozen as append-only payout correction records
- Waiting for review before Phase 11.2 implementation

## Known Constraints

- Keep MVP simple
- No future-phase abstractions without approval
- Never trust organization identifiers from the frontend
- Use immutable public identifiers
- Update state files as part of every completed task
- `npm` is the workspace package manager for MVP bootstrap
- `Next.js` remains presentation-only and is initialized only as a shell
- The web app now has a shared professional shell and reusable UI foundation, but it still consumes only existing API surfaces and does not own business logic
- Auth, organization onboarding, membership RBAC, offer, assignment, tracking, conversion, payout, payout-adjustment, reporting, billing, and audit read endpoints exist in the Node API
- `npm run build` works in the shell and is part of the bootstrap gate
- `node scripts/verify-bootstrap.mjs` intentionally excludes the build step because nested build execution is blocked by the current Windows sandbox
- `TODO.md` is now the full implementation backlog through Phase 12, not just the current active phase log
- Production browser origins are allowlisted by configuration and currently include `meridian.rovminds.com` and `track.meridian.rovminds.com`
- `meridian.rovminds.com` and `track.meridian.rovminds.com` are deployment entrypoints only and do not change tenant authorization rules
- Auth tests use `pg-mem` with direct schema seeding and skip the migration runner because repeated `IF NOT EXISTS` migration bootstrap statements are unstable in the `pg-mem` adapter path
- Tenant access remains derived only through `User` -> `Membership` -> `Organization`
- `sessions.active_organization_id` is used only as a current-org selection pointer and never as a standalone access grant
- Billing visibility and audit-log visibility baselines are fixed in RBAC decisions
- Billing is frozen as one current subscription per organization with platform-owned plan catalog records and no multi-subscription hierarchy
- Manual billing mutation remains `Platform Admin` only in MVP; owner and admin are read-only billing roles
- Initial subscription bootstrap is now frozen as a system-owned organization-creation operation that creates exactly one current trial subscription on the platform bootstrap plan
- Billing reads are architecturally pure and must not create subscription state
- The D-101 corrective patch is implemented:
  - organization creation now bootstraps the first subscription in the same transaction
  - the bootstrap binds deterministically to `pln_agency_starter`
  - the bootstrap creates the first `trialing` subscription window and audits plan assignment, trialing status, and trial window creation
  - `GET /billing/subscription`, `GET /billing/entitlements`, and `GET /billing/usage` are pure reads with no lazy initialization side effects
  - legacy organizations missing a subscription now surface a diagnostic read-only state:
    - `subscription = null`
    - `blocking_reason = no_subscription`
    - `usage.subscription_id = null`
    - `usage.plan_id = null`
- Billing lifecycle ownership now distinguishes system-owned lifecycle mutations from `Platform Admin` exception and override actions
- MVP platform-admin billing mutation authority is currently resolved through the internal `PLATFORM_ADMIN_EMAILS` configuration allowlist and still requires active organization membership context
- Billing expiry is a subscription-state change, not a data-deletion mechanism
- Feature entitlements are frozen as derived read models over subscription status plus plan and do not introduce metered billing in MVP
- Meridian MVP money is frozen to a single platform currency:
  - `USD`
  - no organization-level or multi-currency money model exists
- Billing entitlements are implemented as the authoritative server-side evaluation source for authenticated organization-scoped write gating
- Phase 9.2 gating is implemented as server-side enforcement on authenticated organization-scoped write endpoints only; historical reads remain available under the existing RBAC matrix
- Billing inactivity is frozen as read-only application access rather than tenant data deletion or visibility collapse
- Owner/admin billing pages remain readable in all subscription states
- Usage remains informational only and must not be repurposed as a billable usage ledger without a later approved architecture change
- Phase 10.2 security hardening is implemented as centralized middleware:
  - public ingest and public auth routes are rate limited in-process with configurable fixed windows
  - authenticated browser mutation routes require an allowed `Origin` or fallback `Referer` origin
  - safe methods, health, readiness, and public ingest remain exempt from CSRF enforcement
- Phase 11.1 internal operations are frozen as a separate cross-tenant internal support capability and must not inherit tenant-admin semantics
- Phase 11.1 internal operations are implemented as a dedicated read-only module with:
  - `PlatformActor` resolution from authenticated user/session plus the configured `PLATFORM_ADMIN_EMAILS` allowlist
  - no `active_organization_id` requirement
  - no tenant-membership inheritance
  - exact lookup by immutable public ID
  - bounded cross-tenant search and list views for support discovery
- Internal operations are read-only in MVP and must not add impersonation, session takeover, hidden bypasses, or cross-tenant write powers
- `PlatformActor` is frozen as a separate non-tenant actor model for internal operations and must not be merged with `OrganizationActor`
- Every internal lookup must be privileged-access audited
- Privileged-access audits are platform-only and are implemented in separate `internal_audit_logs` storage so they cannot appear in tenant audit screens
- Internal operations must use dedicated read-only internal repositories and bounded minimal search/list projections
- Internal operations must remain inside explicit `/internal/*` endpoint boundaries with no wildcard entity endpoints, no GraphQL/query-DSL surface, and no arbitrary include/expand behavior
- Invite-based team onboarding has been withdrawn from MVP
- `DELETE /memberships/{membership_id}` is excluded from MVP; membership access changes use deactivation
- Direct employee work-account provisioning is implemented for Phase 2.2
- Work-account first-login uses forced password setup before normal access
- Manager assignment is organization-scoped, nullable, membership-based, and limited to one level
- Direct provisioning returns a one-time password-setup token to the acting owner or admin and must be treated as sensitive operational output
- Campaign-level visibility restrictions are withdrawn from MVP and deferred to a future V2 visibility model if later approved
- Publisher duplicate blocking is exact normalized active-name matching within one organization
- Advertiser duplicate blocking is exact normalized active-name matching within one organization
- Offer-assignment conversion visibility and postback controls are deterministic assignment-level percentages and do not change internal financial truth
- OfferAssignment uniqueness is frozen as one non-archived `Offer + Publisher` pair per organization, which also guarantees one active assignment per pair
- Publisher-level postback control is frozen on `PublisherRecord` as `publisher_postback_percent` with default `100`
- Default organization-owned publisher tier settings seed as `40`, `55`, `70`, and `80` for `tier_1` through `tier_4`
- Offer lifecycle is frozen as `draft`, `active`, `paused`, `archived`
- Offer-assignment lifecycle is frozen as `active`, `paused`, `archived`
- Offer ownership is frozen as mandatory `Offer -> AdvertiserRecord`; orphan offers are not allowed
- MVP offer payout architecture is event-based, not single-payout: offers define advertiser event payouts, publishers carry tier assignment, organizations configure tier percentages, and offer assignments can apply event-scoped custom overrides
- Offer event definitions are explicit records with `event_code`, `event_name`, and `advertiser_payout`; custom events are explicit offer-defined records, not free-text conversion values
- `tracking_slug` is frozen as informational only and must never be used as a tracking or attribution key
- Offer and offer-assignment reads are organization-scoped for all five MVP roles; only write permissions remain role-restricted
- OfferAssignment is the sole tracking authority for publisher traffic resolution; tracking must derive tenant, offer, and publisher context from the resolved assignment
- Public click ingest is now wired to assignment-owned opaque tracking tokens and resolves traffic only through the assignment token boundary
- OfferAssignment tracking tokens are assignment-owned opaque routing identities, globally unique, immutable for the life of the assignment, and separate from public record IDs
- OfferAssignment now owns trusted `redirect_url` configuration for public traffic redirection
- Public tracking accepts traffic only for active assignment, active offer, active publisher, and active advertiser state
- Clicks persist immutable `clk_*` public IDs plus resolved business public IDs and attribution-ready request metadata
- Internal click reads are limited to `owner`, `admin`, `manager`, and `analyst`
- Phase 5.2 now enforces the approved long-term click metadata boundary:
  - hashed IP only
  - whitelist-based attribution parameter persistence only
  - approved parameters limited to `sub1`-`sub5` and `utm_*`
  - unknown query parameters are ignored rather than durably persisted
- Conversion attribution is frozen to the chain:
  - tracking token
  - assignment
  - click
  - conversion
- `click_id` may be used as a direct lookup key where applicable, but only inside the same attribution chain
- One click may legitimately produce many conversions when advertiser event identity supports it
- Conversion dedupe must be based on advertiser-scoped external event identity or equivalent idempotency key, not on one-click-one-conversion assumptions
- Conversion public IDs use immutable opaque `cnv_*` identifiers
- Minimum conversion lifecycle is `received`, `finalized`, `rejected`
- Minimum conversion timestamp model is `occurred_at`, `received_at`, `finalized_at`
- `received_at` is mandatory and server-owned; omitted `occurred_at` remains `null`
- Phase 6.2 finalization is synchronous in the request path for MVP
- Meridian MVP supports both advertiser-side postbacks and legacy public conversion callback entrypoints
- `/gpixel` and `/goal` are approved for MVP as separate public inbound conversion surfaces over one shared conversion-ingestion service
- Conversion source never overrides attribution authority, tenant authority, or payout authority
- Minimum conversion click-lookup chain is exact `click_id`, then exact `sub1`-`sub5` matching in priority order
- If `click_id` is supplied but not found, Meridian does not fall through to lower-priority subid lookup
- Conversion dedupe uniqueness is advertiser-scoped:
  - `advertiser_id + external_event_id`
  - or fallback `advertiser_id + idempotency_key`
- `source_surface` does not widen the dedupe scope
- All public conversion-entry surfaces require `advertiser_id` as the MVP source-scoping input
- `utm_*` fields are not attribution lookup keys in MVP
- Valid but unattributable conversions persist as `rejected` with explicit rejection codes
- Duplicate-event outcomes return explicit duplicate results without creating a second conversion row
- Internal conversion reads should follow the existing click-read matrix: `owner`, `admin`, `manager`, `analyst` allowed; `viewer` denied
- Publisher tier assignment is organization-scoped on `PublisherRecord`, and the same publisher may hold different tiers in different organizations
- Publisher postback percentage is organization-scoped on `PublisherRecord` and editable only by `owner` or `admin`
- Tier percentages are organization-owned configurable settings editable only by `owner` or `admin`
- Offer-assignment custom overrides are event-scoped fixed payout amounts; percentage-based overrides are excluded from MVP
- Finalized conversions must snapshot payout inputs and outputs so later tier, advertiser payout, or override changes are never retroactive
- Finalized conversions must snapshot:
  - `advertiser_payout`
  - `publisher_payout`
  - `publisher_payout_source`
  - `publisher_tier`
  - `publisher_tier_percent`
  - nullable `assignment_override_amount`
- Finalized conversions must also snapshot:
  - `external_event_id`
  - `idempotency_key`
  - `source_surface`
- Finalized conversions must also snapshot publisher conversion-visibility and postback outcomes because assignment percentage changes are not retroactive
- Effective postback percent is resolved as `MIN(publisher_postback_percent, assignment_postback_percent)` and finalized conversions must snapshot publisher, assignment, effective percent, and eligibility outcome
- Payout-affecting configuration changes and manual payout-affecting reprocessing require audit logging
- Hidden conversions and suppressed postbacks do not alter internal financial truth
- Manual conversion reprocessing is one-record-at-a-time only in MVP and requires audit logging
- Manual `finalized -> finalized` reprocessing overwrites the current snapshot in place; historical before/after values are preserved through audit logs rather than a separate snapshot-version table
- Phase 7.1 payout architecture is frozen as:
  - zero or one payout row per finalized conversion
  - no payout-row aggregation
  - no payout-row overwrite after approval
  - no non-finalized or rejected conversions in payout batches
  - no partial reconciliation, reversals, or negative payouts in MVP
- Draft payout batches may be deleted before approval; later batch states preserve history permanently
- Once a conversion belongs to a persisted payout row, conversion reprocessing is blocked and later payout adjustment flows must handle corrections
- Payout backend currently implements:
  - preview and creation as manual-only owner/admin operations
  - payout reads for `owner`, `admin`, `manager`, and `analyst`
  - draft deletion only
  - approval, export, and full-batch reconciliation only
- Payout adjustment flows and the minimum payout management UI are implemented
- Payout adjustments are append-only correction records that do not mutate approved/exported/reconciled batches
- Payout adjustments are allowed only after a payout batch leaves draft
- Batch payout reads now separate immutable original publisher totals from adjustment-derived effective publisher totals
- Reporting is frozen as read-only projections over immutable business facts and is not a source-of-truth domain
- Reporting must keep original payout totals, adjustment totals, and effective payout totals separate
- Reporting time ownership is explicit by domain:
  - traffic -> `clicked_at`
  - conversion received/rejected -> `received_at`
  - conversion finalized/financial -> `finalized_at`
  - payout operations -> `approved_at` / `exported_at` / `reconciled_at`
- `event_conversion_rate` is explicitly `finalized_conversion_count / click_count`, may exceed `100%`, and is never artificially capped
- Phase 8.1 reporting is implemented with live authoritative reads, in-process aggregation, CSV export, and simple read-only reporting tables
- Report export jobs, export status entities, asynchronous exports, and queued exports do not exist in MVP
- Phase 8.2 is implemented as UI and query-model refinement on top of the existing report tables
- Report JSON responses are paginated and expose explicit filter, sorting, and pagination metadata
- Direct CSV downloads use the active filters and sorting but intentionally bypass pagination to return the full filtered result set
- Public business entities use entity-prefixed opaque immutable IDs at the API boundary; tracking tokens remain a separate routing-identity class

## Assignment tracking tools

Migration 020 adds per-assignment publisher callback templates and a durable conversion delivery queue. The API process dispatches eligible callbacks when configured. Netlify uses NEXT_PUBLIC_API_BASE_URL for shareable tracking links. Migration 021 moves partner setup into the organization directory. Render needs one stable API-only ENCRYPTION_KEY for HMAC and publisher bearer tokens. Generate 32 random bytes with openssl rand -hex 32 and store the same value on all API instances. Losing or replacing it requires reissuing encrypted credentials. API key mode can run without it. Set TRUSTED_PROXY_CIDRS only to verified ingress networks before relying on forwarded IPs. Otherwise IP checks and rate limits see the direct peer, which may be a shared proxy. Existing advertisers must provision credentials after migration. See API_CONTRACT.md for the rollout and manual verification steps. The tracking simulator is read-only and separate from live redirects and ingestion.

## Traffic review

Migration 022 records automated user agents and bursts on new clicks. Payouts → Traffic review shows flagged clicks, warnings, pending holds and decisions. Owners and admins can release or exclude a pending conversion with a reason. Both payout preview and batch creation omit pending and excluded records. Agency reports retain finalized conversion semantics. See Phase 2.35 for callback holds. Existing finalized conversions and batches are unchanged. Verify trusted proxy networks before relying on IP signals. Rate checks query the last day of clicks per assignment at first finalization. Monitor query latency on high-volume assignments.

## Publisher access 2.35

Migration 023 adds optional accounts linked directly to publisher records and a shared publisher_approved_conversions view. One active session per publisher is supported. Publisher authentication confers no agency membership or agency seat. Owners and admins invite from Publishers, manage read permissions, issue password resets, suspend, resume or disable. Archiving disables access until a fresh invitation. Password setup returns the publisher ID needed for /publisher/login. The initial /publisher page lists approved conversions with expandable details and optional publisher amounts.

On Render, set WEB_ORIGIN to the HTTPS frontend origin, and include that origin in CORS_ALLOWED_ORIGINS when configured. Use a strong SESSION_SECRET. For automatic publisher mail set RESEND_API_KEY and PUBLISHER_EMAIL_FROM to a Resend API key and verified sender. Without both settings the initiating owner or admin receives a single-use link to share securely with the intended recipient. Mail errors require a new link. Do not log or publish links. This configuration applies only to publisher mail.

Phase 2.35 supersedes the Phase 2.3 callback policy. Pending and excluded traffic reviews suppress publisher access and callback dispatch. Previously delivered callbacks cannot be recalled. On release, only eligible conversions enter delivery, subject to current destination settings. The agency ledger and payout calculations keep their existing independent rules.

## Publisher workspace 2.36

/publisher now opens the publisher performance dashboard. /publisher/offers lists assigned campaigns, /publisher/offers/:assignmentId shows campaign details and builds tracking links, and /publisher/conversions retains approved conversion history. All portal pages share publisher navigation and authentication. The dashboard supports 7, 30 and 90 UTC calendar days through the present, with total clicks, approved conversions, conversion rate, earnings, EPC, daily charts and top offers.

Publisher conversion and earnings permissions apply to aggregates as well as record details. Historical earnings use the saved publisher financial snapshot. Campaign event rates show current tier or assignment payouts without exposing advertiser revenue or the agency percentages. Assignment and offer statuses control whether the portal exposes the tracking path. Existing tracking-route behavior still governs delivery. No additional migration beyond 023 is needed for 2.36.

## Publisher operations 2.37 and 2.38

Migration 024 adds optional publisher postback management and retries, plus report and CSV permissions. Owners and admins configure these in Publishers → Publisher portal. Postback management and retries start disabled. Reports and downloads start enabled, subject to existing conversion and earnings permissions.

The Postbacks page manages a publisher-owned default, sends a sample test and lists delivery results for approved conversions. Agency-created defaults (including existing defaults at migration) remain protected. An agency must clear its default before a publisher can create one. Assignment overrides remain agency-controlled. Publisher writes use the agency subscription entitlement. Tests allow five attempts per minute per publisher per API instance. Other writes allow thirty. Permission changes disabling earnings clear publisher-owned payout-macro URLs and cancel pending inherited delivery snapshots.

Reports offer performance, click details and approved conversion details, with inclusive UTC date filters, assignment-owned offer selection and exact Sub ID or UTM filters. Performance can group by day, offer or any supported attribution parameter. Summary totals cover all matching data. CSV downloads apply the same filters and permissions and are limited to 10,000 rows. Larger exports require narrower filters. Device and geographic enrichment are not available in this phase.

## Publisher finance 2.39

Migration 025 adds a payments permission, publisher_finance_lines, and immutable agency payment confirmations with per-payout amount snapshots. Publishers access /publisher/earnings, /publisher/payments and /publisher/payments/:batchId. All amounts, counts and statement lines derive from publisher_approved_conversions. Financial access requires conversions, earnings and payments permissions. CSV statements additionally require export_reports and have a 10,000-line limit.

Agency owners/admins can now use the existing preview, draft creation, approval, export and reconciliation APIs from Payouts. Once a batch is reconciled, Confirm completed payment records an external payment date and internal reference. It requires acknowledgement that payments to all publishers in the batch have been completed. Confirmation is an agency attestation and executes no transfer. Approval, export, reconciliation and historical reconciled batches alone never count as confirmed payments.

Confirmed amounts are frozen. Later append-only adjustments change current net earnings and signed balance without changing confirmation history. A negative balance is a credit to reconcile with the agency. Pending/rejected/hidden conversions, other publishers, agency references, advertiser amounts and internal adjustment reasons remain excluded from publisher statements. Existing dashboard approved earnings retain their original conversion meaning. The new finance pages additionally show adjustments and settlement progress.

## Campaign operations 2.42–2.44

Migration 026 adds optional attribution windows and first/last matching-click selection, agency conversion decisions and campaign delivery controls. Existing campaigns keep strict attribution, automatic business approval and unrestricted targeting. Explicit click IDs remain authoritative. First/last matching applies only to shared Sub ID references within one offer; it is not a visitor identity or cookie system. Windows check server receipt age and event chronology, allowing five minutes of future event clock skew. Saved financial amounts, percentage decisions and attribution metadata remain stable on approved finalized records.

/conversions provides agency search, filters, inspection, approval history, bulk approval/rejection, reprocessing, filtered CSV exports and CSV reconciliation previews. Reconciliation matches existing records only; it never creates conversions or bypasses intake checks. Owners/admins make business decisions. Managers/analysts can read. Any payout reservation locks approval changes; committed corrections use existing adjustments. Publisher visibility, finance, reports and callbacks now use the approval-aware publisher_approved_conversions_v2 and publisher_finance_lines_v2 views. Earlier views are retained for migration compatibility and are no longer used by application queries. Publisher selection still requires both saved percentage booleans and an eligible traffic review state, independently of callback delivery success.

Offers → Attribution and campaign controls manages attribution, manual approval, fallback, expiry, targeting and advertiser revenue budgets in USD. Assignments → Assignment limits and link expiry adds per-assignment conversion caps. Existing offer caps/schedules and advertiser monthly budgets are now enforced. Managers can change routing and limits; only owners/admins change the manual approval requirement. Pending finalized conversions reserve capacity; business rejection releases it. Capacity uses the conversion receipt's UTC day/month, including upper period bounds during historical reprocessing. Advertiser locks serialize intake, capacity changes, approval and payout reservation. Unrestricted campaigns bypass capacity aggregate scans.

New clicks record coarse user-agent device, OS and browser categories. Publisher reports can filter/group by these plus country; raw IP and user-agent text stay private. Geographic targeting requires an API-only TRUSTED_COUNTRY_HEADER and verified TRUSTED_PROXY_CIDRS. The trusted ingress must overwrite or strip client-supplied copies of that header. Leave it unset until the deployment provides this guarantee; unknown country fails closed for country-restricted campaigns. Device/source targeting uses client-controlled signals and does not establish traffic authenticity. Fallbacks route unavailable traffic without recording an accepted click; recent denial reasons are visible in campaign controls. Advanced fraud prevention remains the next separate phase.

## Agency fraud controls

Migration 027 adds organization-owned fraud policies and exact-IP/source block rules, immutable conversion assessment snapshots and scored evidence on traffic reviews. /fraud provides a dedicated workspace page with the current policy, denial totals for the last 24 hours, rule management and the existing review queue. Owners/admins configure and decide; managers/analysts read; all writes use subscription entitlement and tenant scope from the session. Settings require a complete policy and its last-read revision; concurrent changes return a conflict rather than overwriting another administrator's edits.

Default thresholds preserve Phase 2.3 behavior. Review mode holds at the configured risk score, while monitor mode records warnings without automatic holds or click blocking. Checks cover automated clients, IP bursts, short/long receipt latency, high distinct-click conversion rates and an optional conversion count per click/event. The optional repeat limit starts disabled because legitimate purchases can recur. All event checks retain advertiser authentication and event-id idempotency. A signature authenticates the partner; it does not establish purchase or play authenticity.

Explicit exact-IP and utm_source blocks stop new accepted clicks in review mode, using the existing fallback or 404 and recording a denial. Monitor mode admits them and captures block signals. IP rules normalize IPv4/IPv6 and store only a keyed digest plus the administrator's label; no automatic address echo appears in API or audit responses. Existing click IP hashes remain unchanged for historical burst detection. New clicks additionally save a canonical block fingerprint. IP rules require a stable SESSION_SECRET; rotation requires re-entering rules. Configure verified TRUSTED_PROXY_CIDRS at the platform ingress before relying on forwarded addresses. No per-advertiser or per-publisher environment variables are introduced.

First successful finalization snapshots policy revision, settings, score, weights, latency, cohort counts, repeated-event count and matched rule IDs. Clean assessments are also saved. Reprocessing finalized records, approval, delivery retry and policy edits preserve assessments and percentage selections. Fraud holds/exclusions remain independent of business approval and committed payouts. Release still requires publisher percentage selection and business approval before portal visibility or callbacks. Fraud exclusion does not rewrite the advertiser ledger or release campaign capacity; business rejection is the separate operation for that. External proxy/VPN reputation, device identity and advertiser-signed purchase/video evidence remain future extensions.

## Fraud operations expansion

Migrations 028–030 add field-level publisher/offer fraud overrides, agency-imported advertiser event evidence, risk analytics, in-app alerts and stronger review operations. The Fraud prevention page now has Overview, Agency policy, Policy overrides, Advertiser verification and Review queue sections. Publisher summaries show flagged event rates, pending/excluded counts, missing verification and average flagged scores. Reports group by publisher, offer or UTM source over 7/30/90 UTC days; counts represent finalized events, not unique users.

Resolve policy as agency → publisher → offer. Owners/admins manage partial overrides with optimistic versions; empty settings restore inheritance. Configuration validates inherited combinations under an organization lock, including unassigned targets and newly created assignments. Click and conversion assessments save effective source revisions. Existing assessments, saved financial amounts and percentage selections remain unchanged when policies change.

Verification is opt-in per offer event. Owners/admins choose recorded event, USD transaction value or video completion requirements. Advertiser-authenticated intake can supply transaction_amount/currency and play_seconds/video_seconds; these transaction values are separate from commission payouts. First finalization freezes the requirement and original payload. Required events stay pending until an administrator imports matching advertiser records. Matching requires advertiser, external transaction ID, event and click; amount/currency and video evidence are checked when required. Event IDs remain idempotent, so retries never replace original claims.

Receipt CSVs are previewed and revalidated on import, with at most 100 rows per upload. Every click must belong to the advertiser and active tenant. Imports are immutable and auditable by reference and importing user; identical records are idempotent, conflicting replacements are rejected. Matching unresolved conversions are rechecked under advertiser locks. Evidence is agency-supplied advertiser data, not independent proof of payment or play completion. No external advertiser/payment API or paid reputation service is called.

All publisher projections and callback eligibility now use publisher_approved_conversions_v3 and publisher_finance_lines_v3. Payout creation also requires verification_state not_required or verified. Existing approval, percentage and fraud gates remain mandatory. Fraud release/business approval cannot bypass verification; legacy conversions and committed payout/payment snapshots are not backfilled. Agency financial facts and campaign capacity keep their existing separate semantics. Conversions supports a verification filter and detailed match reason/reference.

In-app alerts cover pending review backlog (25+), new review volume (10+ this UTC hour), accepted-click spikes (50+ and at least 3× the prior UTC 15-minute bucket), and mismatched/rejected records (5+). Owners/admins receive an agency notice while working in the app. Acknowledgements are audited, idempotent and scoped to a specific alert window; they do not change conversions. There is no email/webhook delivery or automatic publisher suspension.

The review queue filters by partner, offer, signal, score, exact conversion/click/transaction ID and inclusive UTC dates. CSV evidence exports are capped at 10,000 rows and escape spreadsheet text. Owners/admins can release or exclude up to 100 selected pending reviews atomically, with a reason and stable advertiser/conversion locks. A stale, missing or payout-reserved member prevents the whole batch from changing. Single-record decisions share those checks.

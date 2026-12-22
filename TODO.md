# Meridian TODO

## Phase 0 - Project Foundation

### 0.0 Repository Initialization

- [x] Read `AGENTS.md`
- [x] Initialize git repository
- [x] Create approved top-level folder structure
- [x] Create missing state files
- [x] Capture initial project context and architecture decisions

### 0.1 Workspace Bootstrap

- [x] Define root workspace and package manager strategy
- [x] Create root package manifest and workspace configuration
- [x] Create shared TypeScript baseline configuration
- [x] Create shared linting and formatting baseline
- [x] Create environment variable strategy for local, development, staging, and production

### 0.2 Runtime Skeleton

- [x] Create `apps/web` runtime skeleton as Next.js presentation layer only
- [x] Create `apps/api` runtime skeleton as Node.js business API
- [x] Create `apps/worker` runtime skeleton for async processing
- [x] Define shared contracts package structure
- [x] Define shared logging and error-handling conventions

### 0.3 Delivery Baseline

- [x] Define test runner strategy across apps and shared packages
- [x] Define CI validation stages
- [x] Define deployment stage expectations for web, api, and worker
- [x] Define health and readiness endpoint contract entries
- [x] Define repository bootstrap verification checklist

## Phase 1 - Authentication and Organizations

### 1.1 Auth Core

- [x] Define auth request and response contracts in `API_CONTRACT.md`
- [x] Implement user signup flow
- [x] Implement email verification flow
- [x] Implement login and logout flow
- [x] Implement password reset request and completion flow
- [x] Implement password-reset infrastructure with abstract email delivery and safe dev/test reset-link exposure
- [x] Implement email verification delivery with abstract email delivery and safe dev/test verification-link exposure
- [x] Support opt-in browser console verification for isolated staging signups
- [x] Add auth unit and integration tests
- [x] Add private Platform Admin seed utility for verified operator accounts

### 1.2 Organization Onboarding

- [x] Define organization onboarding contracts in `API_CONTRACT.md`
- [x] Implement organization creation flow
- [x] Implement organization listing and selection flow
- [x] Implement active organization resolution in API session context
- [x] Implement onboarding UI flow in `apps/web`
- [x] Add onboarding integration and E2E coverage

## Phase 2 - User Management and RBAC

### 2.1 Membership and Roles

- [x] Define membership and role contracts in `API_CONTRACT.md`
- [x] Implement membership model and role checks
- [x] Implement member list and member detail endpoints
- [x] Implement role update and membership deactivate flows
- [x] Implement team management UI
- [x] Add RBAC integration and security tests

### 2.2 Admin-Provisioned Work Accounts and Team Administration

- [x] Redesign Phase 2.2 contract away from invites and toward direct employee account provisioning
- [x] Define owner/admin employee account creation rules in `API_CONTRACT.md`
- [x] Define first-login password-reset enforcement for admin-created work accounts
- [x] Define manager assignment rules for employee creation and reassignment
- [x] Define user removal from a manager's team
- [x] Add unauthorized access regression tests for account provisioning and team assignment flows

### 2.3 Executive Assignment Visibility Review

- [x] Withdraw campaign-level visibility restrictions from MVP
- [x] Remove single-viewer offer visibility from the active MVP backlog
- [ ] Future V2 only: define many-to-many `offer_visibility_assignments` if executive-specific campaign visibility is later approved

## Phase 3 - Publisher and Advertiser Management

### 3.1 Publisher Records

- [x] Define publisher contracts in `API_CONTRACT.md`
- [x] Implement publisher create, list, detail, update, archive, and restore
- [x] Implement publisher list and form screens
- [x] Add publisher validation and tenant-isolation tests

### 3.2 Advertiser Records

- [x] Define advertiser contracts in `API_CONTRACT.md`
- [x] Implement advertiser create, list, detail, update, archive, and restore
- [x] Implement advertiser list and form screens
- [x] Add advertiser validation and tenant-isolation tests

## Phase 4 - Offer Management

### 4.1 Offer Core

- [x] Define offer contracts in `API_CONTRACT.md`
- [x] Implement mandatory `Offer -> AdvertiserRecord` ownership and advertiser-scoped offer uniqueness
- [x] Implement advertiser-specific offer event definitions for MVP conversion types
- [x] Implement explicit offer-defined custom events with unique per-offer `event_code`
- [x] Keep `tracking_slug` informational only and non-authoritative for attribution
- [x] Implement offer create, list, detail, update, activate, pause, resume, archive, and restore
- [x] Implement offer management UI
- [x] Add offer validation, tenant-isolation, contract, integration, security, and E2E coverage

### 4.2 Offer Assignment and Controls

- [x] Define offer-assignment contracts in `API_CONTRACT.md`
- [x] Implement offer assignment create, list, detail, update, archive, restore, pause, and resume
- [x] Enforce one non-archived assignment per `Offer + Publisher` pair
- [x] Reserve `OfferAssignment` as the sole tracking authority by generating assignment-owned opaque tracking links
- [x] Remove withdrawn MVP viewer-specific offer visibility from implemented offers and offer-assignment reads
- [x] Implement publisher tier assignment and organization-configurable tier percentage support
- [x] Implement publisher-level `publisher_postback_percent` on `PublisherRecord` with owner/admin-only edit permissions
- [x] Implement event-scoped custom publisher payout overrides with frozen resolution order
- [x] Implement assignment-level conversion visibility and postback percentage controls
- [x] Resolve effective postback percent as `MIN(publisher_postback_percent, assignment postback_percent)`
- [x] Implement tracking-link generation
- [x] Implement assignment screens and linking UI
- [x] Add assignment validation and publisher-linkage tests

## Phase 5 - Tracking Infrastructure

### 5.1 Click Ingestion

- [x] Define tracking contracts in `API_CONTRACT.md`
- [x] Harden assignment tracking-token handling for public click ingest while keeping tracking tokens separate from public record IDs
- [x] Implement public click ingestion and redirect handling through assignment-owned tracking tokens
- [x] Implement click persistence and request correlation
- [x] Implement internal click list and detail reads
- [x] Add click ingestion integration and security tests

### 5.2 Tracking Hardening

- [x] Implement tracking validation and malformed request handling
- [x] Replace durable raw IP storage with approved hashed-IP persistence boundary
- [x] Replace durable raw query persistence with approved attribution-parameter whitelist
- [x] Persist only approved attribution parameters: `sub1`-`sub5` and `utm_*`
- [ ] Implement rate-limiting or abuse-control hooks for public click routes
- [ ] Implement tracking diagnostics and operational logging conventions
- [x] Keep click persistence aligned with the frozen conversion-attribution chain: tracking token -> assignment -> click -> conversion
- [x] Add tracking regression coverage

## Phase 6 - Conversion Processing

### 6.1 Conversion Intake

- [x] Define conversion contracts in `API_CONTRACT.md`
- [x] Freeze public conversion source support for advertiser postbacks plus legacy public `/gpixel` and `/goal`
- [x] Freeze the minimum click lookup chain and conversion event-identity boundary
- [x] Freeze the minimum rejection reason inventory and timestamp ownership model
- [x] Freeze advertiser-scoped dedupe uniqueness and ambiguous lookup rejection rules
- [x] Implement public conversion ingest endpoint
- [x] Implement `/gpixel` and `/goal` as thin public aliases over one shared conversion-ingestion service
- [x] Implement advertiser source validation for conversion ingest
- [x] Implement conversion persistence and status model
- [x] Enforce advertiser-scoped external event identity or idempotency-key dedupe
- [x] Persist `received_at` and advertiser-supplied `occurred_at` where available
- [x] Add conversion intake integration and security tests

### 6.2 Attribution and Reprocessing

- [x] Implement click-to-conversion attribution flow
- [x] Implement conversion dedupe and idempotency rules
- [x] Support one-click-to-many-conversions where advertiser event identity permits it
- [x] Keep conversion source non-authoritative and resolve attribution only through tracking token -> assignment -> click -> conversion, or `click_id` where applicable
- [x] Persist rejected conversions for `click_not_found`, `unknown_event_type`, and `attribution_conflict`
- [x] Implement immediate synchronous finalization in the ingest path
- [x] Snapshot finalized advertiser payout, publisher payout, publisher payout source, publisher tier, publisher tier percent, and nullable assignment override amount
- [x] Snapshot finalized conversion visibility percent and publisher-visibility outcome
- [x] Snapshot finalized publisher postback percent, assignment postback percent, effective postback percent, and postback eligibility outcome
- [x] Snapshot finalized conversion identity set: `offer_assignment_id`, `click_id`, `offer_id`, `publisher_id`, `advertiser_id`, `event_type`
- [x] Persist finalized immutable source diagnostics: `external_event_id`, `idempotency_key`, and `source_surface`
- [x] Set `finalized_at` only when attribution and financial outcomes are locked
- [x] Implement manual conversion reprocess endpoint with one-record-at-a-time operational boundaries
- [x] Preserve manual finalized-to-finalized history through audit logs while overwriting the current snapshot in place
- [ ] Implement conversion management UI
- [ ] Add golden-data tests for attribution and payout behavior

## Phase 7 - Payout System

### 7.1 Payout Calculation

- [x] Freeze payout entity, lifecycle, duplicate-payment, and immutability architecture
- [x] Freeze payout interaction rules with manual conversion reprocessing
- [x] Freeze zero-or-one payout-row-per-finalized-conversion safety boundary with database-level uniqueness
- [x] Define payout contracts in `API_CONTRACT.md`
- [x] Implement payout batch preview and creation
- [x] Implement payout line-item calculation
- [x] Implement payout list and detail reads
- [x] Add payout calculation integration coverage
- [x] Add payout golden-data tests

### 7.2 Approval, Export, and Reconciliation

- [x] Implement payout batch approval flow
- [x] Implement payout export flow
- [x] Implement payout reconciliation flow
- [x] Review and freeze payout adjustment architecture
- [x] Implement payout adjustment flow
- [x] Implement payout management UI
- [x] Add payout adjustment history UI
- [x] Add payout adjustment golden-data fixtures
- [x] Add finance workflow regression tests
- [x] Reject payout adjustments on draft batches
- [x] Expose original versus effective payout batch totals
- [x] Extend payout-adjustment failed-attempt audit coverage for validation and RBAC denials

## Phase 8 - Reporting System

### 8.1 Reporting Read Models

- [x] Review and freeze reporting architecture
- [x] Define reporting contracts in `API_CONTRACT.md`
- [x] Implement reporting aggregates and read models
- [x] Implement reporting endpoints: traffic, conversions, financial, and payout batches
- [x] Implement read-only reporting metrics for clicks, unique clicks, conversion status counts, payout totals, adjustment totals, effective payout totals, and explicit event conversion rate semantics
- [x] Implement reporting time-bucket handling for `clicked_at`, `received_at`, `finalized_at`, and payout batch lifecycle timestamps
- [x] Implement simple read-only reporting table screens
- [x] Implement CSV-only report export on reporting endpoints
- [x] Add report aggregation validation and golden-data tests

### 8.2 Reporting UI and Exports

- [x] Implement report date-range, bucket-selection, and dimension-selection filters
- [x] Implement report-table column sorting UI
- [x] Implement report-table pagination with page size and page navigation
- [x] Add reporting filter, sorting, pagination, CSV, and deterministic golden-data tests

## Phase 9 - Billing and Entitlements

### 9.1 Subscription State

- [x] Review and freeze MVP billing and subscription architecture
- [x] Define billing contracts in `API_CONTRACT.md`
- [x] Implement subscription read and platform-admin mutation flows
- [x] Implement plan catalog exposure
- [x] Implement owner/admin billing read views in `apps/web`
- [x] Add billing integration tests
- [x] Align billing bootstrap and lifecycle ownership with `D-101` and `D-102` by moving first-subscription creation to organization creation, keeping billing reads pure, and reserving `PATCH /billing/subscription` for exception handling

### 9.2 Entitlements and Usage

- [x] Implement entitlement evaluation from subscription status plus assigned plan
- [x] Implement server-side entitlement gating on authenticated organization-scoped write endpoints
- [x] Preserve read-only historical access and owner/admin billing reads for inactive subscription states
- [x] Keep public click and conversion ingest outside the Phase 9.2 billing-gating boundary
- [x] Keep organization-scoped usage informational only and non-billable
- [x] Implement server-side feature gating hooks
- [x] Implement billing usage UI
- [x] Add entitlement and inactive-subscription gating tests

## Phase 10 - Audit and Security

### 10.1 Audit Trail

- [x] Define audit contracts in `API_CONTRACT.md`
- [x] Implement audit record writes for sensitive actions
- [x] Add audit coverage for tier changes, advertiser event payout changes, custom override changes, and payout-affecting reprocessing
- [x] Add audit coverage for manual conversion reprocessing attempts and finalized snapshot replacements
- [x] Implement audit log list and detail reads
- [x] Implement audit log UI
- [x] Add audit coverage tests

### 10.2 Security Hardening

- [x] Implement configurable auth and public-route rate limiting
- [x] Implement failed-login and password-reset throttling
- [x] Implement centralized security middleware for rate limiting, throttling, and CSRF validation
- [x] Implement trusted-origin CSRF protection for authenticated browser mutation routes
- [x] Add tenant-isolation and security regression coverage for auth, tracking, billing, and authenticated mutation paths

## Phase 11 - Admin and Operations

### 11.1 Internal Operations

- [x] Define internal admin and operations requirements
- [x] Freeze the platform-operator model, internal lookup surface, and privileged-access audit boundary
- [x] Freeze the PlatformActor boundary, privileged-access audit visibility rules, internal repository boundary, and bounded internal search/pagination rules
- [x] Freeze the internal endpoint namespace and bounded response-shape rules
- [x] Implement internal lookup and operational support endpoints
- [x] Implement admin and operations UI surfaces
- [x] Add privileged-access audit coverage

## Phase 12 - Production Readiness

### 12.1 Release Readiness

- [ ] Finalize CI validation gates
- [ ] Finalize deployment and rollback procedures
- [ ] Finalize backup and restore verification steps
- [ ] Finalize monitoring and alerting expectations
- [x] Configure Netlify frontend and Railway API deployment settings
- [x] Remove the fixed API hostname from Netlify builds
- [x] Normalize API URLs for login and subsequent requests
- [x] Route Dashboard to the current workspace and avoid admin-only requests at login
- [x] Add daily dashboard metrics, period filters and agency shortcuts
- [x] Refresh payouts, reports, billing, audit and internal operations for desktop and mobile
- [x] Restrict the Internal navigation and console to platform administrators
- [x] Show Organizations above Dashboard in workspace navigation
- [x] Add optional partner and offer fields with validation, persistence and audit coverage
- [x] Complete Phase 1 profile search and external campaign references
- [x] Phase 1.1 advanced profiles, manager assignment, tags, filters, column controls, CSV tools and offer duplication
- [x] Phase 2 tracking links, redirect macros, advertiser templates and authentication, publisher callbacks, delivery history and isolated simulator
- [x] Partner integrations 2.1 and 2.2 — organization-managed callbacks, credential lifecycle, HMAC, replay prevention, IP restrictions and delivery controls
- [x] Phase 2.3 — click and conversion signals, payout holds, review queue and audited decisions
- [x] Publisher access 2.35 — agency invitations, publisher authentication, permissions and approved conversion details
- [x] Publisher dashboard and assigned offers (2.36)
- [x] Publisher postback controls, permission grants, tests and delivery retries (2.37)
- [x] Publisher reports, UTC date and attribution filters, and CSV exports (2.38)
- [x] Publisher earnings, payment history, agency confirmation and CSV statements (2.39)
- [x] Attribution windows and first/last matching-click selection (2.42)
- [x] Conversion review, audited business decisions, CSV reconciliation and publisher approval gating (2.43)
- [x] Campaign caps, budgets, expiry, fallback, targeting and coarse device/geographic reporting (2.44)
- [x] Agency fraud policies, monitor/review mode, exact-IP/source blocks, repeat-event checks and scored evidence
- [x] Dedicated fraud prevention UI with audited settings, tenant isolation and existing payout/portal/callback gates
- [x] Offer/publisher fraud overrides with validated inheritance and revision snapshots
- [x] Advertiser event evidence rules, immutable receipt previews/imports and transaction/video matching gates
- [x] Fraud analytics, publisher/source quality summaries and audited in-app alerts
- [x] Filtered review queue, bounded evidence CSV exports and atomic bulk decisions
- [ ] Optional fraud extensions: external reputation providers, direct advertiser/payment connectors and external alert delivery
- [x] Refresh onboarding, team, advertiser, publisher, offer and assignment pages with responsive lists and editor panels
- [x] Keep hooks consistent across login navigation and proxy session requests through the frontend origin
- [x] Configure production CORS allowlist for `meridian.rovminds.com` and `track.meridian.rovminds.com`
- [ ] Run end-to-end bootstrap and staging verification checklist

## State File Discipline

- [ ] Keep `PROJECT_CONTEXT.md` aligned with implementation state
- [ ] Keep `DECISIONS.md` aligned with approved tradeoffs
- [ ] Keep `API_CONTRACT.md` aligned with approved API design
- [ ] Keep `TODO.md` aligned with real execution status

## Frontend Tooling Follow-Up

- [x] Resolve the Next.js ESLint plugin warning before substantial frontend development begins
- [x] Implement the shared web shell, reusable UI foundation, and pre-Phase-12 frontend professionalization slice
- [x] Professionalize the public marketing site navigation with desktop dropdown and mega-menu behavior

## Approval Gate

- [x] Receive approval before starting Phase 0.2 runtime skeleton work
- [x] Receive approval before starting Phase 0.3 delivery baseline work
- [x] Receive review approval before starting Phase 1 implementation
- [x] Receive review approval before starting Phase 1.2 organization onboarding work
- [x] Receive review approval before starting Phase 2.1 membership and RBAC work
- [x] Receive review approval before starting redesigned Phase 2.2 work-account provisioning and team administration work

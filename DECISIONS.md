# Meridian Decisions

## D-001: Product Scope Freeze

- Status: Approved
- Meridian MVP is an agency SaaS only
- Publisher and advertiser platform concepts are excluded from MVP

## D-002: Tenant Model

- Status: Approved
- `Organization` is the root tenant
- All operational data is owned by and scoped to a single organization

## D-003: Architecture Separation

- Status: Approved
- `Next.js` is the frontend presentation layer
- `Node.js` API owns all business logic and authorization
- No Next.js fullstack business implementation
- Async processing runs in a separate worker

## D-004: Repository Strategy

- Status: Approved
- Meridian uses a monorepo
- Top-level structure:
  - `apps/web`
  - `apps/api`
  - `apps/worker`
  - `packages/contracts`
  - `tests`
  - `infra`
  - `scripts`

## D-005: API Contract First

- Status: Approved
- `API_CONTRACT.md` is the single source of truth for API behavior
- Development order:
  - Requirement
  - API contract
  - Backend
  - Frontend
  - Testing

## D-006: MVP Support Entities

- Status: Approved
- The MVP domain includes the following support entities in addition to business records:
  - `Session`
  - `AuthChallengeToken`
  - `OfferAssignment`
  - `PayoutBatch`
  - `ReportAggregate`

## D-007: Bootstrap Guardrail

- Status: Approved
- Phase 0 may initialize repository structure, state files, and project scaffolding
- Phase 0 must not implement business features, business modules, or authentication workflows

## D-008: Workspace Package Manager

- Status: Approved
- Meridian uses `npm` workspaces for MVP bootstrap
- Workspace roots:
  - `apps/*`
  - `packages/*`
- Reason:
  - simplest supported monorepo path for the current team size
  - low bootstrap overhead
  - enough structure for separated web, api, worker, and shared contracts

## D-009: Shared Configuration Baseline

- Status: Approved
- Root bootstrap includes:
  - shared `tsconfig.base.json`
  - root ESLint baseline
  - root Prettier baseline
  - root `.editorconfig`
  - root `.gitignore`
- These files define repository-wide defaults only
- App-specific runtime configuration remains Phase 0.2 work

## D-010: Environment Strategy Baseline

- Status: Approved
- Environment shape is defined in root `.env.example`
- Secret-bearing values are placeholder-only and never committed with real values
- Frontend may consume only public configuration values
- API and worker own sensitive runtime configuration

## D-011: Runtime Skeleton Boundary

- Status: Approved
- `apps/web` may contain presentation routing, layout, and UI shell code only
- `apps/api` owns server runtime, operational routes, request context, and error handling
- `apps/worker` owns async runtime bootstrap only in Phase 0.2
- No business modules or authentication flows are implemented in this phase

## D-012: Bootstrap Logging and Error Conventions

- Status: Approved
- API and worker logs use structured JSON output
- API responses use the contract-aligned error envelope shape
- Request correlation starts with `x-request-id`
- These are baseline conventions and may be extended in later phases without changing ownership boundaries

## D-013: Phase 0.3 Delivery Baseline

- Status: Approved
- Delivery baseline includes:
  - source-file linting
  - direct TypeScript validation
  - workspace build validation
  - integration checks for operational endpoints
  - contract checks for operational endpoints
  - CI workflow baseline in `.github/workflows/ci.yml`

## D-014: Bootstrap Test Execution Strategy

- Status: Approved
- Bootstrap integration and contract tests execute as direct Node scripts
- Reason:
  - the current Windows sandbox blocks Node subprocess patterns used by `node:test` and `tsx`
  - direct executable checks are reliable in this environment
- This is a Phase 0 delivery decision only and may be upgraded to a richer test runner later

## D-015: TODO Scope

- Status: Approved
- `TODO.md` tracks the full approved implementation backlog through Phase 12
- Completed work remains checked off in place
- Future phases remain pending until explicitly started and approved

## D-016: Phase 1.1 Auth Core Scope

- Status: Approved
- Phase 1.1 implements auth core only:
  - signup
  - email verification
  - login
  - logout
  - current session
  - password reset request
  - password reset completion
- Organization onboarding, multi-session management, and change-password remain outside Phase 1.1
- Reason:
  - keeps the first auth slice aligned with the approved roadmap
  - avoids pulling Phase 1.2 organization work into the auth foundation

## D-017: Auth Test Database Strategy

- Status: Approved
- Production runtime continues to execute SQL migrations through the migration runner
- Auth unit, integration, and contract tests seed the auth schema directly into `pg-mem` and start the runtime with `skipMigrations: true`
- Reason:
  - `pg-mem` is unstable on the repeated migration bootstrap path used by the runtime
  - direct schema seeding keeps Phase 1.1 verification deterministic without changing production behavior

## D-018: Accepted MVP Security Debt

- Status: Approved
- The following controls are intentionally deferred and tracked as accepted technical debt for MVP:
  - CSRF protection
  - rate limiting
  - login throttling
  - password reset throttling
  - audit logging
- Reason:
  - Phase 1 focuses on establishing the tenant-safe auth and onboarding foundation first
  - these controls remain mandatory follow-up work and are already represented in later roadmap phases

## D-019: Password Hashing Strategy

- Status: Approved
- `bcryptjs` with 12 rounds remains the approved MVP password hashing implementation
- `Argon2id` is the preferred future password hashing strategy once the platform is ready to absorb the migration and operational complexity
- Reason:
  - keeps the current auth slice simple and stable
  - records the intended stronger long-term hashing direction without changing the MVP gate

## D-020: Tenant Access Source of Truth

- Status: Approved
- Tenant access is derived only through the chain:
  - `User` -> `Membership` -> `Organization`
- `Session.active_organization_id` may hold the user's current org selection, but it never grants access by itself
- Every org-scoped request must validate both:
  - an authenticated session
  - an active membership linking the session user to the target organization
- `user.organization_id` shortcuts are prohibited
- Reason:
  - preserves a single source of tenant access truth
  - prevents accidental bypass of membership validation in later phases

## D-021: Browser-to-API Session Transport

- Status: Approved
- The Next.js presentation layer calls the Node API directly for onboarding and auth-adjacent flows
- The API allows credentialed browser requests only from the configured web origin
- Reason:
  - preserves the separated frontend/backend architecture
  - avoids introducing a Next.js backend-for-frontend layer during MVP

## D-022: Active Organization Session Semantics

- Status: Approved
- `sessions.active_organization_id` stores the current organization selection for a specific authenticated session
- It is a convenience pointer only
- It never replaces membership validation
- If the stored selection no longer resolves through an active membership, the API clears it and returns no current organization
- Reason:
  - keeps current-org behavior explicit and tenant-safe
  - avoids stale session state turning into an implicit access grant

## D-023: MVP RBAC Baseline

- Status: Approved
- Fixed role inventory:
  - `owner`
  - `admin`
  - `manager`
  - `analyst`
  - `viewer`
- Role hierarchy:
  - `owner` > `admin` > `manager` > `analyst` > `viewer`
- Permission boundaries:
  - `viewer`
    - read-only access to allowed organization-scoped data
  - `analyst`
    - viewer permissions
    - reporting and export reads where later modules allow them
  - `manager`
    - analyst permissions
    - operational CRUD for non-financial business records in later phases
  - `admin`
    - manager permissions
    - team administration
    - organization administration except owner-only actions
  - `owner`
    - full tenant authority
    - ownership-sensitive actions
- Membership status:
  - `active`
  - `deactivated`
- Membership deactivation removes organization access immediately
- Custom roles are intentionally excluded from MVP
- Runtime role inheritance is intentionally excluded from MVP
- Reason:
  - fixed roles and a static policy map are the simplest safe RBAC model for the approved MVP

## D-024: Owner and Membership Safety Rules

- Status: Approved
- Every organization must always have at least one active `owner`
- The system must block:
  - demoting the last active owner
  - deactivating the last active owner
  - removing the last active owner
- Only `owner` can assign or remove `owner`
- Only `owner` can assign or remove `admin`
- `admin` may manage only `manager`, `analyst`, and `viewer` memberships
- Self-role changes and self-deactivation are disallowed in MVP
- Reason:
  - these rules minimize privilege-escalation edge cases while keeping team management usable

## D-025: Billing Permission Baseline

- Status: Approved
- Billing visibility:
  - `owner`: allowed
  - `admin`: allowed
  - `manager`: denied
  - `analyst`: denied
  - `viewer`: denied
- Billing-related organization settings:
  - `owner`: allowed when those settings are implemented
  - `admin`: denied
  - `manager`: denied
  - `analyst`: denied
  - `viewer`: denied
- Subscription or plan mutation:
  - remains `Platform Admin` only until a full customer-facing billing workflow is implemented
- Reason:
  - owner-level billing read/write is reasonable for future customer billing UX
  - subscription-state mutation is too sensitive to expose to tenant users before billing flows, reconciliation, and entitlement controls exist

## D-026: Audit Log Access Baseline

- Status: Approved
- Audit log visibility:
  - `owner`: allowed
  - `admin`: allowed
  - `manager`: denied
  - `analyst`: denied
  - `viewer`: denied
- Reason:
  - owner and admin are the two operational roles that need investigation access in MVP
  - extending audit visibility below admin increases privacy and misuse risk without clear MVP value

## D-027: Invite Lifecycle Baseline

- Status: Withdrawn
- Invite-based team onboarding is no longer part of Meridian MVP
- Reason:
  - Meridian work accounts are internal agency accounts provisioned directly by `owner` or `admin`
  - a Slack-style invite/acceptance model adds unnecessary operational complexity for the approved internal-agency workflow

## D-028: Admin-Provisioned Work Account Model

- Status: Approved
- `owner` and `admin` create employee work accounts directly inside the active organization
- Account provisioning creates:
  - a `User`
  - a `Membership`
  - an initial password-reset or password-setup requirement for first login
- Admin-provisioned work accounts are created in verified-email state because they are internal agency-controlled work accounts rather than self-registered personal accounts
- The employee does not need to accept an invite before the membership exists
- The employee must set a new password on first use before normal access is granted
- `owner` may create any role
- `admin` may create only `manager`, `analyst`, or `viewer`
- No creation flow may assign a role higher than the acting membership may assign
- Membership deactivation remains the MVP access-removal mechanism
- `DELETE /memberships/{membership_id}` remains excluded from MVP
- Reason:
  - this matches the internal agency work-account model
  - it preserves direct administrative control without introducing invite lifecycle state

## D-029: Team Assignment and Executive Visibility Follow-Up

- Status: Approved
- Phase 2.2 is redesigned to cover:
  - direct employee account creation by `owner` or `admin`
  - manager assignment at account creation time when applicable
  - reassignment of a user into or out of a manager's team
- Lowest-level executives must eventually see only the campaigns explicitly assigned to them
- Campaign-assignment visibility is approved in principle but is deferred until Offer Management design
- Reason:
  - manager-team relationships are needed now for work-account provisioning
  - campaign-level visibility depends on later campaign and assignment models and should not be guessed early

## D-030: Work Account First-Login and Lifecycle Model

- Status: Approved
- Admin-provisioned work accounts use forced first-login password setup
- Provisioning creates:
  - a `User`
  - a `Membership`
  - a one-time password-setup or password-reset challenge
- Newly provisioned users cannot establish a normal authenticated application session until the initial password-setup challenge is completed
- MVP work-account lifecycle states:
  - `provisioned`
    - created by `owner` or `admin`
    - membership exists
    - normal application access blocked until password setup completes
  - `active`
    - password setup completed
    - normal application access allowed, subject to membership and RBAC
  - `deactivated`
    - account access disabled for the organization through membership deactivation
- No temporary admin-known permanent password is part of the approved model
- Reason:
  - this preserves direct internal provisioning while avoiding shared long-lived credentials

## D-031: Manager Assignment Model

- Status: Approved
- Manager assignment is organization-scoped and applies to memberships, not to organization access itself
- The simplest MVP data model is:
  - an optional manager reference from a subordinate membership to one active manager membership in the same organization
- Manager assignment is nullable
- `owner` and `admin` may set, change, or clear manager assignment
- Manager assignment may be provided at employee account creation time
- Manager selection may be displayed by manager name or email in the UI, but the system must bind it by immutable membership ID, never by name
- In MVP, only subordinate operational roles may have manager assignment:
  - `analyst`
  - `viewer`
- `owner`, `admin`, and `manager` do not have managers assigned in MVP
- Reason:
  - this gives Meridian a concrete team structure without introducing a generic hierarchy framework

## D-032: Manager Hierarchy Depth Limit

- Status: Approved
- Manager hierarchy depth is limited to one level in MVP
- Nested manager trees are excluded
- A manager may have subordinates, but a manager may not also be assigned to another manager
- Reason:
  - one-level team ownership is enough for the approved internal-agency workflow
  - deeper hierarchies add query, mutation, and authorization complexity without present need

## D-033: Campaign Visibility Deferral and Lowest-Level Access Rule

- Status: Approved
- Campaign-level record visibility for the lowest-level role is deferred until Offer Management
- Current `viewer` remains the lowest-level read-only role for MVP unless explicitly changed later
- When Offer Management begins, the offer or campaign model must include explicit assignment support so `viewer` users can see only campaigns assigned to their membership
- `viewer` users remain unable to create or edit campaigns
- This visibility rule must flow through:
  - campaign list and detail views
  - tracking-related campaign views where relevant
  - conversion views where relevant
  - payout and reporting reads that expose campaign-level data
- Reason:
  - the requirement is approved, but the correct enforcement point is the later campaign model, not Phase 2.2 membership work

## D-034: Direct Provisioning Password-Setup Token Handling

- Status: Approved
- Direct employee account provisioning returns a one-time password-setup token in the API response to the acting `owner` or `admin`
- The token is the same security class as a password-reset token
- Meridian MVP does not require an invite or email-delivery dependency for this workflow
- The provisioning flow therefore relies on operational handoff of the one-time token by the agency administrator
- Any future frontend for this flow must treat the token as sensitive and avoid durable client-side persistence beyond immediate operator use
- Reason:
  - this preserves the approved internal work-account model
  - it avoids reintroducing invite complexity
  - it keeps first-login credential ownership with the employee rather than the administrator

## D-035: Publisher Record Baseline

- Status: Approved
- Publisher records are agency-owned tenant-scoped master records for Phase 3.1
- Required fields:
  - `name`
- Optional fields:
  - `website_url`
  - `primary_contact_name`
  - `primary_contact_email`
  - `notes`
- Publisher lifecycle states:
  - `active`
  - `archived`
- Website or domain is not required in MVP
- Duplicate detection is blocking, not warning-only
- Duplicate detection rule:
  - exact normalized publisher name must be unique within the same organization among `active` publisher records
- Archived publisher records do not participate in active duplicate checks
- Restore must fail if an active publisher in the same organization already uses the same normalized name
- No uniqueness rule is enforced on website or domain in MVP
- Reason:
  - this is the simplest tenant-safe publisher model that supports operational CRUD without introducing fuzzy dedupe, global identity resolution, or premature CRM abstractions

## D-036: Advertiser Record Baseline

- Status: Approved
- Advertiser records are agency-owned tenant-scoped master records for Phase 3.2
- Required fields:
  - `name`
- Optional fields:
  - `website_url`
  - `primary_contact_name`
  - `primary_contact_email`
  - `notes`
- Advertiser lifecycle states:
  - `active`
  - `archived`
- Website or domain is not required in MVP
- Duplicate detection is blocking, not warning-only
- Duplicate detection rule:
  - exact normalized advertiser name must be unique within the same organization among `active` advertiser records
- Archived advertiser records do not participate in active duplicate checks
- Restore must fail if an active advertiser in the same organization already uses the same normalized name
- No uniqueness rule is enforced on website or domain in MVP
- Publisher and advertiser records have no meaningful behavioral differences in MVP
- A future shared abstraction for publisher and advertiser master-record behavior is possible
- Refactoring to a shared abstraction is intentionally deferred until after MVP or until a real behavioral divergence or maintenance burden appears
- Reason:
  - this keeps Phase 3.2 aligned with the simplest working tenant-scoped CRUD model
  - it avoids introducing a speculative shared abstraction before the offer, tracking, conversion, and payout modules prove whether these records truly need one

## D-037: Offer Assignment Ownership and Viewer Visibility

- Status: Approved
- `OfferAssignment` remains the organization-owned operational link between:
  - one `Offer`
  - one `PublisherRecord`
- `OfferAssignment` does not belong to `Membership` as its authority owner
- Viewer-level campaign visibility is a separate internal access concern and is not the same thing as publisher linkage
- MVP visibility model:
  - `owner`, `admin`, `manager`, and `analyst` may see all offers and offer assignments in the active organization
  - `viewer` may see only offers explicitly assigned to that viewer membership
- Recommended MVP implementation:
  - add a direct offer-level assignee membership reference for `viewer` visibility
  - do not overload `OfferAssignment` to act as the employee-access model
- Visibility enforcement points for `viewer`:
  - offer list: enforced
  - offer detail: enforced
  - reporting: enforced anywhere campaign-level data is exposed
  - tracking reads: enforced where offer-level tracking reads are surfaced internally
  - conversion reads: enforced where offer-level conversion data is surfaced internally
  - payout reads: enforced where offer-level payout data is surfaced internally
- Reason:
  - publisher delivery linkage and internal employee visibility are different concerns
  - keeping viewer assignment on the offer avoids coupling employee access to publisher-specific routing rows

## D-038: Offer Assignment Conversion Visibility and Postback Controls

- Status: Approved
- `OfferAssignment` supports two publisher-facing controls in MVP:
  - `conversion_visibility_percent`
  - `postback_percent`
- The two percentages may differ
- Recommended selection model:
  - deterministic, not randomized per request
  - use a stable assignment-scoped hash input from the attributed click or conversion identity so the same conversion resolves the same way on replay
- Hidden conversion behavior:
  - internal reporting: included
  - payout calculations: included
  - internal tracking and conversion reads: included
  - publisher-facing postback delivery: suppressed when outside the configured postback percentage
- Internal meaning of conversion visibility percentage:
  - record the visibility outcome on the conversion or assignment result for future publisher-facing exposure
  - do not hide the conversion from agency users in MVP
- Audit requirements:
  - changing either percentage requires audit logging
  - manual reprocess or replay actions taken after percentage changes require audit logging
- Recommended MVP implementation:
  - keep both controls on `OfferAssignment`
  - compute deterministic flags during attribution/finalization
  - preserve internal financial truth regardless of publisher-facing suppression
- Reason:
  - publisher-facing visibility and postback suppression are assignment-specific delivery controls, not financial truth controls

## D-039: Offer Lifecycle Model

- Status: Approved
- Offer lifecycle states:
  - `draft`
  - `active`
  - `paused`
  - `archived`
- `draft` is required in MVP
- `pause` and `resume` exist in MVP
- `archive` exists in MVP
- State transition rules:
  - create -> `draft`
  - `draft` -> `active`
  - `active` -> `paused`
  - `paused` -> `active`
  - `draft` -> `archived`
  - `active` -> `archived`
  - `paused` -> `archived`
  - `archived` -> `draft` on restore
- Reason:
  - offers need a safe incomplete state before activation
  - restore to `draft` is safer than restoring directly to traffic-bearing state

## D-040: Offer Assignment Lifecycle and Offer RBAC Baseline

- Status: Approved
- Offer assignment lifecycle states:
  - `active`
  - `paused`
  - `archived`
- Assignment `draft` state is intentionally excluded from MVP
- Assignment `pause` and `resume` exist in MVP
- Assignment `archive` exists in MVP
- State transition rules:
  - create -> `active`
  - `active` -> `paused`
  - `paused` -> `active`
  - `active` -> `archived`
  - `paused` -> `archived`
  - `archived` -> `paused` on restore
- Offer RBAC baseline:
  - `owner`: create, update, archive, restore
  - `admin`: create, update, archive, restore
  - `manager`: create, update, archive, restore
  - `analyst`: no write access
  - `viewer`: no write access
- Offer assignment RBAC baseline:
  - `owner`: create, update, pause, resume, archive, restore
  - `admin`: create, update, pause, resume, archive, restore
  - `manager`: create, update, pause, resume, archive, restore
  - `analyst`: no write access
  - `viewer`: no write access
- Reason:
  - assignments are simpler operational rows than offers and do not need a `draft` state
  - restoring archived assignments to `paused` avoids accidental traffic resumption

## D-041: Offer Core Ownership, Fields, and MVP Payout Architecture

- Status: Approved
- Every `Offer` belongs to exactly one `AdvertiserRecord`
- Orphan offers are not allowed
- Offer required fields in MVP:
  - `advertiser_id`
  - `name`
- Offer optional fields in MVP:
  - `description`
  - `tracking_slug`
  - `terms`
  - `start_at`
  - `end_at`
  - `daily_cap`
  - `monthly_cap`
  - `overall_cap`
- Offer uniqueness rule:
  - exact normalized offer name must be unique within the same organization for the same advertiser among non-archived offers
- Offer tracking assumptions:
  - public tracking resolves through `OfferAssignment`, not through `Offer` alone
  - `Offer` owns business identity and advertiser event payout definitions
  - `OfferAssignment` owns publisher-specific delivery and payout override controls
- MVP payout architecture replaces the earlier single fixed-payout assumption
- Each `Offer` may define multiple advertiser-specific conversion event types
- Supported MVP event types include:
  - `lead`
  - `registration`
  - `install`
  - `deposit`
  - `sale`
  - `custom`
- Each event type has its own advertiser payout amount
- Publisher tiers are frozen in MVP as:
  - `tier_1`
  - `tier_2`
  - `tier_3`
  - `tier_4`
- Tier percentages are configurable and must not be hardcoded
- Recommended MVP ownership for payout configuration:
  - publisher tier assignment belongs to `PublisherRecord`
  - tier percentage configuration belongs to the organization payout settings model
  - custom publisher payout overrides belong to `OfferAssignment`, scoped by event type
- Publisher payout resolution order is frozen as:
  1. custom publisher override
  2. publisher tier percentage
  3. advertiser event payout
- Examples:
  - advertiser `sale` payout = `$10`, publisher `tier_4` = `80%`, no override -> publisher payout = `$8`
  - advertiser `sale` payout = `$10`, publisher `tier_4` = `80%`, override = `$9` -> publisher payout = `$9`
- Explicitly excluded from MVP:
  - country-based payouts
  - device-based payouts
  - rule-engine payouts
  - formula builders
  - nested payout conditions
  - dynamic expression systems
- Expected future expansion:
  - yes, payout-model expansion is expected after MVP
- Approved architecture requirement:
  - Phase 4 implementation must support offer event definitions, publisher tier assignment, tier percentage configuration, and optional custom overrides without requiring redesign of conversion, payout, or reporting flows later
- Reason:
  - this is the minimum payout architecture that matches the approved agency workflow while still remaining bounded and deterministic for MVP

## D-042: Publisher Tier Ownership and Configuration Model

- Status: Approved
- Publisher tier assignment is organization-scoped
- Publisher tier is assigned to `PublisherRecord`
- The same real-world publisher may have different tiers in different organizations
- Tier assignment is not global
- Frozen MVP tier set:
  - `tier_1`
  - `tier_2`
  - `tier_3`
  - `tier_4`
- Tier percentages are configurable
- Tier percentages must not be hardcoded
- Tier percentages are organization-owned settings
- Tier configuration permissions:
  - `owner`: may assign publisher tiers, change publisher tiers, edit tier percentages
  - `admin`: may assign publisher tiers, change publisher tiers, edit tier percentages
  - `manager`: may not edit tier configuration
  - `analyst`: may not edit tier configuration
  - `viewer`: may not edit tier configuration
- Reason:
  - publisher monetization is a tenant-specific commercial policy and cannot be modeled safely as a global publisher property

## D-043: Offer Assignment Override Model and Payout Resolution

- Status: Approved
- Custom publisher payout overrides remain supported in MVP
- Overrides are stored on `OfferAssignment`
- Overrides are event-type scoped
- Override values are fixed payout amounts
- Percentage-based overrides are not supported in MVP
- Publisher payout resolution order is frozen as:
  1. custom publisher override
  2. publisher tier percentage
  3. advertiser event payout
- Examples:
  - advertiser `sale` payout = `$10`, publisher `tier_4` = `80%`, no override -> publisher payout = `$8`
  - advertiser `sale` payout = `$10`, publisher `tier_4` = `80%`, override = `$9` -> publisher payout = `$9`
- Reason:
  - fixed-amount overrides are enough to support negotiated exceptions without introducing a second percentage system or an expression engine

## D-044: Finalized Conversion Snapshot and Non-Retroactive Financial Rules

- Status: Approved
- When a conversion is finalized, the system must snapshot:
  - advertiser payout
  - publisher payout
  - event type
  - publisher tier
  - effective payout source
- Effective payout source means whether publisher payout resolved from:
  - custom override
  - tier percentage
- Historical financial records must remain stable after finalization
- Tier percentage changes are never retroactive
- Advertiser event payout changes are never retroactive
- Custom override changes are never retroactive
- Historical conversions must never be recalculated automatically because of later configuration changes
- Reason:
  - conversion finalization is the financial lock point for reporting, reconciliation, and payout integrity

## D-045: Audit Requirements for Payout-Affecting Configuration

- Status: Approved
- The following actions require audit logging:
  - tier assignment changes
  - tier percentage changes
  - advertiser event payout changes
  - custom override changes
  - manual payout-affecting reprocessing
- Reason:
  - payout-affecting configuration changes alter future financial outcomes and must be attributable for operations and dispute handling

## D-046: Offer Event Storage and Tracking Slug Semantics

- Status: Approved
- Offer event definitions are explicit offer-defined records
- Each event definition stores:
  - `event_code`
  - `event_name`
  - `advertiser_payout`
- Standard advertiser event types use canonical event codes:
  - `lead`
  - `registration`
  - `install`
  - `deposit`
  - `sale`
- Custom events are not free-text conversion payload values
- Custom events must be explicit offer-defined records with their own stable `event_code` and `event_name`
- `event_code` is the machine identifier and must be unique within one offer
- `event_name` is the human-facing display label
- `advertiser_payout` is stored per event definition
- `tracking_slug` is informational only in MVP
- Attribution and public tracking resolution must never depend on `tracking_slug`
- Public tracking must continue to resolve through `OfferAssignment` and assignment-owned tracking tokens or identifiers
- Reason:
  - explicit event-definition records are the minimum stable model for advertiser-specific payouts
  - keeping `tracking_slug` non-authoritative prevents a presentation-friendly field from becoming an accidental attribution key

## D-047: Phase 4.1 Viewer Offer Read Gating

- Status: Approved
- Viewer-level offer visibility remains assignment-scoped by architecture
- Explicit viewer assignment support is not implemented in Phase 4.1
- Until Phase 4.2 introduces assignment-based visibility enforcement, `viewer` memberships do not receive offer list or offer detail access
- `owner`, `admin`, `manager`, and `analyst` may read offers in Phase 4.1
- Reason:
  - denying premature viewer reads is safer than exposing all offers before assignment filtering exists
  - this preserves the approved assignment-based visibility model without forcing Phase 4.2 work into the Offer core slice

## D-048: Offer Assignment Uniqueness, Tracking Authority, and Snapshot Rules

- Status: Approved
- `OfferAssignment` required fields in MVP:
  - `offer_id`
  - `publisher_id`
- `OfferAssignment` optional fields in MVP:
  - `conversion_visibility_percent`
  - `postback_percent`
  - event-scoped fixed payout overrides
- Percentage fields are optional because the MVP default is full publisher-facing exposure:
  - omitted `conversion_visibility_percent` = `100`
  - omitted `postback_percent` = `100`
- Percentage values are integer percentages from `0` to `100`
- Uniqueness rule:
  - at most one non-archived assignment may exist for the same `Offer + Publisher` pair in one organization
  - this means Meridian also permits only one active assignment for the same `Offer + Publisher` pair
  - `paused` assignments still reserve the pair
  - restore must fail if another non-archived assignment already exists for the same `Offer + Publisher` pair
- Tracking authority model:
  - public tracking resolves through `OfferAssignment`, not through `Offer`
  - tracking links and tracking identifiers are assignment-owned
  - click ingestion must derive organization, offer, and publisher context from the resolved assignment
  - frontend or public callers must never supply authoritative organization, offer, or publisher IDs for tracking resolution
- Conversion visibility percentage evaluation:
  - deterministic, not random per request
  - use a stable assignment-scoped and conversion-scoped hash input so replay produces the same outcome
  - the same finalized conversion must always resolve the same visibility result unless an explicit manual reprocess occurs
- Postback percentage evaluation:
  - deterministic, not random per request
  - use the same stable assignment-scoped and conversion-scoped hash input family so replay produces the same outcome
  - visibility and postback percentages may differ, so their boolean outcomes may differ
- Snapshot requirements at conversion finalization:
  - snapshot the assignment identifier used for attribution
  - snapshot publisher conversion visibility outcome
  - snapshot publisher postback eligibility outcome
  - snapshotting these outcomes is mandatory because later assignment setting changes are not retroactive
- Reason:
  - one non-archived assignment per offer/publisher pair keeps tracking authority unambiguous
  - deterministic decisions are required for replay safety, payout integrity, and publisher dispute handling
  - outcome snapshotting keeps historical behavior stable after configuration changes

## D-049: Publisher-Level and Assignment-Level Postback Ownership Model

- Status: Approved
- Publisher-level postback control is part of MVP
- `PublisherRecord` owns:
  - `publisher_tier`
  - `publisher_postback_percent`
- `publisher_postback_percent` is organization-scoped
- Default `publisher_postback_percent` is `100`
- `publisher_postback_percent` permissions:
  - `owner`: may edit
  - `admin`: may edit
  - `manager`: may not edit
  - `analyst`: may not edit
  - `viewer`: may not edit
- Purpose of `publisher_postback_percent`:
  - defines the maximum publisher-wide postback exposure allowed for that publisher within the organization
- `OfferAssignment` retains assignment-level postback control:
  - `postback_percent`
- `postback_percent` is assignment-owned
- Default `postback_percent` is `100`
- Purpose of assignment-level `postback_percent`:
  - allows offer-specific postback restrictions for the assigned publisher
- Effective postback resolution is frozen as:
  - `MIN(publisher_postback_percent, assignment_postback_percent)`
- Examples:
  - publisher `40`, assignment `80` -> effective `40`
  - publisher `90`, assignment `80` -> effective `80`
  - publisher `100`, assignment `100` -> effective `100`
  - publisher `0`, assignment `100` -> effective `0`
- Postback eligibility remains deterministic:
  - use stable assignment-scoped and conversion-scoped hash inputs
  - replay must produce the same result unless a manual reprocess occurs
- At conversion finalization, snapshot:
  - `offer_assignment_id`
  - `publisher_postback_percent`
  - `assignment_postback_percent`
  - `effective_postback_percent`
  - postback eligibility outcome
- These postback values become immutable historical facts after finalization
- Non-retroactive rule:
  - changes to `publisher_postback_percent` never retroactively change finalized conversions
  - changes to assignment-level `postback_percent` never retroactively change finalized conversions
  - only future conversions use the new configuration unless a manual payout-affecting reprocess is explicitly performed
- Audit requirements:
  - publisher postback percentage changes require audit logging
  - assignment postback percentage changes require audit logging
  - manual reprocessing that affects postback eligibility requires audit logging
- Final ownership summary:
  - `PublisherRecord` owns:
    - `publisher_tier`
    - `publisher_postback_percent`
  - `OfferAssignment` owns:
    - `conversion_visibility_percent`
    - assignment-level `postback_percent`
    - event-scoped fixed payout overrides
- Reason:
  - publisher-wide and offer-specific postback exposure are different controls
  - using the minimum rule keeps the system conservative and operationally predictable
  - snapshotting prevents later configuration edits from corrupting historical postback facts

## D-050: Default Publisher Tier Percentages

- Status: Approved
- New organizations seed publisher tier percentages as:
  - `tier_1` = `40`
  - `tier_2` = `55`
  - `tier_3` = `70`
  - `tier_4` = `80`
- These are default organization-owned settings only
- They remain editable by `owner` and `admin`
- Reason:
  - Phase 4.2 needs concrete seeded tier values so publisher-tier payout behavior is operational immediately after organization creation
  - seeding defaults now avoids null commercial configuration while preserving tenant-level control

## D-051: Viewer Assignment Mutation and OfferAssignment Pair Stability

- Status: Approved
- Offers may carry one nullable viewer-assignee membership reference for lowest-level visibility enforcement
- Only `owner` or `admin` may set or clear viewer assignment on an offer
- `manager` may create and update offers without changing existing viewer assignment
- `viewer` assignment targets must resolve to active `viewer` memberships in the same organization
- `OfferAssignment` pair identity is immutable after creation:
  - `offer_id` and `publisher_id` do not change on update
  - changing the pair requires archiving the existing assignment and creating a new one
- Tracking links are assignment-owned and exposed as opaque `/t/{tracking_token}` paths
- Public tracking interfaces must not expose internal database identifiers
- Reason:
  - viewer visibility and publisher linkage need stable, separate enforcement points
  - immutable assignment pairs keep tracking authority unambiguous and simplify restore-conflict validation

## D-052: MVP Viewer Assignment Cardinality

- Status: Approved
- Offer-level viewer assignment remains single-viewer in MVP
- One offer may be assigned to:
  - zero viewer memberships
  - exactly one active `viewer` membership in the same organization
- Multi-viewer visibility is intentionally excluded from MVP
- `owner` and `admin` remain the only roles that may set or clear viewer assignment
- Future scalability path:
  - if one offer must later be visible to multiple viewers or teams, Meridian should move to an explicit offer-to-membership visibility join model
  - that future model must remain separate from `OfferAssignment`
- Reason:
  - the current lowest-level visibility rule is satisfied by a single-viewer model
  - this keeps Offer reads simple and tenant-safe without introducing a speculative many-to-many access layer

## D-053: OfferAssignment Tracking Token Identity Model

- Status: Approved
- `OfferAssignment` tracking identity is an assignment-owned opaque routing token
- The tracking token is separate from all public record identifiers
- Tracking token generation rules:
  - generated server-side only
  - cryptographically random
  - minimum 256-bit entropy
- Tracking token uniqueness rules:
  - globally unique across assignments
  - enforced by datastore uniqueness
  - never intentionally reused
- Tracking token immutability rules:
  - generated once when the assignment is created
  - does not change on update
  - does not change on pause
  - does not change on archive
  - does not change on restore
- Archive and restore behavior:
  - archived assignments retain their historical tracking token
  - restored assignments keep the same tracking token
  - if a new assignment is created for the same offer and publisher after the old assignment is archived, the new assignment receives a new tracking token
  - the historical token from the archived assignment must never be rebound to a different assignment
- Public-ingest behavior requirement:
  - tracking resolution must derive organization, offer, and publisher context only from the resolved assignment token
  - public click ingest must reject non-traffic-eligible assignment state rather than rotating tokens
- Security boundary:
  - tracking tokens are public-routing identities, not public record IDs
  - internal database identifiers must never appear in public tracking interfaces
- Reason:
  - tracking needs a stable public routing identity that survives lifecycle state changes
  - separating tracking tokens from record IDs keeps public traffic routing and business identity concerns cleanly isolated

## D-054: Long-Term Public Identifier Strategy

- Status: Approved
- All externally referenced business entities use backend-generated opaque immutable public identifiers
- This strategy applies to:
  - `Organization`
  - `Membership`
  - `PublisherRecord`
  - `AdvertiserRecord`
  - `Offer`
  - `OfferAssignment`
  - `Click`
  - `Conversion`
  - `PayoutBatch`
  - `Payout`
- Public identifier rules:
  - entity-prefixed
  - opaque
  - immutable
  - no business meaning encoded
  - never recycled
- Reserved MVP public prefixes:
  - `org`
  - `mem`
  - `pub`
  - `adv`
  - `off`
  - `asg`
  - `clk`
  - `cnv`
  - `pbt`
  - `pay`
- Internal database identifiers remain private implementation detail
- Public identifiers must be used in:
  - API paths
  - API request references
  - API response objects
  - internal admin and support tooling where record lookup leaves the persistence boundary
- Public identifiers must not be used as:
  - authorization grants
  - tracking-route tokens
  - secret-bearing credentials
- Tracking tokens remain a separate identifier class for public traffic routing
- Reason:
  - prefixed opaque IDs are easier to validate, safer to expose, simpler to debug, and decoupled from storage internals
  - one consistent identifier policy across all business entities prevents later API drift between modules

## D-055: MVP Campaign Visibility Simplification

- Status: Approved
- Campaign-level visibility restrictions are withdrawn from MVP
- `viewer_membership_id` on `Offer` is removed from the MVP model
- Viewer-specific filtering is removed from:
  - offer list reads
  - offer detail reads
  - offer-assignment list reads
  - offer-assignment detail reads
  - offer-assignment tracking-link reads
- MVP offer and offer-assignment read visibility is now:
  - `owner`: all records in the active organization
  - `admin`: all records in the active organization
  - `manager`: all records in the active organization
  - `analyst`: all records in the active organization
  - `viewer`: all records in the active organization
- Tenant isolation remains unchanged:
  - `User` -> `Membership` -> `Organization`
- Role write permissions remain unchanged
- Future enhancement only:
  - Meridian V2 may introduce `offer_visibility_assignments`
  - that future model should be many-to-many between `Offer` and `Membership`
  - executive-specific campaign visibility remains out of MVP
- Supersedes the MVP visibility portions of:
  - `D-037`
  - `D-047`
  - `D-051`
  - `D-052`
- Reason:
  - the current single-viewer model adds complexity to offer reads, offer forms, contracts, and tests without being required for MVP tenant safety
  - organization-scoped read visibility is sufficient for Phase 5 and later core infrastructure work

## D-056: Public Tracking Redirect Authority and Traffic Eligibility

- Status: Approved
- Public tracking redirects are assignment-owned
- `OfferAssignment` owns `redirect_url`
- Public click resolution must never trust caller-supplied:
  - organization identifiers
  - offer identifiers
  - advertiser identifiers
  - publisher identifiers
  - assignment identifiers
- Organization, offer, advertiser, publisher, and assignment context must be derived only from the resolved tracking token
- Public click traffic is accepted only when all of the following are true:
  - assignment status is `active`
  - offer status is `active`
  - publisher status is `active`
  - advertiser status is `active`
  - assignment has a configured `redirect_url`
- Public click traffic is rejected when the tracking token is unknown or the resolved assignment is not traffic-eligible
- Unknown-token and non-traffic-eligible cases use the same public failure contract:
  - HTTP `404`
  - `tracking_unavailable`
  - no redirect
- Malformed tracking tokens use:
  - HTTP `400`
  - `tracking_token_invalid`
  - no redirect
- Successful public click handling uses:
  - HTTP `302`
  - `Location` header set to the trusted assignment `redirect_url`
- Tracking tokens are not rotated during pause, archive, restore, or public rejection handling
- Reason:
  - tracking must have one trusted redirect authority
  - public click failure responses should not disclose token existence or assignment lifecycle state

## D-057: Click Identity and Persistence Baseline

- Status: Approved
- Clicks are first-class immutable tracking facts in MVP
- Click public IDs use the opaque immutable `clk_*` identifier strategy
- Click public IDs:
  - are generated server-side
  - are not authorization mechanisms
  - are never reused
- Click persistence must store the resolved public business identifiers for:
  - organization
  - offer assignment
  - offer
  - publisher
  - advertiser
- Click persistence must also store:
  - click timestamp
  - tracking token hash
  - tracking resolution status
  - resolved redirect URL
  - request metadata required for future attribution
- Click read APIs are internal-only primitives for future attribution work
- Click reads are permitted to:
  - `owner`
  - `admin`
  - `manager`
  - `analyst`
- Click reads are denied to:
  - `viewer`
- Future hardening remains deferred:
  - rate limiting
  - abuse controls
  - bot detection
- Reason:
  - Phase 5 needs durable click facts now without pulling in the later attribution, fraud, or optimization systems

## D-058: Click Metadata Privacy and Attribution Persistence Boundary

- Status: Approved
- This decision defines the long-term click-metadata persistence boundary for Meridian MVP hardening work

### IP storage strategy

- Long-term click persistence must use:
  - hashed IP only
- Raw IP is not approved for long-term durable click-fact storage
- Raw IP may exist transiently during request handling or in short-lived operational/security telemetry if needed for incident response, but it is not part of the approved durable click record boundary

### Query parameter strategy

- Long-term click persistence must use:
  - whitelist-based persistence
- Full raw query-string persistence is not approved for long-term durable click-fact storage
- Unknown query parameters must be ignored for long-term click storage unless explicitly approved later
- Unknown query parameters are rejected from durable persistence, not from public click intake itself
- Public click intake remains permissive at the query-string boundary so legacy traffic can continue flowing while Meridian persists only the approved whitelist

### Approved attribution parameter inventory

- The approved long-term persistence whitelist is:
  - `sub1`
  - `sub2`
  - `sub3`
  - `sub4`
  - `sub5`
  - `utm_source`
  - `utm_medium`
  - `utm_campaign`
  - `utm_content`
  - `utm_term`
- These parameters are approved because they support:
  - publisher attribution
  - campaign diagnostics
  - reporting joins that do not require free-form query persistence

### Exclusions

- The following are not approved for long-term click persistence in MVP:
  - arbitrary query strings
  - unknown free-form query parameters
  - secrets, tokens, or credentials passed on the query string
  - raw IP as part of durable click facts

### Phase boundary

- Phase 5.1 established the click-ingest foundation and currently captures broader request metadata
- Phase 5.2 must tighten that boundary to the approved long-term persistence model above

- Reason:
  - full query persistence and raw durable IP storage create unnecessary privacy and security exposure for MVP
  - a small attribution whitelist is sufficient for the approved tracking, conversion, payout, and reporting roadmap

## D-059: Conversion Attribution Architecture Baseline

- Status: Approved
- This decision freezes the minimum MVP conversion-attribution model before Phase 5.2 hardening and Phase 6 implementation

### Click-to-conversion relationship

- One click may legitimately produce many conversions
- Meridian MVP does not enforce a global one-click-to-one-conversion rule
- The same click may produce multiple conversions when:
  - multiple approved event types occur for the same offer
  - repeated occurrences of the same event type are legitimately emitted by the advertiser integration
- Conversion legitimacy is therefore determined by advertiser event identity and dedupe rules, not by a one-conversion-per-click cap

### Conversion identity strategy

- Conversions use backend-generated opaque immutable `cnv_*` public identifiers
- Conversion public IDs:
  - are generated server-side
  - are not authorization mechanisms
  - are never reused
- Internal database identifiers remain private implementation detail

### Duplicate conversion handling

- Duplicate protection must be advertiser-event-driven
- Every ingested conversion must carry an advertiser-scoped external event identifier or an equivalent idempotency key
- Replay protection rules:
  - the same advertiser-scoped external event identity must not create multiple finalized conversions
  - ingestion retries must resolve to the same conversion fact or an explicit duplicate outcome
- Duplicate handling is not based on organization, publisher, advertiser, or offer identifiers supplied by the caller as authority inputs

### Conversion lifecycle

- Minimum correct MVP lifecycle states:
  - `received`
  - `finalized`
  - `rejected`
- `received`
  - the conversion request has been accepted into Meridian and persisted for attribution processing
- `finalized`
  - attribution and financial snapshotting are complete
  - finalized conversion facts are stable and non-retroactive unless an explicit manual reprocess path is later invoked
- `rejected`
  - the conversion cannot be accepted as a valid attributable business fact because of validation, attribution, or duplicate rules

### Event-type behavior

- Approved MVP event-family review:
  - `lead`
  - `registration`
  - `install`
  - `deposit`
  - `sale`
  - `custom`
- A single click may legitimately produce multiple different event types
- A single click may also legitimately produce repeated events of the same event type when the advertiser integration model supports repeated event occurrences
- Meridian must therefore dedupe by advertiser event identity, not by click ID alone and not by event type alone

### Attribution ownership

- Conversion attribution derives only through the approved tracking chain:
  - tracking token
  - assignment
  - click
  - conversion
- Caller-supplied organization, publisher, advertiser, offer, or assignment identifiers must never be trusted as attribution authority
- Advertiser-facing conversion ingest may carry reference values for lookup, but Meridian must resolve attribution through approved tracking-derived click context rather than caller-declared tenant authority

### Conversion timestamp strategy

- Minimum correct MVP timestamp model:
  - `occurred_at`
  - `received_at`
  - `finalized_at`
- `occurred_at`
  - advertiser-reported business event time when available
- `received_at`
  - Meridian ingest receipt time
- `finalized_at`
  - the time Meridian locks attribution and financial outcomes
- `received_at` is mandatory
- `occurred_at` should be captured when supplied by the advertiser integration
- `finalized_at` is set only when the conversion reaches `finalized`

- Reason:
  - one-click-to-many-conversions is required for realistic advertiser event models
  - advertiser-scoped external event identity is the correct dedupe boundary
  - a minimal three-state lifecycle and three-timestamp model is enough for attribution, replay safety, payout snapshotting, and reporting without adding premature workflow complexity

## D-060: Conversion Intake Authority and Public Source Model

- Status: Approved
- This decision freezes which public conversion sources Meridian supports in MVP and how they relate to attribution authority

### Supported conversion sources

- Meridian MVP supports both:
  - advertiser-side postbacks
  - legacy or partner-facing public conversion callback endpoints
- Approved public callback endpoint surfaces:
  - `/gpixel`
  - `/goal`

### Attribution authority boundary

- Conversion source must never become attribution authority
- Attribution authority remains only:
  - tracking token
  - assignment
  - click
  - conversion
- `click_id` may be used as a direct lookup key where applicable, but only as a Meridian-issued tracking artifact inside the same attribution chain
- Caller-supplied organization, publisher, advertiser, offer, or assignment identifiers remain non-authoritative inputs

### Source-specific role

- Advertiser-side postbacks:
  - may submit advertiser event identity, event type, occurred time, and click-reference values required for lookup
  - do not directly declare final tenant or payout authority
- Legacy public callback endpoints:
  - may submit click-reference values or callback data required for lookup
  - do not directly declare final tenant or payout authority
- Both source families feed the same attribution pipeline and must converge on the same dedupe, lifecycle, snapshot, and replay rules

### Endpoint architecture

- `/gpixel` and `/goal` remain separate public endpoint surfaces in MVP
- They must be thin transport aliases over one shared conversion-ingestion service
- Shared conversion-ingestion service responsibilities:
  - source normalization
  - payload validation
  - advertiser-event identity or idempotency-key dedupe
  - click lookup
  - attribution resolution
  - lifecycle transitions
  - financial and visibility snapshotting when finalization occurs

- Reason:
  - Meridian needs to support both canonical advertiser postbacks and legacy public callback patterns in MVP
  - keeping `/gpixel` and `/goal` as separate public surfaces preserves compatibility with expected integration patterns
  - enforcing one shared ingestion service prevents source-specific attribution drift

## D-061: Conversion Ingestion Lookup, Event Identity, and Source Contracts

- Status: Approved
- This decision freezes the remaining Phase 6.1 conversion-ingestion architecture before implementation

### Conversion entry surfaces

- Meridian MVP keeps three public conversion-entry surfaces:
  - `POST /conversions/ingest`
  - `GET /gpixel`
  - `GET /goal`
- All three remain thin transport layers over one shared conversion-ingestion service

#### `POST /conversions/ingest`

- Intended source:
  - canonical advertiser-side S2S postbacks
- Minimum request contract:
  - advertiser credential or equivalent source-auth input
  - `event_type`
  - `external_event_id` or `idempotency_key`
  - optional `click_id`
  - optional click-reference inputs
  - optional `occurred_at`
- Responsibility:
  - accept structured advertiser-origin conversion notifications
  - normalize request data into the shared ingestion pipeline

#### `GET /gpixel`

- Intended source:
  - legacy or partner-origin public conversion callback pattern
- Minimum request contract:
  - `event_type`
  - `external_event_id` or `idempotency_key`
  - optional `click_id`
  - optional click-reference inputs
  - optional `occurred_at`
- Responsibility:
  - accept one approved callback shape
  - normalize request data into the shared ingestion pipeline

#### `GET /goal`

- Intended source:
  - legacy or partner-origin public conversion callback pattern
- Minimum request contract:
  - `event_type`
  - `external_event_id` or `idempotency_key`
  - optional `click_id`
  - optional click-reference inputs
  - optional `occurred_at`
- Responsibility:
  - accept one alternate approved callback shape
  - normalize request data into the shared ingestion pipeline

### Click lookup strategy

- Minimum correct MVP lookup chain:
  1. exact `click_id` lookup
  2. exact external click-reference lookup using the approved persisted subid values in priority order:
     - `sub1`
     - `sub2`
     - `sub3`
     - `sub4`
     - `sub5`
- `utm_*` fields are not attribution lookup keys in MVP
- Arbitrary query parameters are not attribution lookup keys in MVP
- If multiple lookup inputs are supplied:
  - the highest-priority available input is used for primary lookup
  - contradictory lower-priority inputs must produce a rejected attribution outcome rather than silent ambiguity

### Conversion event identity model

- Minimum request identity requirement:
  - every conversion request must include at least one of:
    - `external_event_id`
    - `idempotency_key`
- `external_event_id` is the preferred canonical event identity
- `idempotency_key` is the fallback identity when a source cannot provide a stable external event ID
- Both are not required simultaneously in MVP
- If both are provided:
  - `external_event_id` is the primary dedupe key
  - `idempotency_key` remains a supporting replay-safety value

### Dedupe boundary

- Dedupe uniqueness scope is advertiser-source-scoped event identity
- Minimum correct MVP dedupe rule:
  - one advertiser source may not create multiple finalized conversions for the same `external_event_id`
  - if no `external_event_id` exists, one advertiser source may not create multiple finalized conversions for the same `idempotency_key`
- Dedupe is not scoped by caller-supplied organization, publisher, offer, or assignment identifiers

### Event validation

- `event_type` is resolved against the explicit event definitions on the attributed offer
- `event_type` in conversion requests maps to offer `event_code`
- If `event_type` is not defined on the attributed offer:
  - the conversion is rejected
  - Meridian does not accept-and-ignore unknown event types

- Reason:
  - one shared ingestion service needs one consistent request floor
  - click lookup must prefer Meridian-native identifiers first and bounded attribution references second
  - advertiser-scoped event identity is the minimum stable dedupe boundary
  - unknown events must be rejected so payout, reporting, and reconciliation do not silently drift

## D-062: Conversion Failure Model, Timestamps, Snapshots, and RBAC

- Status: Approved
- This decision freezes the remaining failure handling, timestamp ownership, snapshot contents, and internal access model for MVP conversions

### Attribution failure behavior

- Invalid payload:
  - request is rejected at the transport-validation layer
  - no conversion record is persisted
- Duplicate event identity:
  - no new conversion record is created
  - the ingest flow returns an explicit duplicate outcome tied to the already known conversion fact
- Click not found:
  - persist rejected conversion
  - lifecycle state = `rejected`
- Unknown event type:
  - persist rejected conversion
  - lifecycle state = `rejected`
- Contradictory lookup inputs:
  - persist rejected conversion
  - lifecycle state = `rejected`

### Rejection reason inventory

- Minimum explicit rejection or failure code model:
  - `invalid_payload`
  - `duplicate_event`
  - `click_not_found`
  - `unknown_event_type`
  - `attribution_conflict`
- `invalid_payload` is a request failure code, not a persisted rejected-conversion code
- `duplicate_event` is a dedupe outcome code and does not require creation of a second rejected conversion row
- Persisted rejected conversions use:
  - `click_not_found`
  - `unknown_event_type`
  - `attribution_conflict`

### Timestamp ownership

- Minimum correct MVP timestamp ownership:
  - `received_at` is mandatory and server-owned
  - `occurred_at` is source-supplied and optional
  - `finalized_at` is server-owned and set only when the conversion reaches `finalized`
- If the source omits `occurred_at`:
  - leave `occurred_at` as `null`
  - do not silently replace it with `received_at`

### Finalized conversion snapshot contents

- Financial snapshot:
  - advertiser payout
  - publisher payout
  - payout source
  - publisher tier
- Visibility snapshot:
  - `conversion_visibility_percent`
  - conversion visibility outcome
  - postback eligibility outcome
- Postback snapshot:
  - `publisher_postback_percent`
  - `assignment_postback_percent`
  - `effective_postback_percent`
- Identity snapshot:
  - `offer_assignment_id`
  - `click_id`
  - `offer_id`
  - `publisher_id`
  - `advertiser_id`
  - `event_type`
- No additional MVP snapshot fields are required beyond this set before implementation

### Conversion RBAC

- Internal conversion reads are allowed to:
  - `owner`
  - `admin`
  - `manager`
  - `analyst`
- Internal conversion reads are denied to:
  - `viewer`

- Reason:
  - request-level invalid payloads should not create durable noise records
  - rejected but structurally valid conversions must persist for operations, support, and replay analysis
  - `occurred_at` must not be fabricated when the source does not provide it
  - finalized conversions need a full enough snapshot to keep payout and visibility history stable without depending on mutable configuration
  - conversion read access should match the existing click-read baseline for MVP

## D-063: Conversion Dedupe Uniqueness Scope and Lookup Ambiguity Rules

- Status: Approved
- This decision freezes the exact dedupe scope and ambiguous-lookup handling used by Phase 6.1 implementation

### Event-identity uniqueness scope

- Conversion dedupe is advertiser-scoped, not endpoint-scoped
- The same advertiser event delivered through different public conversion surfaces must still dedupe to one conversion fact
- Exact MVP dedupe rules:
  - if `external_event_id` is present, uniqueness scope is:
    - `advertiser_id + external_event_id`
  - if `external_event_id` is absent and `idempotency_key` is present, uniqueness scope is:
    - `advertiser_id + idempotency_key`
- `source_surface` does not widen the uniqueness scope
- `organization_id`, `offer_id`, `publisher_id`, and `assignment_id` are not dedupe-scope inputs

### Source-scoping input

- All three public conversion-entry surfaces require `advertiser_id` as the minimum source-scoping input in MVP
- `advertiser_id` is used to:
  - validate an active advertiser source
  - scope dedupe
  - narrow non-authoritative click-reference lookup
- `advertiser_id` remains non-authoritative for attribution ownership

### Lookup ambiguity rules

- If `click_id` is supplied:
  - it is the authoritative lookup input within the approved lookup chain
  - if it does not resolve to a click, lower-priority `sub1`-`sub5` lookup is not attempted
  - the conversion is rejected as `click_not_found`
- If `click_id` is supplied and resolves to a click for a different advertiser than the source-scoping advertiser, reject as `attribution_conflict`
- For `sub1`-`sub5` lookup:
  - an exact match must resolve to at most one click within the scoped advertiser
  - if more than one click matches the same lookup input, reject as `attribution_conflict`
- If a higher-priority lookup input resolves to a candidate click, any lower-priority supplied lookup input that contradicts that candidate causes `attribution_conflict`

- Reason:
  - dedupe must collapse repeated delivery of the same advertiser event even when it arrives through different public surfaces
  - advertiser-scoped lookup narrows ambiguity without turning advertiser input into attribution authority
  - ambiguous click resolution must reject rather than silently selecting the wrong attribution target

## D-064: Conversion Finalization Trigger and Transition Model

- Status: Approved
- Phase 6.2 uses:
  - `received`
  - immediate synchronous finalization
- Meridian MVP does not introduce background conversion finalization
- Simplest approved model:
  - conversion ingest creates or updates the durable conversion fact in the request path
  - when attribution, payout resolution, visibility evaluation, and postback evaluation all succeed, the same request finalizes the conversion immediately
- Automatic lifecycle transitions:
  - `received -> finalized`
  - `received -> rejected`
- Normal ingest flow does not perform:
  - `finalized -> rejected`
  - `rejected -> finalized`
- Manual reprocessing may perform:
  - `rejected -> finalized`
  - `finalized -> finalized` with snapshot replacement
- `finalized -> rejected` is excluded from MVP
- If manual reprocessing of a finalized conversion cannot produce a valid finalized result:
  - existing finalized financial truth remains unchanged
  - no downgrade to `rejected` occurs
- Reason:
  - synchronous finalization is the simplest correct MVP model
  - it avoids introducing a worker dependency and asynchronous state-management complexity before it is needed
  - preventing `finalized -> rejected` protects the financial lock point and avoids historical instability

## D-065: Finalized Conversion Snapshot and Payout Source Inventory

- Status: Approved
- Phase 6.2 finalization must freeze the full financial, visibility, and postback snapshot on the conversion record

### Financial snapshot

- Required finalized financial fields:
  - `advertiser_payout`
  - `publisher_payout`
  - `publisher_payout_source`
  - `publisher_tier`
  - `publisher_tier_percent`
  - `assignment_override_amount`
- `assignment_override_amount` is nullable and populated only when an assignment override was the effective publisher payout source
- `advertiser_payout` is always sourced from the resolved offer event definition

### Publisher payout resolution chain

- Frozen resolution order:
  1. assignment override
  2. publisher tier percentage
  3. advertiser event payout
- This means:
  - advertiser event payout establishes the base advertiser payout
  - if an event-scoped assignment override exists, publisher payout uses that fixed amount
  - otherwise publisher payout uses the resolved tier percentage applied to advertiser payout

### Publisher payout source inventory

- Minimum approved `publisher_payout_source` values:
  - `assignment_override`
  - `publisher_tier`
- `advertiser_event` is not a separate publisher payout source value in MVP because advertiser event payout is always the base input, not an alternate publisher payout path

### Visibility snapshot

- Required finalized visibility fields:
  - `conversion_visibility_percent`
  - `conversion_visible_to_publisher`
- Hidden conversions still participate in:
  - payouts
  - internal reporting
  - internal conversion reads
- Publisher-facing visibility suppression does not alter internal financial truth

### Postback snapshot

- Required finalized postback fields:
  - `publisher_postback_percent`
  - `assignment_postback_percent`
  - `effective_postback_percent`
  - `postback_eligible`
- Suppressed postbacks do not alter:
  - advertiser payout
  - publisher payout
  - payout source
  - any other internal financial truth

### Identity snapshot

- Required finalized identity fields:
  - `offer_assignment_id`
  - `click_id`
  - `offer_id`
  - `publisher_id`
  - `advertiser_id`
  - `event_type`
- No additional MVP snapshot fields are required before Phase 6.2 implementation

- Reason:
  - finalized conversions must carry enough immutable data to support later payouts, reporting, disputes, and operational review without recalculating from mutable configuration
  - separating publisher-facing suppression from internal financial truth keeps payout integrity intact

## D-066: Manual Conversion Reprocessing Boundary and Audit Rules

- Status: Approved
- Manual conversion reprocessing is allowed in MVP
- Approved manual reprocessing scope:
  - retry a previously rejected conversion after supporting data or configuration has been corrected
  - recompute a previously finalized conversion when an operator intentionally performs a payout-affecting reprocess

### Snapshot replacement rules

- `rejected -> finalized`
  - allowed only through explicit manual reprocessing
  - finalization writes the full finalized snapshot
- `finalized -> finalized`
  - allowed only through explicit manual reprocessing
  - current finalized snapshot values are overwritten in place with the new finalized snapshot
  - Meridian MVP does not retain a separate version row for every snapshot revision
  - historical before/after values are preserved through audit logs only
- `finalized -> rejected`
  - not allowed in MVP

### Operational boundaries

- Manual reprocessing is an internal operational action only
- Public conversion-entry surfaces never trigger manual reprocessing semantics
- Reprocessing must operate on one existing conversion at a time in MVP
- Bulk reprocessing is excluded from MVP

### Audit requirements

- The following actions require audit logging:
  - any manual conversion reprocessing attempt
  - any manual reprocessing that changes finalized financial snapshot values
  - any manual reprocessing that changes finalized visibility or postback snapshot values
  - snapshot replacement of an already finalized conversion
- Existing approved audit requirements remain in force for:
  - tier assignment changes
  - tier percentage changes
  - advertiser event payout changes
  - custom override changes
  - publisher postback percentage changes
  - assignment postback percentage changes

- Reason:
  - manual reprocessing is necessary for controlled operational recovery
  - keeping it explicit, audited, and one-record-at-a-time preserves traceability without introducing a workflow engine

## D-067: Payout Entity Model and Conversion Granularity

- Status: Approved
- MVP payout structure is:
  - one `PayoutBatch` owns many `Payout` rows
  - payout rows are conversion-granular, not aggregated
- One finalized conversion produces at most one payout row
- One payout row represents exactly one finalized conversion
- One payout row may not summarize multiple conversions in MVP
- Rejected conversions may not produce payout rows
- Non-finalized conversions may not produce payout rows
- Payout rows are immutable once created
- Payout rows survive approval, export, and reconciliation unchanged
- Reason:
  - conversion-granular payout rows are the minimum safe structure for duplicate-payment protection, dispute review, and later adjustment handling

## D-068: Payout Batch Lifecycle, Creation Workflow, and Snapshot Boundary

- Status: Approved
- Minimum payout batch lifecycle states:
  - `draft`
  - `approved`
  - `exported`
  - `reconciled`
- Allowed forward lifecycle:
  - `draft -> approved`
  - `approved -> exported`
  - `exported -> reconciled`
- Forbidden lifecycle:
  - no backward transitions
  - no direct `draft -> exported`
  - no direct `draft -> reconciled`
  - no direct `approved -> reconciled`
- Draft batches are the only pre-commit operational state
- Draft batches may be deleted before approval
  - deleting a draft batch deletes its payout rows and releases those conversions for future rebatching
- Approved batches are locked
- Exported batches are locked
- Reconciled batches are permanently locked
- MVP batch creation workflow is:
  1. manual preview
  2. manual batch creation
  3. approval
  4. export
  5. reconciliation
- Scheduled or automatic batch creation is excluded from MVP
- Preview does not persist data
- Batch creation persists the batch and payout rows atomically

### Mandatory payout-row snapshot fields

- Identity:
  - `payout_id`
  - `batch_id`
  - `conversion_id`
  - `click_id`
  - `offer_id`
  - `offer_assignment_id`
  - `publisher_id`
  - `advertiser_id`
- Financial:
  - `advertiser_payout`
  - `publisher_payout`
  - `publisher_payout_source`
  - `publisher_tier`
  - `publisher_tier_percent`
  - `assignment_override_amount`
- Conversion facts:
  - `event_type`
  - `source_surface`
  - `finalized_at`
- No additional payout-row snapshot fields are required before Phase 7.1 implementation
- Reason:
  - payout rows must remain financially and operationally stable after conversion finalization, export, and reconciliation

## D-069: Payout Safety Boundary and Interaction with Conversion Reprocessing

- Status: Approved
- Duplicate-payment safety requires:
  - one finalized conversion may belong to zero or exactly one payout row
  - one finalized conversion may appear in at most one persisted payout row
  - one payout row belongs to exactly one payout batch
  - duplicate batch creation must exclude conversions already represented by persisted payout rows
- Minimum uniqueness boundary:
  - one live payout row per `conversion_id`
  - this boundary must be enforced by a database-level uniqueness constraint on `payouts.conversion_id`
- Conversion reprocessing behavior by payout state:
  - conversion not in any payout batch:
    - reprocessing allowed
    - future payout values follow the latest finalized conversion snapshot
  - conversion in a draft batch:
    - reprocessing blocked
    - operator must delete the draft batch first if they need to rerun the conversion before payment
  - conversion in an approved batch:
    - reprocessing blocked
    - future manual payout adjustment flow is required instead
  - conversion in an exported batch:
    - reprocessing blocked
    - future manual payout adjustment flow is required instead
  - conversion in a reconciled batch:
    - reprocessing blocked
    - future manual payout adjustment flow is required instead
- Rejected conversions may not appear in payout batches
- Non-finalized conversions may not appear in payout batches
- Phase 7.1 implementation enforces this with:
  - a database-level unique constraint on `payouts.conversion_id`
  - manual conversion reprocessing blocked whenever any persisted payout row already exists for the conversion
- Reason:
  - once a payout row exists, Meridian must treat that conversion as financially reserved or paid rather than allowing silent payout mutation through conversion reprocessing

## D-070: Payout Export, Reconciliation, RBAC, Audit, and Historical Immutability

- Status: Approved
- Export does not change financial truth
- Export is an operational status transition only
- Repeated export attempts are allowed as idempotent operational actions
  - they may regenerate the same export output from immutable batch rows
  - they do not create new payout rows
- Export files themselves are not persisted in MVP
- Reconciliation model in MVP is:
  - full-batch only
  - no partial reconciliation
  - no payout reversals
  - no negative payouts
  - no accounting ledger or balance engine
- Manual payout adjustments are deferred to the later adjustment flow and must not overwrite historical payout rows

### RBAC

- `owner`
  - payout reads: allowed
  - batch creation: allowed
  - approval: allowed
  - export: allowed
  - reconciliation: allowed
- `admin`
  - payout reads: allowed
  - batch creation: allowed
  - approval: allowed
  - export: allowed
  - reconciliation: allowed
- `manager`
  - payout reads: allowed
  - batch creation: denied
  - approval: denied
  - export: denied
  - reconciliation: denied
- `analyst`
  - payout reads: allowed
  - batch creation: denied
  - approval: denied
  - export: denied
  - reconciliation: denied
- `viewer`
  - payout reads: denied
  - batch creation: denied
  - approval: denied
  - export: denied
  - reconciliation: denied

### Audit requirements

- The following actions require audit logging:
  - payout batch preview is excluded because it does not persist state
  - batch creation
  - draft batch deletion
  - batch approval
  - batch export
  - batch reconciliation
  - manual payout adjustments
  - any operation that changes persisted payout history

### Historical immutability

- MVP chooses:
  - preserve payout rows permanently once a batch is approved
  - do not overwrite payout rows
  - use later adjustment mechanisms rather than row mutation
- Draft batches may be deleted before approval because they are not yet committed payout history
- Phase 7.1 implementation includes:
  - draft batch deletion
  - approval, export, and reconciliation status transitions
  - audit logging for batch creation, draft deletion, approval, export, and reconciliation
- Reason:
  - preserving approved and later batch rows is the simplest architecture that keeps payment history auditable and avoids silent financial rewrites

## D-071: Netlify and Railway Deployment Domain Split

- Status: Approved
- Meridian production deployment uses a common-domain split:
  - `meridian.rovminds.com` hosts the Next.js frontend on Netlify
  - `track.meridian.rovminds.com` hosts the Node API and public tracking surfaces on Railway
- API CORS is config-driven and may allow both browser origins:
  - `https://meridian.rovminds.com`
  - `https://track.meridian.rovminds.com`
- Local development remains allowed through `http://localhost:3000`
- Hostnames are deployment entrypoints only
- They do not grant tenant access and do not change the tenant model
- Tenant isolation remains derived only through authenticated session + active organization membership
- Reason:
  - this keeps frontend and backend deployment responsibilities separated
  - it makes the production origin boundary explicit without introducing tenant-by-domain behavior

## D-072: Railway PORT Binding

- Status: Approved
- The API must bind to Railway's injected `PORT` when it is present
- `API_PORT` remains the local-development override
- Railway deployments must not rely on a hard-coded API listen port
- Reason:
  - Railway health checks route traffic to the platform-assigned port
  - using `PORT` fallback avoids a production-only boot failure

## D-073: Payout Adjustment Record Model and Historical Preservation

- Status: Approved
- Payout adjustments are append-only correction records
- Historical preservation strategy:
  - approved batches remain immutable
  - exported batches remain immutable
  - reconciled batches remain immutable
  - existing payout rows are never overwritten by adjustments
  - adjustments may be created only for payout rows in `approved`, `exported`, or `reconciled` batches
  - payout rows in `draft` batches reject adjustments so draft batch deletion never indirectly deletes adjustment history
- Adjustment ownership:
  - one payout row may have many adjustment records
  - every adjustment belongs to exactly one payout row
- Adjustment interaction with payout batches:
  - adjustments are independent records
  - they are not materialized by mutating old payout batches
  - they do not reopen conversion attribution
  - they do not alter the Phase 7.1 payout-row uniqueness boundary
- Reason:
  - this preserves payout truth without retroactively rewriting financial history

## D-074: Payout Adjustment Identity, Types, and Snapshot Boundary

- Status: Approved
- Adjustment identity:
  - adjustments use immutable opaque public IDs
  - suggested public ID prefix: `adj_*`
- Internal database identifiers remain private
- Adjustment type model:
  - `positive`
  - `negative`
- Amount representation:
  - store a positive adjustment amount
  - use `adjustment_type` to indicate sign semantics
  - do not store a signed amount as the primary model
- Immutable adjustment snapshot fields:
  - `adjustment_id`
  - `organization_id`
  - `batch_id`
  - `payout_id`
  - `conversion_id`
  - `publisher_id`
  - `original_publisher_payout`
  - `adjustment_type`
  - `adjustment_amount`
  - `reason`
  - `created_at`
  - `created_by_membership_id`
- Reason:
  - explicit type plus positive amount is simpler and less ambiguous than a signed amount field
  - immutable adjustment records keep historical correction facts auditable

## D-075: Payout Adjustment RBAC, UI Scope, and Golden-Data Coverage

- Status: Approved
- Adjustment RBAC:
  - `owner`: allowed to create and read adjustments
  - `admin`: allowed to create and read adjustments
  - `manager`: allowed to read payout and adjustment history only
  - `analyst`: allowed to read payout and adjustment history only
  - `viewer`: denied
- Adjustment deletion:
  - not allowed in MVP
  - adjustments are immutable once created
- Minimum payout UI after adjustments:
  - payout batch list
  - payout batch detail
  - payout detail with adjustment history
  - no separate adjustment management surface is required for MVP
- Golden-data fixture coverage should include:
  - payout lifecycle fixtures
  - adjustment fixtures
  - duplicate-payment scenarios
  - reprocess-blocked scenarios
- Reason:
  - the simplest correct MVP is read-only history plus explicit create-only corrections
  - immutable adjustments reduce audit complexity and preserve traceability

## D-076: Payout Adjustment Operational Read Model

- Status: Approved
- Payout adjustments are exposed through dedicated payout-adjustment endpoints:
  - `POST /payout-adjustments`
  - `GET /payout-adjustments`
  - `GET /payout-adjustments/{adjustment_id}`
- Payout detail remains the primary place to inspect a payout row together with its adjustment history
- Effective publisher payout is a derived read-model value:
  - original publisher payout
  - plus positive adjustments
  - minus negative adjustments
- Batch reads must expose both:
  - `original_publisher_total`
  - `effective_publisher_total`
- Historical payout rows remain unchanged when adjustments are created
- Batch records remain unchanged when adjustments are created
- Failed payout-adjustment create attempts require audit logging for:
  - business-rule failures
  - validation failures
  - authorization denials
- Reason:
  - this keeps the correction flow append-only and keeps the original payout snapshot intact while still surfacing an operationally useful effective payout value

## D-077: Reporting Philosophy, Time Dimensions, and Visibility

- Status: Approved
- Reporting philosophy:
  - reporting is read-only
  - reports derive from immutable business facts
  - reports must never become a source of truth
  - tracking, conversions, payouts, and adjustments remain authoritative
  - reports are projections, not ownership entities
- Time dimensions:
  - traffic reports are driven by `clicked_at`
  - conversion received metrics are driven by `received_at`
  - conversion finalized metrics and conversion financial snapshot metrics are driven by `finalized_at`
  - conversion rejected metrics are driven by `received_at`
  - `occurred_at` remains source-supplied reference data and is not the default MVP aggregation time axis
  - payout batch operational metrics are driven by:
    - `approved_at` for approved-batch reporting
    - `exported_at` for exported-batch reporting
    - `reconciled_at` for reconciled-batch reporting
- Reporting visibility:
  - `owner`: allowed
  - `admin`: allowed
  - `manager`: allowed
  - `analyst`: allowed
  - `viewer`: denied
  - tenant isolation remains organization-scoped
- Reason:
  - reporting only stays correct if each domain uses one explicit timestamp boundary and never infers tenant or authority from the client

## D-078: Reporting Domains, Adjustment Treatment, and Derived Metrics

- Status: Approved
- Minimum MVP reporting domains:
  - traffic:
    - `click_count`
    - `unique_click_count`
  - conversions:
    - `received_conversion_count`
    - `finalized_conversion_count`
    - `rejected_conversion_count`
  - financial:
    - `advertiser_payout_total`
    - `original_publisher_payout_total`
    - `positive_adjustment_total`
    - `negative_adjustment_total`
    - `effective_publisher_payout_total`
  - batch:
    - `approved_batch_count`
    - `exported_batch_count`
    - `reconciled_batch_count`
- Unique-click rule:
  - unique clicks are counted as distinct non-null `request_ip_hash` values inside the active report bucket and grouping dimension
- Adjustment reporting:
  - reports must expose original payout totals and adjustment totals separately
  - reports must derive effective publisher payout as:
    - original publisher payout total
    - plus positive adjustment total
    - minus negative adjustment total
  - reports must not hide adjustments inside a single ambiguous publisher-payout number
- Minimum aggregation dimensions:
  - time bucket:
    - `day`
    - `month`
  - business dimensions:
    - `publisher`
    - `advertiser`
    - `offer`
    - `event_type`
  - payout operational dimension:
    - `batch`
  - MVP should use fixed report projections, not arbitrary multidimensional pivoting
- Minimum derived metrics:
  - `event_conversion_rate = finalized_conversion_count / click_count`
  - `earnings_per_click = original_publisher_payout_total / click_count`
  - `effective_earnings_per_click = effective_publisher_payout_total / click_count`
  - zero-denominator cases resolve to `0`
- Reason:
  - explicit original, adjustment, and effective totals preserve financial clarity without mutating the underlying payout facts

## D-079: Reporting Stability, Export Scope, and Performance Strategy

- Status: Approved
- Historical stability rules:
  - tier changes do not retroactively alter historical reporting because conversions and payouts use frozen snapshots
  - advertiser event payout changes do not retroactively alter historical reporting because conversions and payouts use frozen snapshots
  - payout adjustments create new immutable correction facts and may change effective payout reports, but original payout totals remain stable and separately visible
  - manual conversion reprocessing can affect reporting only while a conversion is still reprocessable
  - once a conversion belongs to any persisted payout row, reprocessing remains blocked and later corrections must use payout adjustments
- Export scope:
  - CSV only in MVP
  - Excel is excluded
  - PDF is excluded
- Performance strategy:
  - Phase 8.1 uses live PostgreSQL queries against authoritative tables and immutable snapshots
  - no Redis dependency
  - no OLAP engine
  - no materialized summaries or background aggregation in the minimum MVP implementation
- Audit interaction:
  - reports do not own audit history
  - audit remains a separate read model
  - reporting consumes immutable business facts only
- Golden-data boundary:
  - deterministic fixtures must cover traffic, conversions, payouts, adjustments, and reprocess-blocked scenarios so reporting projections are reproducible
- Reason:
  - live queries over PostgreSQL keep MVP implementation simple while preserving correctness and keeping future optimization options open

## D-080: Event Conversion Rate Semantics

- Status: Approved
- `event_conversion_rate` is defined as:
  - `finalized_conversion_count / click_count`
- The numerator is the finalized conversion count in the active reporting bucket and grouping dimension
- The denominator is the click count in the corresponding traffic bucket and grouping dimension
- Zero-denominator cases resolve to `0`
- `event_conversion_rate` may legitimately exceed `100%`
- Meridian MVP must not artificially cap this metric
- Future click-to-conversion ratio variants remain out of scope
- Reason:
  - one click may legitimately produce many finalized conversions in the approved attribution model
  - capping the metric would hide real event density rather than clarify it

## D-081: Reporting Export Delivery and Phase 8.2 UI Scope

- Status: Approved
- Report export delivery in MVP:
  - report export jobs do not exist
  - report export status entities do not exist
  - asynchronous report exports do not exist
  - queued report exports do not exist
  - CSV export is returned directly from the active reporting endpoint response only
- Phase 8.2 minimum remaining UI scope:
  - date-range filters
  - bucket-selection controls
  - dimension-selection controls
  - column sorting
  - pagination with page size and page navigation
  - direct CSV download buttons only
  - no export-request screens
  - no export-status screens
- Reason:
  - the approved reporting model is synchronous, read-only, and intentionally avoids introducing an export-job domain or background worker complexity
  - the remaining Phase 8.2 work is UI refinement over the existing reporting endpoints rather than a new reporting-export subsystem

## D-082: Reporting Query Model and Direct CSV Semantics

- Status: Approved
- Phase 8.2 extends only the existing reporting endpoints:
  - `GET /reports/traffic`
  - `GET /reports/conversions`
  - `GET /reports/financial`
  - `GET /reports/payout-batches`
- JSON report queries support:
  - `start_date`
  - `end_date`
  - `bucket`
  - `dimension`
  - endpoint-specific `sort_by`
  - `sort_direction`
  - `page`
  - `page_size`
- JSON report responses include:
  - `report.filters`
  - `report.sorting`
  - `report.pagination`
  - `report.rows`
- CSV delivery rules:
  - CSV remains direct-download only
  - CSV respects the active filter set
  - CSV respects the active sort field and sort direction
  - CSV ignores `page` and `page_size`
  - CSV returns the full filtered result set from the same endpoint
- UI behavior:
  - sorting remains table-only behavior
  - pagination remains previous/next plus page-size selection only
  - no export-request UI or export-status UI exists
- Reason:
  - paginated JSON is the minimum correct behavior for the report tables
  - unpaginated CSV preserves the approved direct-export model without introducing export jobs or asynchronous delivery

## D-083: MVP Subscription and Plan Catalog Model

- Status: Approved
- Subscription entity model:
  - every organization owns exactly one current subscription in steady state
  - a subscription belongs to exactly one organization
  - a subscription references exactly one plan
  - subscriptions use immutable internal and public identifiers
  - internal database IDs remain private
- Minimum current-subscription fields:
  - `id`
  - `organization_id`
  - `plan_id`
  - `status`
  - `trial_starts_at`
  - `trial_ends_at`
  - `current_period_starts_at`
  - `current_period_ends_at`
  - `cancelled_at`
  - `suspended_at`
  - `expired_at`
  - `created_at`
  - `updated_at`
- Plan catalog model:
  - plans are platform-owned catalog records
  - plans are shared across organizations
  - plans are not tenant-owned
  - plans use immutable IDs and stable machine codes; names are display-only
  - plan catalog status is limited to:
    - `active`
    - `archived`
  - archived plans may remain referenced historically but may not be newly assigned
- Commercial simplicity boundary:
  - one flat organization-level subscription only
  - no multi-subscription support
  - no multi-organization billing hierarchy
  - no metered billing
  - no coupon system
  - no proration logic
  - no invoice engine
- Historical commercial-terms rule:
  - once a plan has been referenced by any subscription, its commercial meaning is treated as historically fixed
  - future pricing or entitlement changes must use a new plan record rather than mutating the old plan in place
- Reason:
  - one organization to one current subscription is the minimum correct tenant-billing model for the approved Agency SaaS boundary
  - platform-owned immutable plans preserve historical meaning without introducing invoicing or billing-ledger complexity

## D-084: Subscription Lifecycle, Trial, Grace, and Expiry Semantics

- Status: Approved
- Subscription lifecycle states:
  - `trialing`
  - `active`
  - `suspended`
  - `cancelled`
  - `expired`
- State semantics:
  - `trialing`
    - organization is inside an approved trial window
    - trial entitlements end at `trial_ends_at`
  - `active`
    - organization has normal active entitlements for the assigned plan
  - `suspended`
    - platform-admin administrative hold
    - entitlements are treated as blocked regardless of period dates
  - `cancelled`
    - subscription is non-renewing
    - access may continue only until `current_period_ends_at`
  - `expired`
    - the subscription no longer grants active entitlements
- Allowed minimum lifecycle transitions:
  - `trialing -> active`
  - `trialing -> suspended`
  - `trialing -> expired`
  - `active -> suspended`
  - `active -> cancelled`
  - `active -> expired`
  - `cancelled -> active`
  - `cancelled -> suspended`
  - `cancelled -> expired`
  - `suspended -> active`
  - `suspended -> cancelled`
  - `suspended -> expired`
- Trial behavior:
  - trial is a subscription state, not a separate entity
  - at most one trial window is approved per organization in MVP
  - stacked, repeated, or concurrent trials are excluded
  - manual trial extension is `Platform Admin` only and must be audited
- Grace-period behavior:
  - no automatic grace-period entity or workflow exists in MVP
  - no failed-payment grace model exists because payment-processor workflows are excluded from MVP
  - any effective extension of access must happen through explicit platform-admin date changes and must be audited
- Expiry semantics:
  - expiry never deletes tenant data
  - expiry never changes tenant ownership boundaries
  - expiry never recalculates historical tracking, conversion, payout, or adjustment facts
  - once entitlement hooks exist, expiry removes active entitlements rather than mutating historical data visibility rules
- Reason:
  - these states are enough to express trial, normal access, administrative holds, non-renewing subscriptions, and ended access without adding payment-processor workflow complexity

## D-085: Entitlements, Usage Boundary, Billing RBAC, Audit, and Future Stripe Boundary

- Status: Approved
- Tenant ownership and membership interaction:
  - billing ownership is organization-scoped
  - memberships never own subscriptions or plans
  - active organization selection remains the tenant boundary for billing reads
  - billing must never trust organization identifiers from the frontend
- Feature entitlement philosophy:
  - entitlements are derived from:
    - subscription status
    - assigned plan
  - entitlements are not independent customer-managed billing records in MVP
  - entitlements are read-only projections, not their own billing source of truth
  - no add-ons, overrides, or bundle composition are approved in MVP
- Usage tracking boundary:
  - usage exists only to support future organization-scoped entitlement checks
  - usage is not a pricing engine
  - usage is not metered billing
  - traffic, conversion, payout, and adjustment event volumes are not approved as billable usage meters in MVP
- Billing RBAC:
  - `owner`
    - may view the organization subscription, current plan, subscription status, trial dates, period dates, and later effective entitlement or usage summaries
    - may not mutate subscription state, plan assignment, trials, or plan catalog in MVP
  - `admin`
    - may view the same billing read surfaces as owner
    - may not mutate subscription state, plan assignment, trials, or plan catalog in MVP
  - `manager`
    - denied billing reads
    - denied billing mutations
  - `analyst`
    - denied billing reads
    - denied billing mutations
  - `viewer`
    - denied billing reads
    - denied billing mutations
  - `Platform Admin`
    - owns all plan-catalog mutations
    - owns all manual and exception subscription-state mutations
    - owns all trial grants or extensions
    - owns all manual suspension, cancellation, reactivation, or expiry actions
- Existing-data visibility rule:
  - billing state must not delete or hide existing tenant records as a data-management mechanism
  - when billing enforcement is later applied, it may restrict feature access and write behavior, but it must not rewrite tenant scoping or historical facts
- Historical audit expectations:
  - all subscription-state changes require audit logging
  - all plan assignments or plan changes require audit logging
  - all trial date changes require audit logging
  - all suspension, cancellation, reactivation, and expiry actions require audit logging
  - all plan-catalog changes require audit logging
  - billing reads do not create billing-history records in MVP
  - subscription history remains current-state plus audit-log preservation in MVP; no separate billing-ledger or invoice-history engine is introduced
- Future Stripe integration boundary:
  - Stripe is out of scope for MVP implementation
  - future Stripe identifiers are external references only and must never replace Meridian subscription, organization, or plan IDs as authoritative identifiers
  - future payment-processor webhooks must synchronize into Meridian-owned subscription state rather than bypassing it
  - invoice, payment-intent, proration, coupon, and metered-billing workflows remain excluded from MVP
- Reason:
  - this keeps billing aligned with the existing tenant, RBAC, and immutable-record architecture while deferring processor complexity and advanced commerce features

## D-086: MVP Platform Admin Billing Mutation Boundary

- Status: Approved
- MVP `Platform Admin` billing mutation authority is implemented as an internal configuration-backed allowlist
- Current runtime source:
  - `PLATFORM_ADMIN_EMAILS`
- Mutation boundary rules:
  - the actor must still be an authenticated Meridian user
  - the actor must still resolve through an active membership in the selected organization
  - billing mutation never trusts organization identifiers from the frontend
  - owner and admin remain read-only billing roles
  - no tenant-facing self-service subscription mutation flow exists in MVP
- Scope:
  - this boundary applies only to Phase 9.1 internal billing mutation workflows
  - it does not create a new tenant-owned domain entity or a public platform-admin management surface
- Reason:
  - the billing architecture already required `Platform Admin`-only mutations
  - Phase 11 internal admin and operations surfaces do not exist yet
  - a configuration-backed internal allowlist is the smallest safe implementation that preserves the approved RBAC and tenant boundaries without inventing a premature platform-admin subsystem

## D-087: Entitlement Projection and Subscription-State Evaluation

- Status: Approved
- Entitlement ownership model:
  - entitlements are organization-scoped derived read models
  - entitlements are not independent customer-managed records
  - plans and subscriptions remain authoritative; entitlements are projections only
- Relationship between plan, subscription status, and entitlement projection:
  - the assigned plan defines the organization's plan envelope and future feature surface
  - the subscription status and time windows decide whether plan-derived access is currently active
  - the entitlement projection is evaluated from:
    - current organization subscription
    - assigned plan
    - current time
- MVP status evaluation rules:
  - `trialing`
    - entitlement access is active only while `trial_ends_at` is present and has not passed
    - after the trial window ends, the projection becomes inactive with blocking reason `trial_ended`
  - `active`
    - entitlement access is active
  - `suspended`
    - entitlement access is inactive immediately regardless of any period dates
  - `cancelled`
    - entitlement access remains active only while `current_period_ends_at` is present and has not passed
    - once the current period ends, the projection becomes inactive with blocking reason `cancelled`
  - `expired`
    - entitlement access is inactive immediately
- Plan-feature philosophy for MVP:
  - plan-derived `features` remain a read-only projection
  - no customer-managed overrides, add-ons, bundles, or per-feature entitlement records are introduced
  - Phase 9.2 may gate on coarse subscription access before any future plan-differentiated feature matrix exists
- Reason:
  - this keeps entitlement evaluation deterministic and derived from the already approved billing source-of-truth records without adding a new ownership layer

## D-088: Feature Gating, Read-Only Access, and Inactive Subscription Behavior

- Status: Approved
- Server-side gating strategy:
  - the API is authoritative for entitlement enforcement
  - the UI may reflect entitlement state, hide or disable controls, and show read-only messaging
  - the UI is never the enforcement boundary
- Phase 9.2 gating boundary:
  - apply entitlement checks to authenticated organization-scoped write endpoints
  - do not apply entitlement checks as a data-deletion or tenant-visibility mechanism
  - public click and conversion ingest surfaces remain on their existing tracking and attribution rules in MVP and are not newly gated by Phase 9.2 billing enforcement
- Allowed access by subscription state:
  - `trialing` inside the trial window:
    - normal read access
    - normal write access
  - `active`:
    - normal read access
    - normal write access
  - `suspended`:
    - historical reads remain available under existing RBAC
    - billing reads remain available to `owner` and `admin`
    - authenticated organization writes are denied
  - `cancelled` before `current_period_ends_at`:
    - normal read access
    - normal write access
  - `cancelled` after `current_period_ends_at`:
    - historical reads remain available under existing RBAC
    - billing reads remain available to `owner` and `admin`
    - authenticated organization writes are denied
  - `expired`:
    - historical reads remain available under existing RBAC
    - billing reads remain available to `owner` and `admin`
    - authenticated organization writes are denied
  - `trialing` after `trial_ends_at`:
    - historical reads remain available under existing RBAC
    - billing reads remain available to `owner` and `admin`
    - authenticated organization writes are denied
- Read-versus-write rule:
  - billing inactivity moves the tenant into read-only application access
  - it does not hide, rewrite, or delete historical tracking, conversion, payout, adjustment, reporting, or audit facts
- Billing-page rule:
  - owner/admin billing reads remain available in all subscription states so the tenant can inspect billing state and resolve access issues
- Failure semantics:
  - entitlement-denied operations return HTTP `403`
  - minimum error codes:
    - `billing_trial_ended`
    - `billing_subscription_suspended`
    - `billing_subscription_cancelled`
    - `billing_subscription_expired`
    - `billing_feature_not_entitled`
  - the error details should include the current `subscription_status` and the evaluated blocking reason where relevant
- Audit expectation for Phase 9.2:
  - existing billing state mutations remain audited
  - entitlement reads do not create audit records
  - entitlement-denied writes do not require new durable audit-log rows in Phase 9.2; any broader denial-audit model is deferred to later audit and security phases
- Reason:
  - read-only access after inactive subscription preserves historical truth and operator visibility while still creating a concrete server-side commercial boundary for new mutations

## D-089: Usage Boundary and Future Metered-Billing Separation

- Status: Approved
- Usage philosophy:
  - usage is organization-scoped
  - usage is an informational read model only in MVP
  - usage is not a pricing engine
  - usage is not an invoice engine
  - usage is not a billing ledger
- Usage ownership model:
  - usage is not a tenant-managed entity
  - usage is derived by Meridian for display and future entitlement checks only
- MVP usage scope:
  - usage does not determine pricing
  - usage does not create metered overage behavior
  - usage does not use clicks, conversions, payouts, or adjustments as billable quantities
- Future metered-billing boundary:
  - any future metered billing requires a separate approved architecture slice
  - it must not reinterpret the MVP usage placeholder as a pricing ledger
  - it must not backfill billable meaning onto historical clicks, conversions, payouts, or adjustments without a separate explicit approval
- Reason:
  - this preserves the approved simple subscription model while keeping future usage or metering work clearly separated from the MVP billing projection

## D-090: Platform-Admin Billing Recovery Surface Exclusion from Organization Write Gating

- Status: Approved
- Phase 9.2 organization write gating applies only to authenticated organization-scoped business write endpoints
- `PATCH /billing/subscription` remains outside that gating boundary
- Reason:
  - the billing mutation surface is the internal `Platform Admin` control path that must remain able to reactivate or repair suspended, cancelled, trial-ended, or expired organizations
  - gating that route with the same organization-write entitlement checks would remove the approved recovery path for inactive subscriptions
  - this exclusion does not weaken tenant safety because the route already remains `Platform Admin` only and still resolves organization scope through authenticated membership context

## D-091: Audit Read Model and Sensitive Action Coverage

- Status: Approved
- Audit logs remain append-only immutable records
- Audit endpoints are read-only:
  - `GET /audit-logs`
  - `GET /audit-logs/{audit_log_id}`
- No audit update, delete, restore, or replay endpoint exists in MVP
- Audit read RBAC remains:
  - `owner`: allowed
  - `admin`: allowed
  - `manager`: denied
  - `analyst`: denied
  - `viewer`: denied
- Tenant isolation remains organization-scoped on both list and detail reads
- Audit list supports:
  - pagination
  - `page_size`
  - allowlisted sorting
  - `action` filtering
  - `entity_type` filtering
  - actor filtering by `actor_user_id` and `actor_membership_id`
  - date-range filtering on `created_at`
- Audit response projection exposes:
  - `audit_log_id`
  - `action`
  - `entity_type`
  - `entity_id`
  - `actor_user_id`
  - `actor_membership_id`
  - `organization_id`
  - `before_state`
  - `after_state`
  - `metadata`
  - `created_at`
- `before_state`, `after_state`, and `metadata` are read projections derived from the immutable stored audit `details`; they do not create a second mutable audit store
- Phase 10.1 sensitive-action coverage includes:
  - membership provisioning, role changes, manager assignment changes, and deactivation
  - advertiser create, update, archive, and restore
  - publisher create, update, archive, and restore
  - publisher tier-setting and publisher postback-affecting changes
  - offer create, update, activation, pause, resume, archive, and restore
  - advertiser event payout changes on offer event definitions
  - offer assignment create, update, pause, resume, archive, and restore
  - custom payout override changes
  - payout lifecycle actions
  - payout adjustment creation and failed attempts
  - payout-affecting manual conversion reprocessing and payout-lock denials
- Reason:
  - Phase 10.1 needs a usable investigation surface over the already approved immutable audit trail
  - exposing a stable read projection over existing audit facts is simpler and safer than introducing a second audit storage model
  - sensitive payout-affecting configuration must be visible in the tenant audit trail to keep financial history explainable

## D-092: Phase 10.2 Security Middleware Boundary

- Status: Approved
- Phase 10.2 security hardening is centralized in transport middleware only
- Middleware responsibilities are limited to:
  - configurable fixed-window rate limiting
  - repeated failed-login throttling
  - password-reset request throttling
  - CSRF validation for authenticated browser mutation routes
- Middleware must not contain business authorization, tenant-resolution, billing, tracking, conversion, payout, reporting, or audit domain logic

### Configurable rate-limit boundary

- Public ingest rate limiting applies to:
  - `GET /t/{tracking_token}`
  - `POST /conversions/ingest`
  - `GET /gpixel`
  - `GET /goal`
- Auth-route rate limiting applies to:
  - `POST /auth/signup`
  - `POST /auth/login`
  - `POST /auth/password-reset/request`
  - `POST /auth/password-reset/reset`
- Rate-limit denials return HTTP `429` with the standard error envelope and explicit rate-limit error codes

### Login and password-reset throttling

- Failed-login throttling is keyed by:
  - client IP
  - normalized email when present
- Login throttling counts only repeated failed login outcomes and must not disclose whether an email exists
- Password-reset request throttling is keyed by:
  - client IP
  - normalized email when present
- Password-reset request behavior remains non-disclosing whether the target email exists

### CSRF validation model

- MVP CSRF protection uses trusted browser-origin validation
- Authenticated browser mutation requests must present an allowed `Origin` header
- If `Origin` is absent, an allowed `Referer` origin is accepted as the fallback
- Safe methods remain exempt:
  - `GET`
  - `HEAD`
  - `OPTIONS`
- Additional exemptions:
  - health and readiness routes
  - public click ingest
  - public conversion ingest
  - public auth challenge routes that are intentionally unauthenticated
- CSRF denials return HTTP `403` with explicit CSRF error codes

### Regression boundary

- Phase 10.2 must not change:
  - tenant isolation rules
  - billing gating rules
  - audit immutability
  - reporting semantics
  - tracking and conversion business attribution rules

- Reason:
  - Meridian needs the approved security controls without turning Phase 10.2 into a business-logic refactor
  - trusted-origin CSRF validation is the simplest correct browser-facing MVP control for the existing split frontend/API deployment model
  - central middleware keeps the hardening consistent across routes while preserving the approved business architecture

## D-093: Phase 11.1 Platform Operator Model and RBAC Boundary

- Status: Approved, Implemented in Phase 11.1
- Phase 11.1 internal operations are Meridian-owned internal support surfaces
- Internal operations are cross-tenant by design
- Internal operations are not tenant-owned
- Internal operations do not inherit tenant-role authority

### Platform operator identity

- `Platform Admin` is the only approved internal-operations role in MVP
- Organization roles:
  - `owner`
  - `admin`
  - `manager`
  - `analyst`
  - `viewer`
  have zero access to internal operations surfaces
- Organization owners and admins are not platform operators
- Existing tenant RBAC does not widen into cross-tenant support access

### Phase 11.1 safety boundary

- Internal operations are read-only
- No mutation endpoints are approved in the internal operations module
- No impersonation is approved
- No login-as-user flow is approved
- No session takeover is approved
- No bypass tokens are approved
- No hidden authorization shortcuts are approved
- No cross-tenant write powers are approved
- No bulk mutation tools are approved

### Relationship to existing platform-admin billing control

- The existing `PATCH /billing/subscription` recovery surface from `D-090` remains separate from Phase 11.1 internal operations
- Phase 11.1 does not broaden that mutation authority into a general cross-tenant operations write surface

- Reason:
  - Meridian needs a clean separation between tenant administration and Meridian-owned support operations
  - cross-tenant investigation can exist safely only as a narrow, explicit, audited, read-only internal capability

## D-094: Phase 11.1 Internal Lookup and Search Surface

- Status: Approved, Implemented in Phase 11.1
- Phase 11.1 freezes the minimum read-only internal lookup model for support, diagnostics, and investigation

### Supported internal lookup domains

- organizations
- users
- memberships
- publishers
- advertisers
- offers
- offer assignments
- clicks
- conversions
- payouts
- payout batches
- payout adjustments
- subscriptions

### Lookup authority

- Internal lookup binds by immutable public ID
- Public ID lookup is the authoritative exact-match path
- Names, emails, and other human-readable fields may be used for discovery only
- Names, emails, and other discovery values must never become identity authority or write authority

### Global search capability

- MVP includes one read-only global search capability for internal support users
- Global search is a discovery surface only
- Global search returns references to immutable public IDs and entity types
- Global search does not grant any special access beyond the internal read-only detail surfaces

### Support-oriented list and detail model

- MVP support list/detail scope is intentionally narrow:
  - collection/list views for organizations and users
  - exact public-ID detail views for all supported internal lookup domains
  - global search for cross-entity discovery
- This is the minimum correct support model for MVP
- Internal operations must not become a secondary admin product or analytics product

- Reason:
  - support work needs deterministic lookup by immutable identifiers first
  - one bounded search surface plus exact detail views is enough for investigation without overbuilding a full back-office platform

## D-095: Phase 11.1 Internal Operations Audit and Endpoint Responsibility Boundary

- Status: Approved, Implemented in Phase 11.1
- Every internal lookup must create an append-only audit record

### Required privileged-access audit contents

- platform actor identity
- target entity type
- target entity id
- timestamp
- request metadata

### Collection and search audit convention

- Exact detail lookups must record the exact target public ID
- Collection and search lookups must still create audit records
- For collection and search views, `target_entity_id` uses the literal scope marker `*`
- The underlying search or filter inputs must be preserved in audit metadata

### Endpoint responsibility freeze

- Approved Phase 11.1 internal endpoint responsibilities:
  - `GET /internal/search`
    - global cross-entity discovery
  - `GET /internal/organizations`
    - support-oriented organization list
  - `GET /internal/organizations/{org_id}`
    - exact organization detail by public ID
  - `GET /internal/users`
    - support-oriented user list
  - `GET /internal/users/{user_id}`
    - exact user detail by public ID
  - `GET /internal/memberships/{membership_id}`
    - exact membership detail by public ID
  - `GET /internal/publishers/{publisher_id}`
    - exact publisher detail by public ID
  - `GET /internal/advertisers/{advertiser_id}`
    - exact advertiser detail by public ID
  - `GET /internal/offers/{offer_id}`
    - exact offer detail by public ID
  - `GET /internal/offer-assignments/{assignment_id}`
    - exact offer-assignment detail by public ID
  - `GET /internal/clicks/{click_id}`
    - exact click detail by public ID
  - `GET /internal/conversions/{conversion_id}`
    - exact conversion detail by public ID
  - `GET /internal/payouts/{payout_id}`
    - exact payout detail by public ID
  - `GET /internal/payout-batches/{batch_id}`
    - exact payout-batch detail by public ID
  - `GET /internal/payout-adjustments/{adjustment_id}`
    - exact payout-adjustment detail by public ID
  - `GET /internal/subscriptions/{subscription_id}`
    - exact subscription detail by public ID
- No mutation endpoints are approved
- No impersonation or session-management endpoints are approved
- No bulk-action endpoints are approved

- Reason:
  - support needs explicit, auditable endpoint responsibilities before implementation starts
  - the approved surface stays intentionally narrow, read-only, and investigation-oriented

## D-096: Phase 11.1 Platform Actor Authentication Boundary

- Status: Approved, Implemented in Phase 11.1
- Internal operations are performed by `PlatformActor`
- `PlatformActor` is a separate actor type from `OrganizationActor`
- `PlatformActor` is not organization-scoped
- `PlatformActor` does not require `active_organization_id`
- `PlatformActor` does not inherit membership permissions
- `OrganizationActor` remains tenant-scoped
- `PlatformActor` and `OrganizationActor` must never be merged
- Internal operations must not create fake tenant context
- Internal operations must not widen tenant services
- Internal operations must not introduce hidden bypasses
- The existing `PATCH /billing/subscription` recovery surface remains separate and does not become a general cross-tenant actor model

- Reason:
  - cross-tenant support access cannot safely reuse tenant-scoped actor assumptions
  - a separate platform actor boundary prevents synthetic organization context, hidden bypass paths, and accidental widening of tenant services

## D-097: Phase 11.1 Privileged-Access Audit Storage and Visibility Boundary

- Status: Approved, Implemented in Phase 11.1
- Privileged-access audits are platform-owned
- Privileged-access audits are never tenant-visible
- Owner/admin audit screens must not expose privileged-access records
- Privileged-access audits may use separate storage or explicit visibility boundaries, but they must remain platform-only
- Privileged-access audits remain append-only
- MVP implementation uses separate `internal_audit_logs` storage to preserve the platform-only visibility boundary

### Required outcomes

- Every internal lookup must audit:
  - `success`
  - `not_found`
  - `empty_result`
  - `denied_access`

### Required metadata

- Every privileged-access audit record must include:
  - platform actor
  - target entity type
  - target entity id
  - timestamp
  - request metadata
  - `result_count` where applicable
  - `outcome`

### Collection and search convention

- Collection and search operations use `target_entity_id = "*"`
- Query inputs must be preserved in audit metadata

- Reason:
  - support lookup auditing is only safe if it remains invisible to tenant users and records both successful and unsuccessful privileged access attempts

## D-098: Phase 11.1 Internal Repository and Projection Boundary

- Status: Approved, Implemented in Phase 11.1
- Internal operations must use dedicated internal repositories and projections
- `ignoreTenant` flags are forbidden
- `bypassTenant` flags are forbidden
- Synthetic `OrganizationActor` instances are forbidden
- Tenant repositories remain organization-scoped
- Tenant services remain organization-scoped
- Internal repositories are read-only
- Internal repositories must expose only approved projections
- Secret-bearing fields are forbidden from internal projections
- Examples of forbidden fields:
  - `password_hash`
  - auth challenge tokens
  - password reset tokens
  - verification tokens
  - session secrets
- Exact public IDs remain the authoritative lookup mechanism

- Reason:
  - the safest support-read model is a separate read-only query boundary rather than tenant repository bypasses or shared secret-bearing projections

## D-099: Phase 11.1 Internal Search and Pagination Boundary

- Status: Approved, Implemented in Phase 11.1
- Cross-tenant search is an approved exception to normal organization-scoped search rules
- Internal search is discovery only
- Internal search results must contain minimal projections:
  - `entity_type`
  - `public_id`
  - display label
  - optional summary metadata
- Names and emails help discovery but are never authority identifiers
- Exact public-ID lookup remains authoritative
- Approved collection surfaces remain:
  - organizations
  - users
- All other domains remain detail lookup only
- Sorting must remain bounded
- Filtering must remain bounded
- Page size must be bounded
- Large export workflows are forbidden
- Analytics behavior is forbidden
- Bulk actions are forbidden
- No hidden admin product is being created

- Reason:
  - support search needs enough breadth for discovery, but bounded projections and pagination keep the internal surface investigative instead of analytic or operational

## D-100: Phase 11.1 Internal Endpoint Namespace and Response-Shape Boundary

- Status: Approved, Implemented in Phase 11.1
- Phase 11.1 internal operations must remain inside the explicit `/internal/*` endpoint namespace
- Approved internal operations are limited to the endpoint responsibilities already frozen in `D-095`
- Generic entity dispatch endpoints are forbidden
- Wildcard entity endpoints are forbidden
- GraphQL surfaces are forbidden
- Query-DSL surfaces are forbidden
- Export endpoints are forbidden
- Bulk-action endpoints are forbidden
- Internal operations must not become a generic admin framework

### Response boundary

- Internal responses must use bounded, endpoint-specific read models
- Exact-detail endpoints return one approved detail projection for one immutable public ID
- Collection endpoints return bounded summary rows only
- Global search returns minimal discovery references only
- Response shapes must not expose raw database rows
- Response shapes must not expose secret-bearing fields
- Arbitrary include/expand behavior is forbidden
- Arbitrary relation traversal is forbidden

### Minimum search response shape

- Internal search results are limited to:
  - `entity_type`
  - `public_id`
  - `display_label`
  - optional summary metadata

- Reason:
  - internal support endpoints need one stable namespace and bounded response contracts so implementation cannot drift into wildcard admin tooling, raw-record exposure, or ad hoc cross-tenant surfaces

## D-101: Initial Subscription Bootstrap Boundary

- Status: Approved
- Meridian MVP uses exactly one approved initial-subscription bootstrap model per organization
- That bootstrap is system-owned and occurs during organization creation
- The bootstrap actor is not:
  - a tenant `owner`
  - a tenant `admin`
  - a normal `Platform Admin` mutation flow
- The bootstrap is a distinct system operation that must:
  - create exactly one current subscription row for the new organization
  - assign the platform-designated bootstrap plan
  - initialize the organization's one approved trial window
  - write audit history for subscription creation and initial trial state

### Bootstrap plan selection

- Initial subscription bootstrap must resolve a deterministic platform-designated bootstrap plan
- Bootstrap plan selection must not depend on database row ordering such as "first active plan"
- Bootstrap plan selection must not trust tenant input
- The bootstrap selector may be configuration-backed, but it must bind by immutable plan identity rather than mutable display text

### Read and mutation boundary

- `GET /billing/subscription`
- `GET /billing/entitlements`
- `GET /billing/usage`
  must remain pure reads
- Billing read endpoints must never create subscription state
- First-subscription creation is not part of the normal `PATCH /billing/subscription` mutation path
- Later subscription-state, trial, and plan changes remain `Platform Admin` only under the existing billing mutation boundary

### Failure semantics

- If the bootstrap subscription cannot be created during organization creation, organization bootstrap must fail rather than silently creating billing state later on a read path
- Missing-subscription state after organization creation is a system inconsistency, not an approved steady-state billing flow
- If a legacy organization is encountered without a current subscription, billing read endpoints remain pure and surface that inconsistency as:
  - `GET /billing/subscription` -> `subscription = null`
  - `GET /billing/entitlements` -> `access_active = false`, `blocking_reason = no_subscription`
  - `GET /billing/usage` -> `subscription_id = null`, `plan_id = null`
- Legacy missing-subscription handling is diagnostic read behavior only and does not authorize a second bootstrap path

- Reason:
  - keeps billing reads pure and predictable
  - preserves the approved `Platform Admin` mutation boundary for later commercial state changes
  - makes the initial commercial state deterministic and auditable at the same root-tenant bootstrap boundary where the organization is created

## D-102: Billing Lifecycle Ownership Boundary

- Status: Approved
- Meridian distinguishes between:
  - system-owned subscription lifecycle mutations
  - `Platform Admin` exception mutations
- This refines the earlier coarse statement that `Platform Admin` owns all subscription-state mutations

### System-owned lifecycle mutations

- The following lifecycle flows are system-owned:
  - initial subscription bootstrap at organization creation
  - future payment-success synchronization
  - future recurring renewal or paid period rollover
  - future normal cancellation synchronization from the billing system of record
  - future natural expiry at the end of a subscription or trial period
  - future reactivation after successful payment or synchronized recovery
- System-owned lifecycle mutations are not tenant-owned actions
- System-owned lifecycle mutations are not `Platform Admin` actions
- System-owned lifecycle mutations must still write audit history with system/source metadata

### Platform Admin exception mutations

- `Platform Admin` retains ownership of exception and override flows:
  - manual plan overrides
  - manual status overrides
  - manual trial grant or extension
  - enterprise custom contract setup
  - support recovery
  - corruption repair
- `PATCH /billing/subscription` remains the MVP exception surface for those actions
- `PATCH /billing/subscription` is not the normal lifecycle engine for subscription state

### Future Stripe boundary

- Future Stripe or payment-processor webhooks belong to the system-owned lifecycle path
- Processor synchronization must mutate Meridian-owned subscription state as a system action
- Processor synchronization must not impersonate a tenant actor
- Processor synchronization must not be modeled as `Platform Admin` activity

- Reason:
  - normal billing lifecycle events are operational system facts, not support overrides
  - separating system lifecycle from human exception handling keeps audit meaning clear
  - this fits the already approved future processor-sync boundary without widening tenant authority

## D-103: MVP Money and Currency Boundary

- Status: Approved
- Meridian MVP uses one platform currency only:
  - `USD`
- No organization-level currency exists in MVP
- No advertiser-level currency exists in MVP
- No publisher-level currency exists in MVP
- No subscription-level currency override exists in MVP
- No FX conversion exists in MVP
- No multi-currency reporting exists in MVP

### Monetary scope

- The single-currency boundary applies to all Meridian MVP monetary values, including:
  - advertiser event payouts
  - assignment payout overrides
  - finalized conversion financial snapshots
  - payout rows
  - payout adjustments
  - financial reports
  - future plan pricing and subscription commercial terms

### Money representation

- Monetary values remain fixed-point decimal amounts with two fractional digits
- API transport continues to expose money as decimal strings
- Internal database storage continues to use exact decimal numeric types rather than binary floating point

### Future boundary

- Multi-currency support requires a separate approved architecture slice
- FX conversion requires a separate approved architecture slice
- Future Stripe pricing in MVP-compatible mode must use the same single platform currency

- Reason:
  - the current payout, adjustment, reporting, and billing model already assumes one coherent money domain
  - freezing a single currency avoids silent inconsistency before any processor integration or pricing expansion

## Campaign and partner metadata

Keep billing contacts and planning budgets on advertisers, location preferences on publishers and campaign reference information on offers. Optional fields preserve existing workflows. Budgets and traffic guidelines carry no enforcement semantics. Assignment redirect URLs remain authoritative.

## Phase 1.1 profile behavior

Use strict, optional JSONB profile fields and retain existing relational fields. Restrict administrative metadata to owners and admins. Preserve existing audit snapshots. Store logo links without fetching external assets. Do not collect KYC documents or bank credentials. KYC and payment settings are manual records. Targeting, visibility and test labels do not change delivery, access, reporting or payouts. Duplicating an offer opens a draft form, excluding identifiers, dates, internal notes and assignments. Saving uses normal creation validation.

## Tracking tools and delivery

The saved assignment remains the destination authority. Only query values support macros. Use the same financial snapshot logic for dry runs and real conversions. Publisher callbacks default to off until a workspace configures a destination. Use one durable job per conversion and at-least-once delivery with a stable deduplication key.

### Partner integrations 2.1 and 2.2

Organization members manage partners without deployment changes. Store high-entropy API key digests and encrypt retrievable HMAC and bearer credentials with AES-256-GCM bound to the partner ID. Require authentication on every conversion route and consume signed nonces once. Keep replay rejection separate from event deduplication. Authenticate the source without inferring that a click or purchase was genuine. Publisher overrides cannot inherit bearer credentials.

### Traffic review 2.3

Use conservative, fixed indicators for initial triage. The tenth click in 60 seconds for one assignment and hashed IP triggers a burst flag. A server receipt less than two seconds after a click triggers a speed flag. Either alone is advisory. Multiple flags, an automated user agent, negative latency or a high conversion rate trigger a payout hold. Rate counts distinct converted clicks per event among all assignment clicks in the last 24 hours, with at least 20 clicks and a threshold of 80%. Evaluate each conversion at first finalization without retroactive holds. Preserve tracking redirects, callback eligibility and reported conversion amounts. Human decisions are final and audited.

### Publisher portal 2.35

Partner access is an optional extension of the agency-owned publisher record. Email addresses can recur across agencies. The immutable publisher ID selects the login context. Every protected query resolves that publisher through a separate opaque session. Agency permissions remain independent. Publisher credentials, invitations and session tokens are stored as hashes. Suspension revokes sessions and outstanding setup links. Disabling also removes the password.

Use a single SQL view for approved publisher data. Approval currently means finalized with no review, a warning only or an explicit release. Also require both saved booleans for conversion visibility and postback selection. Never recalculate those decisions during financial reprocessing. Selection is independent of HTTP success, retries and whether a destination was configured. Apply this policy to historical records with complete decisions as well. Future publisher reporting must read the same view. Payout approval remains a separate agency operation.

### Publisher dashboard and assigned offers 2.36

Calculate dashboard conversions solely from publisher_approved_conversions, including period totals, top offers and charts. Click metrics count all tracked clicks and include repeats. Group clicks by received click time and conversions by finalized time in UTC. Conversion rate divides approved event count by total clicks in the selected period and may exceed 100% when clicks produce multiple events. Earnings are approved conversion amounts and do not claim payment settlement.

Publishers browse only existing assignments. Campaign details expose public descriptions, terms, restrictions, schedules, event names and publisher rates. Internal profile fields, advertiser identity, advertiser amounts, destination URLs, suppression percentages and credentials are excluded. Generating a link changes query parameters locally and creates no click. Preserve paused and archived assignments for reference while withholding their tracking paths.

### Publisher postbacks and reports 2.37–2.38

Persist callback ownership separately from permission grants. A grant permits a publisher to create a default when the agency has left it empty and to edit that publisher-owned default. It never transfers an agency destination or secret. Saving through the agency integration panel returns ownership to the agency. Callback URLs are never included in publisher delivery history. Publisher actions record host, method or conversion ID in a separate agency-visible activity trail without URL query strings or secrets.

Retries use the existing durable delivery record, preserve the conversion ID for idempotency, and require current approval, an unchanged default and publisher ownership. Publishers cannot retry agency overrides or successful deliveries. Do not resample percentage decisions during retry.

Reports derive conversion counts and amounts exclusively from publisher_approved_conversions. Clicks are counted by click time and conversions by finalization time. Exact attribution filters apply through the original click. Use grouped database queries and bounded result pages. Exports escape spreadsheet formulas and include headers for empty results.

### Publisher earnings and payment confirmation 2.39

Preserve the existing payout lifecycle and add explicit payment confirmation after reconciliation. Record one confirmation per batch and one frozen amount per payout. Require owner/admin access, write entitlement, a date up to today, an internal payment reference, nonnegative effective payout lines and a positive batch total. Repeated requests return the first record. Lock the batch and payout rows while snapshotting amounts. Adjustment creation locks the same payout row to serialize corrections with confirmation.

Publisher financial reads use a shared view joined to approved, visible, postback-selected conversions. Preserve original earnings and expose signed correction totals. Balance equals current net earnings less immutable confirmed amounts. Awaiting approval includes unbatched and draft rows. Awaiting payment includes unconfirmed approved, exported and reconciled rows. Later adjustments apply to already confirmed rows and may produce a negative balance. No payment execution, partial settlement, withdrawal requests or bank credential storage is introduced.

Statements are CSV snapshots at download time. They include visible line amounts, the saved payment date and confirmation time, and current corrections. Internal reference strings, agency-wide totals and internal adjustment reasons are excluded. All new financial permissions default to available for accounts with existing conversion and earnings access.

### Attribution and campaign operations 2.42–2.44

Separate technical intake status from business approval. Only finalized events may receive an approved/rejected agency decision. Manual approval is opt-in per offer, applies to new finalizations and is controlled by owners/admins. Pending events reserve conversion counts and advertiser revenue budget to prevent delayed review from overbooking capacity. Rejection releases reservations; later reapproval rechecks limits. Use existing advertiser rows as the serialization boundary, followed by offer/conversion locks in stable order. Payout reservations freeze business approval to protect committed financial records. Batch creation restricts candidates to the advertiser IDs whose locks it acquired; newly added partners wait for a subsequent batch.

Keep explicit click IDs authoritative. First/last matching selects repeated Sub IDs within one offer, with stable time/ID ordering and an optional server-receipt window. Ambiguity across offers remains a rejection. Preserve saved percentage decisions and finalized snapshots during approval and callback revival. Intake idempotency checks both external transaction ID and idempotency key; conflicting references return 409. Reconciliation previews must reject contradictory supplemental references and duplicate rows, then apply decisions atomically. Validate capacity against the complete planned decision set, including releases, before mutating any member.

Use additive versioned publisher views to include business approval in all publisher projections and callback eligibility without rewriting historical migrations. Keep prior views for compatibility, but all active application readers use v2. Previously delivered callbacks cannot be recalled. Reapproval may revive a cancelled undelivered callback with the same conversion identity; it never duplicates a delivered callback.

Enforce delivery schedules, expiry, conversion caps, advertiser revenue budgets and explicit targeting at the tracking boundary, and reserve financial capacity again at conversion finalization. Count finalized pending/approved events by source receipt UTC period, exclude rejected events and the current record on reprocessing. Tracking checks availability without promising inventory for unconverted clicks. A configured HTTPS fallback receives unavailable traffic without creating an accepted click. Browser categories and source parameters are compatibility signals. Trust country metadata only from configured socket-peer proxy networks and an ingress that overwrites the country header. Do not claim identity verification or advanced fraud prevention from these controls.

### Configurable fraud assessment

Extend the existing traffic review boundary rather than creating a second financial ledger or automatic refund path. Use additive, capped risk scores with an auditable policy snapshot. Preserve legacy defaults: automated clients, negative latency and high CVR score 70; ordinary burst/fast/late signals score 25; the default hold threshold is 50. Explicit known-block signals score 100. Optional repeated click/event limits score 70 and start disabled to preserve legitimate recurring orders. Monitor mode never creates an automatic hold or denies a click, including explicit block matches. Past monitor warnings are not retroactively turned into holds when mode changes.

Keep block rules tenant-owned and bounded to 200, using organization row locks for rule limits and revision-controlled policy updates. Store canonical exact IPs as SESSION_SECRET-keyed HMAC digests, not recoverable addresses. Source values are exact, case-sensitive utm_source matches. Never expose IP digests in API responses or audits; labels are administrator-provided case references. Platform trusted-proxy configuration remains the only authority for forwarded client addresses. Existing risk IP hashes are retained, while a separate canonical digest supports new block matching.

Assess once at first finalization under the existing advertiser lock. Count distinct converted clicks for CVR, excluding business-rejected and fraud-excluded conversions; count nonrejected records for optional per-click/event limits. Keep the received UTC interval bounded above and below. Save clean as well as flagged assessments. Capture the click policy separately from the conversion policy so later edits do not misstate which burst thresholds applied at click time. Preserve existing human decisions, financial snapshots, payout reservations and percentage outcomes. Neither authentication nor a risk score attests that a purchase or completed video play was real.

### Fraud overrides and advertiser evidence

Use existing offer/publisher records for versioned partial fraud overrides. Resolve agency → publisher → offer and validate all inherited combinations before configuration writes, plus assignment creation, so valid isolated settings cannot produce an invalid runtime policy. Policy edits serialize on the organization row; first assessments retain source revisions and resolved settings.

Separate advertiser evidence matching from business approval and fraud review. Freeze per-event verification requirements and received claims at first finalization. Persist immutable, agency-imported receipts keyed by advertiser/external event/event type, with click identity and report reference. Preview and atomically validate batches before writes, allow exact retries and reject conflicting replacements. Use USD order values independently of commission amounts. Video records must match total duration and support the claimed completed fraction; play duration may not exceed total duration. Imported records are trusted agency evidence, not independent transaction attestation.

Use additive v3 publisher views and payout eligibility checks for verification. Never turn a fraud release or business approval into an evidence override. Receipt imports may unlock eligible unresolved conversions without resampling percentages or re-pricing amounts. Prepare verification before callback enqueue, but defer first-finalization enqueue until the fraud assessment exists. Never rewrite historical payout/payment records or retroactively apply new event rules.

### Risk operations and review

Compute bounded SQL aggregates for event-based risk summaries and top-20 partner/source groups. In-app alerts are advisory live projections over explicit UTC windows, with separate audited acknowledgements. They never execute external notifications or suspend partners automatically. Keep alert thresholds explicit and fixed in this slice; allow external notification/reputation integrations only as later scoped work.

Reuse the existing traffic review lifecycle for bulk decisions. Preflight every pending member and payout reservation under stable advertiser/conversion locks before mutation. Preserve final human decisions and per-conversion audits. Export only agency-visible review evidence with bounded downloads and spreadsheet-safe text. Keep business approval, advertiser evidence, publisher percentage selection and fraud review independent.

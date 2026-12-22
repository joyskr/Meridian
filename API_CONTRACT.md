# Meridian API Contract

## Status

- Phase 0.6 API design freeze approved
- Phase 0.1 workspace bootstrap complete
- Phase 0.2 runtime skeleton complete
- Phase 0.3 delivery baseline complete
- Phase 1.1 auth core implemented:
  - `POST /auth/signup`
  - `POST /auth/verify-email`
  - `POST /auth/login`
  - `GET /auth/session`
  - `POST /auth/logout`
  - `POST /auth/password-reset/request`
  - `POST /auth/password-reset/reset`
- Phase 1.2 organization onboarding implemented:
  - `POST /organizations`
  - `GET /organizations`
  - `GET /organizations/current`
  - `POST /organizations/select-active`
- Phase 2.1 memberships and RBAC implemented:
  - `GET /memberships`
  - `GET /memberships/{membership_id}`
  - `PATCH /memberships/{membership_id}/role`
  - `PATCH /memberships/{membership_id}/deactivate`
- Phase 2.2 work-account provisioning and team assignment implemented:
  - `POST /memberships/provision-user`
  - `PATCH /memberships/{membership_id}/manager`
  - `DELETE /memberships/{membership_id}/manager`
- Phase 3.1 publisher records implemented:
  - `POST /publishers`
  - `GET /publishers`
  - `GET /publishers/{publisher_id}`
  - `PATCH /publishers/{publisher_id}`
  - `POST /publishers/{publisher_id}/archive`
  - `POST /publishers/{publisher_id}/restore`
  - `GET /publisher-tier-settings`
  - `PATCH /publisher-tier-settings`
- Phase 3.2 advertiser records implemented:
  - `POST /advertisers`
  - `GET /advertisers`
  - `GET /advertisers/{advertiser_id}`
  - `PATCH /advertisers/{advertiser_id}`
  - `POST /advertisers/{advertiser_id}/archive`
  - `POST /advertisers/{advertiser_id}/restore`
- Phase 4.1 offer core implemented:
  - `POST /offers`
  - `GET /offers`
  - `GET /offers/{offer_id}`
  - `PATCH /offers/{offer_id}`
  - `POST /offers/{offer_id}/activate`
  - `POST /offers/{offer_id}/pause`
  - `POST /offers/{offer_id}/resume`
  - `POST /offers/{offer_id}/archive`
  - `POST /offers/{offer_id}/restore`
- Phase 4.2 offer assignments and publisher controls implemented:
  - `POST /offer-assignments`
  - `GET /offer-assignments`
  - `GET /offer-assignments/{assignment_id}`
  - `PATCH /offer-assignments/{assignment_id}`
  - `POST /offer-assignments/{assignment_id}/pause`
  - `POST /offer-assignments/{assignment_id}/resume`
  - `POST /offer-assignments/{assignment_id}/archive`
  - `POST /offer-assignments/{assignment_id}/restore`
  - `GET /offer-assignments/{assignment_id}/tracking-link`
- Phase 5.1 tracking infrastructure implemented:
  - `GET /t/{tracking_token}`
  - `GET /tracking/clicks`
  - `GET /tracking/clicks/{click_id}`
- Phase 6.1 conversion intake implemented:
  - `POST /conversions/ingest`
  - `GET /gpixel`
  - `GET /goal`
  - `GET /conversions`
  - `GET /conversions/{conversion_id}`
- Phase 6.2 attribution and reprocessing implemented:
  - `POST /conversions/{conversion_id}/reprocess`
- Phase 7 payout backend implemented:
  - `POST /payout-batches/preview`
  - `POST /payout-batches`
  - `GET /payout-batches`
  - `GET /payout-batches/{batch_id}`
  - `DELETE /payout-batches/{batch_id}`
  - `POST /payout-batches/{batch_id}/approve`
  - `POST /payout-batches/{batch_id}/export`
  - `POST /payout-batches/{batch_id}/reconcile`
  - `GET /payouts`
  - `GET /payouts/{payout_id}`
  - `POST /payout-adjustments`
  - `GET /payout-adjustments`
  - `GET /payout-adjustments/{adjustment_id}`
- Phase 8 reporting implemented through Phase 8.2:
  - `GET /reports/traffic`
  - `GET /reports/conversions`
  - `GET /reports/financial`
  - `GET /reports/payout-batches`
- Phase 9.1 and 9.2 billing implemented:
  - `GET /billing/subscription`
  - `PATCH /billing/subscription`
  - `GET /billing/plans`
  - `GET /billing/entitlements`
  - `GET /billing/usage`
- Phase 10.1 audit reads implemented:
  - `GET /audit-logs`
  - `GET /audit-logs/{audit_log_id}`
- Phase 10.2 security hardening implemented:
  - configurable rate limiting on public ingest and public auth challenge routes
  - repeated failed-login throttling
  - password-reset request throttling
  - trusted-origin CSRF validation on authenticated browser mutation routes
- Phase 11.1 internal operations implemented:
  - `GET /internal/search`
  - `GET /internal/organizations`
  - `GET /internal/users`
  - `GET /internal/organizations/{org_id}`
  - `GET /internal/users/{user_id}`
  - `GET /internal/memberships/{membership_id}`
  - `GET /internal/publishers/{publisher_id}`
  - `GET /internal/advertisers/{advertiser_id}`
  - `GET /internal/offers/{offer_id}`
  - `GET /internal/offer-assignments/{assignment_id}`
  - `GET /internal/clicks/{click_id}`
  - `GET /internal/conversions/{conversion_id}`
  - `GET /internal/payouts/{payout_id}`
  - `GET /internal/payout-batches/{batch_id}`
  - `GET /internal/payout-adjustments/{adjustment_id}`
  - `GET /internal/subscriptions/{subscription_id}`
  - `PlatformActor` is separate from `OrganizationActor`
  - privileged-access audits are platform-only and never tenant-visible
  - internal operations must use dedicated internal read repositories and bounded minimal projections
  - internal operations must remain inside explicit `/internal/*` endpoints with bounded endpoint-specific response shapes only
- Operational endpoints implemented:
  - `GET /health`
  - `GET /ready`
- Auth endpoints still pending implementation:
  - `GET /auth/sessions`
  - `DELETE /auth/sessions/{session_id}`
  - `POST /auth/change-password`
- This file is the single source of truth for frontend/backend communication

## Global Rules

- Organization context is derived from authenticated session state
- No business endpoint trusts organization identifiers from the frontend as authority input
- All externally referenced business entity IDs are opaque immutable public identifiers generated by the backend
- Internal database identifiers must never be exposed through API or public tracking surfaces
- Tracking tokens are assignment-owned routing identities and are not interchangeable with public record identifiers
- Public endpoints are limited to authentication challenges, click ingest, and conversion ingest
- Browser requests are allowed only from configured origins; the production allowlist may include:
  - `https://meridian.rovminds.com`
  - `https://track.meridian.rovminds.com`
- Hostnames are deployment entrypoints only and do not change tenant authorization rules
- All write endpoints require validation, authorization, and tenant ownership checks
- Meridian MVP monetary values use one platform currency only:
  - `USD`
  - API transport exposes money as decimal strings
  - no organization-level currency, multi-currency reporting, or FX conversion exists in MVP
- Configurable HTTP `429` rate limiting applies to:
  - `GET /t/{tracking_token}`
  - `POST /conversions/ingest`
  - `GET /gpixel`
  - `GET /goal`
  - `POST /auth/signup`
  - `POST /auth/login`
  - `POST /auth/password-reset/request`
  - `POST /auth/password-reset/reset`
- Authenticated browser mutation routes require trusted-origin CSRF validation:
  - allowed request origins must match the configured browser-origin allowlist
  - `Origin` is authoritative when present
  - `Referer` origin is accepted only when `Origin` is absent
  - safe methods remain exempt:
    - `GET`
    - `HEAD`
    - `OPTIONS`
  - additional exemptions:
    - `GET /health`
    - `GET /ready`
    - `GET /t/{tracking_token}`
    - `POST /conversions/ingest`
    - `GET /gpixel`
    - `GET /goal`
    - public auth challenge routes
- Error shape, pagination, sorting, and filtering must stay consistent across modules
- Public tracking redirects use assignment-owned trusted redirect configuration only

## Authentication Classes

- `Public`
- `Authenticated`
- `Organization Member`
- `Organization Admin`
- `Platform Admin`

## RBAC Baseline

- Fixed MVP roles:
  - `owner`
  - `admin`
  - `manager`
  - `analyst`
  - `viewer`
- Membership statuses:
  - `active`
  - `deactivated`
- Tenant access is granted only through:
  - authenticated session
  - active membership
- `owner` and `admin` are the organization-administration roles for MVP
- `owner`-only actions:
  - assigning `owner`
  - assigning `admin`
  - demoting or deactivating `owner` or `admin`
  - future billing-related organization settings
- Billing visibility baseline:
  - `owner`: allowed
  - `admin`: allowed
  - all other org roles: denied
- Billing mutation baseline:
  - manual billing mutation endpoints are `Platform Admin` only until customer-facing billing workflow exists
- Internal operations baseline:
  - `Platform Admin`: allowed
  - `owner`: denied
  - `admin`: denied
  - `manager`: denied
  - `analyst`: denied
  - `viewer`: denied
- Audit log visibility baseline:
  - `owner`: allowed
  - `admin`: allowed
  - all other org roles: denied
- Custom roles are intentionally excluded from MVP
- Runtime-configurable role inheritance is intentionally excluded from MVP

## Module Inventory

### Auth

- `POST /auth/signup`
- `POST /auth/verify-email`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/session`
- `GET /auth/sessions`
- `DELETE /auth/sessions/{session_id}`
- `POST /auth/change-password`
- `POST /auth/password-reset/request`
- `POST /auth/password-reset/reset`

## Auth Endpoint Contracts

### `POST /auth/signup`

- Authentication: `Public`
- Request contract:
  - `email`: string, normalized email
  - `password`: string, minimum length 8
- Response contract:
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `user.created_at`
  - `challenge.purpose`
  - `challenge.expires_at`
- Failure notes:
  - may return HTTP `429` when auth-route rate limits are exceeded
- Implementation notes:
  - non-production environments may expose a `x-debug-verification-link` response header for local verification only
  - Isolated staging signup may return `debugVerificationLink` for an allowlisted test address. The registration page prints it in the browser console. Never share this single-use link.
- Status: implemented

### `POST /auth/verify-email`

- Authentication: `Public`
- Request contract:
  - `token`: string
- Response contract:
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `user.created_at`
- Status: implemented

### `POST /auth/login`

- Authentication: `Public`
- Request contract:
  - `email`: string
  - `password`: string
- Response contract:
  - `user.id`
  - `user.email`
  - `user.platform_admin` (boolean for navigation only, internal endpoints enforce authorization independently)
  - `user.email_verified`
  - `user.created_at`
  - `session.id`
  - `session.expires_at`
  - `session.current`
- Side effects:
  - sets session cookie
- Failure notes:
  - may return HTTP `429` for auth-route rate limiting
  - may return HTTP `429` for repeated failed-login throttling
- Status: implemented

### `GET /auth/session`

- Authentication: `Authenticated`
- Response contract:
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `user.created_at`
  - `session.id`
  - `session.expires_at`
  - `session.current`
- Status: implemented

### `POST /auth/logout`

- Authentication: `Authenticated`
- Response contract:
  - no body
- Side effects:
  - clears session cookie
- Failure notes:
  - authenticated browser mutation requests require trusted-origin CSRF validation
- Status: implemented

### `POST /auth/password-reset/request`

- Authentication: `Public`
- Request contract:
  - `email`: string
- Response contract:
  - `accepted`
- Failure notes:
  - may return HTTP `429` for auth-route rate limiting
  - may return HTTP `429` for repeated password-reset request throttling
- Implementation notes:
  - non-production environments may expose a `x-debug-password-reset-link` response header for local verification only
- Status: implemented

### `POST /auth/password-reset/reset`

- Authentication: `Public`
- Request contract:
  - `token`: string
  - `password`: string, minimum length 8
- Response contract:
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `user.created_at`
- Failure notes:
  - may return HTTP `429` when auth-route rate limits are exceeded
- Status: implemented

### Organizations

- `POST /organizations`
- `GET /organizations`
- `GET /organizations/current`
- `PATCH /organizations/current`
- `POST /organizations/select-active`

## Organization Endpoint Contracts

### `POST /organizations`

- Authentication: `Authenticated`
- Request contract:
  - `name`: string, trimmed, length 1-120
- Response contract:
  - `organization.id`
  - `organization.name`
  - `organization.created_at`
  - `organization.updated_at`
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
- Side effects:
  - creates owner membership for the authenticated user
  - sets the new organization as the active organization for the current session
  - performs the system-owned initial subscription bootstrap for the new organization
    - creates exactly one current subscription
    - assigns the platform bootstrap plan
    - initializes the organization's first approved trial window
- Status: implemented

### `GET /organizations`

- Authentication: `Authenticated`
- Response contract:
  - `organizations[]`
  - `organizations[].organization.id`
  - `organizations[].organization.name`
  - `organizations[].organization.created_at`
  - `organizations[].organization.updated_at`
  - `organizations[].membership.id`
  - `organizations[].membership.role`
  - `organizations[].membership.status`
  - `organizations[].membership.joined_at`
  - `organizations[].current`
- Status: implemented

### `GET /organizations/current`

- Authentication: `Authenticated`
- Response contract:
  - `organization`: object or `null`
  - `membership`: object or `null`
- Behavior:
  - returns `null` values when the session has no active organization selected
  - returns `null` values if the stored session selection no longer resolves through an active membership
- Status: implemented

### `POST /organizations/select-active`

- Authentication: `Authenticated`
- Request contract:
  - `organization_id`: string, immutable public organization identifier
- Response contract:
  - `organization.id`
  - `organization.name`
  - `organization.created_at`
  - `organization.updated_at`
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
- Validation rules:
  - organization must be reachable through an active membership for the authenticated user
- Status: implemented

### `PATCH /organizations/current`

- Authentication: `Authenticated`
- Status: contract-defined but not yet implemented

### Memberships

- `GET /memberships`
- `GET /memberships/{membership_id}`
- `POST /memberships/provision-user`
- `PATCH /memberships/{membership_id}/role`
- `PATCH /memberships/{membership_id}/manager`
- `DELETE /memberships/{membership_id}/manager`
- `PATCH /memberships/{membership_id}/deactivate`

## Membership Endpoint Contracts

### `GET /memberships`

- Authentication: `Organization Admin`
- Behavior:
  - requires an active organization selection on the session
  - requires an active membership for the authenticated user in that organization
- Response contract:
  - `memberships[]`
  - `memberships[].membership.id`
  - `memberships[].membership.role`
  - `memberships[].membership.status`
  - `memberships[].membership.joined_at`
  - `memberships[].membership.manager`
  - `memberships[].membership.manager.membership_id`
  - `memberships[].membership.manager.user_id`
  - `memberships[].membership.manager.email`
  - `memberships[].user.id`
  - `memberships[].user.email`
  - `memberships[].user.email_verified`
  - `memberships[].current`
- Status: implemented

### `GET /memberships/{membership_id}`

- Authentication: `Organization Admin`
- Behavior:
  - membership must belong to the session's active organization
- Response contract:
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
  - `membership.manager`
  - `membership.manager.membership_id`
  - `membership.manager.user_id`
  - `membership.manager.email`
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `current`
- Status: implemented

### `POST /memberships/provision-user`

- Authentication: `Organization Admin`
- Behavior:
  - requires an active organization selection on the session
  - creates a work-account user directly in the active organization
  - creates a membership immediately
  - marks the work-account email as verified at creation time
  - issues a one-time password-setup challenge for first login
- Request contract:
  - `email`: string, normalized email
  - `role`: one of `owner`, `admin`, `manager`, `analyst`, `viewer`
  - `manager_membership_id`: string or `null`
- Validation rules:
  - `owner` may provision any role
  - `admin` may provision only `manager`, `analyst`, or `viewer`
  - no provisioning flow may assign a role higher than the acting membership may assign
  - email must not already exist on any Meridian user
  - `manager_membership_id` may be set only when provisioning `analyst` or `viewer`
  - `manager_membership_id` must resolve to an active `manager` membership in the same organization
- Response contract:
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `user.created_at`
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
  - `membership.manager`
  - `password_setup.required`
  - `password_setup.token`
  - `password_setup.expires_at`
- Status: implemented

### `PATCH /memberships/{membership_id}/role`

- Authentication: `Organization Admin`
- Request contract:
  - `role`: one of `owner`, `admin`, `manager`, `analyst`, `viewer`
- Validation rules:
  - active organization selection is required
  - target membership must belong to the active organization
  - self-role change is forbidden
  - only `owner` may assign `owner` or `admin`
  - `admin` may manage only `manager`, `analyst`, and `viewer`
  - the last active owner cannot be demoted
- Response contract:
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
  - `membership.manager`
  - `membership.manager.membership_id`
  - `membership.manager.user_id`
  - `membership.manager.email`
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `current`
- Status: implemented

### `PATCH /memberships/{membership_id}/manager`

- Authentication: `Organization Admin`
- Request contract:
  - `manager_membership_id`: string
- Validation rules:
  - active organization selection is required
  - target membership must belong to the active organization
  - target membership must not be the current actor
  - only `analyst` or `viewer` memberships may be assigned to a manager
  - target membership must be active
  - `manager_membership_id` must resolve to an active `manager` membership in the same organization
  - target membership cannot be assigned to itself as manager
- Response contract:
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
  - `membership.manager`
  - `membership.manager.membership_id`
  - `membership.manager.user_id`
  - `membership.manager.email`
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `current`
- Status: implemented

### `DELETE /memberships/{membership_id}/manager`

- Authentication: `Organization Admin`
- Validation rules:
  - active organization selection is required
  - target membership must belong to the active organization
  - target membership must not be the current actor
  - only `analyst` or `viewer` memberships participate in manager assignment
- Response contract:
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
  - `membership.manager`
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `current`
- Status: implemented

### `PATCH /memberships/{membership_id}/deactivate`

- Authentication: `Organization Admin`
- Validation rules:
  - active organization selection is required
  - target membership must belong to the active organization
  - self-deactivation is forbidden
  - only `owner` may deactivate `owner` or `admin`
  - the last active owner cannot be deactivated
- Response contract:
  - `membership.id`
  - `membership.role`
  - `membership.status`
  - `membership.joined_at`
  - `membership.manager`
  - `membership.manager.membership_id`
  - `membership.manager.user_id`
  - `membership.manager.email`
  - `user.id`
  - `user.email`
  - `user.email_verified`
  - `current`
- Status: implemented

### Users

- `GET /users/me`
- `PATCH /users/me`

### Publishers

- `POST /publishers`
- `GET /publishers`
- `GET /publishers/{publisher_id}`
- `PATCH /publishers/{publisher_id}`
- `POST /publishers/{publisher_id}/archive`
- `POST /publishers/{publisher_id}/restore`

## Publisher Endpoint Contracts

### `POST /publishers`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - allows create only for `manager`, `admin`, or `owner`
- Request contract:
  - `name`: string, trimmed, length 1-160
  - `website_url`: string or `null`
  - `primary_contact_name`: string or `null`
  - `primary_contact_email`: string or `null`
  - `notes`: string or `null`
  - `publisher_tier`: optional `tier_1`, `tier_2`, `tier_3`, or `tier_4`
  - `publisher_postback_percent`: optional integer percentage `0`-`100`
- Validation rules:
  - exact normalized publisher name must be unique within the active organization among `active` publishers
  - website or domain is optional in MVP
  - `publisher_tier` and `publisher_postback_percent` may be set only by `owner` or `admin`
  - omitted `publisher_tier` defaults to `tier_1`
  - omitted `publisher_postback_percent` defaults to `100`
- Response contract:
  - `publisher.id`
  - `publisher.name`
  - `publisher.website_url`
  - `publisher.primary_contact_name`
  - `publisher.primary_contact_email`
  - `publisher.notes`
  - `publisher.publisher_tier`
  - `publisher.publisher_postback_percent`
  - `publisher.status`
  - `publisher.archived_at`
  - `publisher.created_at`
  - `publisher.updated_at`
- Status: implemented

### `GET /publishers`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - all active organization memberships may list publishers
- Query contract:
  - `status`: `active`, `archived`, or `all`
- Response contract:
  - `publishers[]`
  - `publishers[].id`
  - `publishers[].name`
  - `publishers[].website_url`
  - `publishers[].primary_contact_name`
  - `publishers[].primary_contact_email`
  - `publishers[].notes`
  - `publishers[].publisher_tier`
  - `publishers[].publisher_postback_percent`
  - `publishers[].status`
  - `publishers[].archived_at`
  - `publishers[].created_at`
  - `publishers[].updated_at`
- Status: implemented

### `GET /publishers/{publisher_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - publisher must belong to the active organization
- Response contract:
  - `publisher.id`
  - `publisher.name`
  - `publisher.website_url`
  - `publisher.primary_contact_name`
  - `publisher.primary_contact_email`
  - `publisher.notes`
  - `publisher.publisher_tier`
  - `publisher.publisher_postback_percent`
  - `publisher.status`
  - `publisher.archived_at`
  - `publisher.created_at`
  - `publisher.updated_at`
- Status: implemented

### `PATCH /publishers/{publisher_id}`

- Authentication: `Organization Member`
- Behavior:
  - allows update only for `manager`, `admin`, or `owner`
- Request contract:
  - `name`: string, optional
  - `website_url`: string or `null`, optional
  - `primary_contact_name`: string or `null`, optional
  - `primary_contact_email`: string or `null`, optional
  - `notes`: string or `null`, optional
  - `publisher_tier`: `tier_1`, `tier_2`, `tier_3`, or `tier_4`, optional
  - `publisher_postback_percent`: integer percentage `0`-`100`, optional
- Validation rules:
  - at least one field must be provided
  - publisher must belong to the active organization
  - archived publishers must be restored before update
  - exact normalized publisher name must be unique within the active organization among `active` publishers
  - `publisher_tier` is editable only by `owner` or `admin`
  - `publisher_postback_percent` is editable only by `owner` or `admin`
- Response contract:
  - `publisher.id`
  - `publisher.name`
  - `publisher.website_url`
  - `publisher.primary_contact_name`
  - `publisher.primary_contact_email`
  - `publisher.notes`
  - `publisher.publisher_tier`
  - `publisher.publisher_postback_percent`
  - `publisher.status`
  - `publisher.archived_at`
  - `publisher.created_at`
  - `publisher.updated_at`
- Status: implemented

### `POST /publishers/{publisher_id}/archive`

- Authentication: `Organization Member`
- Behavior:
  - allows archive only for `manager`, `admin`, or `owner`
  - archive is soft state change only
- Validation rules:
  - publisher must belong to the active organization
- Response contract:
  - `publisher.id`
  - `publisher.name`
  - `publisher.website_url`
  - `publisher.primary_contact_name`
  - `publisher.primary_contact_email`
  - `publisher.notes`
  - `publisher.publisher_tier`
  - `publisher.publisher_postback_percent`
  - `publisher.status`
  - `publisher.archived_at`
  - `publisher.created_at`
  - `publisher.updated_at`
- Status: implemented

### `POST /publishers/{publisher_id}/restore`

- Authentication: `Organization Member`
- Behavior:
  - allows restore only for `manager`, `admin`, or `owner`
- Validation rules:
  - publisher must belong to the active organization
  - restore must fail if an active publisher in the same organization already uses the same normalized name
- Response contract:
  - `publisher.id`
  - `publisher.name`
  - `publisher.website_url`
  - `publisher.primary_contact_name`
  - `publisher.primary_contact_email`
  - `publisher.notes`
  - `publisher.publisher_tier`
  - `publisher.publisher_postback_percent`
  - `publisher.status`
  - `publisher.archived_at`
  - `publisher.created_at`
  - `publisher.updated_at`
- Status: implemented

### `GET /publisher-tier-settings`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - access is limited to `owner` or `admin`
- Response contract:
  - `tier_settings.tier_1`
  - `tier_settings.tier_2`
  - `tier_settings.tier_3`
  - `tier_settings.tier_4`
  - `tier_settings.updated_at`
- Status: implemented

### `PATCH /publisher-tier-settings`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - access is limited to `owner` or `admin`
- Request contract:
  - `tier_1`: integer percentage `0`-`100`
  - `tier_2`: integer percentage `0`-`100`
  - `tier_3`: integer percentage `0`-`100`
  - `tier_4`: integer percentage `0`-`100`
- Response contract:
  - `tier_settings.tier_1`
  - `tier_settings.tier_2`
  - `tier_settings.tier_3`
  - `tier_settings.tier_4`
  - `tier_settings.updated_at`
- Status: implemented

### Advertisers

- `POST /advertisers`
- `GET /advertisers`
- `GET /advertisers/{advertiser_id}`
- `PATCH /advertisers/{advertiser_id}`
- `POST /advertisers/{advertiser_id}/archive`
- `POST /advertisers/{advertiser_id}/restore`

## Advertiser Endpoint Contracts

### `POST /advertisers`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - allows create only for `manager`, `admin`, or `owner`
- Request contract:
  - `name`: string, trimmed, length 1-160
  - `website_url`: string or `null`
  - `primary_contact_name`: string or `null`
  - `primary_contact_email`: string or `null`
  - `notes`: string or `null`
- Validation rules:
  - exact normalized advertiser name must be unique within the active organization among `active` advertisers
  - website or domain is optional in MVP
- Response contract:
  - `advertiser.id`
  - `advertiser.name`
  - `advertiser.website_url`
  - `advertiser.primary_contact_name`
  - `advertiser.primary_contact_email`
  - `advertiser.notes`
  - `advertiser.status`
  - `advertiser.archived_at`
  - `advertiser.created_at`
  - `advertiser.updated_at`
- Status: implemented

### `GET /advertisers`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - all active organization memberships may list advertisers
- Query contract:
  - `status`: `active`, `archived`, or `all`
- Response contract:
  - `advertisers[]`
  - `advertisers[].id`
  - `advertisers[].name`
  - `advertisers[].website_url`
  - `advertisers[].primary_contact_name`
  - `advertisers[].primary_contact_email`
  - `advertisers[].notes`
  - `advertisers[].status`
  - `advertisers[].archived_at`
  - `advertisers[].created_at`
  - `advertisers[].updated_at`
- Status: implemented

### `GET /advertisers/{advertiser_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - advertiser must belong to the active organization
- Response contract:
  - `advertiser.id`
  - `advertiser.name`
  - `advertiser.website_url`
  - `advertiser.primary_contact_name`
  - `advertiser.primary_contact_email`
  - `advertiser.notes`
  - `advertiser.status`
  - `advertiser.archived_at`
  - `advertiser.created_at`
  - `advertiser.updated_at`
- Status: implemented

### `PATCH /advertisers/{advertiser_id}`

- Authentication: `Organization Member`
- Behavior:
  - allows update only for `manager`, `admin`, or `owner`
- Request contract:
  - `name`: string, optional
  - `website_url`: string or `null`, optional
  - `primary_contact_name`: string or `null`, optional
  - `primary_contact_email`: string or `null`, optional
  - `notes`: string or `null`, optional
- Validation rules:
  - at least one field must be provided
  - advertiser must belong to the active organization
  - archived advertisers must be restored before update
  - exact normalized advertiser name must be unique within the active organization among `active` advertisers
- Response contract:
  - `advertiser.id`
  - `advertiser.name`
  - `advertiser.website_url`
  - `advertiser.primary_contact_name`
  - `advertiser.primary_contact_email`
  - `advertiser.notes`
  - `advertiser.status`
  - `advertiser.archived_at`
  - `advertiser.created_at`
  - `advertiser.updated_at`
- Status: implemented

### `POST /advertisers/{advertiser_id}/archive`

- Authentication: `Organization Member`
- Behavior:
  - allows archive only for `manager`, `admin`, or `owner`
  - archive is soft state change only
- Validation rules:
  - advertiser must belong to the active organization
- Response contract:
  - `advertiser.id`
  - `advertiser.name`
  - `advertiser.website_url`
  - `advertiser.primary_contact_name`
  - `advertiser.primary_contact_email`
  - `advertiser.notes`
  - `advertiser.status`
  - `advertiser.archived_at`
  - `advertiser.created_at`
  - `advertiser.updated_at`
- Status: implemented

### `POST /advertisers/{advertiser_id}/restore`

- Authentication: `Organization Member`
- Behavior:
  - allows restore only for `manager`, `admin`, or `owner`
- Validation rules:
  - advertiser must belong to the active organization
  - restore must fail if an active advertiser in the same organization already uses the same normalized name
- Response contract:
  - `advertiser.id`
  - `advertiser.name`
  - `advertiser.website_url`
  - `advertiser.primary_contact_name`
  - `advertiser.primary_contact_email`
  - `advertiser.notes`
  - `advertiser.status`
  - `advertiser.archived_at`
  - `advertiser.created_at`
  - `advertiser.updated_at`
- Status: implemented

### Offers

- `POST /offers`
- `GET /offers`
- `GET /offers/{offer_id}`
- `PATCH /offers/{offer_id}`
- `POST /offers/{offer_id}/activate`
- `POST /offers/{offer_id}/pause`
- `POST /offers/{offer_id}/resume`
- `POST /offers/{offer_id}/archive`
- `POST /offers/{offer_id}/restore`

## Offer Endpoint Contracts

### `POST /offers`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - allows create only for `manager`, `admin`, or `owner`
  - every offer must belong to exactly one advertiser in the active organization
- Request contract:
  - `advertiser_id`: string, immutable advertiser identifier
  - `name`: string, trimmed, length 1-160
  - `description`: string or `null`
  - `tracking_slug`: string or `null`
  - `terms`: string or `null`
  - `start_at`: ISO datetime string or `null`
  - `end_at`: ISO datetime string or `null`
  - `daily_cap`: non-negative integer or `null`
  - `monthly_cap`: non-negative integer or `null`
  - `overall_cap`: non-negative integer or `null`
  - `event_definitions[]`
  - `event_definitions[].event_code`: lowercase machine identifier, unique within the offer
  - `event_definitions[].event_name`: string, trimmed, length 1-120
  - `event_definitions[].advertiser_payout`: decimal string greater than 0
- Validation rules:
  - advertiser must belong to the active organization
  - advertiser must be active
  - exact normalized offer name must be unique within the active organization for the same advertiser among non-archived offers
  - custom events must be explicit offer-defined records, not free-text conversion payload values
  - `tracking_slug` is informational only and must not be used as a tracking or attribution key
- Response contract:
  - `offer.id`
  - `offer.advertiser.id`
  - `offer.advertiser.name`
  - `offer.name`
  - `offer.description`
  - `offer.tracking_slug`
  - `offer.terms`
  - `offer.start_at`
  - `offer.end_at`
  - `offer.daily_cap`
  - `offer.monthly_cap`
  - `offer.overall_cap`
  - `offer.status`
  - `offer.archived_at`
  - `offer.created_at`
  - `offer.updated_at`
  - `offer.event_definitions[]`
  - `offer.event_definitions[].id`
  - `offer.event_definitions[].event_code`
  - `offer.event_definitions[].event_name`
  - `offer.event_definitions[].advertiser_payout`
- Status: implemented

### `GET /offers`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - all active organization memberships may read all offers in the active organization
- Query contract:
  - `status`: `draft`, `active`, `paused`, `archived`, or `all`
- Response contract:
  - `offers[]`
  - `offers[].id`
  - `offers[].advertiser.id`
  - `offers[].advertiser.name`
  - `offers[].name`
  - `offers[].tracking_slug`
  - `offers[].status`
  - `offers[].event_count`
  - `offers[].created_at`
  - `offers[].updated_at`
- Status: implemented

### `GET /offers/{offer_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - offer must belong to the active organization
  - all active organization memberships may read any active-organization offer
- Response contract:
  - `offer.id`
  - `offer.advertiser.id`
  - `offer.advertiser.name`
  - `offer.name`
  - `offer.description`
  - `offer.tracking_slug`
  - `offer.terms`
  - `offer.start_at`
  - `offer.end_at`
  - `offer.daily_cap`
  - `offer.monthly_cap`
  - `offer.overall_cap`
  - `offer.status`
  - `offer.archived_at`
  - `offer.created_at`
  - `offer.updated_at`
  - `offer.event_definitions[]`
- Status: implemented

### `PATCH /offers/{offer_id}`

- Authentication: `Organization Member`
- Behavior:
  - allows update only for `manager`, `admin`, or `owner`
- Request contract:
  - `advertiser_id`: string, optional
  - `name`: string, optional
  - `description`: string or `null`, optional
  - `tracking_slug`: string or `null`, optional
  - `terms`: string or `null`, optional
  - `start_at`: ISO datetime string or `null`, optional
  - `end_at`: ISO datetime string or `null`, optional
  - `daily_cap`: non-negative integer or `null`, optional
  - `monthly_cap`: non-negative integer or `null`, optional
  - `overall_cap`: non-negative integer or `null`, optional
  - `event_definitions[]`: optional full replacement list
- Validation rules:
  - at least one field must be provided
  - offer must belong to the active organization
  - archived offers must be restored before update
  - if `advertiser_id` is changed, the target advertiser must belong to the active organization and be active
  - exact normalized offer name must be unique within the active organization for the effective advertiser among non-archived offers
  - `tracking_slug` remains informational only
- Response contract:
  - `offer` detail object as defined above
- Status: implemented

### `POST /offers/{offer_id}/activate`

- Authentication: `Organization Member`
- Behavior:
  - allows activation only for `manager`, `admin`, or `owner`
  - activation transitions `draft -> active`
- Validation rules:
  - offer must belong to the active organization
  - current state must be `draft`
  - linked advertiser must be active at activation time
  - offer must define at least one event definition before activation
- Response contract:
  - `offer` detail object as defined above
- Status: implemented

### `POST /offers/{offer_id}/pause`

- Authentication: `Organization Member`
- Behavior:
  - allows pause only for `manager`, `admin`, or `owner`
  - pause transitions `active -> paused`
- Validation rules:
  - offer must belong to the active organization
  - current state must be `active`
- Response contract:
  - `offer` detail object as defined above
- Status: implemented

### `POST /offers/{offer_id}/resume`

- Authentication: `Organization Member`
- Behavior:
  - allows resume only for `manager`, `admin`, or `owner`
  - resume transitions `paused -> active`
- Validation rules:
  - offer must belong to the active organization
  - current state must be `paused`
  - linked advertiser must be active at resume time
- Response contract:
  - `offer` detail object as defined above
- Status: implemented

### `POST /offers/{offer_id}/archive`

- Authentication: `Organization Member`
- Behavior:
  - allows archive only for `manager`, `admin`, or `owner`
  - archive is a soft lifecycle transition from `draft`, `active`, or `paused`
- Validation rules:
  - offer must belong to the active organization
- Response contract:
  - `offer` detail object as defined above
- Status: implemented

### `POST /offers/{offer_id}/restore`

- Authentication: `Organization Member`
- Behavior:
  - allows restore only for `manager`, `admin`, or `owner`
  - restore transitions `archived -> draft`
- Validation rules:
  - offer must belong to the active organization
  - restore must fail if a non-archived offer for the same advertiser already uses the same normalized name
- Response contract:
  - `offer` detail object as defined above
- Status: implemented

### Offer Assignments

- `POST /offer-assignments`
- `GET /offer-assignments`
- `GET /offer-assignments/{assignment_id}`
- `PATCH /offer-assignments/{assignment_id}`
- `POST /offer-assignments/{assignment_id}/pause`
- `POST /offer-assignments/{assignment_id}/resume`
- `POST /offer-assignments/{assignment_id}/archive`
- `POST /offer-assignments/{assignment_id}/restore`
- `GET /offer-assignments/{assignment_id}/tracking-link`

## Offer Assignment Endpoint Contracts

### `POST /offer-assignments`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - allows create only for `manager`, `admin`, or `owner`
  - creates an `active` assignment immediately
- Request contract:
  - `offer_id`: string, immutable offer identifier
  - `publisher_id`: string, immutable publisher identifier
  - `redirect_url`: string, absolute `http` or `https` URL
  - `conversion_visibility_percent`: integer percentage `0`-`100`, optional
  - `postback_percent`: integer percentage `0`-`100`, optional
  - `payout_overrides[]`: optional
  - `payout_overrides[].event_code`: lowercase machine identifier for an event defined on the offer
  - `payout_overrides[].publisher_payout_amount`: decimal string greater than 0
- Validation rules:
  - omitted `conversion_visibility_percent` defaults to `100`
  - omitted `postback_percent` defaults to `100`
  - `redirect_url` is required and is owned by the assignment
  - publisher must belong to the active organization and be `active`
  - offer must belong to the active organization and must not be `archived`
  - at most one non-archived assignment may exist for the same `Offer + Publisher` pair
  - payout override event codes must be unique within the request
  - payout overrides may reference only event codes defined on the offer
  - payout overrides are fixed amounts only; percentage overrides are excluded
- Response contract:
  - `assignment.id`
  - `assignment.offer.id`
  - `assignment.offer.name`
  - `assignment.offer.status`
  - `assignment.publisher.id`
  - `assignment.publisher.name`
  - `assignment.publisher.status`
  - `assignment.publisher.publisher_tier`
  - `assignment.publisher.publisher_postback_percent`
  - `assignment.publisher.tier_payout_percent`
  - `assignment.redirect_url`
  - `assignment.conversion_visibility_percent`
  - `assignment.postback_percent`
  - `assignment.effective_postback_percent`
  - `assignment.payout_overrides[]`
  - `assignment.payout_overrides[].id`
  - `assignment.payout_overrides[].event_code`
  - `assignment.payout_overrides[].event_name`
  - `assignment.payout_overrides[].publisher_payout_amount`
  - `assignment.tracking_link.tracking_path`
  - `assignment.status`
  - `assignment.archived_at`
  - `assignment.created_at`
  - `assignment.updated_at`
- Status: implemented

### `GET /offer-assignments`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - all active organization memberships may read all assignments in the active organization
- Query contract:
  - `status`: `active`, `paused`, `archived`, or `all`
- Response contract:
  - `assignments[]`
  - `assignments[].id`
  - `assignments[].offer.id`
  - `assignments[].offer.name`
  - `assignments[].publisher.id`
  - `assignments[].publisher.name`
  - `assignments[].publisher.publisher_tier`
  - `assignments[].publisher.publisher_postback_percent`
  - `assignments[].publisher.tier_payout_percent`
  - `assignments[].conversion_visibility_percent`
  - `assignments[].postback_percent`
  - `assignments[].effective_postback_percent`
  - `assignments[].payout_override_count`
  - `assignments[].status`
  - `assignments[].created_at`
  - `assignments[].updated_at`
- Status: implemented

### `GET /offer-assignments/{assignment_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - assignment must belong to the active organization
- Response contract:
  - `assignment` detail object as defined on create
- Status: implemented

### `PATCH /offer-assignments/{assignment_id}`

- Authentication: `Organization Member`
- Behavior:
  - allows update only for `manager`, `admin`, or `owner`
  - `offer_id` and `publisher_id` are immutable after creation
- Request contract:
  - `redirect_url`: string, absolute `http` or `https` URL, optional
  - `conversion_visibility_percent`: integer percentage `0`-`100`, optional
  - `postback_percent`: integer percentage `0`-`100`, optional
  - `payout_overrides[]`: optional full replacement list
- Validation rules:
  - at least one field must be provided
  - when present, `redirect_url` must be a valid `http` or `https` URL
  - archived assignments must be restored before update
  - payout override event codes must be unique within the request
  - payout overrides may reference only event codes defined on the linked offer
- Response contract:
  - `assignment` detail object as defined on create
- Status: implemented

### `POST /offer-assignments/{assignment_id}/pause`

- Authentication: `Organization Member`
- Behavior:
  - allows pause only for `manager`, `admin`, or `owner`
  - pause transitions `active -> paused`
- Response contract:
  - `assignment` detail object as defined on create
- Status: implemented

### `POST /offer-assignments/{assignment_id}/resume`

- Authentication: `Organization Member`
- Behavior:
  - allows resume only for `manager`, `admin`, or `owner`
  - resume transitions `paused -> active`
- Validation rules:
  - linked offer must not be `archived`
  - linked publisher must be `active`
- Response contract:
  - `assignment` detail object as defined on create
- Status: implemented

### `POST /offer-assignments/{assignment_id}/archive`

- Authentication: `Organization Member`
- Behavior:
  - allows archive only for `manager`, `admin`, or `owner`
  - archive transitions `active` or `paused` to `archived`
- Response contract:
  - `assignment` detail object as defined on create
- Status: implemented

### `POST /offer-assignments/{assignment_id}/restore`

- Authentication: `Organization Member`
- Behavior:
  - allows restore only for `manager`, `admin`, or `owner`
  - restore transitions `archived -> paused`
- Validation rules:
  - linked offer must not be `archived`
  - linked publisher must be `active`
  - restore must fail if another non-archived assignment already exists for the same `Offer + Publisher` pair
- Response contract:
  - `assignment` detail object as defined on create
- Status: implemented

### `GET /offer-assignments/{assignment_id}/tracking-link`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
- Response contract:
  - `tracking_link.assignment_id`
  - `tracking_link.tracking_path`
- Validation rules:
  - `tracking_link.assignment_id` is the immutable public assignment identifier
  - `tracking_path` uses assignment-owned opaque tracking tokens
  - public tracking interfaces must never expose internal database identifiers
- Status: implemented

### Tracking

- `GET /t/{tracking_token}`
- `GET /tracking/clicks`
- `GET /tracking/clicks/{click_id}`
- Tracking identity rules:
  - `tracking_token` is an opaque immutable assignment-owned routing identity
  - `tracking_token` is not a public record identifier
  - public tracking resolution must derive organization, offer, and publisher context only from the resolved assignment token
  - archived historical tokens are never rebound to different assignments

## Tracking Endpoint Contracts

### `GET /t/{tracking_token}`

- Authentication: `Public`
- Purpose:
  - resolve tracking context through assignment-owned tracking token
  - create click fact
  - redirect to trusted assignment-owned destination
- Success behavior:
  - returns HTTP `302`
  - sets `Location` header to the resolved assignment `redirect_url`
  - no JSON response body is required on success
- Validation and security rules:
  - caller-supplied organization, offer, advertiser, publisher, or assignment identifiers are ignored
  - organization, assignment, offer, publisher, and advertiser context are derived only from the resolved tracking token
  - traffic is accepted only when:
    - assignment status is `active`
    - offer status is `active`
    - publisher status is `active`
    - advertiser status is `active`
    - assignment has a configured `redirect_url`
  - malformed tracking token -> HTTP `400`, `tracking_token_invalid`, no redirect
  - unknown token -> HTTP `404`, `tracking_unavailable`, no redirect
  - paused assignment -> HTTP `404`, `tracking_unavailable`, no redirect
  - archived assignment -> HTTP `404`, `tracking_unavailable`, no redirect
  - other non-traffic-eligible resolved state -> HTTP `404`, `tracking_unavailable`, no redirect
- Click persistence contract:
  - create immutable `clk_*` click public ID
  - persist resolved public identifiers for:
    - organization
    - assignment
    - offer
    - publisher
    - advertiser
  - persist hashed IP only
  - persist only approved attribution parameters:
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
  - ignore unknown query parameters for durable click persistence
- Status: implemented

### `GET /tracking/clicks`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - click read access is limited to `owner`, `admin`, `manager`, and `analyst`
- Query contract:
  - `assignment_id`: string, optional
  - `offer_id`: string, optional
  - `publisher_id`: string, optional
  - `advertiser_id`: string, optional
- Response contract:
  - `clicks[]`
  - `clicks[].id`
  - `clicks[].organization.id`
  - `clicks[].assignment.id`
  - `clicks[].offer.id`
  - `clicks[].offer.name`
  - `clicks[].publisher.id`
  - `clicks[].publisher.name`
  - `clicks[].advertiser.id`
  - `clicks[].advertiser.name`
  - `clicks[].clicked_at`
  - `clicks[].tracking_resolution_status`
- Status: implemented

### `GET /tracking/clicks/{click_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - click must belong to the active organization
  - click read access is limited to `owner`, `admin`, `manager`, and `analyst`
- Response contract:
  - `click.id`
  - `click.organization.id`
  - `click.assignment.id`
  - `click.offer.id`
  - `click.offer.name`
  - `click.publisher.id`
  - `click.publisher.name`
  - `click.advertiser.id`
  - `click.advertiser.name`
  - `click.clicked_at`
  - `click.tracking_resolution_status`
  - `click.tracking_resolution.status`
  - `click.tracking_resolution.redirect_url`
  - `click.request_metadata.ip_hash`
  - `click.request_metadata.attribution`
  - `click.request_metadata.attribution.sub1`
  - `click.request_metadata.attribution.sub2`
  - `click.request_metadata.attribution.sub3`
  - `click.request_metadata.attribution.sub4`
  - `click.request_metadata.attribution.sub5`
  - `click.request_metadata.attribution.utm_source`
  - `click.request_metadata.attribution.utm_medium`
  - `click.request_metadata.attribution.utm_campaign`
  - `click.request_metadata.attribution.utm_content`
  - `click.request_metadata.attribution.utm_term`
  - `click.request_metadata.user_agent`
  - `click.request_metadata.referer`
  - `click.request_metadata.request_id`
- Status: implemented

## Tracking Privacy Boundary

- Phase 5.2 implements the approved long-term click metadata boundary:
  - hashed IP only for durable click storage
  - whitelist-based attribution parameter persistence only
  - approved durable attribution parameters:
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
- Full raw query-string persistence is not approved for durable click storage
- Raw IP is not approved for durable click storage
- Unknown query parameters are ignored rather than durably persisted
- Click read contracts now expose hashed IP plus whitelisted attribution only

### Conversions

- `POST /conversions/ingest`
- `GET /gpixel`
- `GET /goal`
- `GET /conversions`
- `GET /conversions/{conversion_id}`
- `POST /conversions/{conversion_id}/reprocess`

## Conversion Architecture Freeze

- Conversion public IDs use the opaque immutable `cnv_*` strategy
- Internal database identifiers must never be exposed through conversion APIs
- Attribution ownership chain is frozen as:
  - tracking token
  - assignment
  - click
  - conversion
- `click_id` may be used as a direct lookup key where applicable, but only as a Meridian-issued tracking artifact inside the same attribution chain
- Caller-supplied organization, publisher, advertiser, offer, or assignment identifiers must never be trusted as attribution authority
- One click may legitimately produce many conversions
- Conversion dedupe must therefore be based on advertiser-scoped external event identity or equivalent idempotency key, not on a one-click-to-one-conversion assumption
- Minimum MVP conversion lifecycle states:
  - `received`
  - `finalized`
  - `rejected`
- Minimum MVP conversion timestamps:
  - `occurred_at`
  - `received_at`
  - `finalized_at`
- `received_at` is mandatory
- `occurred_at` should be captured when supplied by the advertiser integration
- `finalized_at` is set only when attribution and financial outcomes are locked
- Approved MVP event-family review:
  - `lead`
  - `registration`
  - `install`
  - `deposit`
  - `sale`
  - `custom`
- The same click may legitimately produce:
  - multiple different event types
  - repeated occurrences of the same event type when advertiser event identity distinguishes them
- Supported public conversion sources in MVP:
  - advertiser-side postbacks
  - legacy public `/gpixel`
  - legacy public `/goal`
- `/gpixel` and `/goal` remain separate public endpoint surfaces in MVP
- `/gpixel` and `/goal` must be thin transport aliases over one shared conversion-ingestion service
- Conversion source is not attribution authority and does not override the tracking-derived attribution chain
- Minimum click lookup order:
  1. exact `click_id`
  2. exact `sub1`
  3. exact `sub2`
  4. exact `sub3`
  5. exact `sub4`
  6. exact `sub5`
- If `click_id` is supplied and does not resolve, lower-priority `sub1`-`sub5` lookup is not attempted
- In that case the conversion is rejected as `click_not_found`
- Conversion dedupe uniqueness scope:
  - primary: `advertiser_id + external_event_id`
  - fallback when `external_event_id` is absent: `advertiser_id + idempotency_key`
- `source_surface` is not part of the dedupe uniqueness scope
- All public conversion-entry surfaces require `advertiser_id` as the minimum source-scoping input in MVP
- `utm_*` values are not attribution lookup keys in MVP
- If multiple lookup inputs are supplied and they contradict one another, the conversion is rejected as `attribution_conflict`
- If one `sub1`-`sub5` lookup input resolves to multiple clicks within the scoped advertiser, the conversion is rejected as `attribution_conflict`
- `event_type` maps to the attributed offer's `event_code`
- Unknown `event_type` values are rejected and are not silently ignored
- Minimum rejection or failure code inventory:
  - `invalid_payload`
  - `duplicate_event`
  - `click_not_found`
  - `unknown_event_type`
  - `attribution_conflict`
- `invalid_payload` rejects the request before persistence
- `duplicate_event` returns an explicit duplicate outcome and does not create a second conversion row
- Rejected conversions are persisted for:
  - `click_not_found`
  - `unknown_event_type`
  - `attribution_conflict`
- Timestamp ownership:
  - `received_at` is mandatory and server-owned
  - `occurred_at` is optional and source-supplied
  - omitted `occurred_at` remains `null`
  - `finalized_at` is server-owned and set only when attribution and financial outcomes are locked
- Finalized conversion snapshot contents:
  - financial:
    - advertiser payout
    - publisher payout
    - publisher payout source
    - publisher tier
    - publisher tier percent
    - nullable assignment override amount
  - visibility:
    - `conversion_visibility_percent`
    - conversion visibility outcome
    - postback eligibility outcome
  - postback:
    - `publisher_postback_percent`
    - `assignment_postback_percent`
    - `effective_postback_percent`
  - identity:
    - `offer_assignment_id`
    - `click_id`
    - `offer_id`
    - `publisher_id`
    - `advertiser_id`
    - `event_type`
    - `external_event_id`
    - `idempotency_key`
    - `source_surface`
- Internal conversion reads are allowed to:
  - `owner`
  - `admin`
  - `manager`
  - `analyst`
- Internal conversion reads are denied to:
  - `viewer`
- Phase 6.2 finalization trigger for MVP:
  - immediate synchronous finalization in the ingest path
  - no background finalization worker
- Allowed automatic lifecycle transitions:
  - `received -> finalized`
  - `received -> rejected`
- Manual reprocessing-only transitions:
  - `rejected -> finalized`
  - `finalized -> finalized` with snapshot replacement
- `finalized -> rejected` is not allowed in MVP
- Hidden conversions still participate in:
  - payouts
  - internal reporting
  - internal reads
- Suppressed postbacks do not affect:
  - advertiser payout
  - publisher payout
  - publisher payout source
- Minimum `publisher_payout_source` values:
  - `assignment_override`
  - `publisher_tier`
- `advertiser_event` is the base advertiser payout input, not a separate publisher payout source value
- Manual conversion reprocessing is:
  - internal only
  - one conversion at a time in MVP
  - audit-required on every attempt
  - `finalized -> finalized` overwrites the current finalized snapshot in place
  - historical before/after values are preserved through audit logs, not a separate snapshot-version table

## Conversion Source Responsibilities

### `POST /conversions/ingest`

- Authentication: `Advertiser API key or HMAC-SHA256`
- Intended source:
  - advertiser-side postbacks
- Minimum request contract:
  - `advertiser_id`
  - `event_type`
  - `external_event_id` or `idempotency_key`
  - optional `click_id`
  - optional exact click-reference inputs
  - optional `occurred_at`
- Responsibility:
  - accept advertiser-origin conversion notifications
  - normalize payload into shared conversion-ingestion flow
  - provide advertiser-scoped event identity, event type, and click-reference values where applicable
- Response contract:
  - HTTP `202` with:
    - `outcome`: `created`
    - `conversion`
  - HTTP `200` with:
    - `outcome`: `duplicate`
    - `conversion`
- Status: implemented

### `GET /gpixel`

- Authentication: `Advertiser API key or HMAC-SHA256`
- Intended source:
  - legacy or partner-origin public conversion callbacks
- Minimum request contract:
  - `advertiser_id`
  - `event_type`
  - `external_event_id` or `idempotency_key`
  - optional `click_id`
  - optional exact click-reference inputs
  - optional `occurred_at`
- Responsibility:
  - accept one supported public callback shape
  - normalize payload into shared conversion-ingestion flow
  - provide click-reference values where applicable
- Constraints:
  - endpoint surface is public, but attribution remains tracking-derived
  - caller-supplied tenant or business identifiers are not authoritative
- Response contract:
  - HTTP `202` with:
    - `outcome`: `created`
    - `conversion`
  - HTTP `200` with:
    - `outcome`: `duplicate`
    - `conversion`
- Status: implemented

### `GET /goal`

- Authentication: `Advertiser API key or HMAC-SHA256`
- Intended source:
  - legacy or partner-origin public conversion callbacks
- Minimum request contract:
  - `advertiser_id`
  - `event_type`
  - `external_event_id` or `idempotency_key`
  - optional `click_id`
  - optional exact click-reference inputs
  - optional `occurred_at`
- Responsibility:
  - accept one alternate supported public callback shape
  - normalize payload into shared conversion-ingestion flow
  - provide click-reference values where applicable
- Constraints:
  - endpoint surface is public, but attribution remains tracking-derived
  - caller-supplied tenant or business identifiers are not authoritative
- Response contract:
  - HTTP `202` with:
    - `outcome`: `created`
    - `conversion`
  - HTTP `200` with:
    - `outcome`: `duplicate`
    - `conversion`
- Status: implemented

## Conversion Endpoint Contracts

### Public conversion response shape

- `conversion.id`
- `conversion.advertiser_id`
- `conversion.offer_assignment_id`
- `conversion.click_id`
- `conversion.offer_id`
- `conversion.publisher_id`
- `conversion.source_surface`
- `conversion.event_type`
- `conversion.external_event_id`
- `conversion.idempotency_key`
- `conversion.status`
- `conversion.rejection_reason`
- `conversion.occurred_at`
- `conversion.received_at`
- `conversion.finalized_at`

### `GET /conversions`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - conversion read access is limited to `owner`, `admin`, `manager`, and `analyst`
- Query contract:
  - `status`: `received`, `finalized`, `rejected`, or `all`
  - `advertiser_id`: optional
  - `offer_id`: optional
  - `publisher_id`: optional
  - `click_id`: optional
- Response contract:
  - `conversions[]`
  - `conversions[].id`
  - `conversions[].advertiser.id`
  - `conversions[].advertiser.name`
  - `conversions[].offer`
  - `conversions[].publisher`
  - `conversions[].assignment`
  - `conversions[].click`
  - `conversions[].source_surface`
  - `conversions[].event_type`
  - `conversions[].status`
  - `conversions[].rejection_reason`
  - `conversions[].occurred_at`
  - `conversions[].received_at`
  - `conversions[].finalized_at`
- Status: implemented

### `GET /conversions/{conversion_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - conversion must belong to the active organization
  - conversion read access is limited to `owner`, `admin`, `manager`, and `analyst`
- Response contract:
  - all list-item fields
  - `conversion.external_event_id`
  - `conversion.idempotency_key`
  - `conversion.lookup_inputs.click_id`
  - `conversion.lookup_inputs.sub1`
  - `conversion.lookup_inputs.sub2`
  - `conversion.lookup_inputs.sub3`
  - `conversion.lookup_inputs.sub4`
  - `conversion.lookup_inputs.sub5`
  - `conversion.financial_snapshot.advertiser_payout`
  - `conversion.financial_snapshot.publisher_payout`
  - `conversion.financial_snapshot.publisher_payout_source`
  - `conversion.financial_snapshot.publisher_tier`
  - `conversion.financial_snapshot.publisher_tier_percent`
  - `conversion.financial_snapshot.assignment_override_amount`
  - `conversion.visibility_snapshot.conversion_visibility_percent`
  - `conversion.visibility_snapshot.conversion_visible_to_publisher`
  - `conversion.postback_snapshot.publisher_postback_percent`
  - `conversion.postback_snapshot.assignment_postback_percent`
  - `conversion.postback_snapshot.effective_postback_percent`
  - `conversion.postback_snapshot.postback_eligible`
- Status: implemented

### `POST /conversions/{conversion_id}/reprocess`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - conversion reprocess access is limited to `owner` and `admin`
  - manual reprocessing is internal-only and one conversion at a time in MVP
- Lifecycle rules:
  - may move `rejected -> finalized`
  - may replace a finalized snapshot through `finalized -> finalized`
  - may not move `finalized -> rejected`
- Audit rules:
  - every reprocess attempt must be audit logged
  - any finalized snapshot replacement must be audit logged
- Response contract:
  - same shape as `GET /conversions/{conversion_id}`
- Status: implemented

### Payouts

- `POST /payout-batches/preview`
- `POST /payout-batches`
- `GET /payout-batches`
- `GET /payout-batches/{batch_id}`
- `DELETE /payout-batches/{batch_id}`
- `POST /payout-batches/{batch_id}/approve`
- `POST /payout-batches/{batch_id}/export`
- `POST /payout-batches/{batch_id}/reconcile`
- `GET /payouts`
- `GET /payouts/{payout_id}`
- `POST /payout-adjustments`
- `GET /payout-adjustments`
- `GET /payout-adjustments/{adjustment_id}`

## Payout Architecture Freeze

- `PayoutBatch` owns many `Payout` rows
- Payout rows are conversion-granular, not aggregated
- One finalized conversion may appear in at most one persisted payout row
- One payout row represents exactly one finalized conversion
- Rejected conversions are ineligible for payout rows
- Non-finalized conversions are ineligible for payout rows
- Once persisted, payout rows are immutable financial history
- Payout adjustments are append-only correction rows that reference one payout row
- Payout adjustments never mutate historical payout rows or historical payout batches
- Payout adjustments are allowed only for payout rows in `approved`, `exported`, or `reconciled` batches
- Payout rows in `draft` batches reject adjustments so draft batch deletion cannot indirectly delete adjustment history

### Payout batch lifecycle

- Minimum MVP states:
  - `draft`
  - `approved`
  - `exported`
  - `reconciled`
- Allowed forward transitions:
  - `draft -> approved`
  - `approved -> exported`
  - `exported -> reconciled`
- Forbidden transitions:
  - no backward transitions
  - no direct `draft -> exported`
  - no direct `draft -> reconciled`
  - no direct `approved -> reconciled`
- Draft batches may be deleted before approval
- Approved batches are locked
- Exported batches are locked
- Reconciled batches are permanently locked

### Batch creation workflow

- MVP batch creation is manual only
- Automatic scheduled batches are excluded from MVP
- `POST /payout-batches/preview`
  - preview only
  - does not persist data
  - does not reserve conversions
- `POST /payout-batches`
  - persists the batch and payout rows atomically
  - snapshots payout-row data permanently

### Payout-row snapshot boundary

- Mandatory identity snapshot:
  - `payout_id`
  - `batch_id`
  - `conversion_id`
  - `click_id`
  - `offer_id`
  - `offer_assignment_id`
  - `publisher_id`
  - `advertiser_id`
- Mandatory financial snapshot:
  - `advertiser_payout`
  - `publisher_payout`
  - `publisher_payout_source`
  - `publisher_tier`
  - `publisher_tier_percent`
  - `assignment_override_amount`
- Mandatory conversion-fact snapshot:
  - `event_type`
  - `source_surface`
  - `finalized_at`

### Duplicate-payment protection

- One finalized conversion may belong to zero or exactly one persisted payout row
- One finalized conversion cannot be paid twice
- One payout row cannot belong to multiple batches
- Duplicate batch creation must exclude conversions already represented by persisted payout rows
- Minimum payout-safety uniqueness boundary:
  - one persisted payout row per `conversion_id`
  - enforced by a database-level uniqueness constraint on `payouts.conversion_id`
- Exported and reconciled batches preserve payout history unchanged

### Interaction with conversion reprocessing

- If a conversion is not yet in any payout batch:
  - reprocessing is allowed
  - future payout values follow the latest finalized conversion snapshot
- If a conversion belongs to a draft batch:
  - conversion reprocessing is blocked
  - operator must delete the draft batch first if they need to rerun payout eligibility
- If a conversion belongs to an approved batch:
  - conversion reprocessing is blocked
  - later manual payout adjustment flow must handle corrections
- If a conversion belongs to an exported batch:
  - conversion reprocessing is blocked
  - later manual payout adjustment flow must handle corrections
- If a conversion belongs to a reconciled batch:
  - conversion reprocessing is blocked
  - later manual payout adjustment flow must handle corrections

### Export model

- Export does not change financial truth
- Export is an operational batch status only
- Repeated export attempts may be idempotent and regenerate the same output
- Export files themselves are not persisted in MVP

### Reconciliation model

- Full-batch only in MVP
- No partial reconciliation
- No payout reversals
- No negative payouts
- No accounting ledger or balance engine

### RBAC

- `owner`
  - payout reads: allowed
  - batch creation: allowed
  - approval: allowed
  - export: allowed
  - reconciliation: allowed
  - payout adjustment creation: allowed
- `admin`
  - payout reads: allowed
  - batch creation: allowed
  - approval: allowed
  - export: allowed
  - reconciliation: allowed
  - payout adjustment creation: allowed
- `manager`
  - payout reads: allowed
  - batch creation: denied
  - approval: denied
  - export: denied
  - reconciliation: denied
  - payout adjustment creation: denied
- `analyst`
  - payout reads: allowed
  - batch creation: denied
  - approval: denied
  - export: denied
  - reconciliation: denied
  - payout adjustment creation: denied
- `viewer`
  - payout reads: denied
  - batch creation: denied
  - approval: denied
  - export: denied
  - reconciliation: denied
  - payout adjustment creation: denied

### Historical immutability

- Meridian MVP preserves payout rows permanently once a batch is approved
- Meridian MVP does not overwrite payout rows
- Future correction paths must use deletion of unapproved draft batches or later adjustment mechanisms rather than row mutation
- Payout adjustments are append-only correction records and do not mutate historical payout rows or historical payout batches
- One payout row may have many adjustments
- Every adjustment belongs to exactly one payout row
- Adjustments do not reopen conversion attribution
- Adjustments do not change the Phase 7.1 uniqueness boundary on `payouts.conversion_id`
- Adjustment records themselves are immutable and cannot be updated or deleted in MVP
- Batch read models must expose:
  - immutable `original_publisher_total`
  - derived `effective_publisher_total`

### Audit requirements

- Audit logging is required for:
  - batch creation
  - draft batch deletion
  - batch approval
  - batch export
  - batch reconciliation
  - manual payout adjustments
  - failed payout-adjustment attempts, including business-rule failures, schema-invalid requests, and RBAC denials
  - any operation affecting persisted payout history

## Payout Endpoint Contracts

### `POST /payout-batches/preview`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - preview access is limited to `owner` and `admin`
  - preview is non-persistent and does not reserve conversions
- Eligibility rules:
  - includes finalized conversions only
  - excludes received and rejected conversions
  - excludes finalized conversions already represented by any persisted payout row
- Response contract:
  - `preview.payout_count`
  - `preview.advertiser_payout_total`
  - `preview.publisher_payout_total`
  - `preview.payouts[]`
  - `preview.payouts[].conversion_id`
  - `preview.payouts[].click_id`
  - `preview.payouts[].offer.id`
  - `preview.payouts[].offer.name`
  - `preview.payouts[].assignment.id`
  - `preview.payouts[].publisher.id`
  - `preview.payouts[].publisher.name`
  - `preview.payouts[].advertiser.id`
  - `preview.payouts[].advertiser.name`
  - `preview.payouts[].event_type`
  - `preview.payouts[].source_surface`
  - `preview.payouts[].finalized_at`
  - `preview.payouts[].financial_snapshot.advertiser_payout`
  - `preview.payouts[].financial_snapshot.publisher_payout`
  - `preview.payouts[].financial_snapshot.publisher_payout_source`
  - `preview.payouts[].financial_snapshot.publisher_tier`
  - `preview.payouts[].financial_snapshot.publisher_tier_percent`
  - `preview.payouts[].financial_snapshot.assignment_override_amount`
- Status: implemented

### `POST /payout-batches`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - creation access is limited to `owner` and `admin`
  - batch creation is manual only in MVP
  - creation snapshots payout rows atomically
- Eligibility rules:
  - same eligibility rules as preview
  - if no eligible finalized conversions exist, returns `422`
  - one finalized conversion may belong to zero or exactly one payout row
  - database-level uniqueness on `payouts.conversion_id` is the final duplicate-payment safety boundary
- Response contract:
  - `batch.id`
  - `batch.status`
  - `batch.payout_count`
  - `batch.advertiser_payout_total`
  - `batch.original_publisher_total`
  - `batch.effective_publisher_total`
  - `batch.created_at`
  - `batch.approved_at`
  - `batch.exported_at`
  - `batch.reconciled_at`
  - `batch.payouts[]`
  - each payout row snapshots:
    - `id`
    - `batch_id`
    - `conversion_id`
    - `click_id`
    - `offer.id`
    - `assignment.id`
    - `publisher.id`
    - `advertiser.id`
    - `event_type`
    - `source_surface`
    - `finalized_at`
    - `advertiser_payout`
    - `publisher_payout`
    - `publisher_payout_source`
    - `publisher_tier`
    - `publisher_tier_percent`
    - `assignment_override_amount`
    - `effective_publisher_payout`
    - `original_publisher_payout`
    - `adjustments[]`
- Status: implemented

### `GET /payout-batches`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - read access is allowed to `owner`, `admin`, `manager`, and `analyst`
  - `viewer` is denied
- Query contract:
  - `status`: `draft`, `approved`, `exported`, `reconciled`, or `all`
- Response contract:
  - `batches[]`
  - `batches[].id`
  - `batches[].status`
  - `batches[].payout_count`
  - `batches[].advertiser_payout_total`
  - `batches[].original_publisher_total`
  - `batches[].effective_publisher_total`
  - `batches[].created_at`
  - `batches[].approved_at`
  - `batches[].exported_at`
  - `batches[].reconciled_at`
- Status: implemented

### `GET /payout-batches/{batch_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - batch must belong to the active organization
  - read access is allowed to `owner`, `admin`, `manager`, and `analyst`
- Response contract:
  - all batch summary fields
  - `batch.payouts[]`
  - each payout detail includes:
    - `id`
    - `batch_id`
    - `batch_status`
    - `conversion_id`
    - `click_id`
    - `offer.id`
    - `offer.name`
    - `assignment.id`
    - `publisher.id`
    - `publisher.name`
    - `advertiser.id`
    - `advertiser.name`
    - `event_type`
    - `source_surface`
    - `finalized_at`
    - `advertiser_payout`
    - `publisher_payout`
    - `effective_publisher_payout`
    - `publisher_payout_source`
    - `publisher_tier`
    - `publisher_tier_percent`
    - `assignment_override_amount`
    - `original_publisher_payout`
    - `adjustments[]`
    - `created_at`
- Status: implemented

### `DELETE /payout-batches/{batch_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - deletion access is limited to `owner` and `admin`
  - only draft batches may be deleted
  - deleting a draft batch deletes its payout rows and releases those conversions for future rebatching
- Response contract:
  - no body
- Status: implemented

### `POST /payout-batches/{batch_id}/approve`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - approval access is limited to `owner` and `admin`
  - only draft batches may be approved
  - approved batches become locked
- Response contract:
  - same shape as `GET /payout-batches/{batch_id}`
- Status: implemented

### `POST /payout-batches/{batch_id}/export`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - export access is limited to `owner` and `admin`
  - only approved batches may be exported
  - export changes operational state only and does not alter payout rows or financial truth
  - repeated export on an already exported batch is idempotent
- Response contract:
  - same shape as `GET /payout-batches/{batch_id}`
- Status: implemented

### `POST /payout-batches/{batch_id}/reconcile`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - reconciliation access is limited to `owner` and `admin`
  - only exported batches may be reconciled
  - reconciliation is full-batch only in MVP
  - no partial reconciliation, reversals, or negative payouts exist in MVP
- Response contract:
  - same shape as `GET /payout-batches/{batch_id}`
- Status: implemented

### `GET /payouts`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - read access is allowed to `owner`, `admin`, `manager`, and `analyst`
  - `viewer` is denied
- Query contract:
  - `batch_id`: optional
- Response contract:
  - `payouts[]`
  - `payouts[].id`
  - `payouts[].batch_id`
  - `payouts[].batch_status`
  - `payouts[].conversion_id`
  - `payouts[].click_id`
  - `payouts[].offer.id`
  - `payouts[].offer.name`
  - `payouts[].assignment.id`
  - `payouts[].publisher.id`
  - `payouts[].publisher.name`
  - `payouts[].advertiser.id`
  - `payouts[].advertiser.name`
  - `payouts[].event_type`
  - `payouts[].source_surface`
  - `payouts[].finalized_at`
  - `payouts[].advertiser_payout`
  - `payouts[].publisher_payout`
  - `payouts[].effective_publisher_payout`
  - `payouts[].created_at`
- Status: implemented

### `GET /payouts/{payout_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - payout must belong to the active organization
  - read access is allowed to `owner`, `admin`, `manager`, and `analyst`
- Response contract:
  - all payout list-item fields
  - `payout.publisher_payout_source`
  - `payout.publisher_tier`
  - `payout.publisher_tier_percent`
  - `payout.assignment_override_amount`
  - `payout.original_publisher_payout`
  - `payout.effective_publisher_payout`
  - `payout.adjustments[]`
  - `payout.adjustments[].id`
  - `payout.adjustments[].payout_id`
  - `payout.adjustments[].batch_id`
  - `payout.adjustments[].conversion_id`
  - `payout.adjustments[].publisher_id`
  - `payout.adjustments[].original_publisher_payout`
  - `payout.adjustments[].adjustment_type`
  - `payout.adjustments[].adjustment_amount`
  - `payout.adjustments[].reason`
  - `payout.adjustments[].created_at`
  - `payout.adjustments[].created_by_membership_id`
- Status: implemented

### `POST /payout-adjustments`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - adjustment creation is limited to `owner` and `admin`
  - adjustments are append-only correction records
  - payout rows in `draft` batches reject adjustments with a business error
  - payout rows in `approved`, `exported`, or `reconciled` batches may receive adjustments
  - adjustments do not mutate the payout row
  - adjustments do not mutate the payout batch
  - adjustments do not reopen conversion attribution
- Request contract:
  - `payout_id`: string, opaque payout public ID
  - `adjustment_type`: `positive` or `negative`
  - `adjustment_amount`: decimal string, positive numeric value
  - `reason`: string
- Response contract:
  - `adjustment`
  - `adjustment.id`
  - `adjustment.payout_id`
  - `adjustment.batch_id`
  - `adjustment.conversion_id`
  - `adjustment.publisher_id`
  - `adjustment.original_publisher_payout`
  - `adjustment.adjustment_type`
  - `adjustment.adjustment_amount`
  - `adjustment.reason`
  - `adjustment.created_at`
  - `adjustment.created_by_membership_id`
  - `payout`
  - `payout.original_publisher_payout`
  - `payout.effective_publisher_payout`
  - `payout.adjustments[]`
- Status: implemented

### `GET /payout-adjustments`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - read access is allowed to `owner`, `admin`, `manager`, and `analyst`
  - `viewer` is denied
- Query contract:
  - `payout_id`: optional
  - `batch_id`: optional
- Response contract:
  - `adjustments[]`
  - `adjustments[].id`
  - `adjustments[].payout_id`
  - `adjustments[].batch_id`
  - `adjustments[].conversion_id`
  - `adjustments[].publisher_id`
  - `adjustments[].original_publisher_payout`
  - `adjustments[].adjustment_type`
  - `adjustments[].adjustment_amount`
  - `adjustments[].reason`
  - `adjustments[].created_at`
  - `adjustments[].created_by_membership_id`
- Status: implemented

### `GET /payout-adjustments/{adjustment_id}`

- Authentication: `Organization Member`
- Behavior:
  - requires an active organization selection on the session
  - read access is allowed to `owner`, `admin`, `manager`, and `analyst`
  - `viewer` is denied
- Response contract:
  - `adjustment`
  - `adjustment.id`
  - `adjustment.payout_id`
  - `adjustment.batch_id`
  - `adjustment.conversion_id`
  - `adjustment.publisher_id`
  - `adjustment.original_publisher_payout`
  - `adjustment.adjustment_type`
  - `adjustment.adjustment_amount`
  - `adjustment.reason`
  - `adjustment.created_at`
  - `adjustment.created_by_membership_id`
- Status: implemented

### Reporting

- `GET /reports/traffic`
- `GET /reports/conversions`
- `GET /reports/financial`
- `GET /reports/payout-batches`

## Reporting Architecture Freeze

- Reporting is read-only
- Reports derive from immutable business facts
- Reports never become a source of truth
- Tracking, conversions, payouts, and adjustments remain authoritative
- Reports are projections only

### Reporting Time Dimensions

- Traffic reports:
  - `clicked_at`
- Conversion reports:
  - received metrics use `received_at`
  - finalized metrics use `finalized_at`
  - rejected metrics use `received_at`
  - `occurred_at` remains source reference data and is not the default MVP aggregation axis
- Financial reports:
  - financial metrics use `finalized_at`
- Payout-batch reports:
  - approved-batch metrics use `approved_at`
  - exported-batch metrics use `exported_at`
  - reconciled-batch metrics use `reconciled_at`

### Reporting Visibility

- `owner`: allowed
- `admin`: allowed
- `manager`: allowed
- `analyst`: allowed
- `viewer`: denied
- All reporting remains organization-scoped

### Minimum MVP Reporting Domains

- Traffic:
  - `click_count`
  - `unique_click_count`
- Conversions:
  - `received_conversion_count`
  - `finalized_conversion_count`
  - `rejected_conversion_count`
- Financial:
  - `advertiser_payout_total`
  - `original_publisher_payout_total`
  - `positive_adjustment_total`
  - `negative_adjustment_total`
  - `effective_publisher_payout_total`
- Batch:
  - `approved_batch_count`
  - `exported_batch_count`
  - `reconciled_batch_count`

### Adjustment Reporting

- Reports must preserve:
  - original payout history
  - adjustment totals
  - effective payout truth
- Reports must expose:
  - `original_publisher_payout_total`
  - `positive_adjustment_total`
  - `negative_adjustment_total`
  - `effective_publisher_payout_total`
- Effective publisher payout totals are derived as:
  - original publisher payout total
  - plus positive adjustment total
  - minus negative adjustment total

### Aggregation Dimensions

- Minimum time buckets:
  - `day`
  - `month`
- Minimum business dimensions:
  - `publisher`
  - `advertiser`
  - `offer`
  - `event_type`
- Minimum payout operational dimension:
  - `batch`
- MVP reporting uses fixed projections, not arbitrary multidimensional pivoting

### Derived Metrics

- `event_conversion_rate = finalized_conversion_count / click_count`
- `event_conversion_rate` may legitimately exceed `100%`
- `event_conversion_rate` is never artificially capped
- `earnings_per_click = original_publisher_payout_total / click_count`
- `effective_earnings_per_click = effective_publisher_payout_total / click_count`
- Zero-denominator cases return `0`
- MVP unique clicks are counted as distinct non-null `request_ip_hash` values inside the active reporting bucket and grouping dimension

### Historical Stability

- Tier changes do not retroactively alter historical reports because conversions and payouts use frozen snapshots
- Advertiser event payout changes do not retroactively alter historical reports because conversions and payouts use frozen snapshots
- Payout adjustments create new immutable correction facts and may change effective payout reports, but original payout totals remain stable and separately visible
- Manual conversion reprocessing can affect reporting only while a conversion is still reprocessable
- Once a conversion belongs to any persisted payout row, reprocessing remains blocked and later corrections must use payout adjustments

### Export Scope

- CSV only in MVP
- Excel is excluded
- PDF is excluded
- Report export jobs do not exist in MVP
- Report export status entities do not exist in MVP
- Asynchronous report exports do not exist in MVP
- Queued report exports do not exist in MVP
- CSV responses are returned directly from the reporting endpoints

### Performance Strategy

- Phase 8.1 uses live PostgreSQL queries against authoritative tables and immutable snapshots
- No Redis dependency
- No OLAP engine
- No materialized summaries or background aggregation in the minimum MVP implementation

### Audit Interaction

- Reports do not own audit history
- Audit remains separate
- Reports consume immutable business facts only

### Golden Data

- Deterministic reporting fixtures must cover:
  - traffic
  - conversions
  - payouts
  - adjustments
  - reprocess-blocked scenarios

## Reporting Endpoint Contracts

### Shared query rules

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`, `manager`, `analyst`
  - denied: `viewer`
- Behavior:
  - requires an active organization selection on the session
  - all reporting remains tenant-scoped
  - `format` may be:
    - `json` (default)
    - `csv`
- CSV behavior:
  - CSV export is returned directly by the report endpoint
  - CSV respects the active filter set
  - CSV respects the active sort field and sort direction
  - CSV ignores `page` and `page_size`
  - CSV returns the full filtered result set from the same endpoint
  - no persisted export job or report-export entity exists in MVP
  - no async export queue or export-status workflow exists in MVP

### `GET /reports/traffic`

- Authentication: `Organization Member`
- Query contract:
  - `start_date`: optional `YYYY-MM-DD`
  - `end_date`: optional `YYYY-MM-DD`
  - `bucket`: `day` or `month`
  - `dimension`: `none`, `publisher`, `advertiser`, or `offer`
  - `sort_by`: `bucket_start`, `dimension_name`, `click_count`, or `unique_click_count`
  - `sort_direction`: `asc` or `desc`
  - `page`: positive integer for `json` responses
  - `page_size`: positive integer `<= 100` for `json` responses
  - `format`: `json` or `csv`
- Response contract (`json`):
  - `report.bucket`
  - `report.dimension`
  - `report.filters.start_date`
  - `report.filters.end_date`
  - `report.sorting.sort_by`
  - `report.sorting.sort_direction`
  - `report.pagination.page`
  - `report.pagination.page_size`
  - `report.pagination.total_rows`
  - `report.pagination.total_pages`
  - `report.rows[]`
  - `report.rows[].bucket_start`
  - `report.rows[].dimension_id`
  - `report.rows[].dimension_name`
  - `report.rows[].click_count`
  - `report.rows[].unique_click_count`
- CSV columns:
  - `bucket_start`
  - `dimension_id`
  - `dimension_name`
  - `click_count`
  - `unique_click_count`
- Status: implemented

### `GET /reports/conversions`

- Authentication: `Organization Member`
- Query contract:
  - `start_date`: optional `YYYY-MM-DD`
  - `end_date`: optional `YYYY-MM-DD`
  - `bucket`: `day` or `month`
  - `dimension`: `none`, `publisher`, `advertiser`, `offer`, or `event_type`
  - `sort_by`: `bucket_start`, `dimension_name`, `click_count`, `received_conversion_count`, `finalized_conversion_count`, `rejected_conversion_count`, or `event_conversion_rate`
  - `sort_direction`: `asc` or `desc`
  - `page`: positive integer for `json` responses
  - `page_size`: positive integer `<= 100` for `json` responses
  - `format`: `json` or `csv`
- Response contract (`json`):
  - `report.bucket`
  - `report.dimension`
  - `report.filters.start_date`
  - `report.filters.end_date`
  - `report.sorting.sort_by`
  - `report.sorting.sort_direction`
  - `report.pagination.page`
  - `report.pagination.page_size`
  - `report.pagination.total_rows`
  - `report.pagination.total_pages`
  - `report.rows[]`
  - `report.rows[].bucket_start`
  - `report.rows[].dimension_id`
  - `report.rows[].dimension_name`
  - `report.rows[].click_count`
  - `report.rows[].received_conversion_count`
  - `report.rows[].finalized_conversion_count`
  - `report.rows[].rejected_conversion_count`
  - `report.rows[].event_conversion_rate`
- Metric formula:
  - `event_conversion_rate = finalized_conversion_count / click_count`
  - zero denominator returns `0`
  - rate may exceed `100%`
- CSV columns:
  - `bucket_start`
  - `dimension_id`
  - `dimension_name`
  - `click_count`
  - `received_conversion_count`
  - `finalized_conversion_count`
  - `rejected_conversion_count`
  - `event_conversion_rate`
- Status: implemented

### `GET /reports/financial`

- Authentication: `Organization Member`
- Query contract:
  - `start_date`: optional `YYYY-MM-DD`
  - `end_date`: optional `YYYY-MM-DD`
  - `bucket`: `day` or `month`
  - `dimension`: `none`, `publisher`, `advertiser`, `offer`, or `event_type`
  - `sort_by`: `bucket_start`, `dimension_name`, `click_count`, `advertiser_payout_total`, `original_publisher_payout_total`, `positive_adjustment_total`, `negative_adjustment_total`, `effective_publisher_payout_total`, `earnings_per_click`, or `effective_earnings_per_click`
  - `sort_direction`: `asc` or `desc`
  - `page`: positive integer for `json` responses
  - `page_size`: positive integer `<= 100` for `json` responses
  - `format`: `json` or `csv`
- Response contract (`json`):
  - `report.bucket`
  - `report.dimension`
  - `report.filters.start_date`
  - `report.filters.end_date`
  - `report.sorting.sort_by`
  - `report.sorting.sort_direction`
  - `report.pagination.page`
  - `report.pagination.page_size`
  - `report.pagination.total_rows`
  - `report.pagination.total_pages`
  - `report.rows[]`
  - `report.rows[].bucket_start`
  - `report.rows[].dimension_id`
  - `report.rows[].dimension_name`
  - `report.rows[].click_count`
  - `report.rows[].advertiser_payout_total`
  - `report.rows[].original_publisher_payout_total`
  - `report.rows[].positive_adjustment_total`
  - `report.rows[].negative_adjustment_total`
  - `report.rows[].effective_publisher_payout_total`
  - `report.rows[].earnings_per_click`
  - `report.rows[].effective_earnings_per_click`
- Metric formulas:
  - `effective_publisher_payout_total = original_publisher_payout_total + positive_adjustment_total - negative_adjustment_total`
  - `earnings_per_click = original_publisher_payout_total / click_count`
  - `effective_earnings_per_click = effective_publisher_payout_total / click_count`
  - zero denominator returns `0`
- CSV columns:
  - `bucket_start`
  - `dimension_id`
  - `dimension_name`
  - `click_count`
  - `advertiser_payout_total`
  - `original_publisher_payout_total`
  - `positive_adjustment_total`
  - `negative_adjustment_total`
  - `effective_publisher_payout_total`
  - `earnings_per_click`
  - `effective_earnings_per_click`
- Status: implemented

### `GET /reports/payout-batches`

- Authentication: `Organization Member`
- Query contract:
  - `start_date`: optional `YYYY-MM-DD`
  - `end_date`: optional `YYYY-MM-DD`
  - `bucket`: `day` or `month`
  - `dimension`: `none` or `batch`
  - `sort_by`: `bucket_start`, `batch_id`, `batch_status`, `approved_at`, `exported_at`, `reconciled_at`, `approved_batch_count`, `exported_batch_count`, or `reconciled_batch_count`
  - `sort_direction`: `asc` or `desc`
  - `page`: positive integer for `json` responses
  - `page_size`: positive integer `<= 100` for `json` responses
  - `format`: `json` or `csv`
- Response contract (`json`):
  - `report.bucket`
  - `report.dimension`
  - `report.filters.start_date`
  - `report.filters.end_date`
  - `report.sorting.sort_by`
  - `report.sorting.sort_direction`
  - `report.pagination.page`
  - `report.pagination.page_size`
  - `report.pagination.total_rows`
  - `report.pagination.total_pages`
  - `report.rows[]`
  - `report.rows[].bucket_start`
  - `report.rows[].batch_id`
  - `report.rows[].batch_status`
  - `report.rows[].approved_at`
  - `report.rows[].exported_at`
  - `report.rows[].reconciled_at`
  - `report.rows[].approved_batch_count`
  - `report.rows[].exported_batch_count`
  - `report.rows[].reconciled_batch_count`
- Behavior:
  - `dimension=none` returns time-bucketed operational counts
  - `dimension=batch` returns one row per batch with operational timestamps and indicator counts
- CSV columns:
  - `bucket_start`
  - `batch_id`
  - `batch_status`
  - `approved_at`
  - `exported_at`
  - `reconciled_at`
  - `approved_batch_count`
  - `exported_batch_count`
  - `reconciled_batch_count`
- Status: implemented

### Billing

- `GET /billing/subscription`
- `PATCH /billing/subscription`
- `GET /billing/plans`
- `GET /billing/entitlements`
- `GET /billing/usage`

## Billing Architecture Freeze

- Billing remains organization-scoped
- Every organization owns exactly one current subscription in steady state
- A subscription references exactly one plan
- Plans are platform-owned catalog records shared across organizations
- Billing remains deliberately simple for MVP:
  - no invoice engine
  - no payment-processor implementation
  - no coupon system
  - no proration logic
  - no metered billing
  - no multi-subscription support
  - no multi-organization billing hierarchy

### Subscription Model

- Subscription statuses:
  - `trialing`
  - `active`
  - `suspended`
  - `cancelled`
  - `expired`
- Minimum subscription fields:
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
- Trial behavior:
  - trial is a subscription state, not a separate entity
  - at most one trial window per organization in MVP
  - repeated or stacked trials are excluded
- Grace-period behavior:
  - no automatic grace-period entity or workflow exists in MVP
- Expiry behavior:
  - expiry removes active entitlements
  - expiry does not delete tenant data
  - expiry does not rewrite historical tracking, conversion, payout, adjustment, or reporting facts

### Billing Lifecycle Ownership Boundary

- Meridian distinguishes between:
  - system-owned lifecycle mutations
  - `Platform Admin` exception mutations
- System-owned lifecycle mutations cover:
  - initial organization bootstrap
  - future payment-success synchronization
  - future recurring renewal
  - future natural cancellation synchronization
  - future natural expiry
  - future payment-driven reactivation
- `Platform Admin` exception mutations cover:
  - manual overrides
  - trial grants or extensions
  - enterprise custom contract handling
  - support recovery
  - corruption repair
- `PATCH /billing/subscription` is the MVP exception surface only
- Normal lifecycle progression is not modeled as `Platform Admin` activity

### Plan Catalog Model

- Plans are platform-owned
- Plans use immutable IDs and stable machine codes
- Plan names are display-only and never identifiers
- Plan statuses:
  - `active`
  - `archived`
- Archived plans may remain referenced historically but may not be newly assigned
- Future commercial-term changes must use a new plan record instead of mutating an old referenced plan in place

### Money and Currency Boundary

- Billing and all other Meridian MVP monetary values use one platform currency only:
  - `USD`
- No organization-level, advertiser-level, publisher-level, or subscription-level currency override exists in MVP
- No FX conversion exists in MVP
- Future plan pricing and future processor pricing must use the same single platform currency unless a later architecture slice explicitly adds multi-currency support

### Entitlements and Usage Boundary

- Entitlements are derived from:
  - subscription status
  - assigned plan
- Entitlements are read-only projections, not billing source-of-truth entities
- Usage is limited to future organization-scoped entitlement checks
- Usage is not a pricing engine
- Traffic, conversion, payout, and adjustment event volumes are not approved as billable usage meters in MVP

### Entitlement Evaluation Freeze

- Entitlements are organization-scoped derived projections
- Entitlements are not independent customer-managed records
- The entitlement projection is evaluated from:
  - current subscription
  - assigned plan
  - current time
- MVP subscription-state evaluation:
  - `trialing`
    - active only while `trial_ends_at` is present and has not passed
    - after the trial window ends, the evaluated blocking reason is `trial_ended`
  - `active`
    - active
  - `suspended`
    - inactive immediately
  - `cancelled`
    - active only while `current_period_ends_at` is present and has not passed
    - after the current period ends, the evaluated blocking reason is `cancelled`
  - `expired`
    - inactive immediately
- Plan-derived `features` remain a read-only projection only
- No add-ons, no bundle composition, and no customer-managed entitlement overrides exist in MVP

### Feature-Gating Freeze

- The API is authoritative for entitlement enforcement
- The UI may show read-only state and disable controls, but it is not an enforcement boundary
- Phase 9.2 gating applies only to authenticated organization-scoped write endpoints
- `PATCH /billing/subscription` remains outside organization write-gating because it is the internal `Platform Admin` subscription control and recovery surface
- Billing inactivity does not delete or hide historical data
- Historical reads remain available under the existing RBAC matrix for:
  - tracking
  - conversions
  - payouts
  - payout adjustments
  - reports
  - audit logs when those reads are implemented
- Billing pages remain readable for `owner` and `admin` in all subscription states
- Public click and conversion ingest surfaces are not newly gated by Phase 9.2 billing enforcement in MVP

### Inactive-Subscription Access Rules

- `trialing` inside the trial window:
  - normal reads
  - normal writes
- `active`:
  - normal reads
  - normal writes
- `suspended`:
  - read-only application access
  - authenticated organization writes denied
- `cancelled` before `current_period_ends_at`:
  - normal reads
  - normal writes
- `cancelled` after `current_period_ends_at`:
  - read-only application access
  - authenticated organization writes denied
- `expired`:
  - read-only application access
  - authenticated organization writes denied
- `trialing` after `trial_ends_at`:
  - read-only application access
  - authenticated organization writes denied

### Entitlement Failure Semantics

- Entitlement-denied operations return HTTP `403`
- Minimum error codes:
  - `billing_trial_ended`
  - `billing_subscription_suspended`
  - `billing_subscription_cancelled`
  - `billing_subscription_expired`
  - `billing_feature_not_entitled`
- Error details should include:
  - `subscription_status`
  - evaluated `blocking_reason` where relevant

### Billing RBAC Freeze

- Billing reads:
  - `owner`: allowed
  - `admin`: allowed
  - `manager`: denied
  - `analyst`: denied
  - `viewer`: denied
- Billing mutations in MVP:
  - organization members: denied
  - `Platform Admin`: allowed
- Platform-admin-only actions:
  - create or assign plans
  - change plan assignments
  - activate subscriptions
  - suspend subscriptions
  - cancel subscriptions
  - expire subscriptions
  - reactivate subscriptions
  - grant or extend trials

### Historical Audit Expectations

- Audit logging is required for:
  - subscription state changes
  - plan assignment changes
  - trial date changes
  - suspension, cancellation, reactivation, and expiry actions
  - plan-catalog changes
- MVP uses current subscription state plus audit-log preservation
- No invoice history or billing-ledger engine is introduced in MVP
- Phase 9.2 entitlement reads do not create audit records
- Phase 9.2 entitlement-denied writes do not require new durable audit-log rows in MVP

### Future Stripe Boundary

- Stripe remains out of scope for MVP implementation
- Future Stripe identifiers are external references only
- Stripe identifiers must never replace Meridian-owned organization, subscription, or plan identifiers
- Future processor webhooks must synchronize into Meridian-owned subscription state rather than bypassing it
- Future processor webhooks belong to the system-owned lifecycle path rather than the `Platform Admin` exception path
- Invoice, payment-intent, coupon, proration, and metered-billing workflows remain excluded from MVP

### `GET /billing/subscription`

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`
  - denied: `manager`, `analyst`, `viewer`
- Behavior:
  - requires an active organization selection on the session
  - pure read only
  - the current organization subscription is expected to already exist from the system-owned organization bootstrap
  - if a legacy organization is missing a current subscription, the endpoint returns `subscription = null` and does not write any bootstrap state
- Response contract:
  - `subscription`
  - when present:
    - `subscription.id`
    - `subscription.organization_id`
    - `subscription.plan.id`
    - `subscription.plan.code`
    - `subscription.plan.name`
    - `subscription.plan.description`
    - `subscription.plan.status`
    - `subscription.status`
    - `subscription.trial_starts_at`
    - `subscription.trial_ends_at`
    - `subscription.current_period_starts_at`
    - `subscription.current_period_ends_at`
    - `subscription.suspended_at`
    - `subscription.cancelled_at`
    - `subscription.expired_at`
    - `subscription.created_at`
    - `subscription.updated_at`
- Status: implemented

### `PATCH /billing/subscription`

- Authentication: `Organization Member` plus internal `Platform Admin` workflow only in MVP
- Organization-member access:
  - denied for all organization roles in MVP
- Current `Platform Admin` implementation:
  - authenticated Meridian user
  - active organization membership required
  - actor email must resolve through the configured `PLATFORM_ADMIN_EMAILS` allowlist
- Behavior:
  - subscription entitlement write-gating does not apply to this route
  - this route remains the internal recovery and control surface for suspended, cancelled, and expired organizations
- Mutation scope:
  - assign or change plan
  - activate
  - suspend
  - cancel
  - expire
  - reactivate
  - grant or extend trial
- Request contract:
  - `plan_id`: optional immutable public plan identifier
  - `status`: optional `trialing`, `active`, `suspended`, `cancelled`, or `expired`
  - `trial_starts_at`: optional ISO timestamp or `null`
  - `trial_ends_at`: optional ISO timestamp or `null`
  - `current_period_starts_at`: optional ISO timestamp or `null`
  - `current_period_ends_at`: optional ISO timestamp or `null`
  - `suspended_at`: optional ISO timestamp or `null`
  - `cancelled_at`: optional ISO timestamp or `null`
  - `expired_at`: optional ISO timestamp or `null`
- Validation rules:
  - at least one field is required
  - archived plans may not be newly assigned
  - trial windows require both `trial_starts_at` and `trial_ends_at` when status is `trialing`
  - trial start must be less than or equal to trial end
  - current-period start must be less than or equal to current-period end
  - allowed lifecycle transitions follow the approved Phase 9.1 subscription lifecycle
- Response contract:
  - same as `GET /billing/subscription`
- Status: implemented

### `GET /billing/plans`

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`
  - denied: `manager`, `analyst`, `viewer`
- Response contract:
  - `plans[]`
  - `plans[].id`
  - `plans[].code`
  - `plans[].name`
  - `plans[].description`
  - `plans[].status`
  - `plans[].created_at`
  - `plans[].updated_at`
- Behavior:
  - returns the read-only shared platform plan catalog
  - includes both `active` and `archived` plans for historical display
- Status: implemented

### `GET /billing/entitlements`

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`
  - denied: `manager`, `analyst`, `viewer`
- Response contract:
  - `entitlements.organization_id`
  - `entitlements.subscription_id`
    - immutable public subscription ID when present
    - `null` for legacy missing-subscription reads
  - `entitlements.plan`
    - plan summary when present
    - `null` for legacy missing-subscription reads
  - `entitlements.subscription_status`
    - `trialing`
    - `active`
    - `suspended`
    - `cancelled`
    - `expired`
    - `null` for legacy missing-subscription reads
  - `entitlements.access_active`
  - `entitlements.blocking_reason`
    - `no_subscription`
    - `trial_ended`
    - `suspended`
    - `cancelled`
    - `expired`
    - `null`
  - `entitlements.derived_at`
  - `entitlements.features`
- Behavior:
  - effective entitlements are derived only from the current subscription status plus assigned plan
  - `features` is an empty read-only placeholder in MVP
- Phase 9.2 implementation note:
  - the same evaluated entitlement state becomes the server-side source for authenticated organization write gating
- Status: implemented as the authoritative entitlement read model for Phase 9.2 write gating

### `GET /billing/usage`

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`
  - denied: `manager`, `analyst`, `viewer`
- Response contract:
  - `usage.organization_id`
  - `usage.subscription_id`
    - immutable public subscription ID when present
    - `null` for legacy missing-subscription reads
  - `usage.plan_id`
    - immutable public plan ID when present
    - `null` for legacy missing-subscription reads
  - `usage.metered_billing_enabled`
  - `usage.measured_at`
  - `usage.items`
- Behavior:
  - organization-scoped usage placeholder only
  - not a metered billing or invoice read model
  - `metered_billing_enabled` is `false` in MVP
  - `items` is an empty list in MVP
- Phase 9.2 usage note:
  - usage remains informational only
  - it is not a pricing engine
  - it is not a source of billable event meters
- Status: implemented as an informational organization-scoped usage read model in Phase 9.2

### Audit

- `GET /audit-logs`
- `GET /audit-logs/{audit_log_id}`

## Audit Endpoint Contracts

### Audit Model Freeze

- Audit logs are append-only immutable records
- Audit read APIs are read-only projections over stored audit facts
- Audit records are never updated
- Audit records are never deleted
- No restore or replay flow exists in the audit module
- Tenant isolation remains organization-scoped

### `GET /audit-logs`

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`
  - denied: `manager`, `analyst`, `viewer`
- Query contract:
  - `action`: optional exact filter
  - `entity_type`: optional exact filter
  - `actor_user_id`: optional exact filter
  - `actor_membership_id`: optional exact filter
  - `start_date`: optional `YYYY-MM-DD`
  - `end_date`: optional `YYYY-MM-DD`
  - `sort_by`: `created_at`, `action`, `entity_type`, or `entity_id`
  - `sort_direction`: `asc` or `desc`
  - `page`: positive integer
  - `page_size`: positive integer `<= 100`
- Response contract:
  - `audit_logs[]`
  - `audit_logs[].audit_log_id`
  - `audit_logs[].action`
  - `audit_logs[].entity_type`
  - `audit_logs[].entity_id`
  - `audit_logs[].actor_user_id`
  - `audit_logs[].actor_membership_id`
  - `audit_logs[].organization_id`
  - `audit_logs[].before_state`
  - `audit_logs[].after_state`
  - `audit_logs[].metadata`
  - `audit_logs[].created_at`
  - `filters.action`
  - `filters.entity_type`
  - `filters.actor_user_id`
  - `filters.actor_membership_id`
  - `filters.start_date`
  - `filters.end_date`
  - `sorting.sort_by`
  - `sorting.sort_direction`
  - `pagination.page`
  - `pagination.page_size`
  - `pagination.total_rows`
  - `pagination.total_pages`
- Behavior:
  - filters and pagination are organization-scoped only
  - `before_state`, `after_state`, and `metadata` are derived from immutable stored audit `details`
  - no audit mutation surface exists alongside this list
- Status: implemented

### Internal Operations

- `GET /internal/search`
- `GET /internal/organizations`
- `GET /internal/organizations/{org_id}`
- `GET /internal/users`
- `GET /internal/users/{user_id}`
- `GET /internal/memberships/{membership_id}`
- `GET /internal/publishers/{publisher_id}`
- `GET /internal/advertisers/{advertiser_id}`
- `GET /internal/offers/{offer_id}`
- `GET /internal/offer-assignments/{assignment_id}`
- `GET /internal/clicks/{click_id}`
- `GET /internal/conversions/{conversion_id}`
- `GET /internal/payouts/{payout_id}`
- `GET /internal/payout-batches/{batch_id}`
- `GET /internal/payout-adjustments/{adjustment_id}`
- `GET /internal/subscriptions/{subscription_id}`

## Internal Operations Contract Freeze

### Internal Operations Model

- Authentication: `Platform Admin`
- Actor model:
  - internal operations use `PlatformActor`
  - `PlatformActor` is separate from `OrganizationActor`
  - `PlatformActor` is not organization-scoped
  - `PlatformActor` does not require `active_organization_id`
  - `PlatformActor` does not inherit membership permissions
  - `PlatformActor` and `OrganizationActor` must never be merged
- Ownership model:
  - Meridian-owned internal support capability
  - cross-tenant by design
  - not tenant-owned
- Behavior:
  - read-only only
  - no mutation endpoints
  - no impersonation endpoints
  - no login-as-user endpoints
  - no session takeover endpoints
  - no bypass-token endpoints
  - no bulk-action endpoints
  - no fake tenant context
  - no widening of tenant services
  - no hidden authorization bypasses
- Relationship to existing billing recovery path:
  - `PATCH /billing/subscription` remains separate from the internal operations actor model
  - the existing billing recovery surface does not become a general cross-tenant actor pattern

### Lookup and Search Boundary

- Exact lookup authority is immutable public ID
- Global search is a read-only discovery surface only
- Search results must resolve to immutable public IDs and entity types
- Names, emails, and other human-readable fields may be used for discovery only and never as authority identifiers
- Cross-tenant search is an approved exception to the normal organization-scoped search rule
- Exact public-ID lookup remains authoritative
- Internal search result projections are intentionally minimal:
  - `entity_type`
  - `public_id`
  - display label
  - optional summary metadata
- Approved collection surfaces remain:
  - organizations
  - users
- All other supported domains remain exact-detail lookup only
- Sorting must be bounded and allowlist-based
- Filtering must be bounded and allowlist-based
- Page size must be bounded
- Large export workflows are forbidden
- Analytics behavior is forbidden
- Bulk actions are forbidden
- Internal operations must not become a hidden admin product

### Supported Internal Domains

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

### Internal Repository and Projection Boundary

- Internal operations must use dedicated internal repositories and projections
- Tenant repositories remain organization-scoped
- Tenant services remain organization-scoped
- Synthetic `OrganizationActor` instances are forbidden
- `ignoreTenant` flags are forbidden
- `bypassTenant` flags are forbidden
- Internal repositories are read-only
- Internal repositories must expose only approved projections
- Secret-bearing fields are forbidden from internal projections, including:
  - `password_hash`
  - auth challenge tokens
  - password reset tokens
  - verification tokens
  - session secrets

### Internal Endpoint Namespace and Response Boundary

- Internal operations must remain inside the explicit `/internal/*` endpoint namespace
- Approved internal operations are limited to the endpoint responsibilities already frozen in this file
- Generic entity dispatch endpoints are forbidden
- Wildcard entity endpoints are forbidden
- GraphQL surfaces are forbidden
- Query-DSL surfaces are forbidden
- Export endpoints are forbidden
- Bulk-action endpoints are forbidden
- Internal operations must not become a generic admin framework
- Internal responses must use bounded, endpoint-specific read models
- Exact-detail endpoints return one approved detail projection for one immutable public ID
- Collection endpoints return bounded summary rows only
- Global search returns minimal discovery references only
- Response shapes must not expose raw database rows
- Response shapes must not expose secret-bearing fields
- Arbitrary include/expand behavior is forbidden
- Arbitrary relation traversal is forbidden

### `GET /internal/search`

- Authentication: `Platform Admin`
- Responsibility:
  - read-only global support discovery across approved internal domains
  - returns entity references bound to immutable public IDs
- Query contract:
  - `q`: string, required, minimum 2 characters
  - `entity_type`: optional `all`, `organization`, `user`, `membership`, `publisher`, `advertiser`, `offer`, `offer_assignment`, `click`, `conversion`, `payout`, `payout_batch`, `payout_adjustment`, or `subscription`
  - `sort_by`: optional `display_label`, `entity_type`, or `public_id`
  - `sort_direction`: optional `asc` or `desc`
  - `page`: optional positive integer
  - `page_size`: optional positive integer `<= 25`
- Response boundary:
  - `results[]`
  - `results[].entity_type`
  - `results[].public_id`
  - `results[].display_label`
  - optional `results[].summary`
  - `filters.q`
  - `filters.entity_type`
  - `sorting.sort_by`
  - `sorting.sort_direction`
  - `pagination.page`
  - `pagination.page_size`
  - `pagination.total_rows`
  - `pagination.total_pages`
- Status: implemented

### `GET /internal/organizations`

- Authentication: `Platform Admin`
- Responsibility:
  - support-oriented organization list view
- Query contract:
  - `q`: optional string
  - `sort_by`: optional `name` or `created_at`
  - `sort_direction`: optional `asc` or `desc`
  - `page`: optional positive integer
  - `page_size`: optional positive integer `<= 25`
- Response boundary:
  - bounded paginated summary rows only
  - `organizations[]`
  - `organizations[].organization_id`
  - `organizations[].name`
  - `organizations[].created_at`
  - `organizations[].updated_at`
  - `filters.q`
  - `sorting.sort_by`
  - `sorting.sort_direction`
  - `pagination.page`
  - `pagination.page_size`
  - `pagination.total_rows`
  - `pagination.total_pages`
- Status: implemented

### `GET /internal/organizations/{org_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact organization detail by public ID
- Status: implemented

### `GET /internal/users`

- Authentication: `Platform Admin`
- Responsibility:
  - support-oriented user list view
- Query contract:
  - `q`: optional string
  - `sort_by`: optional `email` or `created_at`
  - `sort_direction`: optional `asc` or `desc`
  - `page`: optional positive integer
  - `page_size`: optional positive integer `<= 25`
- Response boundary:
  - bounded paginated summary rows only
  - `users[]`
  - `users[].user_id`
  - `users[].email`
  - `users[].email_verified`
  - `users[].created_at`
  - `users[].updated_at`
  - `filters.q`
  - `sorting.sort_by`
  - `sorting.sort_direction`
  - `pagination.page`
  - `pagination.page_size`
  - `pagination.total_rows`
  - `pagination.total_pages`
- Status: implemented

### `GET /internal/users/{user_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact user detail by public ID
- Status: implemented

### `GET /internal/memberships/{membership_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact membership detail by public ID
- Status: implemented

### `GET /internal/publishers/{publisher_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact publisher detail by public ID
- Status: implemented

### `GET /internal/advertisers/{advertiser_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact advertiser detail by public ID
- Status: implemented

### `GET /internal/offers/{offer_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact offer detail by public ID
- Status: implemented

### `GET /internal/offer-assignments/{assignment_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact offer-assignment detail by public ID
- Status: implemented

### `GET /internal/clicks/{click_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact click detail by public ID
- Status: implemented

### `GET /internal/conversions/{conversion_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact conversion detail by public ID
- Status: implemented

### `GET /internal/payouts/{payout_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact payout detail by public ID
- Status: implemented

### `GET /internal/payout-batches/{batch_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact payout-batch detail by public ID
- Status: implemented

### `GET /internal/payout-adjustments/{adjustment_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact payout-adjustment detail by public ID
- Status: implemented

### `GET /internal/subscriptions/{subscription_id}`

- Authentication: `Platform Admin`
- Responsibility:
  - exact subscription detail by public ID
- Status: implemented

### Privileged-Access Audit Requirement

- Every internal lookup must create an append-only privileged-access audit record
- Privileged-access audits are platform-owned
- Privileged-access audits are never tenant-visible
- Owner/admin audit screens must not expose privileged-access records
- Privileged-access audits may use separate storage or explicit visibility boundaries, but they must remain platform-only
- Minimum audit contents:
  - platform actor
  - target entity type
  - target entity id
  - timestamp
  - request metadata
- Required outcomes:
  - `success`
  - `not_found`
  - `empty_result`
  - `denied_access`
- Additional metadata:
  - `result_count` where applicable
  - `outcome`
- Collection and global-search lookups must also be audited
- For collection and search views, the internal audit record uses `target_entity_id = "*"` and preserves query inputs in audit metadata

### `GET /audit-logs/{audit_log_id}`

- Authentication: `Organization Member`
- Read access:
  - allowed: `owner`, `admin`
  - denied: `manager`, `analyst`, `viewer`
- Response contract:
  - `audit_log.audit_log_id`
  - `audit_log.action`
  - `audit_log.entity_type`
  - `audit_log.entity_id`
  - `audit_log.actor_user_id`
  - `audit_log.actor_membership_id`
  - `audit_log.organization_id`
  - `audit_log.before_state`
  - `audit_log.after_state`
  - `audit_log.metadata`
  - `audit_log.created_at`
- Behavior:
  - record must belong to the active organization
  - cross-tenant detail lookups return `404`
- Status: implemented

### Operations

- `GET /health`
- `GET /ready`

## Operational Endpoint Contract

### `GET /health`

- Authentication: `Public`
- Purpose: liveness check for the API process
- Response contract:
  - `status`: `ok`
  - `service`: `api`

### `GET /ready`

- Authentication: `Public`
- Purpose: readiness check for the API process
- Response contract:
  - `status`: `ready`
  - `service`: `api`

## Contract Standards

- Pagination uses cursor-based pagination for large collections
- Sorting is allowlist-based and stable
- Search is organization scoped by default; approved `/internal/*` search is the only cross-tenant exception in MVP
- Validation order:
  - authentication
  - request shape
  - authorization
  - tenant ownership
  - business rules
- Standard error envelope includes:
  - `error.code`
  - `error.category`
  - `error.message`
  - `error.details`
  - `error.request_id`

## Implementation Notes

- Backend implementations must conform to this file before frontend integration begins
- Frontend must consume only approved request and response shapes
- Contract changes require coordinated updates to `DECISIONS.md`, `PROJECT_CONTEXT.md`, and `TODO.md` when they affect project state
- `GET /health` and `GET /ready` are implemented and covered by Phase 0 bootstrap tests
- In `NODE_ENV=test`, auth challenge routes expose `x-debug-auth-token` for automated verification only
- In non-production environments, auth challenge requests may expose `x-debug-verification-link` for local verification only
- In non-production environments, password-reset request responses may expose `x-debug-password-reset-link` for local verification only
- Auth session listing, session revocation by identifier, and change-password remain contract-defined but unimplemented until a later approved auth slice
- Active organization selection is stored on the authenticated session, but tenant access remains valid only when a membership links the session user to that organization
- No `user.organization_id` shortcut is permitted anywhere in the API authorization model
- Invite-based membership onboarding has been withdrawn from MVP and must not be implemented
- Direct admin-provisioned work accounts are implemented for Phase 2.2
- `password_setup.token` from `POST /memberships/provision-user` is sensitive operational output and must be treated like a one-time password-reset token
- Offer and offer-assignment reads are organization-scoped for all five MVP roles
- Assignment tracking links are implemented as opaque `/t/{tracking_token}` paths and now back the public click-ingest boundary
- Audit reads are implemented as immutable list/detail projections only; audit write coverage now includes the sensitive advertiser, publisher, offer, offer-assignment, payout, payout-adjustment, conversion-reprocess, and billing actions approved through Phase 10.1
- Phase 10.2 security hardening preserves all existing business response shapes and adds only:
  - HTTP `429` rate-limit or throttling failures on the approved public/auth routes
  - HTTP `403` trusted-origin CSRF failures on authenticated browser mutation routes
- Public business entities use entity-prefixed opaque immutable IDs at the API boundary; tracking tokens remain a separate public-routing identifier class
- Public click ingest is implemented and creates immutable `clk_*` tracking facts
- Public tracking redirects use assignment-owned `redirect_url` only and never trust caller-supplied business identifiers

## Optional campaign and partner fields

Create and PATCH accept the following optional, nullable strings. PATCH preserves omitted fields and clears explicit nulls. Existing records start with null values.

- Advertisers return `billing_contact` (160 characters), `billing_email` (email) and `monthly_budget` (non-negative USD decimal string, up to ten whole digits and two fractional digits, returned with two decimal places).
- Publishers return `country` (160 characters) and `timezone` (a time zone supported by Intl.DateTimeFormat, up to 80 characters).
- Offer list and detail responses include `category`, `goal_type`, `external_source` and `external_campaign_id` (120 characters each). Details also include `preview_url` (HTTP or HTTPS, 2048 characters) and `traffic_restrictions` (4000 characters).

These values are descriptive. They do not affect redirects, traffic eligibility, payout calculations, billing or UTC reporting.

## Phase 1.1 directory profiles

Advertisers, publishers and offers accept an optional `profile` object on creation and PATCH. The API rejects unknown profile keys. Values are strings. Explicit null clears an individual key and omitted keys retain their values. Lists and details include a role-filtered profile. All three support comma-separated `tags`.

- Advertisers support `legal_name`, `country`, `phone`, `logo_url`, `reference_id`, `payment_terms`, `account_manager_id`, `tax_id` and `billing_address`.
- Publishers support `traffic_sources`, `vertical`, `payment_terms`, `account_manager_id`, `minimum_payout` (USD decimal), `payment_method`, `telegram`, `skype`, `whatsapp`, `business_type` and `kyc_status`.
- Offers support `logo_url`, `allowed_countries`, `devices`, `operating_systems`, `allowed_sources`, `restricted_sources`, `attribution_days` (1–9999), `visibility`, `incentivized`, `test_offer` and `internal_notes`.
- Only owners and admins can read or submit `tax_id`, `billing_address`, `account_manager_id`, `kyc_status` and `internal_notes`. Assignment requires an active owner, admin or manager membership ID in the actor's organization. Assignments do not grant access.
- Imports use the same create endpoints and pass `expected_organization_id` as a precondition. A mismatch returns 409. Session membership remains authoritative. Each row commits separately.

CSV templates accept up to 100 records per file (500 KB). Export covers filtered profiles and identifiers. Use the template for creation. Offer imports create drafts with at most one event per row. Exports omit event definitions, delivery controls and assignment records. Publisher tier and postback controls remain in the editor.

## Assignment tracking tools

Use the API origin for public links. Authenticated dashboard requests continue through the first-party proxy.

- GET `/tracking/assignments/:id` returns advertiser ID, auth_mode (api_key, hmac or disabled), event codes, callback configuration status and the ten most recent delivery results. Requires an active organization and owner, admin or manager role.
- PATCH `/tracking/assignments/:id` takes `{"callback_url":"https://partner.example/notify?cid={conversion_id}&ref={sub1}&amount={payout}"}` or null for the callback_url value. Owners, admins and managers with write access. Optional mode is inherit, custom or disabled. Without mode a URL implies custom and null implies disabled. Optional method defaults to GET and accepts POST. Configuration changes record hosts in the audit trail and cancel pending work for the previous URL. A delivery already in progress may finish.
- POST `/tracking/assignments/:id/simulate` takes `{"attribution":{"sub1":"newsletter"},"event_type":"sale"}`. Omit event_type for a click preview. Same roles as GET. An active assignment, offer, advertiser and publisher are required. This reads saved configuration, generates temporary IDs and evaluates a payout and visibility sample. It never stores traffic, fires a callback, or follows the destination. Duplicate test IDs are simulated in the browser panel only.
- GET `/t/:trackingToken` accepts sub1 through sub5 and utm_source, utm_medium, utm_campaign, utm_content and utm_term. Redirect and callback query values support braces around those names plus click_id, offer_id, publisher_id, advertiser_id and assignment_id. Missing values expand to empty strings. Values are percent encoded. Keep scheme, host, path and query keys literal.
- Publisher callbacks additionally support conversion_id, event_type and payout (publisher amount in USD). Only visible, eligible finalized conversions with configured callbacks enter the delivery queue. A previously rejected conversion can enter on its first successful reprocessing. Replacing an existing finalized snapshot does not resend it.
- The API polls every five seconds for up to ten pending deliveries. Only public DNS HTTPS hosts on port 443 with a public IPv4 address are supported. Redirects are never followed. Publishers should deduplicate by the Idempotency-Key header (conversion ID). A 2xx response succeeds. Network errors, 429 and 5xx retry up to three total sends, with 30 and 60 second delays.

### Partner integrations (migration 021)

All three server endpoints require advertiser authentication after rollout, including existing advertisers. Provision a replacement key in Advertisers and coordinate cutover before resuming traffic. Requests without a valid credential receive 401. Browser pixels cannot carry a private key safely. Click redirects stay public.

GET and POST /integrations/advertisers/:id and /integrations/publishers/:id use the active organization and the same session and write entitlement as the directory. Owners and admins manage credentials. Managers can edit unsigned callbacks, test and retry. Analysts can view recent results. Viewers have no access. GET never includes secret material. Responses use no-store.

- POST /advertisers?include_postback_key=true returns postback_key once to the creating owner or admin. For imports, manager-created advertisers or lost keys use the rotate action. The old key stops working immediately. Rotation enables the credential and preserves IP restrictions.
- Advertiser POST accepts {"action":"rotate","mode":"api_key"} or mode hmac, returning secret once. Use {"action":"settings","enabled":true,"allowed_ips":["192.0.2.1","2001:db8::/32"]} to restrict access or an empty list for unrestricted IPs. A disallowed address returns 403. {"action":"revoke"} erases the credential. GET shows up to 20 recent outcomes from the last seven days.
- For POST /conversions/ingest and GET /goal or /gpixel send X-API-Key (alias X-Postback-Key) or the three signature headers below. Use a unique business event ID independently of transport authentication.
- Publisher POST accepts {"action":"save","callback_url":"https://partner.example/event?id={conversion_id}","method":"POST"} with an optional token for Authorization Bearer. Null URL disables the default. Null token clears it. Changing the method or URL clears the old token. Custom assignment URLs never receive it. GET retains query fields and POST sends them as application/x-www-form-urlencoded in the body. DNS is checked at save and delivery. Connections pin a public IPv4 address and retain TLS hostname verification.
- Publisher {"action":"test"} sends a real sample with event_type test and payout 0.00 to the saved destination, limited to ten per minute per organization per API instance. It creates no conversion. {"action":"retry","conversion_id":"cnv_..."} requeues a failed delivery with the same idempotency key. GET shows the most recent 20 deliveries.

#### HMAC example for Node.js advertiser servers

Use UTF-8 secret text exactly as issued. Sign the following five fields joined with LF and no trailing newline. Include the exact encoded query in path. Use an empty body for GET. The timestamp must be within 300 seconds and the nonce must contain 16–128 ASCII letters, digits, hyphens or underscores. Meridian reserves each valid nonce atomically per advertiser.

```js
import { createHash, createHmac, randomUUID } from 'node:crypto';
const timestamp = String(Math.floor(Date.now() / 1000));
const nonce = randomUUID();
const path = '/conversions/ingest';
const body = JSON.stringify(event);
const hash = createHash('sha256').update(body).digest('hex');
const signature = createHmac('sha256', secret)
  .update([timestamp, nonce, 'POST', path, hash].join('\n')).digest('hex');
await fetch(apiOrigin + path, {
  method: 'POST', body,
  headers: { 'Content-Type': 'application/json', 'X-Timestamp': timestamp,
    'X-Nonce': nonce, 'X-Signature': signature }
});
```

### Manual verification

1. Use a dedicated test organization and disposable advertiser, publisher and active offer with a sale event. Set the assignment redirect to https://example.com/?cid={click_id}&ref={sub1}.
2. Open Assignments, select the record, set sub1 and simulate. Check destination, payout and callback eligibility. Reports should remain unchanged.
3. Only for a live test, open the generated tracking link once. Refresh history to obtain the actual click ID. Submit the displayed JSON from the advertiser server with a unique order ID. Authenticate every submission. For HMAC retries sign a fresh timestamp and nonce while keeping the order ID.
4. Confirm a finalized response and one new conversion in Reports. Repeating the order should return duplicate. Check delivery history for a configured test publisher. The test offer label alone does not isolate live activity.

### Traffic review (migration 022)

GET /traffic-reviews requires an active owner, admin, manager or analyst. Optional state accepts pending (default), watch, clicks, released or excluded. Offset starts at zero. Results include counts by conversion review state, up to 25 items and a more flag. The clicks view lists flagged clicks even without a conversion. Conversion records include signal codes, click and conversion IDs, the server-observed elapsed milliseconds, publisher amount and distinct click counts at first finalization.

POST /traffic-reviews/:conversionId requires an owner or admin with organization write access. Supply {"state":"released","note":"Verified order against advertiser ledger"} or state excluded. A trimmed note of 1–500 characters is mandatory. A successful decision returns the conversion ID and state. A stale or unavailable decision returns 409. The update and traffic_review audit entry commit together. Only pending records can transition.

### Publisher access (023)

Agency owners and admins use GET and POST /publishers/:id/portal with an active agency session. POST requires write entitlement. Actions include invite (email), resend, reset, suspend, resume, disable and permissions (conversions and earnings booleans). Only the initial response can contain a manual delivery link. Use POST /publisher/activate with token and password, then POST /publisher/login with publisher_id, email and password. POST /publisher/logout invalidates the separate publisher cookie. GET /publisher/session returns the publisher identity, agency display name and current permissions. GET /publisher/conversions accepts a zero-based page, returns up to 25 approved, visible, postback-selected records and omits amounts without earnings permission. GET /publisher/conversions/:id uses the same scope. Unauthorized or hidden records return 404 to authenticated readers.

The publisher cookie uses the agency cookie name with a _publisher suffix, HttpOnly, SameSite=Lax and Secure in production. POST /publisher/* requires an allowed browser origin. Invitation and reset tokens travel in the activation URL fragment and are submitted in the JSON body once. Invitation expiry defaults to 24 hours and password reset to 30 minutes. Login replaces any previous publisher session. Management responses report delivery as sent, failed, manual or none. Only manual delivery includes link. New invitations default both permissions on.

Publisher conversion details expose only id, click_id, offer, event_type, finalized_at and optionally payout in USD. Pending or excluded traffic reviews override visibility. HTTP callback delivery status never grants or removes access. Release resumes eligible delivery with the same conversion ID. Callback delivery always rechecks the shared eligibility view.

### Publisher workspace (2.36)

GET /publisher/dashboard accepts days=7,30,90 (default 30). The range includes today and uses UTC calendar days up to the current time. It returns total clicks, daily click counts and, when conversion access is enabled, approved conversion counts, conversion rate, daily conversions and up to five top offers. Earnings and EPC are present only with both conversion and earnings permissions. Only publisher_approved_conversions supplies conversion metrics. Click counts represent all tracked clicks, including repeats.

GET /publisher/offers uses page (25 assignments) and optional q (up to 120 characters). GET /publisher/offers/:assignmentId returns the assigned campaign description, terms, schedule, traffic restrictions, event names and publisher payouts when permitted. Every query derives publisher scope from the publisher session. Paused and archived assignments remain visible with their availability status. Only currently active assignments with active offers and advertisers and a configured destination expose a tracking path. A detail request outside the publisher scope returns 404. No advertiser amounts, agency percentages, internal notes or credentials are returned.

### Publisher postbacks and reporting (2.37–2.38)

Migration 024 adds agency-controlled manage_postbacks and retry_postbacks permissions (off by default), reports and export_reports permissions (on by default). Existing permissions updates preserve omitted fields. Publisher GET /publisher/postbacks lists only approved conversion delivery metadata, without destination URLs or credentials. POST accepts save (callback_url nullable and method GET/POST), test, or retry (conversion_id). Publisher configuration applies to the inherited default only. Agency-owned defaults and all assignment overrides remain protected. Tests send a real sample to the saved publisher-owned URL. Retries require the separate permission, a currently eligible failed delivery and a matching current publisher-owned default.

GET /publisher/reports supports type=performance|clicks|conversions, group_by=date|offer|sub1..sub5|utm_source|utm_medium|utm_campaign|utm_content|utm_term, inclusive from/to UTC dates, optional offer_id and exact attribution filters, and page. Default range is 30 UTC days, maximum 366. JSON pages contain 25 records and a full-filter summary. CSV uses the same filters, requires export_reports and rejects exports above 10,000 rows. Conversion and payout permissions apply to every record, aggregate and export. Click rows include identifiers and attribution without raw network or browser metadata.

GET /publishers/:id/portal also exposes the latest ten publisher postback actions with timestamps for agency owners/admins. Publisher tests are limited to five per minute and mutations to thirty per minute per publisher per API instance. A subscription that blocks agency writes also blocks publisher postback mutations, while read access remains available. Publisher-managed templates support approved attribution macros and partner identifiers, with payout allowed only when earnings visibility is enabled. Advertiser identity macros and credential management are unavailable in the publisher portal.

### Publisher earnings and payments (2.39)

Migration 025 adds a payments permission (enabled by default), agency payment confirmation records, immutable confirmed payout amounts and a publisher finance view restricted to publisher_approved_conversions.

GET /publisher/earnings returns lifetime visible original earnings, signed adjustments, net earnings, confirmed payments, balance, awaiting-approval amounts, awaiting-payment amounts and later adjustments. Requires conversions, earnings and payments permissions. GET /publisher/payments lists 25 publisher-scoped batch summaries, with optional status=draft|approved|exported|reconciled|confirmed and page. Draft and reconciled batches have not been paid unless an explicit confirmation exists. GET /publisher/payments/:batchId lists visible line items. format=csv downloads the same visible lines, requires export_reports and rejects statements above 10,000 lines.

Agency owners/admins may POST /payout-batches/:batchId/confirm-payment with payment_date (real YYYY-MM-DD, not in the future) and reference (1–160 characters). Only reconciled batches may be confirmed. Every effective payout must be nonnegative and the batch must have a positive total. Repeating confirmation returns the existing record without changing amounts or the reference. GET /payout-batches/:batchId/payment-confirmation returns the agency confirmation, or null. Internal references and agency-wide totals are never returned to publishers. Confirmation records an agency attestation of an external payment.

### Attribution, conversion operations and campaign controls (2.42–2.44)

Migration 026 adds typed offer/assignment controls, approval state and attribution snapshots, click device/OS/country categories, and tracking-denial history. Existing campaigns keep strict attribution, automatic approval and unrestricted targeting until configured. Explicit click IDs stay authoritative. First/last-click selection applies to matching Sub IDs within a single offer. Optional attribution windows use server receipt age, reject event times before the click and allow at most five minutes of future event clock skew. Missing or ambiguous cross-offer references are rejected.

GET/PATCH /campaign-controls/offers/:id and /campaign-controls/assignments/:id are organization-scoped. Owners/admins/managers may manage settings, subject to write entitlement; only owners/admins may change require_approval. Analysts may read. Offer controls cover attribution model/window, manual approval, fallback URL, link expiry, device/OS/country/source targeting and USD daily/monthly/overall budgets. Assignment controls cover daily/monthly/overall conversion caps and link expiry. Existing offer dates and caps and advertiser monthly budget are enforced. Manual-pending conversions reserve capacity; business-rejected conversions release it. Daily/monthly periods use UTC. Geographic rules require a configured, verified ingress country header and fail closed when unavailable.

GET /conversion-management supports pagination, search by immutable IDs or transaction IDs, date, partner, event and approval filters. POST /conversion-management/decisions approves/rejects up to 100 finalized conversions with a reason. Owners/admins only. Existing payout reservations block approval changes. Approval queues eligible publisher callbacks without resampling percentages; rejection cancels queued delivery and removes publisher exposure. Already sent notifications cannot be recalled. POST /conversion-management/reconciliation/preview validates up to 100 existing conversion IDs or advertiser transaction references. The decisions endpoint applies the reviewed result atomically and validates combined capacity for all changes before writing.

GET /conversion-management also accepts status=all|received|finalized|rejected, approval=all|pending|approved|rejected, q, advertiser_id, publisher_id, offer_id, event_type, inclusive from/to receipt dates, zero-based page and format=json|csv. JSON returns 25 rows and matching counts; CSV exports up to 10,000 rows with formula-safe text. Unfinalized rows expose approval_status=not_applicable. GET /conversion-management/:id/history returns recent organization-scoped decision audit and callback metadata. Read roles are owner/admin/manager/analyst; decision and reconciliation-preview writes require owner/admin and write entitlement. Every bulk decision requires a reason, unique IDs and a valid finalized/unreserved state for all members before mutation. Reconciliation rows accept id or advertiser_id plus external_event_id with decision and reason; supplied supplemental identifiers must also agree. Preview creates no records. Apply the returned IDs through the decisions endpoint, which rechecks locks and capacity.

Campaign controls PATCH merges provided fields with existing settings and returns canonical settings. attribution_model accepts strict|first_click|last_click, attribution_hours is null or 1–87600, require_approval is boolean, expires_at is null or an ISO UTC instant and fallback_url is null or a literal HTTPS URL without credentials/macros. Offer daily_budget/monthly_budget/overall_budget are null or nonnegative USD decimal strings (two decimal places maximum). Assignment daily_cap/monthly_cap/overall_cap are null or nonnegative integers; zero prevents new conversion capacity. Offer countries are uppercase two-letter codes; devices accept desktop|mobile|tablet|unknown and operating_systems accept android|ios|windows|macos|linux|unknown. allowed_sources and blocked_sources compare utm_source exactly; blocked takes precedence when both match. Empty lists impose no restriction. GET also returns current global availability and the ten latest unavailable-traffic records for the selected campaign. Visitor-specific targeting is evaluated at the actual tracking request.

Daily/monthly capacity uses the source conversion receipt's UTC calendar period, with both lower and upper bounds during reprocessing. Counts include finalized pending and approved events. Budgets consume saved advertiser revenue, independently of publisher payout. Ingestion rechecks limits under advertiser/offer locks; pending approval already reserves capacity. A business-rejected conversion must pass current capacity checks before reapproval. Existing payout reservations prohibit approval changes. The intake response retains its existing technical status shape; attribution_expired, offer_cap, assignment_cap, offer_budget and advertiser_budget extend rejection_reason. Contradictory external transaction and idempotency references return 409.

Migration 026 introduces publisher_approved_conversions_v2 and publisher_finance_lines_v2 as the canonical application projections. They add approval_status=approved to the existing finalized, percentage-selection and traffic-review requirements. Historical views are retained but unused by current application queries. Rejection cancels undelivered callbacks; approval may revive cancelled work with the same conversion ID, without duplicating delivered work. No percentage selection is rerun.

Publisher GET /publisher/reports additionally supports group_by and exact filters for device, operating_system, browser and country. Browser categories are chrome|edge|firefox|safari|opera|unknown. Detail rows include these coarse categories; old clicks remain unknown with no country backfill. Raw network and user-agent values are never exposed. Publisher campaign details expose safe targeting constraints, expiry and attribution hours, while withholding agency budgets and advertiser financial data.

Country inference is disabled by default. Set TRUSTED_COUNTRY_HEADER only to a verified ingress location header and configure TRUSTED_PROXY_CIDRS for its socket peers. The ingress must strip or overwrite the client-provided header. Missing or untrusted country information blocks country-restricted traffic. Device/OS values derive from the user agent and source values from link parameters; these controls do not authenticate visitors.

Manual campaign verification: enable manual approval on a disposable offer; record one click and conversion; verify the event is pending and absent from publisher counts, finance and callbacks. Approve with a reason and verify saved publisher visibility/percentage settings still apply. Add an offer revenue budget or assignment cap and submit a second unique event; inspect the intake rejection and configured tracking fallback. Preview a rejection CSV, apply it and verify released capacity plus an audit entry. Payout reservation must prevent further approval changes. Run these checks in an isolated test organization without real partner callback destinations.

### Fraud prevention — agency controls (migration 027)

GET /fraud/settings returns the active organization's canonical policy/version, up to 200 block rules, and denial totals for the last 24 hours. Owner/admin/manager/analyst reads; owner/admin writes with subscription entitlement. PATCH /fraud/settings requires the last-read version and a complete settings object; stale versions return 409. Changes are audited and affect future click checks and first conversion assessments only. Defaults preserve existing automated-client, burst, fast-conversion and high-CVR behavior. mode=review holds scores at/above hold_score; mode=monitor records warnings without automatic holds. Policies configure burst count/window, min/max receipt latency, CVR sample/percent/window, optional maximum conversions per click/event and optional automated-click blocking. Review decisions and committed payouts are never rewritten by policy changes.

POST /fraud/blocks accepts kind=ip|source, value and label. IP rules accept exact IPv4/IPv6 addresses, normalize equivalent forms and store a secret-keyed digest instead of a recoverable address value. Source rules match utm_source exactly. DELETE /fraud/blocks/:id removes one organization-owned rule. Duplicate rules return 409; maximum 200 active rules per organization. List and audit responses omit IP addresses/digests. In review mode matching rules or opt-in bot blocking prevent new accepted clicks and use the offer fallback or 404; monitor mode records warnings instead. Denials use the existing tracking-denial log. Previously recorded clicks with matching saved block fingerprints or sources produce a conversion hold, subject to current policy mode.

First conversion finalization snapshots score (0–100), policy/version, signal weights and observed thresholds/counts. Traffic review responses expose this evidence to agency readers only. Automated clients, negative click-to-receipt latency, high CVR and repeated click/event conversions score 70; bursts/fast/late conversions score 25; explicit block rules score 100. Scores add, capped at 100. Default hold_score=50 preserves the previous multiple-signal rule. CVR counts distinct converted clicks per assignment/event and excludes technically/business-rejected or fraud-excluded conversions. Repeated conversion limits count distinct nonrejected conversion records for the same click/event, with advertiser serialization and existing event-id idempotency. New review warnings/holds preserve original financial and percentage snapshots; all existing payout, publisher and callback eligibility gates continue to apply. No IP reputation provider, proxy/VPN inference, browser fingerprint or video-completion attestation is introduced.


Fraud settings and rules require no new partner keys or environment variables. Existing SESSION_SECRET must remain stable for IP digests. Re-enter exact-IP rules after secret rotation. Block fingerprinting normalizes IPv4-mapped IPv6; existing burst hashes remain unchanged. Newly recorded clicks save a canonical block fingerprint and click-policy snapshot. Old clicks without this fingerprint cannot be retroactively matched to IP rules, although source rules and existing risk flags still apply. Setting labels are caller-provided; use descriptive case references rather than repeating an address.

Risk evidence is private to agency review readers. Policy changes, block removal and financial reprocessing never rescore finalized conversions or undo a prior decision. Clean first-finalization assessments are saved on conversions; traffic_reviews contains flagged assessments only. A fraud release still requires business approval and both saved publisher percentage selections. A fraud exclusion stops payout/portal/callback eligibility without rewriting the advertiser ledger; use business rejection to release campaign capacity. Existing finalized records and committed payout batches are not backfilled or altered by this migration.

Manual verification: in an isolated organization, use monitor mode and a source block to observe a warning without denying a click. Switch to review mode and confirm the same source produces a fallback/404 with no new accepted click. Enable a per-click/event limit of one, submit two distinct advertiser-authenticated transaction IDs against a new click and confirm the second is held; retrying the same ID must remain idempotent. Release with a reason and check business approval and saved publisher percentages still govern portal/callback access. Change policy and reprocess the finalized event; saved evidence must remain unchanged. IP tests must use a verified ingress or direct client address, not an untrusted forwarded header.

### Fraud operations expansion (028–030)

Fraud policy resolution is agency defaults → publisher field overrides → offer field overrides. GET/PATCH /fraud/overrides/:kind/:id (kind=offers|publishers) exposes inherited agency settings, saved partial overrides and optimistic version; PATCH accepts {version,overrides}. Only owners/admins with write entitlement may change these. Empty overrides restore inheritance. GET /fraud/effective/:assignmentId shows the effective policy and revision sources. Every target and assignment must belong to the active organization. Configuration saves validate the full hierarchy, including assigned publisher/offer combinations, under the organization lock. First click and conversion assessments snapshot the resolved settings and source revisions. Global block rules remain organization-owned; the resolved policy's mode controls monitor/review behavior.

GET/PATCH /verification/offers/:offerId manages versioned {events:[{event_type,kind:event|transaction|video,min_amount:null|USD decimal,min_completion_percent:1..100}]} rules. Empty events disables verification for future first finalizations. Rules must reference the offer's actual event codes. GET /verification/advertisers/:id lists bounded receipt records; POST /verification/advertisers/:id/preview validates 1–100 records and a reference; POST /verification/advertisers/:id/import revalidates and atomically imports them. Owners/admins write, owner/admin/manager/analyst read. Records require external_event_id, event_type, click_id, decision=approved|rejected, with optional transaction_amount, currency=USD, play_seconds and video_seconds. Every click must belong to that advertiser and agency. Exact duplicate receipts are idempotent; conflicting replacements and duplicate upload identities are rejected. Imported records are immutable agency-supplied evidence, with audit provenance, not independent payment or play attestation.

Advertiser-authenticated intake additionally accepts optional transaction_amount (USD decimal string), currency=USD, play_seconds and video_seconds. These transaction values are separate from commission payouts. The original received payload and verification rule are saved at first finalization. Required events receive pending, verified, rejected or mismatch state; legacy/unchecked events remain not_required. Receipts match advertiser, transaction ID, event and click. Transaction verification requires both claimed and recorded amount/currency to match and meet the configured minimum; video verification requires matching positive total duration, claimed play time no greater than the receipt, and both meeting the completion threshold. Imports re-evaluate matching unresolved conversions under advertiser locks and enqueue callbacks only after all existing approval, percentage and fraud gates pass. Rules never retroactively apply to finalized conversions. Reprocessing, fraud release and business approval cannot bypass verification. Publisher and payout reads use approval/verification-aware v3 views; earlier views remain for migration compatibility. Live payouts and historical confirmations are not rewritten.

GET /fraud/analytics accepts days=7|30|90 and optional publisher_id/offer_id; returns bounded partner, offer and source risk summaries and a daily review trend. Rates count finalized events, not unique people. GET /fraud/alerts returns in-app advisory alerts for a backlog of at least 25 pending reviews, at least 10 new reviews in the current UTC hour, a click spike of at least 50 accepted clicks and 3× the prior 15-minute bucket, or at least five verification mismatches/rejections. Owners/admins may POST /fraud/alerts/:id/acknowledge with write entitlement. Acknowledgements are tenant-scoped, audited and tied to an explicit UTC alert window; they do not release conversions. No email/webhook delivery or automatic publisher suspension is introduced.

GET /traffic-reviews retains its default response and adds publisher_id, offer_id, signal, min_score, q and inclusive from/to UTC dates, plus format=csv (maximum 10,000 matching records). Exports flatten risk evidence and protect spreadsheet text. POST /traffic-reviews/bulk accepts unique conversion_ids (1–100), state=released|excluded and note (1–500). Every member must be pending, organization-owned and unreserved in payouts before any mutation. Stable advertiser/conversion locks serialize bulk decisions with intake, approval and payout reservation. Human decisions remain final and audited per conversion. Existing single-record decisions use the same validation.


GET /conversion-management adds verification=all|not_required|pending|verified|rejected|mismatch. Agency JSON details include the frozen verification requirement, received claim and latest match reason/reference. CSV includes verification_state. Public conversion intake responses keep their existing shape. Public request types add optional transaction_amount, currency, play_seconds and video_seconds; play time above total duration is invalid. Verification-required events need external_event_id even if transport idempotency_key was supplied. The original received payload cannot be replaced by an idempotent retry.

Policy target overrides are partial; their saved version is independent of the agency version. Runtime source revisions are included in saved risk evidence. An offer-only editor shows agency defaults because a single offer may be assigned to several publishers; runtime resolution also applies the selected assignment's publisher layer. Assignment creation rejects incompatible inherited latency bounds. Existing review evidence is never recomputed when overrides change.

Receipt imports preserve the report reference and importing user. Conflicting replacements are deliberately rejected; these records are not an editable advertiser ledger. No external purchase/play verification provider is configured by this slice. Required verification blocks publisher/payout/callback eligibility but does not rewrite internal commission snapshots or release campaign capacity; agency business rejection remains the separate financial/capacity decision. Previous v1/v2 publisher views remain present but current application consumers use v3.

Risk analytics rates use finalized events in the selected receipt-time UTC period, including legitimate multi-event clicks. Average risk uses flagged reviews only. Daily risk rows project the current decision state onto those event cohorts. Alerts are live, not a historical notification feed: backlog/evidence acknowledgements use a UTC day, review-volume acknowledgements use the UTC hour, and click-spike acknowledgements use the 15-minute UTC bucket. Empty prior click buckets use a baseline of one; all alerts remain advisory. Only agency owner/admin interfaces poll the workspace notice, once per minute. Agency overview readers may inspect the same alerts. No email or webhook is sent.

Rollout: deploy the updated API on every instance before enabling verification rules or entity overrides; then deploy the frontend. Migrations are additive and preserve earlier views for compatibility, but prior API versions do not enforce the new verification policy. Intake duration fields accept whole-number JSON values or numeric query strings; null, booleans, fractional values and play time above video duration are invalid.

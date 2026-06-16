export type PlatformActor = {
  user: {
    id: string;
    email: string;
  };
  session: {
    id: string;
  };
};

export type InternalEntityType =
  | 'organization'
  | 'user'
  | 'membership'
  | 'publisher'
  | 'advertiser'
  | 'offer'
  | 'offer_assignment'
  | 'click'
  | 'conversion'
  | 'payout'
  | 'payout_batch'
  | 'payout_adjustment'
  | 'subscription';

export type InternalSearchEntityType = InternalEntityType | 'all';

export type InternalSearchSortBy = 'display_label' | 'entity_type' | 'public_id';
export type InternalListSortDirection = 'asc' | 'desc';
export type InternalOrganizationSortBy = 'name' | 'created_at';
export type InternalUserSortBy = 'email' | 'created_at';
export type PrivilegedAccessOutcome = 'success' | 'not_found' | 'empty_result' | 'denied_access';

export type InternalSearchFilters = {
  q: string;
  entityType: InternalSearchEntityType;
  sortBy: InternalSearchSortBy;
  sortDirection: InternalListSortDirection;
  page: number;
  pageSize: number;
};

export type InternalOrganizationListFilters = {
  q?: string;
  sortBy: InternalOrganizationSortBy;
  sortDirection: InternalListSortDirection;
  page: number;
  pageSize: number;
};

export type InternalUserListFilters = {
  q?: string;
  sortBy: InternalUserSortBy;
  sortDirection: InternalListSortDirection;
  page: number;
  pageSize: number;
};

export type InternalPaginationResult = {
  totalRows: number;
};

export type InternalSearchResultRecord = {
  entity_type: InternalEntityType;
  public_id: string;
  display_label: string;
  summary_text: string | null;
};

export type InternalOrganizationSummaryRecord = {
  id: string;
  name: string;
  created_at: Date;
  updated_at: Date;
};

export type InternalUserSummaryRecord = {
  id: string;
  email: string;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalOrganizationDetailRecord = InternalOrganizationSummaryRecord;

export type InternalUserDetailRecord = InternalUserSummaryRecord;

export type InternalMembershipDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  user_id: string;
  user_email: string;
  role: 'owner' | 'admin' | 'manager' | 'analyst' | 'viewer';
  status: 'active' | 'deactivated';
  manager_membership_id: string | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalPublisherDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  website_url: string | null;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4';
  publisher_postback_percent: number;
  status: 'active' | 'archived';
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalAdvertiserDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  name: string;
  website_url: string | null;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  status: 'active' | 'archived';
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalOfferEventDefinitionRecord = {
  id: string;
  event_code: string;
  event_name: string;
  advertiser_payout: string;
};

export type InternalOfferDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  advertiser_id: string;
  advertiser_name: string;
  name: string;
  description: string | null;
  tracking_slug: string | null;
  terms: string | null;
  start_at: Date | null;
  end_at: Date | null;
  daily_cap: number | null;
  monthly_cap: number | null;
  overall_cap: number | null;
  status: 'draft' | 'active' | 'paused' | 'archived';
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalOfferAssignmentDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  offer_id: string;
  offer_name: string;
  publisher_id: string;
  publisher_name: string;
  conversion_visibility_percent: number;
  postback_percent: number;
  status: 'active' | 'paused' | 'archived';
  archived_at: Date | null;
  redirect_url: string | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalClickDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  offer_assignment_id: string;
  offer_id: string;
  offer_name: string;
  publisher_id: string;
  publisher_name: string;
  advertiser_id: string;
  advertiser_name: string;
  tracking_resolution_status: 'accepted';
  resolved_redirect_url: string;
  request_ip_hash: string | null;
  attribution_sub1: string | null;
  attribution_sub2: string | null;
  attribution_sub3: string | null;
  attribution_sub4: string | null;
  attribution_sub5: string | null;
  attribution_utm_source: string | null;
  attribution_utm_medium: string | null;
  attribution_utm_campaign: string | null;
  attribution_utm_content: string | null;
  attribution_utm_term: string | null;
  request_user_agent: string | null;
  request_referer: string | null;
  request_id: string | null;
  clicked_at: Date;
  created_at: Date;
};

export type InternalConversionDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  advertiser_id: string;
  advertiser_name: string;
  offer_assignment_id: string | null;
  click_id: string | null;
  offer_id: string | null;
  offer_name: string | null;
  publisher_id: string | null;
  publisher_name: string | null;
  source_surface: 'ingest' | 'gpixel' | 'goal';
  event_type: string;
  external_event_id: string | null;
  idempotency_key: string | null;
  status: 'received' | 'finalized' | 'rejected';
  rejection_reason: string | null;
  occurred_at: Date | null;
  received_at: Date;
  finalized_at: Date | null;
  advertiser_payout: string | null;
  publisher_payout: string | null;
  publisher_payout_source: 'assignment_override' | 'publisher_tier' | null;
  publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4' | null;
  publisher_tier_percent: number | null;
  assignment_override_amount: string | null;
  conversion_visibility_percent: number | null;
  conversion_visible_to_publisher: boolean | null;
  publisher_postback_percent: number | null;
  assignment_postback_percent: number | null;
  effective_postback_percent: number | null;
  postback_eligible: boolean | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalPayoutDetailRecord = {
  id: string;
  batch_id: string;
  batch_status: 'draft' | 'approved' | 'exported' | 'reconciled';
  organization_id: string;
  organization_name: string;
  conversion_id: string;
  click_id: string;
  offer_id: string;
  offer_name: string;
  offer_assignment_id: string;
  publisher_id: string;
  publisher_name: string;
  advertiser_id: string;
  advertiser_name: string;
  event_type: string;
  source_surface: 'ingest' | 'gpixel' | 'goal';
  finalized_at: Date;
  advertiser_payout: string;
  publisher_payout: string;
  publisher_payout_source: 'assignment_override' | 'publisher_tier';
  publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4';
  publisher_tier_percent: number;
  assignment_override_amount: string | null;
  created_at: Date;
};

export type InternalPayoutBatchDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  status: 'draft' | 'approved' | 'exported' | 'reconciled';
  approved_at: Date | null;
  exported_at: Date | null;
  reconciled_at: Date | null;
  original_publisher_total: string;
  effective_publisher_total: string;
  payout_count: number;
  created_at: Date;
  updated_at: Date;
};

export type InternalPayoutAdjustmentDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  payout_id: string;
  batch_id: string;
  conversion_id: string;
  publisher_id: string;
  publisher_name: string;
  original_publisher_payout: string;
  adjustment_type: 'positive' | 'negative';
  adjustment_amount: string;
  reason: string;
  created_by_membership_id: string;
  created_at: Date;
};

export type InternalSubscriptionDetailRecord = {
  id: string;
  organization_id: string;
  organization_name: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  plan_status: 'active' | 'archived';
  status: 'trialing' | 'active' | 'suspended' | 'cancelled' | 'expired';
  trial_starts_at: Date | null;
  trial_ends_at: Date | null;
  current_period_starts_at: Date | null;
  current_period_ends_at: Date | null;
  suspended_at: Date | null;
  cancelled_at: Date | null;
  expired_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type InternalAuditRecord = {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  action: string;
  target_entity_type: string;
  target_entity_id: string;
  outcome: PrivilegedAccessOutcome;
  result_count: number | null;
  request_metadata: string;
  created_at: Date;
};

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
export type InternalSortDirection = 'asc' | 'desc';
export type InternalSearchSortBy = 'display_label' | 'entity_type' | 'public_id';
export type InternalOrganizationSortBy = 'name' | 'created_at';
export type InternalUserSortBy = 'email' | 'created_at';

export type InternalSearchQuery = {
  q: string;
  entity_type?: InternalSearchEntityType;
  sort_by?: InternalSearchSortBy;
  sort_direction?: InternalSortDirection;
  page?: number;
  page_size?: number;
};

export type InternalOrganizationListQuery = {
  q?: string;
  sort_by?: InternalOrganizationSortBy;
  sort_direction?: InternalSortDirection;
  page?: number;
  page_size?: number;
};

export type InternalUserListQuery = {
  q?: string;
  sort_by?: InternalUserSortBy;
  sort_direction?: InternalSortDirection;
  page?: number;
  page_size?: number;
};

export type InternalPagination = {
  page: number;
  page_size: number;
  total_rows: number;
  total_pages: number;
};

export type InternalSorting<TSortBy extends string> = {
  sort_by: TSortBy;
  sort_direction: InternalSortDirection;
};

export type InternalSearchResult = {
  entity_type: InternalEntityType;
  public_id: string;
  display_label: string;
  summary: {
    text: string;
  } | null;
};

export type InternalSearchResponse = {
  results: InternalSearchResult[];
  filters: {
    q: string;
    entity_type: InternalSearchEntityType | null;
  };
  sorting: InternalSorting<InternalSearchSortBy>;
  pagination: InternalPagination;
};

export type InternalOrganizationSummary = {
  organization_id: string;
  name: string;
  created_at: string;
  updated_at: string;
};

export type InternalOrganizationsResponse = {
  organizations: InternalOrganizationSummary[];
  filters: {
    q: string | null;
  };
  sorting: InternalSorting<InternalOrganizationSortBy>;
  pagination: InternalPagination;
};

export type InternalUserSummary = {
  user_id: string;
  email: string;
  email_verified: boolean;
  created_at: string;
  updated_at: string;
};

export type InternalUsersResponse = {
  users: InternalUserSummary[];
  filters: {
    q: string | null;
  };
  sorting: InternalSorting<InternalUserSortBy>;
  pagination: InternalPagination;
};

export type InternalOrganizationDetailResponse = {
  organization: {
    organization_id: string;
    name: string;
    created_at: string;
    updated_at: string;
  };
};

export type InternalUserDetailResponse = {
  user: {
    user_id: string;
    email: string;
    email_verified: boolean;
    created_at: string;
    updated_at: string;
  };
};

export type InternalMembershipDetailResponse = {
  membership: {
    membership_id: string;
    organization: {
      id: string;
      name: string;
    };
    user: {
      id: string;
      email: string;
    };
    role: 'owner' | 'admin' | 'manager' | 'analyst' | 'viewer';
    status: 'active' | 'deactivated';
    manager_membership_id: string | null;
    created_at: string;
    updated_at: string;
  };
};

export type InternalPublisherDetailResponse = {
  publisher: {
    publisher_id: string;
    organization: {
      id: string;
      name: string;
    };
    name: string;
    website_url: string | null;
    primary_contact_name: string | null;
    primary_contact_email: string | null;
    publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4';
    publisher_postback_percent: number;
    status: 'active' | 'archived';
    archived_at: string | null;
    created_at: string;
    updated_at: string;
  };
};

export type InternalAdvertiserDetailResponse = {
  advertiser: {
    advertiser_id: string;
    organization: {
      id: string;
      name: string;
    };
    name: string;
    website_url: string | null;
    primary_contact_name: string | null;
    primary_contact_email: string | null;
    status: 'active' | 'archived';
    archived_at: string | null;
    created_at: string;
    updated_at: string;
  };
};

export type InternalOfferDetailResponse = {
  offer: {
    offer_id: string;
    organization: {
      id: string;
      name: string;
    };
    advertiser: {
      id: string;
      name: string;
    };
    name: string;
    description: string | null;
    tracking_slug: string | null;
    terms: string | null;
    start_at: string | null;
    end_at: string | null;
    daily_cap: number | null;
    monthly_cap: number | null;
    overall_cap: number | null;
    status: 'draft' | 'active' | 'paused' | 'archived';
    archived_at: string | null;
    created_at: string;
    updated_at: string;
    event_definitions: Array<{
      id: string;
      event_code: string;
      event_name: string;
      advertiser_payout: string;
    }>;
  };
};

export type InternalOfferAssignmentDetailResponse = {
  offer_assignment: {
    assignment_id: string;
    organization: {
      id: string;
      name: string;
    };
    offer: {
      id: string;
      name: string;
    };
    publisher: {
      id: string;
      name: string;
    };
    conversion_visibility_percent: number;
    postback_percent: number;
    status: 'active' | 'paused' | 'archived';
    archived_at: string | null;
    redirect_url: string | null;
    created_at: string;
    updated_at: string;
  };
};

export type InternalClickDetailResponse = {
  click: {
    click_id: string;
    organization: {
      id: string;
      name: string;
    };
    assignment: {
      id: string;
    };
    offer: {
      id: string;
      name: string;
    };
    publisher: {
      id: string;
      name: string;
    };
    advertiser: {
      id: string;
      name: string;
    };
    tracking_resolution_status: 'accepted';
    resolved_redirect_url: string;
    request_metadata: {
      ip_hash: string | null;
      attribution: {
        sub1: string | null;
        sub2: string | null;
        sub3: string | null;
        sub4: string | null;
        sub5: string | null;
        utm_source: string | null;
        utm_medium: string | null;
        utm_campaign: string | null;
        utm_content: string | null;
        utm_term: string | null;
      };
      user_agent: string | null;
      referer: string | null;
      request_id: string | null;
    };
    clicked_at: string;
    created_at: string;
  };
};

export type InternalConversionDetailResponse = {
  conversion: {
    conversion_id: string;
    organization: {
      id: string;
      name: string;
    };
    advertiser: {
      id: string;
      name: string;
    };
    assignment: {
      id: string;
    } | null;
    click: {
      id: string;
    } | null;
    offer: {
      id: string;
      name: string | null;
    } | null;
    publisher: {
      id: string;
      name: string | null;
    } | null;
    source_surface: 'ingest' | 'gpixel' | 'goal';
    event_type: string;
    external_event_id: string | null;
    idempotency_key: string | null;
    status: 'received' | 'finalized' | 'rejected';
    rejection_reason: string | null;
    occurred_at: string | null;
    received_at: string;
    finalized_at: string | null;
    financial_snapshot: {
      advertiser_payout: string | null;
      publisher_payout: string | null;
      publisher_payout_source: 'assignment_override' | 'publisher_tier' | null;
      publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4' | null;
      publisher_tier_percent: number | null;
      assignment_override_amount: string | null;
    };
    visibility_snapshot: {
      conversion_visibility_percent: number | null;
      conversion_visible_to_publisher: boolean | null;
    };
    postback_snapshot: {
      publisher_postback_percent: number | null;
      assignment_postback_percent: number | null;
      effective_postback_percent: number | null;
      postback_eligible: boolean | null;
    };
    created_at: string;
    updated_at: string;
  };
};

export type InternalPayoutDetailResponse = {
  payout: {
    payout_id: string;
    batch: {
      id: string;
      status: 'draft' | 'approved' | 'exported' | 'reconciled';
    };
    organization: {
      id: string;
      name: string;
    };
    conversion: {
      id: string;
    };
    click: {
      id: string;
    };
    offer: {
      id: string;
      name: string;
    };
    assignment: {
      id: string;
    };
    publisher: {
      id: string;
      name: string;
    };
    advertiser: {
      id: string;
      name: string;
    };
    event_type: string;
    source_surface: 'ingest' | 'gpixel' | 'goal';
    finalized_at: string;
    advertiser_payout: string;
    publisher_payout: string;
    publisher_payout_source: 'assignment_override' | 'publisher_tier';
    publisher_tier: 'tier_1' | 'tier_2' | 'tier_3' | 'tier_4';
    publisher_tier_percent: number;
    assignment_override_amount: string | null;
    created_at: string;
  };
};

export type InternalPayoutBatchDetailResponse = {
  payout_batch: {
    batch_id: string;
    organization: {
      id: string;
      name: string;
    };
    status: 'draft' | 'approved' | 'exported' | 'reconciled';
    approved_at: string | null;
    exported_at: string | null;
    reconciled_at: string | null;
    original_publisher_total: string;
    effective_publisher_total: string;
    payout_count: number;
    created_at: string;
    updated_at: string;
  };
};

export type InternalPayoutAdjustmentDetailResponse = {
  payout_adjustment: {
    adjustment_id: string;
    organization: {
      id: string;
      name: string;
    };
    payout: {
      id: string;
    };
    batch: {
      id: string;
    };
    conversion: {
      id: string;
    };
    publisher: {
      id: string;
      name: string;
    };
    original_publisher_payout: string;
    adjustment_type: 'positive' | 'negative';
    adjustment_amount: string;
    reason: string;
    created_by_membership_id: string;
    created_at: string;
  };
};

export type InternalSubscriptionDetailResponse = {
  subscription: {
    subscription_id: string;
    organization: {
      id: string;
      name: string;
    };
    plan: {
      id: string;
      code: string;
      name: string;
      status: 'active' | 'archived';
    };
    status: 'trialing' | 'active' | 'suspended' | 'cancelled' | 'expired';
    trial_starts_at: string | null;
    trial_ends_at: string | null;
    current_period_starts_at: string | null;
    current_period_ends_at: string | null;
    suspended_at: string | null;
    cancelled_at: string | null;
    expired_at: string | null;
    created_at: string;
    updated_at: string;
  };
};

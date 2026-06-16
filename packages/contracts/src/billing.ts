export type PlanStatus = 'active' | 'archived';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'suspended'
  | 'cancelled'
  | 'expired';

export type BillingPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: PlanStatus;
  created_at: string;
  updated_at: string;
};

export type SubscriptionPlanSummary = Pick<
  BillingPlan,
  'id' | 'code' | 'name' | 'description' | 'status'
>;

export type BillingSubscription = {
  id: string;
  organization_id: string;
  plan: SubscriptionPlanSummary;
  status: SubscriptionStatus;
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

export type BillingBlockingReason =
  | 'no_subscription'
  | 'trial_ended'
  | 'suspended'
  | 'cancelled'
  | 'expired'
  | null;

export type BillingEntitlements = {
  organization_id: string;
  subscription_id: string | null;
  plan: SubscriptionPlanSummary | null;
  subscription_status: SubscriptionStatus | null;
  access_active: boolean;
  blocking_reason: BillingBlockingReason;
  derived_at: string;
  features: string[];
};

export type BillingUsage = {
  organization_id: string;
  subscription_id: string | null;
  plan_id: string | null;
  metered_billing_enabled: false;
  measured_at: string;
  items: [];
};

export type BillingSubscriptionResponse = {
  subscription: BillingSubscription | null;
};

export type BillingPlansResponse = {
  plans: BillingPlan[];
};

export type BillingEntitlementsResponse = {
  entitlements: BillingEntitlements;
};

export type BillingUsageResponse = {
  usage: BillingUsage;
};

export type UpdateBillingSubscriptionRequest = {
  plan_id?: string;
  status?: SubscriptionStatus;
  trial_starts_at?: string | null;
  trial_ends_at?: string | null;
  current_period_starts_at?: string | null;
  current_period_ends_at?: string | null;
  suspended_at?: string | null;
  cancelled_at?: string | null;
  expired_at?: string | null;
};

export type UpdateBillingSubscriptionResponse = BillingSubscriptionResponse;

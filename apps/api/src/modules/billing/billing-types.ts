export type PlanStatus = 'active' | 'archived';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'suspended'
  | 'cancelled'
  | 'expired';

export type PlanRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: PlanStatus;
  created_at: Date;
  updated_at: Date;
};

export type SubscriptionRecord = {
  id: string;
  organization_id: string;
  plan_id: string;
  status: SubscriptionStatus;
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

export type SubscriptionWithPlanRecord = {
  subscription_id: string;
  subscription_organization_id: string;
  subscription_status: SubscriptionStatus;
  subscription_trial_starts_at: Date | null;
  subscription_trial_ends_at: Date | null;
  subscription_current_period_starts_at: Date | null;
  subscription_current_period_ends_at: Date | null;
  subscription_suspended_at: Date | null;
  subscription_cancelled_at: Date | null;
  subscription_expired_at: Date | null;
  subscription_created_at: Date;
  subscription_updated_at: Date;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  plan_description: string | null;
  plan_status: PlanStatus;
  plan_created_at: Date;
  plan_updated_at: Date;
};

export type BillingAuditLogRecord = {
  id: string;
  organization_id: string;
  actor_user_id: string;
  actor_membership_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: Date;
};

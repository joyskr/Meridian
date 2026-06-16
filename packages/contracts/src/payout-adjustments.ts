import type { PayoutDetail } from './payouts.js';

export type PayoutAdjustmentType = 'positive' | 'negative';

export type PayoutAdjustment = {
  id: string;
  payout_id: string;
  batch_id: string;
  conversion_id: string;
  publisher_id: string;
  original_publisher_payout: string;
  adjustment_type: PayoutAdjustmentType;
  adjustment_amount: string;
  reason: string;
  created_by_membership_id: string;
  created_at: string;
};

export type CreatePayoutAdjustmentRequest = {
  payout_id: string;
  adjustment_type: PayoutAdjustmentType;
  adjustment_amount: string;
  reason: string;
};

export type CreatePayoutAdjustmentResponse = {
  adjustment: PayoutAdjustment;
  payout: PayoutDetail;
};

export type ListPayoutAdjustmentsResponse = {
  adjustments: PayoutAdjustment[];
};

export type PayoutAdjustmentDetailResponse = {
  adjustment: PayoutAdjustment;
};

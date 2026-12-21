import { apiRequest } from './client';
import {
  ApiResponse,
  PaymentLedgerEntry,
  PaymentOverview,
  PaymentPayout,
  PaymentRefund,
  PaymentRefundFollowUpStatus,
  PaymentRefundFollowUp,
  PaymentRefundDetails,
  PaymentTransaction,
} from '@/types';

type PaymentListResponse<T> = ApiResponse<T[]> & { total?: number };

export async function getPaymentsOverview(filters?: {
  from?: string;
  to?: string;
}): Promise<ApiResponse<PaymentOverview>> {
  const params = new URLSearchParams();
  if (filters?.from) params.append('from', filters.from);
  if (filters?.to) params.append('to', filters.to);
  const query = params.toString();
  return apiRequest<ApiResponse<PaymentOverview>>(
    `/api/v1/payments/overview${query ? `?${query}` : ''}`
  );
}

export async function listPaymentTransactions(filters?: {
  q?: string;
  transactionType?: 'all' | 'real' | 'team';
  holdStatus?: 'held' | 'cancelled';
  environment?: 'production' | 'development';
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}): Promise<PaymentListResponse<PaymentTransaction>> {
  const params = new URLSearchParams();
  if (filters?.q) params.append('q', filters.q);
  if (filters?.transactionType) params.append('transactionType', filters.transactionType);
  if (filters?.holdStatus) params.append('holdStatus', filters.holdStatus);
  if (filters?.environment) params.append('environment', filters.environment);
  if (filters?.startDate) params.append('startDate', filters.startDate);
  if (filters?.endDate) params.append('endDate', filters.endDate);
  if (filters?.limit) params.append('limit', String(filters.limit));
  if (filters?.offset) params.append('offset', String(filters.offset));
  const query = params.toString();
  return apiRequest<PaymentListResponse<PaymentTransaction>>(
    `/api/v1/payments/transactions${query ? `?${query}` : ''}`
  );
}

export async function updateTransactionTeamTest(
  transactionId: string,
  teamTest?: boolean,
  teamTestTransferred?: boolean
): Promise<ApiResponse<any>> {
  const body: Record<string, boolean> = {};
  if (typeof teamTest === 'boolean') body.teamTest = teamTest;
  if (typeof teamTestTransferred === 'boolean') body.teamTestTransferred = teamTestTransferred;

  return apiRequest<ApiResponse<any>>(`/api/v1/payments/transactions/${transactionId}/team-test`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function updatePaymentPayoutStatus(
  payoutId: string,
  status: string,
  environment?: 'production' | 'development'
): Promise<ApiResponse<any>> {
  const qs = environment ? `?environment=${environment}` : '';
  return apiRequest<ApiResponse<any>>(`/api/v1/payments/payouts/${payoutId}/status${qs}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function listPaymentPayouts(filters?: {
  q?: string;
  status?: string;
  transactionType?: 'all' | 'real' | 'team';
  environment?: 'production' | 'development';
  limit?: number;
  offset?: number;
}): Promise<PaymentListResponse<PaymentPayout>> {
  const params = new URLSearchParams();
  if (filters?.q) params.append('q', filters.q);
  if (filters?.status) params.append('status', filters.status);
  if (filters?.transactionType && filters.transactionType !== 'all') {
    params.append('transactionType', filters.transactionType);
  }
  if (filters?.environment) params.append('environment', filters.environment);
  if (filters?.limit) params.append('limit', String(filters.limit));
  if (filters?.offset) params.append('offset', String(filters.offset));
  const query = params.toString();
  return apiRequest<PaymentListResponse<PaymentPayout>>(
    `/api/v1/payments/payouts${query ? `?${query}` : ''}`
  );
}

export async function updatePayoutTeamTest(
  payoutId: string,
  teamTest: boolean
): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/payments/payouts/${payoutId}/team-test`, {
    method: 'PATCH',
    body: JSON.stringify({ teamTest }),
  });
}

export async function listPaymentRefunds(filters?: {
  status?: string;
  transactionType?: 'all' | 'real' | 'team';
  environment?: 'production' | 'development';
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<PaymentListResponse<PaymentRefund>> {
  const params = new URLSearchParams();
  if (filters?.status) params.append('status', filters.status);
  if (filters?.transactionType && filters.transactionType !== 'all') {
    params.append('transactionType', filters.transactionType);
  }
  if (filters?.environment) params.append('environment', filters.environment);
  if (filters?.q) params.append('q', filters.q);
  if (filters?.limit) params.append('limit', String(filters.limit));
  if (filters?.offset) params.append('offset', String(filters.offset));
  const query = params.toString();
  return apiRequest<PaymentListResponse<PaymentRefund>>(
    `/api/v1/payments/refunds${query ? `?${query}` : ''}`
  );
}

export async function listPendingRefundFollowUps(filters?: {
  q?: string;
  postedBy?: 'customer' | 'team_member';
  status?: PaymentRefundFollowUpStatus;
  limit?: number;
  offset?: number;
}): Promise<ApiResponse<PaymentRefundFollowUp[]>> {
  const params = new URLSearchParams();
  if (filters?.q) params.append('q', filters.q);
  if (filters?.postedBy) params.append('postedBy', filters.postedBy);
  if (filters?.status) params.append('status', filters.status);
  if (filters?.limit) params.append('limit', String(filters.limit));
  if (filters?.offset) params.append('offset', String(filters.offset));
  const query = params.toString();
  return apiRequest<ApiResponse<PaymentRefundFollowUp[]>>(
    `/api/v1/payments/refund-follow-ups${query ? `?${query}` : ''}`
  );
}

export async function updateRefundFollowUpStatus(
  id: string,
  status: PaymentRefundFollowUpStatus
): Promise<ApiResponse<{ id: string; refundFollowUpStatus: typeof status }>> {
  return apiRequest<ApiResponse<{ id: string; refundFollowUpStatus: typeof status }>>(
    `/api/v1/payments/refund-follow-ups/${encodeURIComponent(id)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

export async function getPaymentRefund(
  refundId: string,
  environment: 'production' | 'development'
): Promise<ApiResponse<PaymentRefundDetails>> {
  const params = new URLSearchParams({ environment });
  return apiRequest<ApiResponse<PaymentRefundDetails>>(
    `/api/v1/payments/refunds/${encodeURIComponent(refundId)}?${params.toString()}`,
    {},
    { throwOnError: true }
  );
}

export async function updateRefundTeamTest(
  refundId: string,
  teamTest: boolean
): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/payments/refunds/${refundId}/team-test`, {
    method: 'PATCH',
    body: JSON.stringify({ teamTest }),
  });
}

export async function listPaymentLedger(filters?: {
  type?: string;
  environment?: 'production' | 'development';
  limit?: number;
  offset?: number;
}): Promise<PaymentListResponse<PaymentLedgerEntry>> {
  const params = new URLSearchParams();
  if (filters?.type) params.append('type', filters.type);
  if (filters?.environment) params.append('environment', filters.environment);
  if (filters?.limit) params.append('limit', String(filters.limit));
  if (filters?.offset) params.append('offset', String(filters.offset));
  const query = params.toString();
  return apiRequest<PaymentListResponse<PaymentLedgerEntry>>(
    `/api/v1/payments/ledger${query ? `?${query}` : ''}`
  );
}

export async function getUserBankAccounts(userId: string): Promise<ApiResponse<{ bankAccounts: any[] }>> {
  return apiRequest<ApiResponse<{ bankAccounts: any[] }>>(`/api/v1/payments/users/${encodeURIComponent(userId)}/bank-accounts`);
}

export async function enrichPaymentTransactions(body: {
  ids: string[];
  environment?: 'production' | 'development';
}): Promise<ApiResponse<Record<string, {
  customerUserId?: string;
  helperUserId?: string;
  customerName?: string | null;
  helperName?: string | null;
  taskTitle?: string | null;
  teamTest?: boolean;
}>>> {
  const params = new URLSearchParams();
  if (body.environment) params.append('environment', body.environment);
  const query = params.toString();
  return apiRequest(`/api/v1/payments/transactions/enrich${query ? `?${query}` : ''}`, {
    method: 'POST',
    body: JSON.stringify({ ids: body.ids }),
  });
}

export async function enrichPaymentPayouts(body: {
  ids: string[];
  environment?: 'production' | 'development';
}): Promise<ApiResponse<Record<string, {
  customerUserId?: string;
  helperUserId?: string;
  customerName?: string | null;
  helperName?: string | null;
  taskTitle?: string | null;
  teamTest?: boolean;
}>>> {
  const params = new URLSearchParams();
  if (body.environment) params.append('environment', body.environment);
  const query = params.toString();
  return apiRequest(`/api/v1/payments/payouts/enrich${query ? `?${query}` : ''}`, {
    method: 'POST',
    body: JSON.stringify({ ids: body.ids }),
  });
}

export async function enrichPaymentRefunds(body: {
  ids: string[];
  environment?: 'production' | 'development';
}): Promise<ApiResponse<Record<string, {
  customerUserId?: string;
  helperUserId?: string;
  customerName?: string | null;
  helperName?: string | null;
  taskTitle?: string | null;
  teamTest?: boolean;
}>>> {
  const params = new URLSearchParams();
  if (body.environment) params.append('environment', body.environment);
  const query = params.toString();
  return apiRequest(`/api/v1/payments/refunds/enrich${query ? `?${query}` : ''}`, {
    method: 'POST',
    body: JSON.stringify({ ids: body.ids }),
  });
}

export async function enrichPaymentLedger(body: {
  ids: string[];
  environment?: 'production' | 'development';
}): Promise<ApiResponse<Record<string, {
  customerUserId?: string;
  helperUserId?: string;
  customerName?: string | null;
  helperName?: string | null;
  taskTitle?: string | null;
}>>> {
  const params = new URLSearchParams();
  if (body.environment) params.append('environment', body.environment);
  const query = params.toString();
  return apiRequest(`/api/v1/payments/ledger/enrich${query ? `?${query}` : ''}`, {
    method: 'POST',
    body: JSON.stringify({ ids: body.ids }),
  });
}

export async function deletePaymentTransaction(escrowId: string): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/payments/transactions/${encodeURIComponent(escrowId)}`, {
    method: 'DELETE',
  });
}

export async function deletePaymentPayout(payoutId: string): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/payments/payouts/${encodeURIComponent(payoutId)}`, {
    method: 'DELETE',
  });
}

export async function deletePaymentRefund(refundId: string): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/payments/refunds/${encodeURIComponent(refundId)}`, {
    method: 'DELETE',
  });
}

export async function processRefund(body: {
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  taskId?: string;
  reason?: string;
  cancelledBy: 'poster' | 'performer';
  taskStartDate: string;
  cancelledAt: string;
  userId?: string;
  amount?: number;
  assignedAt?: string;
  feeBaseAmount?: number;
}): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>('/api/v1/payments/refunds/process', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

import { apiRequest } from './client';
import { ApiResponse, Task, TaskFilters, TaskApplication, User } from '@/types';

/**
 * List tasks with filters
 */
export async function listTasks(filters?: TaskFilters): Promise<ApiResponse<Task[]>> {
  const params = new URLSearchParams();
  if (filters?.page) params.append('page', filters.page.toString());
  if (filters?.limit) params.append('limit', filters.limit.toString());
  if (filters?.search) params.append('search', filters.search);
  if (filters?.status) params.append('status', filters.status);
  if (filters?.category) params.append('category', filters.category);
  if (filters?.customerId) params.append('customerId', filters.customerId);
  if (filters?.assigneeId) params.append('assigneeId', filters.assigneeId);
  if (filters?.assignedTo && filters.assignedTo !== 'all') params.append('assignedTo', filters.assignedTo);
  if (filters?.bookingSource) params.append('bookingSource', filters.bookingSource);
  if (filters?.paymentType && filters.paymentType !== 'all') params.append('paymentType', filters.paymentType);
  if (filters?.scheduledDateFrom) params.append('scheduledDateFrom', filters.scheduledDateFrom);
  if (filters?.scheduledDateTo) params.append('scheduledDateTo', filters.scheduledDateTo);
  if (filters?.createdFrom) params.append('createdFrom', filters.createdFrom);
  if (filters?.createdTo) params.append('createdTo', filters.createdTo);
  if (filters?.sortBy) params.append('sortBy', filters.sortBy);
  if (filters?.sortOrder) params.append('sortOrder', filters.sortOrder);

  const query = params.toString();
  const route =
    filters?.postedBy === 'team'
      ? '/api/v1/tasks'
      : filters?.postedBy === 'customer'
        ? '/api/v1/tasks-postedBy-customer'
        : '/api/v1/tasks-allworks';
  const endpoint = `${route}${query ? `?${query}` : ''}`;
  console.info(`[work-list] GET ${process.env.NEXT_PUBLIC_API_URL}${endpoint}`);
  return apiRequest<ApiResponse<Task[]>>(endpoint);
}

export async function listApplications(filters?: {
  page?: number;
  limit?: number;
  status?: string;
  taskId?: string;
  mine?: boolean;
  profileId?: string;
}): Promise<ApiResponse<any[]>> {
  const params = new URLSearchParams();
  if (filters?.page) params.append('page', filters.page.toString());
  if (filters?.limit) params.append('limit', filters.limit.toString());
  if (filters?.status) params.append('status', filters.status);
  if (filters?.taskId) params.append('taskId', filters.taskId);
  if (filters?.mine) params.append('mine', 'true');
  if (filters?.profileId) params.append('profileId', filters.profileId);

  const query = params.toString();
  return apiRequest<ApiResponse<any[]>>(`/api/v1/applications${query ? `?${query}` : ''}`);
}

/**
 * Get task by ID
 */
export async function getTask(taskId: string): Promise<ApiResponse<Task>> {
  return apiRequest<ApiResponse<Task>>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}`,
    {},
    { throwOnError: true },
  );
}

export interface TaskAssignmentHistory {
  assignedByUid: string | null;
  assignedAt: string | null;
  assignmentMode: string;
  helperUid: string | null;
}

export async function getTaskAssignmentHistory(
  taskId: string
): Promise<ApiResponse<TaskAssignmentHistory | null>> {
  const result = await apiRequest<ApiResponse<TaskAssignmentHistory | null> | null>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/assignment-history`,
    {},
    { throwOnError: true }
  );
  if (!result || result.success === false) {
    throw new Error(result?.error || 'Failed to load task assignment history');
  }
  return result;
}

export async function sendTaskPostedEmail(taskId: string): Promise<ApiResponse<{
  sent: boolean;
  partial?: boolean;
  skipped?: boolean;
  reason?: string;
  failedRecipients?: string[];
}>> {
  return apiRequest<ApiResponse<{
    sent: boolean;
    partial?: boolean;
    skipped?: boolean;
    reason?: string;
    failedRecipients?: string[];
  }>>(`/api/v1/tasks/${taskId}/send-email`, { method: 'POST' });
}

export interface TaskPostedEmailStatus {
  taskId: string;
  status: 'sent' | 'partial' | 'failed' | 'skipped';
  recipients: string[];
  sentRecipients?: string[];
  failedRecipients?: string[];
  lastAttemptAt: string;
  error?: string;
}

export async function getTaskPostedEmailStatus(taskId: string): Promise<ApiResponse<TaskPostedEmailStatus | null>> {
  return apiRequest<ApiResponse<TaskPostedEmailStatus | null>>(
    `/api/v1/tasks/${taskId}/email-status`,
  );
}

/**
 * Update task
 */
export async function updateTask(
  taskId: string,
  updates: Partial<Task>
): Promise<ApiResponse<Task>> {
  return apiRequest<ApiResponse<Task>>(`/api/v1/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

/**
 * Delete task
 */
export async function deleteTask(
  taskId: string,
  reason: string
): Promise<ApiResponse<void>> {
  const result = await apiRequest<ApiResponse<void>>(`/api/v1/tasks/${taskId}`, {
    method: 'DELETE',
    body: JSON.stringify({ reason }),
  });
  if (!result || result.success === false) {
    const msg =
      (result as ApiResponse<void> | null)?.error || 'Failed to delete task';
    throw new Error(msg);
  }
  return result;
}

/**
 * Request task deletion (Operations -> Super Admin approval)
 */
export async function requestTaskDelete(
  taskId: string,
  reason: string
): Promise<ApiResponse<{ requestId: string }>> {
  const result = await apiRequest<ApiResponse<{ requestId: string }>>(
    `/api/v1/tasks/${taskId}/delete-requests`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
  );

  if (!result || result.success === false) {
    const msg =
      (result as ApiResponse<{ requestId: string }> | null)?.error ||
      "Failed to request task deletion";
    throw new Error(msg);
  }

  return result;
}

export async function listDeletedTasks(filters?: TaskFilters): Promise<ApiResponse<Task[]>> {
  const params = new URLSearchParams();
  if (filters?.page) params.append('page', filters.page.toString());
  if (filters?.limit) params.append('limit', filters.limit.toString());
  if (filters?.search) params.append('search', filters.search);

  const query = params.toString();
  return apiRequest<ApiResponse<Task[]>>(`/api/v1/tasks/recycle-bin${query ? `?${query}` : ''}`);
}

export async function restoreTask(taskId: string): Promise<ApiResponse<Task>> {
  const result = await apiRequest<ApiResponse<Task>>(`/api/v1/tasks/${taskId}/restore`, {
    method: 'POST',
  });
  if (!result || result.success === false) {
    const msg =
      (result as ApiResponse<Task> | null)?.error || 'Failed to restore task';
    throw new Error(msg);
  }
  return result;
}

export async function permanentlyDeleteTask(
  taskId: string,
  reason?: string
): Promise<ApiResponse<void>> {
  const result = await apiRequest<ApiResponse<void>>(`/api/v1/tasks/${taskId}/permanent`, {
    method: 'DELETE',
    body: reason ? JSON.stringify({ reason }) : undefined,
  });
  if (!result || result.success === false) {
    const msg =
      (result as ApiResponse<void> | null)?.error || 'Failed to permanently delete task';
    throw new Error(msg);
  }
  return result;
}

export async function listTaskDeleteRequests(params?: {
  page?: number;
  limit?: number;
  status?: "pending" | "approved" | "rejected" | "all";
  search?: string;
}): Promise<ApiResponse<any>> {
  const query = new URLSearchParams();
  if (params?.page) query.append("page", params.page.toString());
  if (params?.limit) query.append("limit", params.limit.toString());
  if (params?.status) query.append("status", params.status);
  if (params?.search) query.append("search", params.search);
  const qs = query.toString();
  return apiRequest<ApiResponse<any>>(`/api/v1/tasks/delete-requests${qs ? `?${qs}` : ""}`);
}

export async function approveTaskDeleteRequest(
  requestId: string,
  decisionNote?: string,
): Promise<ApiResponse<any>> {
  const result = await apiRequest<ApiResponse<any>>(
    `/api/v1/tasks/delete-requests/${requestId}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ decisionNote }),
    },
  );
  if (!result || result.success === false) {
    throw new Error((result as any)?.error || "Failed to approve delete request");
  }
  return result;
}

export async function rejectTaskDeleteRequest(
  requestId: string,
  decisionNote?: string,
): Promise<ApiResponse<any>> {
  const result = await apiRequest<ApiResponse<any>>(
    `/api/v1/tasks/delete-requests/${requestId}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ decisionNote }),
    },
  );
  if (!result || result.success === false) {
    throw new Error((result as any)?.error || "Failed to reject delete request");
  }
  return result;
}

/**
 * Get task applications
 */
export async function getTaskApplications(
  taskId: string,
  filters?: { page?: number; limit?: number; status?: string }
): Promise<ApiResponse<TaskApplication[]>> {
  const params = new URLSearchParams();
  if (filters?.page) params.append('page', filters.page.toString());
  if (filters?.limit) params.append('limit', filters.limit.toString());
  if (filters?.status) params.append('status', filters.status);

  const query = params.toString();
  return apiRequest<ApiResponse<TaskApplication[]>>(
    `/api/v1/tasks/${taskId}/applications${query ? `?${query}` : ''}`
  );
}

/**
 * Update application status
 */
export async function updateApplicationStatus(
  taskId: string,
  applicationId: string,
  status: string
): Promise<ApiResponse<TaskApplication>> {
  return apiRequest<ApiResponse<TaskApplication>>(
    `/api/v1/tasks/${taskId}/applications/${applicationId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
}

/**
 * Assign a helper to a Book Now task
 */
export async function assignHelper(
  taskId: string,
  helperUid: string,
  helperProfileId: string,
  helperName?: string,
  assignmentRole: 'helper' | 'partner' = 'helper'
): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/tasks/${taskId}/assign`, {
    method: 'POST',
    body: JSON.stringify({ helperUid, helperProfileId, helperName, assignmentRole }),
  });
}

export async function unassignHelper(
  taskId: string,
  escrowId?: string
): Promise<ApiResponse<any>> {
  return apiRequest<ApiResponse<any>>(`/api/v1/tasks/${taskId}/unassign`, {
    method: 'POST',
    body: JSON.stringify({ escrowId }),
  });
}

export async function notifyBookNowDispatchStage(
  taskId: string,
  stage: 'area_rule' | 'all',
): Promise<ApiResponse<{ stage: 'area_rule' | 'all'; notifiedCount: number }>> {
  return apiRequest<ApiResponse<{ stage: 'area_rule' | 'all'; notifiedCount: number }>>(
    `/api/v1/tasks/${taskId}/dispatch/notify-stage`,
    {
      method: 'POST',
      body: JSON.stringify({ stage }),
    },
  );
}

export interface OperationsDispatchPreviewPartner {
  uid: string;
  profileId: string;
  name: string;
  distKm: number | null;
  workArea: string;
  workAreaDistKm: number;
  gender?: string | null;
  shiftTiming?: string;
}

export async function getOperationsBookingDispatchPreview(
  taskId: string,
): Promise<ApiResponse<{
  preferredPartners: OperationsDispatchPreviewPartner[];
  otherEligiblePartners: OperationsDispatchPreviewPartner[];
}>> {
  const response = await apiRequest<
    ApiResponse<{
      preferredPartners: OperationsDispatchPreviewPartner[];
      otherEligiblePartners: OperationsDispatchPreviewPartner[];
    }>
  >(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/dispatch-preview`,
    {},
    { throwOnError: true },
  );
  if (
    !response?.success ||
    !Array.isArray(response.data?.preferredPartners) ||
    !Array.isArray(response.data?.otherEligiblePartners)
  ) {
    throw new Error(response?.error || 'Failed to load eligible partners');
  }
  return response;
}

export interface OperationsDispatchSelection {
  preferredPartnerUids: string[];
  otherEligiblePartnerUids: string[];
}

export async function startOperationsBookingDispatch(
  taskId: string,
  selection: OperationsDispatchSelection,
): Promise<ApiResponse<{ offered: boolean; reason?: string; notifiedCount?: number }>> {
  const response = await apiRequest<
    ApiResponse<{ offered: boolean; reason?: string; notifiedCount?: number }>
  >(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/dispatch/start`,
    { method: 'POST', body: JSON.stringify(selection) },
    { throwOnError: true },
  );
  if (!response?.success || typeof response.data?.offered !== 'boolean') {
    throw new Error(response?.error || 'Failed to start dispatch');
  }
  return response;
}

export async function updateOperationsBookingDispatchSelection(
  taskId: string,
  selection: OperationsDispatchSelection,
): Promise<ApiResponse<{
  stage: 'area_rule' | 'all' | 'closed';
  notifiedCount: number;
  notificationAttemptedCount: number;
  dispatchStopped: boolean;
  preferredPartnerUids: string[];
  otherEligiblePartnerUids: string[];
}>> {
  const response = await apiRequest<ApiResponse<{
    stage: 'area_rule' | 'all' | 'closed';
    notifiedCount: number;
    notificationAttemptedCount: number;
    dispatchStopped: boolean;
    preferredPartnerUids: string[];
    otherEligiblePartnerUids: string[];
  }>>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/dispatch/selection`,
    { method: 'PATCH', body: JSON.stringify(selection) },
    { throwOnError: true },
  );
  if (
    !response?.success ||
    !response.data ||
    typeof response.data.dispatchStopped !== 'boolean' ||
    !Number.isFinite(response.data.notificationAttemptedCount) ||
    !Array.isArray(response.data.preferredPartnerUids) ||
    !Array.isArray(response.data.otherEligiblePartnerUids)
  ) {
    throw new Error(response?.error || 'Failed to update dispatch recipients');
  }
  return response;
}

export interface WorkWhatsAppDispatchStatus {
  partnerUid: string;
  stage: 'preferred' | 'area_rule' | 'all';
  status: 'sending' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'disabled' | 'suppressed';
  attemptCount: number;
  lastError?: string;
  statusRefreshError?: string;
  updatedAt?: string;
}

export async function getWorkWhatsAppDispatchStatuses(
  taskId: string,
): Promise<ApiResponse<WorkWhatsAppDispatchStatus[]>> {
  return apiRequest<ApiResponse<WorkWhatsAppDispatchStatus[]>>(
    `/api/v1/notifications/work-whatsapp-dispatch/status?taskId=${encodeURIComponent(taskId)}`,
  );
}

export async function sendWorkWhatsAppToEligible(
  taskId: string,
  payload: {
    stage: 'preferred' | 'area_rule' | 'all';
    recipientUids: string[];
    title: string;
    category: string;
    locationLabel: string;
  },
): Promise<ApiResponse<{
  queuedCount: number;
  failedCount: number;
  disabledCount: number;
  suppressedCount: number;
  duplicateCount: number;
}>> {
  return apiRequest(`/api/v1/notifications/work-whatsapp-dispatch/send`, {
    method: 'POST',
    body: JSON.stringify({ taskId, ...payload }),
  });
}

export async function resendWorkWhatsApp(
  taskId: string,
  payload: {
    stage: 'preferred' | 'area_rule' | 'all';
    partnerUid: string;
    title: string;
    category: string;
    locationLabel: string;
  },
): Promise<ApiResponse<{
  queuedCount: number;
  failedCount: number;
  disabledCount: number;
  suppressedCount: number;
  duplicateCount: number;
}>> {
  return apiRequest(`/api/v1/notifications/work-whatsapp-dispatch/resend`, {
    method: 'POST',
    body: JSON.stringify({ taskId, ...payload }),
  });
}

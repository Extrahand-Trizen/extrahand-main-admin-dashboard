import { ApiResponse } from "@/types";
import { apiRequest } from "./client";
import type {
  KycFollowUpStatus,
  KycReviewRow,
  KycReviewStatus,
} from "./kyc-reviews";

export interface AadhaarFollowUpResponse extends ApiResponse<KycReviewRow[]> {
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

type AadhaarFollowUpListParams = {
  search?: string;
  reviewStatus?: string;
  followUpStatus?: string;
  page?: number;
  limit?: number;
  sortOrder?: "newest" | "oldest";
  assignedTo?: string;
};

export interface AadhaarWhatsAppTemplate {
  id: string;
  metaTemplateName: string;
  category: string;
  language: string;
  preview?: {
    headerText?: string;
    bodyText?: string;
    footerText?: string;
    buttons?: Array<{ type: string; text: string; url?: string }>;
  };
}

export interface AadhaarWhatsAppTemplateDetail extends AadhaarWhatsAppTemplate {
  variables: Array<{ index: number; name?: string }>;
}

export interface AadhaarWhatsAppRecipient {
  userId: string;
  name: string;
  phoneNumber: string;
  aadhaarStatus: string;
}

export interface AadhaarWhatsAppNotificationHistoryItem {
  id: string;
  userId: string;
  userName: string;
  phoneNumber: string;
  templateId: string;
  templateName: string;
  templateLanguage: string;
  campaignId?: string | null;
  sentBy: { userId: string; name: string; email: string };
  dilogMessageId: string | null;
  metaMessageId: string | null;
  active: boolean;
  sendStatus: "sending" | "accepted" | "failed" | "unknown";
  deliveryStatus: "pending" | "sent" | "delivered" | "read" | "failed";
  submittedAt: string;
  acceptedAt: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  statusRefreshError?: string;
}

export type AadhaarWhatsAppCampaignRecipient = {
  userId: string;
  userName: string;
  phoneNumber: string;
  status: "pending" | "sending" | "accepted" | "sent" | "delivered" | "read" | "failed" | "unknown";
  notificationId: string | null;
  failureReason: string | null;
  submittedAt: string | null;
};

export type AadhaarWhatsAppCampaign = {
  id: string;
  templateId: string;
  templateName: string;
  templateLanguage: string;
  createdBy: { userId: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
  counts: {
    total: number;
    accepted: number;
    failed: number;
    unknown: number;
    pending: number;
    delivered: number;
  };
  recipients?: AadhaarWhatsAppCampaignRecipient[];
};

export interface AadhaarWhatsAppBulkSendResult {
  batchId: string;
  total: number;
  accepted: number;
  unknown: number;
  failed: number;
  results: Array<{
    userId: string;
    status: "accepted" | "unknown" | "failed";
    notification?: AadhaarWhatsAppNotificationHistoryItem;
    duplicate?: boolean;
    error?: string;
  }>;
}

function requireSuccess<T extends { success: boolean; error?: string }>(
  response: T | null,
  failureMessage: string,
): T {
  if (!response || response.success !== true) {
    throw new Error(response?.error || failureMessage);
  }
  return response;
}

/**
 * List ALL helpers whose Aadhaar is not verified.
 * Each helper is assigned (round-robin) to one of the 3 operations admins.
 * Operations admins only see their own assigned helpers; super-admins see all.
 */
export async function listAadhaarFollowUps(
  params: AadhaarFollowUpListParams = {},
): Promise<AadhaarFollowUpResponse> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.reviewStatus && params.reviewStatus !== "all")
    query.set("reviewStatus", params.reviewStatus);
  if (params.followUpStatus && params.followUpStatus !== "all")
    query.set("followUpStatus", params.followUpStatus);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  if (params.sortOrder) query.set("sortOrder", params.sortOrder);
  if (params.assignedTo && params.assignedTo !== "all")
    query.set("assignedTo", params.assignedTo);

  const queryString = query.toString();
  return apiRequest<AadhaarFollowUpResponse>(
    `/api/v1/aadhaar-followups${queryString ? `?${queryString}` : ""}`,
  );
}

export async function listAllAadhaarFollowUps(
  params: Omit<AadhaarFollowUpListParams, "page" | "limit"> = {},
): Promise<KycReviewRow[]> {
  const limit = 100;
  const firstPage = await listAadhaarFollowUps({ ...params, page: 1, limit });
  if (!firstPage.success) {
    throw new Error(firstPage.error || "Failed to load all Aadhaar follow-up users.");
  }
  if (!Array.isArray(firstPage.data) || !firstPage.pagination) {
    throw new Error("The Aadhaar follow-up API returned an invalid response.");
  }

  const { total, pages } = firstPage.pagination;
  const rows = [...firstPage.data];
  if (pages <= 1) {
    if (rows.length !== total) {
      throw new Error(`The Aadhaar follow-up API returned ${rows.length} of ${total} users.`);
    }
    return rows;
  }

  const batchSize = 10;
  for (let startPage = 2; startPage <= pages; startPage += batchSize) {
    const pageNumbers = Array.from(
      { length: Math.min(batchSize, pages - startPage + 1) },
      (_, index) => startPage + index,
    );
    const responses = await Promise.all(
      pageNumbers.map((page) =>
        listAadhaarFollowUps({ ...params, page, limit }),
      ),
    );

    for (let index = 0; index < responses.length; index += 1) {
      const response = responses[index];
      if (
        !response.success ||
        !Array.isArray(response.data) ||
        response.pagination?.total !== total ||
        response.pagination?.pages !== pages ||
        response.pagination?.page !== pageNumbers[index]
      ) {
        throw new Error("The Aadhaar follow-up API returned inconsistent pages.");
      }
      rows.push(...response.data);
    }
  }

  if (rows.length !== total) {
    throw new Error(`The Aadhaar follow-up API returned ${rows.length} of ${total} users.`);
  }
  return rows;
}

export async function listAadhaarWhatsAppTemplates(): Promise<AadhaarWhatsAppTemplate[]> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppTemplate[];
    error?: string;
  } | null>("/api/v1/aadhaar-followups/whatsapp/templates");
  const result = requireSuccess(response, "Failed to load approved Aadhaar follow-up templates");
  if (!Array.isArray(result.data)) throw new Error("Dilog returned an invalid template list");
  return result.data;
}

export async function getAadhaarWhatsAppTemplate(
  templateId: string,
): Promise<AadhaarWhatsAppTemplateDetail> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppTemplateDetail;
    error?: string;
  } | null>(
    `/api/v1/aadhaar-followups/whatsapp/templates/${encodeURIComponent(templateId)}`,
  );
  const result = requireSuccess(response, "Failed to load the selected Dilog template");
  if (!result.data || !Array.isArray(result.data.variables)) {
    throw new Error("Dilog returned invalid template details");
  }
  return result.data;
}

export async function getAadhaarWhatsAppRecipient(
  userId: string,
): Promise<AadhaarWhatsAppRecipient> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppRecipient;
    error?: string;
  } | null>(
    `/api/v1/aadhaar-followups/${encodeURIComponent(userId)}/whatsapp/recipient`,
  );
  const result = requireSuccess(response, "Failed to load the current recipient details");
  if (
    !result.data ||
    typeof result.data.name !== "string" ||
    typeof result.data.phoneNumber !== "string"
  ) {
    throw new Error("Admin service returned invalid recipient details");
  }
  return result.data;
}

export async function sendAadhaarWhatsAppNotification(input: {
  userId: string;
  templateId: string;
  variables: Record<string, string>;
  idempotencyKey: string;
  campaignId?: string;
  expectedPhone?: string;
}): Promise<{
  success: boolean;
  data: {
    notification: AadhaarWhatsAppNotificationHistoryItem;
    duplicate: boolean;
  };
}> {
  const response = await apiRequest<{
    success: boolean;
    data: {
      notification: AadhaarWhatsAppNotificationHistoryItem;
      duplicate: boolean;
    };
    error?: string;
  }>(`/api/v1/aadhaar-followups/${encodeURIComponent(input.userId)}/whatsapp`, {
    method: "POST",
    body: JSON.stringify({
      templateId: input.templateId,
      variables: input.variables,
      idempotencyKey: input.idempotencyKey,
      campaignId: input.campaignId,
      expectedPhone: input.expectedPhone,
    }),
  });
  return requireSuccess(response, "Failed to send Aadhaar WhatsApp notification");
}

export async function sendAadhaarWhatsAppNotificationsBulk(input: {
  userIds: string[];
  expectedPhones: Record<string, string>;
  templateId: string;
  batchId: string;
  campaignId: string;
}): Promise<{ success: boolean; data: AadhaarWhatsAppBulkSendResult }> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppBulkSendResult;
    error?: string;
  }>("/api/v1/aadhaar-followups/whatsapp/bulk", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return requireSuccess(response, "Failed to send Aadhaar WhatsApp notifications");
}

export async function createAadhaarWhatsAppCampaign(input: {
  campaignId: string;
  templateId: string;
  recipients: Array<{ userId: string; userName: string; phoneNumber: string }>;
}): Promise<AadhaarWhatsAppCampaign> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppCampaign;
    error?: string;
  }>("/api/v1/aadhaar-followups/whatsapp/campaigns", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const result = requireSuccess(response, "Failed to create Aadhaar WhatsApp campaign");
  if (!result.data?.id || !result.data.counts) {
    throw new Error("Admin service returned an invalid Aadhaar WhatsApp campaign");
  }
  return result.data;
}

export async function listAadhaarWhatsAppCampaigns(
  page = 1,
  limit = 20,
): Promise<{
  data: AadhaarWhatsAppCampaign[];
  pagination: { page: number; limit: number; total: number; pages: number };
}> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppCampaign[];
    pagination: { page: number; limit: number; total: number; pages: number };
    error?: string;
  } | null>(`/api/v1/aadhaar-followups/whatsapp/campaigns?page=${page}&limit=${limit}`);
  const result = requireSuccess(response, "Failed to load Aadhaar WhatsApp campaigns");
  if (!Array.isArray(result.data) || !result.pagination) {
    throw new Error("Admin service returned invalid Aadhaar WhatsApp campaigns");
  }
  return { data: result.data, pagination: result.pagination };
}

export async function getAadhaarWhatsAppCampaign(
  campaignId: string,
): Promise<AadhaarWhatsAppCampaign> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppCampaign;
    error?: string;
  } | null>(
    `/api/v1/aadhaar-followups/whatsapp/campaigns/${encodeURIComponent(campaignId)}`,
  );
  const result = requireSuccess(response, "Failed to load Aadhaar WhatsApp campaign");
  if (!Array.isArray(result.data?.recipients)) {
    throw new Error("Admin service returned invalid Aadhaar WhatsApp campaign recipients");
  }
  return result.data;
}

export async function listAadhaarWhatsAppHistory(
  userId: string,
): Promise<AadhaarWhatsAppNotificationHistoryItem[]> {
  const response = await apiRequest<{
    success: boolean;
    data: AadhaarWhatsAppNotificationHistoryItem[];
    error?: string;
  } | null>(
    `/api/v1/aadhaar-followups/${encodeURIComponent(userId)}/whatsapp/history`,
  );
  const result = requireSuccess(response, "Failed to load Aadhaar WhatsApp history");
  if (!Array.isArray(result.data)) throw new Error("Admin service returned invalid WhatsApp history");
  return result.data;
}

// Re-export types from kyc-reviews so the page can use them interchangeably
export type { KycFollowUpStatus, KycReviewRow, KycReviewStatus };

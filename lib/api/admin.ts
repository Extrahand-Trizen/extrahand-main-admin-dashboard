import { apiRequest, publicApiRequest } from "./client";

// Types
export type DashboardType =
  | "main_admin"
  | "super_admin"
  | "leads_onboarding"
  | "payment_admin";

export interface AdminInvite {
  inviteId: string;
  email: string;
  dashboardType: DashboardType;
  role: string;
  invitedBy: string;
  invitedByName: string;
  status: "pending" | "accepted" | "expired" | "cancelled";
  expiresAt: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface AdminUser {
  userId: string;
  email: string;
  name: string;
  isSuperAdmin: boolean;
  status: "active" | "suspended" | "inactive";
  dashboardAccess: Array<{
    dashboardType: DashboardType;
    role: string;
    status: "active" | "suspended" | "inactive";
    grantedBy: string;
    grantedAt: string;
  }>;
  createdAt: string;
  lastLoginAt?: string;
}

export interface CreateInviteData {
  email: string;
  dashboardType: DashboardType;
  role: string;
  customMessage?: string;
}

export interface AcceptInviteData {
  token: string;
  password: string;
  name: string;
}

// API Endpoints
export const listInvites = async (params?: {
  page?: number;
  limit?: number;
  status?: string;
  dashboardType?: string;
}) => {
  const query = new URLSearchParams();
  if (params?.page) query.append("page", params.page.toString());
  if (params?.limit) query.append("limit", params.limit.toString());
  if (params?.status) query.append("status", params.status);
  if (params?.dashboardType) query.append("dashboardType", params.dashboardType);

  const queryString = query.toString();
  const res = await apiRequest<{
    success: boolean;
    data: {
      invites: AdminInvite[];
      pagination: { total: number; pages: number; page: number; limit: number };
    };
  }>(`/api/v1/admin/invites${queryString ? `?${queryString}` : ""}`);

  // Keep the same return shape as the old axios-based implementation:
  // pages expect `data.invites` and `data.pagination`.
  return res?.data;
};

export const createInvite = async (inviteData: CreateInviteData) => {
  const res = await apiRequest<{
    success: boolean;
    data: Partial<AdminInvite>;
  }>(`/api/v1/admin/invites`, {
    method: "POST",
    body: JSON.stringify(inviteData),
  });

  return res?.data;
};

export const resendInvite = async (inviteId: string) => {
  const res = await apiRequest<{
    success: boolean;
    message: string;
  }>(`/api/v1/admin/invites/${inviteId}/resend`, {
    method: "POST",
  });

  return res;
};

export const cancelInvite = async (inviteId: string) => {
  const res = await apiRequest<{
    success: boolean;
    message: string;
  }>(`/api/v1/admin/invites/${inviteId}`, {
    method: "DELETE",
  });

  return res;
};

export const acceptInvite = async (inviteId: string, payload: AcceptInviteData) => {
  const res = await publicApiRequest<{
    success: boolean;
    message: string;
    data?: {
      userId: string;
      email: string;
    };
  }>(`/api/v1/invites/${inviteId}/accept`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

  return res;
};

export const listUsers = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  dashboardType?: string;
  status?: string;
}) => {
  const query = new URLSearchParams();
  if (params?.page) query.append("page", params.page.toString());
  if (params?.limit) query.append("limit", params.limit.toString());
  if (params?.search) query.append("search", params.search);
  if (params?.dashboardType) query.append("dashboardType", params.dashboardType);
  if (params?.status) query.append("status", params.status);

  const queryString = query.toString();
  const res = await apiRequest<{
    success: boolean;
    data: {
      users: AdminUser[];
      pagination: { total: number; pages: number; page: number; limit: number };
    };
  }>(`/api/v1/admin/users${queryString ? `?${queryString}` : ""}`);

  // pages expect `data.users` and don't access `data.data`.
  return res?.data;
};

export interface TaskPostedEmailSettings {
  recipients: string[];
  excludedPhones: string[];
}

export const getTaskPostedEmailSettings = async () => {
  const res = await apiRequest<{ success: boolean; data: TaskPostedEmailSettings }>(
    '/api/v1/admin/settings/task-posted-email',
  );
  return res?.data;
};

export const updateTaskPostedEmailSettings = async (
  settings: TaskPostedEmailSettings,
) => {
  const res = await apiRequest<{ success: boolean; data: TaskPostedEmailSettings }>(
    '/api/v1/admin/settings/task-posted-email',
    { method: 'PUT', body: JSON.stringify(settings) },
  );
  return res?.data;
};

export interface WhatsAppNotificationSettings {
  enabled: boolean;
}

export const getWhatsAppNotificationSettings = async (): Promise<WhatsAppNotificationSettings> => {
  const res = await apiRequest<{
    success: boolean;
    data: WhatsAppNotificationSettings;
  }>('/api/v1/admin/settings/whatsapp-notifications');
  return res.data;
};

export const updateWhatsAppNotificationSettings = async (
  enabled: boolean,
): Promise<WhatsAppNotificationSettings> => {
  const res = await apiRequest<{
    success: boolean;
    data: WhatsAppNotificationSettings;
  }>('/api/v1/admin/settings/whatsapp-notifications', {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  });
  return res.data;
};

export interface AppBrandingSettings {
  logoUrl: string | null;
  activeIconId: string;
  activeIconUrl: string | null;
  launcherIcons: LauncherIcon[];
  launcherIconUrl?: string | null;
}

export interface LauncherIcon {
  iconId: string;
  name: string;
  imageUrl: string;
  createdAt?: string;
}

export const getAppBrandingSettings = async (): Promise<AppBrandingSettings> => {
  const res = await apiRequest<{ success: boolean; data: AppBrandingSettings }>(
    '/api/v1/admin/settings/app-branding',
  );
  return res.data;
};

export const uploadAppBrandingLogo = async (image: File): Promise<AppBrandingSettings> => {
  const formData = new FormData();
  formData.append('image', image);
  const res = await apiRequest<{ success: boolean; data: AppBrandingSettings }>(
    '/api/v1/admin/settings/app-branding/logo',
    { method: 'POST', body: formData },
  );
  return res.data;
};

export const resetAppBrandingLogo = async (): Promise<AppBrandingSettings> => {
  const res = await apiRequest<{ success: boolean; data: AppBrandingSettings }>(
    '/api/v1/admin/settings/app-branding/logo',
    { method: 'DELETE' },
  );
  return res.data;
};

export const uploadAppLauncherIcon = async (
  image: File,
  name: string,
): Promise<AppBrandingSettings> => {
  const formData = new FormData();
  formData.append('image', image);
  formData.append('name', name);
  const res = await apiRequest<{ success: boolean; data: AppBrandingSettings }>(
    '/api/v1/admin/settings/app-branding/launcher-icons',
    { method: 'POST', body: formData },
  );
  return res.data;
};

export const activateAppLauncherIcon = async (iconId: string): Promise<AppBrandingSettings> => {
  const res = await apiRequest<{ success: boolean; data: AppBrandingSettings }>(
    '/api/v1/admin/settings/app-branding/active-icon',
    { method: 'PUT', body: JSON.stringify({ iconId }) },
  );
  return res.data;
};

export const deleteAppLauncherIcon = async (iconId: string): Promise<AppBrandingSettings> => {
  const res = await apiRequest<{ success: boolean; data: AppBrandingSettings }>(
    `/api/v1/admin/settings/app-branding/launcher-icons/${encodeURIComponent(iconId)}`,
    { method: 'DELETE' },
  );
  return res.data;
};

export interface RoundRobinMember {
  userId: string;
  name: string;
  email: string;
}

export interface RoundRobinTeamSettingsData {
  teamMembers: RoundRobinMember[];
  availableOpsAdmins: RoundRobinMember[];
}

export const getRoundRobinTeamSettings = async (): Promise<RoundRobinTeamSettingsData> => {
  const res = await apiRequest<{ success: boolean; data: RoundRobinTeamSettingsData }>(
    '/api/v1/admin/settings/round-robin-team',
  );
  return res?.data;
};

export const getWorksTeamMembers = async (): Promise<
  Array<Pick<RoundRobinMember, 'userId' | 'name'>>
> => {
  const res = await apiRequest<{
    success: boolean;
    data: { teamMembers: Array<Pick<RoundRobinMember, 'userId' | 'name'>> };
  }>('/api/v1/tasks/works-team-members');
  return res?.data.teamMembers ?? [];
};

export const updateRoundRobinTeamSettings = async (
  emails: string[],
): Promise<RoundRobinTeamSettingsData> => {
  const res = await apiRequest<{ success: boolean; data: RoundRobinTeamSettingsData }>(
    '/api/v1/admin/settings/round-robin-team',
    { method: 'PUT', body: JSON.stringify({ emails }) },
  );
  return res?.data;
};

export const getAadhaarRoundRobinTeamSettings = async (): Promise<RoundRobinTeamSettingsData> => {
  const res = await apiRequest<{ success: boolean; data: RoundRobinTeamSettingsData }>(
    "/api/v1/admin/settings/aadhaar-round-robin-team",
  );
  return res?.data;
};

export const updateAadhaarRoundRobinTeamSettings = async (
  emails: string[],
): Promise<RoundRobinTeamSettingsData> => {
  const res = await apiRequest<{ success: boolean; data: RoundRobinTeamSettingsData }>(
    "/api/v1/admin/settings/aadhaar-round-robin-team",
    { method: "PUT", body: JSON.stringify({ emails }) },
  );
  return res?.data;
};

export const updateUser = async (
  userId: string,
  updates: {
    name?: string;
    status?: "active" | "suspended" | "inactive";
  },
) => {
  const res = await apiRequest<{
    success: boolean;
    data: AdminUser;
  }>(`/api/v1/admin/users/${userId}`, {
    method: "PUT",
    body: JSON.stringify(updates),
  });

  return res?.data;
};

export const deleteUser = async (userId: string) => {
  const res = await apiRequest<{
    success: boolean;
    message: string;
  }>(`/api/v1/admin/users/${userId}`, {
    method: "DELETE",
  });

  return res;
};

export interface AssignmentsSummary {
  taskAssignmentCount: number;
  aadhaarAssignmentCount: number;
  totalAssignments: number;
  hasAssignments: boolean;
  remainingActiveOpsAdmins: Array<{ userId: string; name: string; email: string }>;
  canDelete: boolean;
}

export interface TransferAndDeleteResult {
  transferredTasks: number;
  transferredAadhaar: number;
  redistributedTo: Array<{ userId: string; name: string; email: string }>;
}

export const getAdminUserAssignmentsSummary = async (
  userId: string,
): Promise<AssignmentsSummary> => {
  const res = await apiRequest<{
    success: boolean;
    data: AssignmentsSummary;
  }>(`/api/v1/admin/users/${userId}/assignments-summary`);

  if (!res?.data) {
    throw new Error("Failed to fetch assignment summary");
  }
  return res.data;
};

export const transferAndDeleteAdminUser = async (
  userId: string,
): Promise<{ message: string; data: TransferAndDeleteResult }> => {
  const res = await apiRequest<{
    success: boolean;
    message: string;
    data: TransferAndDeleteResult;
  }>(`/api/v1/admin/users/${userId}/transfer-and-delete`, {
    method: "POST",
  });

  if (!res?.success) {
    throw new Error((res as any)?.error || "Failed to transfer and delete admin user");
  }
  return { message: res.message, data: res.data };
};

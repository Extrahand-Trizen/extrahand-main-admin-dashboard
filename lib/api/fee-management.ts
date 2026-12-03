import { apiRequest } from "@/lib/api/client";

export type FeeMode = "BIDDING" | "BOOK_NOW";

export type FeeCategory = {
  id?: string;
  categoryKey: string;
  mode: FeeMode;
  displayName?: string | null;
  sacCode?: string | null;
  sacHeading?: string | null;
  gstPercentage: number;
  platformFeePercentage?: number | null;
  updatedBy?: string | null;
};

export type CancellationFees = {
  within24Hours: number;
  withinShortWindow: number;
  partnerReached: number;
};

export type CancellationPolicyCategory = {
  categoryKey: string;
  displayName: string;
  categorySlugs: string[];
};

export type CancellationPolicy = {
  revision: number;
  bookNow: {
    freeWindowHours: number;
    shortWindowHours: number;
    feesByCategory: Record<string, CancellationFees>;
  };
  hourly: {
    freeWindowMinutes: number;
    lateCancellationFeeRupees: number;
  };
};

type FeeCategoryResponse = {
  success: boolean;
  categories?: FeeCategory[];
  category?: FeeCategory;
  error?: string;
};

type CancellationPolicyResponse = {
  success: boolean;
  policy?: CancellationPolicy;
  updatedAt?: string | null;
  updatedBy?: string | null;
  error?: string;
};

type CancellationPolicyCategoriesResponse = {
  success: boolean;
  categories?: CancellationPolicyCategory[];
  error?: string;
};

export async function listCancellationPolicyCategories(): Promise<
  CancellationPolicyCategory[]
> {
  const response = await apiRequest<CancellationPolicyCategoriesResponse>(
    "/api/v1/fee-management/cancellation-policy/categories",
    {},
    { throwOnError: true },
  );
  if (!response?.success || !Array.isArray(response.categories)) {
    throw new Error(
      response?.error || "Book Now categories could not be loaded.",
    );
  }
  return response.categories;
}

export async function getCancellationPolicy(): Promise<CancellationPolicyResponse> {
  const response = await apiRequest<CancellationPolicyResponse>(
    "/api/v1/fee-management/cancellation-policy",
    {},
    { throwOnError: true },
  );
  if (!response?.success || !response.policy) {
    throw new Error(
      response?.error || "Cancellation policies could not be loaded.",
    );
  }
  return response;
}

export async function saveCancellationPolicy(
  policy: Omit<CancellationPolicy, "revision">,
): Promise<CancellationPolicyResponse> {
  const response = await apiRequest<CancellationPolicyResponse>(
    "/api/v1/fee-management/cancellation-policy",
    { method: "PUT", body: JSON.stringify(policy) },
    { throwOnError: true },
  );
  if (!response?.success || !response.policy) {
    throw new Error(
      response?.error || "Cancellation policies could not be saved.",
    );
  }
  return response;
}

export async function listFeeCategories(mode: FeeMode): Promise<FeeCategory[]> {
  const response = await apiRequest<FeeCategoryResponse>(
    `/api/v1/fee-management/categories?mode=${mode}`,
    {},
    { throwOnError: true },
  );
  if (!response?.success || !Array.isArray(response.categories)) {
    throw new Error(response?.error || "Fee categories could not be loaded.");
  }
  return response.categories;
}

export async function saveFeeCategory(
  category: FeeCategory,
): Promise<FeeCategory> {
  const response = await apiRequest<FeeCategoryResponse>(
    `/api/v1/fee-management/categories/${encodeURIComponent(category.categoryKey)}`,
    { method: "PUT", body: JSON.stringify(category) },
    { throwOnError: true },
  );
  if (!response?.success || !response.category) {
    throw new Error(response?.error || "Fee category could not be saved.");
  }
  return response.category;
}

export async function deleteFeeCategory(
  categoryKey: string,
  mode: FeeMode,
): Promise<void> {
  const response = await apiRequest<FeeCategoryResponse>(
    `/api/v1/fee-management/categories/${encodeURIComponent(categoryKey)}?mode=${mode}`,
    { method: "DELETE" },
    { throwOnError: true },
  );
  if (!response?.success) {
    throw new Error(response?.error || "Fee category could not be deleted.");
  }
}

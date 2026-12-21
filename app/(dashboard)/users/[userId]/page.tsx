"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  Shield,
  Ban,
  UserX,
  UserCheck,
  MapPin,
  Star,
  Briefcase,
  IndianRupee,
  Award,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  CreditCard,
  User,
  TrendingUp,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getUser,
  getUserCancellationPassStatus,
  banUser,
  unbanUser,
  suspendUser,
  unsuspendUser,
  getUserRegistrationSource,
} from "@/lib/api/users";
import { getUserBankAccounts } from "@/lib/api/payments";
import { listTasks, listApplications } from "@/lib/api/tasks";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { useAuth } from "@/lib/hooks/useAuth";
import {
  formatDate,
  formatDateTime,
  formatCurrency,
  formatLocationNameForDisplay,
} from "@/lib/utils";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Upload, RefreshCw } from "lucide-react";
import { AadhaarUploadDialog } from "@/components/kyc/AadhaarUploadDialog";
import { getAadhaarUploadStatus } from "@/lib/api/kyc-reviews";
import { getLocationCatalog } from "@/lib/api/locations";
import type { UserRegisteredAddress } from "@/types";

const TASKS_PER_PAGE = 5;
const OFFERS_PER_PAGE = 5;

const getTaskIdentifier = (task: any): string =>
  task?.taskId || task?._id || task?.id || "";

const formatKycStatus = (status: boolean | string | null | undefined): string => {
  if (typeof status === "boolean") {
    return status ? "Verified" : "Not Verified";
  }

  if (!status) {
    return "Not Verified";
  }

  return status
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const PARTNER_SHIFT_LABELS: Record<string, string> = {
  morning_full_time: "Full-Time (7 AM–8 PM)",
  general_day_full_time: "General Day Full-Time (10 AM–6 PM)",
  evening_full_time: "Evening Full-Time (11:30 AM–7:30 PM)",
  morning_rush: "Morning Hours (7 AM–1 PM)",
  mid_day_block: "Mid-Day Block (12 PM–4 PM)",
  afternoon_block: "Evening Hours (2 PM–8 PM)",
  evening_rush: "Evening Rush (5:30 PM–9:30 PM)",
};

const getPartnerShiftLabels = (partnerProfile?: any): string[] => {
  const rawShifts = Array.isArray(partnerProfile?.workShifts)
    ? partnerProfile.workShifts
    : [];

  if (rawShifts.length > 0) {
    return rawShifts
      .map((shiftId: string) => PARTNER_SHIFT_LABELS[shiftId] || shiftId)
      .filter(Boolean);
  }

  if (partnerProfile?.workShiftType) {
    return [partnerProfile.workShiftType];
  }

  return [];
};

const getSafeNumber = (value: unknown): number => {
  const numericValue = Number(value ?? 0);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

const formatSkillLabel = (value: string): string =>
  value.replace(/[_-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());

const getRegisteredAddressLines = (
  address?: UserRegisteredAddress | null,
): string[] => {
  if (!address) return [];

  const details = address.addressDetails;
  const addressText = address.address?.trim();
  const displayAddressText = addressText
    ? formatLocationNameForDisplay(addressText)
    : undefined;
  const isIncludedInAddress = (value?: string | null) =>
    Boolean(value?.trim() && addressText?.toLowerCase().includes(value.trim().toLowerCase()));
  const remainingPlaceParts = [
    details?.city || address.city,
    details?.state || address.state,
  ].filter((value) => value?.trim() && !isIncludedInAddress(value));
  const addressLines = [
    displayAddressText,
    [details?.doorNo, details?.landmark, details?.area]
      .filter((value) => value?.trim() && !isIncludedInAddress(value))
      .join(", "),
    remainingPlaceParts.join(", "),
    details?.pinCode && !isIncludedInAddress(details.pinCode)
      ? `PIN: ${details.pinCode}`
      : undefined,
    (details?.country || address.country) &&
    !isIncludedInAddress(details?.country || address.country)
      ? details?.country || address.country
      : undefined,
    address.coordinates
      ? `Coordinates: ${address.coordinates[1].toFixed(6)}, ${address.coordinates[0].toFixed(6)}`
      : undefined,
  ];

  return addressLines.filter(
    (line): line is string => typeof line === "string" && line.length > 0,
  ).map(formatLocationNameForDisplay);
};

export default function UserDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const { user: currentUser, isSuperAdmin } = useAuth();
  const rawUserId = params.userId as string;
  const userId =
    typeof rawUserId === 'string' ? decodeURIComponent(rawUserId) : '';

  const [actionDialog, setActionDialog] = useState<{
    open: boolean;
    action: "ban" | "unban" | "suspend" | "unsuspend" | null;
    reason: string;
  }>({
    open: false,
    action: null,
    reason: "",
  });
  const [postedTasksPage, setPostedTasksPage] = useState(1);
  const [activeTasksPage, setActiveTasksPage] = useState(1);
  const [offersPage, setOffersPage] = useState(1);
  const [aadhaarUploadOpen, setAadhaarUploadOpen] = useState(false);
  const [bankDetailsDialogOpen, setBankDetailsDialogOpen] = useState(false);

  // ── Aadhaar upload status — drives button label and "Re-upload" mode ────────
  const { data: uploadStatusRes, isLoading: uploadStatusLoading } = useQuery({
    queryKey: ["aadhaar-upload-status", userId],
    queryFn: () => getAadhaarUploadStatus(userId),
    enabled: !!userId && hasPermission("user.view"),
    retry: false,
    staleTime: 30_000,
  });
  const uploadStatus = uploadStatusRes?.data ?? null;
  const isClaimedByOther = Boolean(
    uploadStatus?.claimedBy &&
    uploadStatus.claimedBy.userId !== currentUser?.userId &&
    !isSuperAdmin
  );

  const { data, isLoading, error } = useQuery({
    queryKey: ["user", userId],
    queryFn: () => getUser(userId),
    enabled: !!userId && hasPermission("user.view"),
    retry: false,
  });

  const user = data?.data;
  const partnerSkillGroups = Object.entries(user?.partnerProfile?.skills || {})
    .map(([category, skills]) => ({
      category: formatSkillLabel(category),
      skills: Array.isArray(skills)
        ? skills.filter((skill): skill is string => typeof skill === "string" && skill.trim().length > 0)
        : [],
    }))
    .filter((group) => group.skills.length > 0);
  const partnerWorkAreas = (
    user?.helperWorkAreas?.length
      ? user.helperWorkAreas
      : user?.partnerProfile?.workAreas ?? []
  ).filter((area) => typeof area === "string" && area.trim().length > 0);

  const isPartnerUser =
    user?.role?.trim().toLowerCase() === "partner" ||
    user?.roles?.some((role) => role.trim().toLowerCase() === "partner") ||
    Boolean(user?.partnerProfile?.status || user?.partnerProfile?.workAreas?.length || user?.partnerProfile?.categories?.length);

  const {
    data: locationCatalogResponse,
    error: locationCatalogError,
  } = useQuery({
    queryKey: ["location-catalog"],
    queryFn: getLocationCatalog,
    enabled: !!user && isPartnerUser && hasPermission("user.view"),
    retry: false,
  });
  const locationCities = locationCatalogResponse?.data?.cities ?? [];
  const workAreaLocations = locationCities.flatMap((city) => [
    ...(city.areas ?? []).map((area) => ({ area, city, zone: null })),
    ...(city.zones ?? []).flatMap((zone) =>
      (zone.areas ?? []).map((area) => ({ area, city, zone })),
    ),
  ]);
  const matchedWorkAreaLocations = workAreaLocations.filter(({ area }) =>
    partnerWorkAreas.some(
      (workArea) =>
        area.id === workArea ||
        area.name.trim().toLowerCase() === workArea.trim().toLowerCase(),
    ),
  );
  const workAreaCityNames = Array.from(
    new Set(matchedWorkAreaLocations.map(({ city }) => city.name)),
  );
  const workAreaZoneNames = Array.from(
    new Set(
      matchedWorkAreaLocations
        .flatMap(({ zone }) => (zone ? [zone.name] : [])),
    ),
  );
  const profileCity =
    user?.location?.addressDetails?.city?.trim() ||
    user?.location?.city?.trim() ||
    user?.homeLocation?.addressDetails?.city?.trim() ||
    user?.homeLocation?.city?.trim() ||
    user?.savedAddresses?.find((address) => address.isDefault)?.city?.trim() ||
    user?.savedAddresses?.[0]?.city?.trim();
  const rawCityLabel = workAreaCityNames.join(", ") || profileCity;
  const cityLabel = rawCityLabel
    ? formatLocationNameForDisplay(rawCityLabel)
    : undefined;
  const customerRegisteredAddress = user?.customerRegisteredAddress;
  const partnerRegisteredAddress = user?.partnerRegisteredAddress;
  const customerRegisteredAddressLines =
    getRegisteredAddressLines(customerRegisteredAddress);
  const partnerRegisteredAddressLines =
    getRegisteredAddressLines(partnerRegisteredAddress);
  const registeredAddressSections: Array<{
    label: string;
    lines: string[];
  }> = [];
  if (customerRegisteredAddressLines.length > 0) {
    registeredAddressSections.push({
      label: "Customer registered address",
      lines: customerRegisteredAddressLines,
    });
  }
  if (partnerRegisteredAddressLines.length > 0) {
    registeredAddressSections.push({
      label: "Partner registered address",
      lines: partnerRegisteredAddressLines,
    });
  }
  const serviceLocationLines = getRegisteredAddressLines(user?.location);

  useEffect(() => {
    if (locationCatalogError) {
      toast.error(locationCatalogError.message || "Failed to load location details");
    }
  }, [locationCatalogError]);

  const { data: registrationSourceResponse, isLoading: registrationSourceLoading } = useQuery({
    queryKey: ["user-registration-source", userId],
    queryFn: () => getUserRegistrationSource(userId),
    enabled: !!userId && hasPermission("user.view"),
    retry: false,
  });

  const partnerUid = user?.uid || user?.userId || userId;
  const { data: partnerPassStatusResponse } = useQuery({
    queryKey: ["partner-cancellation-pass-status", partnerUid],
    queryFn: () => getUserCancellationPassStatus(String(partnerUid)),
    enabled: !!partnerUid && isPartnerUser && hasPermission("user.view"),
    retry: false,
  });

  const canViewPaymentStatus = isSuperAdmin || hasPermission("payment.view");
  // Payment Service stores bank accounts by Firebase UID, while this page route can be Mongo profile _id.
  const paymentUserId = user?.uid || user?.userId || userId;
  const { data: bankAccountsResponse, isLoading: bankAccountsLoading, refetch: refetchBankAccounts } = useQuery({
    queryKey: ["user-bank-accounts-postgres", paymentUserId],
    queryFn: () => getUserBankAccounts(String(paymentUserId)),
    enabled: !!paymentUserId && canViewPaymentStatus,
    retry: false,
    staleTime: 30_000,
  });

  const registrationSource = registrationSourceResponse?.data;

  const postgresBankAccounts = bankAccountsResponse?.data?.bankAccounts ?? [];
  const combinedBankVerified = Boolean(user?.isBankVerified) || postgresBankAccounts.some(
    (account: any) => account?.isVerified || account?.isBankVerified,
  );
  const banMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      banUser(userId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", userId] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.success("User banned successfully");
      setActionDialog({ open: false, action: null, reason: "" });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to ban user");
    },
  });

  const unbanMutation = useMutation({
    mutationFn: (userId: string) => unbanUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", userId] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.success("User unbanned successfully");
      setActionDialog({ open: false, action: null, reason: "" });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to unban user");
    },
  });

  const suspendMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      suspendUser(userId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", userId] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.success("User suspended successfully");
      setActionDialog({ open: false, action: null, reason: "" });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to suspend user");
    },
  });

  const unsuspendMutation = useMutation({
    mutationFn: (userId: string) => unsuspendUser(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user", userId] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.success("User unsuspended successfully");
      setActionDialog({ open: false, action: null, reason: "" });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to unsuspend user");
    },
  });

  const handleAction = (action: "ban" | "unban" | "suspend" | "unsuspend") => {
    setActionDialog({ open: true, action, reason: "" });
  };

  const confirmAction = () => {
    if (!actionDialog.action) return;

    const requiresReason =
      actionDialog.action === "ban" || actionDialog.action === "suspend";
    if (requiresReason && !actionDialog.reason.trim()) {
      toast.error("Reason is required");
      return;
    }

    switch (actionDialog.action) {
      case "ban":
        banMutation.mutate({ userId, reason: actionDialog.reason });
        break;
      case "unban":
        unbanMutation.mutate(userId);
        break;
      case "suspend":
        suspendMutation.mutate({ userId, reason: actionDialog.reason });
        break;
      case "unsuspend":
        unsuspendMutation.mutate(userId);
        break;
    }
  };

  const profileId = String((user as any)?._id || (user as any)?.profileId || "");
  const ratingValue = Number(user?.rating ?? 0);
  const totalReviewsValue = Number(user?.totalReviews ?? 0);
  const totalTasksValue = Number(user?.totalTasks ?? 0);
  const completedTasksValue = Number(user?.completedTasks ?? 0);
  const postedTasksValue = Number(user?.postedTasks ?? 0);
  const earnedAmountValue = Number(user?.earnedAmount ?? 0);
  const isEmailVerified = Boolean(user?.isEmailVerified ?? user?.isVerified);
  const isPhoneVerified =
    typeof user?.phoneVerified === "boolean"
      ? user.phoneVerified
      : Boolean(user?.phone);
  const aadhaarKyc = user?.aadhaarKyc;
  const aadhaarRawStatus =
    user?.isAadhaarVerified
      ? "verified"
      : aadhaarKyc?.visibleStatus ||
        aadhaarKyc?.internalStatus ||
        aadhaarKyc?.status;
  const aadhaarStatus = formatKycStatus(aadhaarRawStatus);
  const isAadhaarFailed =
    !user?.isAadhaarVerified &&
    String(aadhaarKyc?.visibleStatus || aadhaarKyc?.internalStatus || "")
      .toLowerCase()
      .trim() === "failed";
  const aadhaarVisibleFailureDate = aadhaarKyc?.visibleFailureAt
    ? new Date(aadhaarKyc.visibleFailureAt)
    : null;
  const aadhaarFailureDisplayAt =
    isAadhaarFailed &&
    aadhaarVisibleFailureDate &&
    !Number.isNaN(aadhaarVisibleFailureDate.getTime()) &&
    aadhaarVisibleFailureDate.getTime() <= Date.now()
      ? aadhaarKyc?.visibleFailureAt
      : isAadhaarFailed
        ? aadhaarKyc?.updatedAt
        : null;
  const hasAadhaarKycStatus = Boolean(
    aadhaarKyc?.visibleStatus || aadhaarKyc?.internalStatus
  );

  const statusColors: Record<string, string> = {
    active: "success",
    suspended: "warning",
    banned: "destructive",
    inactive: "secondary",
  };

  const { data: postedTasksResponse, isLoading: postedTasksLoading } = useQuery({
    queryKey: ["user-posted-tasks", profileId, postedTasksPage],
    queryFn: () =>
      listTasks({
        customerId: profileId,
        page: postedTasksPage,
        limit: TASKS_PER_PAGE,
      }),
    enabled: Boolean(profileId) && hasPermission("task.list"),
    retry: false,
  });

  const postedTasks = postedTasksResponse?.data || [];
  const postedTasksPagination = postedTasksResponse?.pagination || {
    page: 1,
    limit: TASKS_PER_PAGE,
    total: 0,
    pages: 1,
  };

  const { data: activeTasksResponse, isLoading: activeTasksLoading } = useQuery({
    queryKey: ["user-active-assigned-tasks", profileId, activeTasksPage],
    queryFn: () =>
      listTasks({
        assigneeId: profileId,
        status: "assigned,started,in_progress,review",
        page: activeTasksPage,
        limit: TASKS_PER_PAGE,
      }),
    enabled: Boolean(profileId) && hasPermission("task.list"),
    retry: false,
  });

  const activeAssignedTasks = activeTasksResponse?.data || [];
  const activeTasksPagination = activeTasksResponse?.pagination || {
    page: 1,
    limit: TASKS_PER_PAGE,
    total: 0,
    pages: 1,
  };

  const { data: offersResponse, isLoading: offersLoading } = useQuery({
    queryKey: ["user-offers", profileId, offersPage],
    queryFn: () =>
      listApplications({
        mine: true,
        profileId,
        page: offersPage,
        limit: OFFERS_PER_PAGE,
      }),
    enabled: Boolean(profileId) && hasPermission("task.application.list"),
    retry: false,
  });

  const offers = offersResponse?.data || [];
  const offersPagination = offersResponse?.pagination || {
    page: 1,
    limit: OFFERS_PER_PAGE,
    total: 0,
    pages: 1,
  };

  if (!hasPermission("user.view")) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">
          You don't have permission to view user details.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-32" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || !user) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to load user details. Please try again.';
    return (
      <div className="space-y-6">
        <Link href="/users">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Users
          </Button>
        </Link>
        <Card>
          <CardContent className="py-8">
            <div className="text-center text-red-600">{message}</div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const requestedTab = (searchParams.get("tab") || "").toLowerCase();
  const allowedTabs = new Set(["overview", "profile", "verification", "statistics", "business"]);
  const initialTab = allowedTabs.has(requestedTab) ? requestedTab : "overview";

  const partnerShiftLabels = getPartnerShiftLabels(user.partnerProfile);
  const partnerPassesUsed = getSafeNumber(
    partnerPassStatusResponse?.data?.used ??
      (user as any)?.cancellationPassStatus?.used ??
      (user as any)?.partnerStats?.passesUsed ??
      (user as any)?.passesUsed ??
      (user as any)?.partnerCancellationPass?.usedPasses
  );
  const partnerAcceptedWorks = getSafeNumber((user as any)?.partnerStats?.acceptedWorks ?? (user as any)?.acceptedWorks ?? (user as any)?.acceptedTasks);
  const partnerCancelledBase = getSafeNumber((user as any)?.partnerStats?.cancelledWorks ?? (user as any)?.cancelledWorks ?? (user as any)?.cancelledTasks);
  const partnerPassesDisplay = Math.min(partnerPassesUsed, 3);
  const partnerCancelledDisplay = partnerCancelledBase + Math.max(partnerPassesUsed - 3, 0);
  const partnerDocuments = [
    ...(user.aadhaarKyc?.documents || []).map((document) => ({
      label: `Aadhaar · ${document.label}`,
      url: document.url,
    })),
    ...(user.partnerProfile?.selfie ? [{ label: "Live selfie", url: user.partnerProfile.selfie }] : []),
    ...(user.partnerProfile?.dlFront ? [{ label: "Driving licence · Front", url: user.partnerProfile.dlFront }] : []),
    ...(user.partnerProfile?.dlBack ? [{ label: "Driving licence · Back", url: user.partnerProfile.dlBack }] : []),
    ...(user.partnerProfile?.rc ? [{ label: "Vehicle RC", url: user.partnerProfile.rc }] : []),
    ...(user.partnerProfile?.workPhotos || []).map((url, index) => ({
      label: `Work photo ${index + 1}`,
      url,
    })),
    ...Object.entries(user.partnerProfile?.experienceProofs || {}).flatMap(([group, urls]) =>
      urls.map((url, index) => ({
        label: `${group.replace(/_/g, " ")} proof ${index + 1}`,
        url,
      })),
    ),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/users">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            {user.photoURL ? (
              <Image
                src={user.photoURL}
                alt={user.name}
                width={48}
                height={48}
                className="rounded-full"
              />
            ) : (
              <div className="flex items-center justify-center w-12 h-12 rounded-full bg-amber-100 text-amber-700 font-semibold text-lg">
                {user.name?.charAt(0).toUpperCase() ||
                  user.email.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                {user.name || "User Details"}
              </h1>
              <p className="mt-1 text-sm text-gray-600">{user.email}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {user.status === "banned" && hasPermission("user.unban") && (
            <Button variant="outline" onClick={() => handleAction("unban")}>
              <UserCheck className="mr-2 h-4 w-4" />
              Unban
            </Button>
          )}
          {user.status !== "banned" && hasPermission("user.ban") && (
            <Button variant="destructive" onClick={() => handleAction("ban")}>
              <Ban className="mr-2 h-4 w-4" />
              Ban
            </Button>
          )}
          {user.status === "suspended" && hasPermission("user.unsuspend") && (
            <Button variant="outline" onClick={() => handleAction("unsuspend")}>
              <UserCheck className="mr-2 h-4 w-4" />
              Unsuspend
            </Button>
          )}
          {user.status !== "suspended" && hasPermission("user.suspend") && (
            <Button
              variant="outline"
              onClick={() => handleAction("suspend")}
              className="border-yellow-300 text-yellow-700 hover:bg-yellow-50"
            >
              <UserX className="mr-2 h-4 w-4" />
              Suspend
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue={initialTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-2 lg:grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="verification">Verification</TabsTrigger>
          <TabsTrigger value="statistics">Statistics</TabsTrigger>
          {user.userType === "business" && (
            <TabsTrigger value="business">Business</TabsTrigger>
          )}
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Basic Information */}
            <Card>
              <CardHeader>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>Account and contact details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 text-sm">
                  <User className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">User ID:</span>
                  <span className="text-gray-900 font-mono text-xs">
                    {user.userId || user.uid}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">Email:</span>
                  <span className="text-gray-900">{user.email}</span>
                </div>
                {user.phone && (
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-600">Phone:</span>
                    <span className="text-gray-900">{user.phone}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <Shield className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">Role:</span>
                  <Badge variant="outline">
                    {user.roles?.join(", ") || user.role || "N/A"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-600">User Type:</span>
                  <Badge variant="outline">
                    {user.userType || "individual"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-600">Status:</span>
                  <Badge variant={statusColors[user.status] as any}>
                    {user.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-600">Source:</span>
                  {registrationSourceLoading ? (
                    <Skeleton className="h-4 w-24" />
                  ) : registrationSource?.source === "partner_portal" ? (
                    <span className="text-gray-900 font-medium">
                      Partner Portal
                    </span>
                  ) : (
                    <span className="text-gray-900 font-medium">
                      Self Registered
                    </span>
                  )}
                </div>
                <Separator />
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">Created:</span>
                  <span className="text-gray-900">
                    {formatDateTime(user.createdAt)}
                  </span>
                </div>
                {user.updatedAt && (
                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-600">Last Updated:</span>
                    <span className="text-gray-900">
                      {formatDateTime(user.updatedAt)}
                    </span>
                  </div>
                )}
                {user.lastActive && (
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-gray-400" />
                    <span className="text-gray-600">Last Active:</span>
                    <span className="text-gray-900">
                      {formatDateTime(user.lastActive)}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Quick Stats */}
            <Card>
              <CardHeader>
                <CardTitle>Quick Statistics</CardTitle>
                <CardDescription>Key performance metrics</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Star className="h-4 w-4 text-amber-500" />
                    <span className="text-sm text-gray-600">Rating</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-semibold">{ratingValue.toFixed(1)}</span>
                    <span className="text-sm text-gray-500">/ 5.0</span>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-gray-400" />
                    <span className="text-sm text-gray-600">Total Reviews</span>
                  </div>
                  <span className="text-lg font-semibold">{totalReviewsValue}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-gray-400" />
                    <span className="text-sm text-gray-600">Total Tasks</span>
                  </div>
                  <span className="text-lg font-semibold">{totalTasksValue}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                    <span className="text-sm text-gray-600">Completed Tasks</span>
                  </div>
                  <span className="text-lg font-semibold">{completedTasksValue}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-blue-500" />
                    <span className="text-sm text-gray-600">Posted Tasks</span>
                  </div>
                  <span className="text-lg font-semibold">{postedTasksValue}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <IndianRupee className="h-4 w-4 text-green-500" />
                    <span className="text-sm text-gray-600">Total Earned</span>
                  </div>
                  <span className="text-lg font-semibold">{formatCurrency(earnedAmountValue)}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Verification Status Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Verification Status</CardTitle>
              <CardDescription>Account verification details</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Email</p>
                    <p className="text-xs text-gray-500">Verification</p>
                  </div>
                  {isEmailVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Phone</p>
                    <p className="text-xs text-gray-500">Verification</p>
                  </div>
                  {isPhoneVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Aadhaar</p>
                    <p className="text-xs text-gray-500">KYC</p>
                  </div>
                  {user.isAadhaarVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">PAN</p>
                    <p className="text-xs text-gray-500">KYC</p>
                  </div>
                  {user.isPANVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Bank</p>
                    <p className="text-xs text-gray-500">Account</p>
                  </div>
                  {user.isBankVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Face</p>
                    <p className="text-xs text-gray-500">Verification</p>
                  </div>
                  {user.isFaceVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Admin</p>
                    <p className="text-xs text-gray-500">Verified</p>
                  </div>
                  {user.isAdminVerified ? (
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                  ) : (
                    <XCircle className="h-5 w-5 text-gray-400" />
                  )}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg border">
                  <div>
                    <p className="text-sm font-medium text-gray-700">Tier</p>
                    <p className="text-xs text-gray-500">
                      {user.verificationBadge || "None"}
                    </p>
                  </div>
                  {user.verificationTier !== undefined && (
                    <Badge variant="outline">
                      Tier {user.verificationTier}
                    </Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Profile Tab */}
        <TabsContent value="profile" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Skills */}
            {(user.skills || partnerSkillGroups.length > 0) && (
              <Card>
                <CardHeader>
                  <CardTitle>Skills & Expertise</CardTitle>
                  <CardDescription>
                    User's skills and certifications
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {partnerSkillGroups.length > 0 && (
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Partner Skills
                      </Label>
                      <div className="space-y-3">
                        {partnerSkillGroups.map((group) => (
                          <div
                            key={group.category}
                            className="p-3 rounded-lg border border-gray-200 bg-gray-50"
                          >
                            <p className="font-medium text-sm text-gray-900 mb-2">
                              {group.category}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {group.skills.map((skill) => (
                                <Badge key={skill} variant="outline">
                                  {formatSkillLabel(skill)}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {user.skills?.primaryCategory && (
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Primary Category
                      </Label>
                      <p className="mt-1 text-sm text-gray-900 capitalize">
                        {user.skills.primaryCategory.replace(/_/g, " ")}
                      </p>
                    </div>
                  )}
                  {user.skills?.list && user.skills.list.length > 0 && (
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-2 block">
                        Skills List
                      </Label>
                      <div className="space-y-3">
                        {user.skills.list.map((skill, index) => (
                          <div
                            key={index}
                            className="p-3 rounded-lg border border-gray-200 bg-gray-50"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className="font-medium text-sm text-gray-900">
                                {skill.name}
                              </span>
                              {skill.verified && (
                                <Badge variant="success" className="text-xs">
                                  Verified
                                </Badge>
                              )}
                            </div>
                            {skill.category && (
                              <p className="text-xs text-gray-600 mb-1">
                                Category: {skill.category}
                              </p>
                            )}
                            {skill.yearsOfExperience !== undefined && (
                              <p className="text-xs text-gray-600 mb-1">
                                Experience: {skill.yearsOfExperience} years
                              </p>
                            )}
                            {skill.certified && (
                              <div className="mt-2">
                                <Badge variant="outline" className="text-xs">
                                  <Award className="h-3 w-3 mr-1" />
                                  Certified
                                </Badge>
                                {skill.certificates &&
                                  skill.certificates.length > 0 && (
                                    <div className="mt-2 space-y-1">
                                      {skill.certificates.map(
                                        (cert, certIndex) => (
                                          <div
                                            key={certIndex}
                                            className="text-xs text-gray-600 pl-2 border-l-2 border-amber-300"
                                          >
                                            <p className="font-medium">
                                              {cert.title}
                                            </p>
                                            <p>Issued by: {cert.issuedBy}</p>
                                            <p>
                                              Date:{" "}
                                              {formatDate(cert.issuedDate)}
                                            </p>
                                          </div>
                                        ),
                                      )}
                                    </div>
                                  )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {user.skills?.updatedAt && (
                    <p className="text-xs text-gray-500">
                      Last updated: {formatDate(user.skills.updatedAt)}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Location & Addresses */}
            <Card>
              <CardHeader>
                <CardTitle>Location & Addresses</CardTitle>
                <CardDescription>
                  User's location and saved addresses
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {registeredAddressSections.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Registered addresses
                    </p>
                    <div className="space-y-2">
                      {registeredAddressSections.map((section) => (
                        <div
                          key={section.label}
                          className="rounded-lg border border-gray-200 bg-white p-3"
                        >
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <Label className="text-sm font-medium text-gray-800">
                              {section.label}
                            </Label>
                          </div>
                          <div className="space-y-1">
                            {section.lines.map((line, index) => (
                              <p
                                key={`${section.label}-${index}`}
                                className="text-sm text-gray-600"
                              >
                                {line}
                              </p>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {serviceLocationLines.length > 0 && (
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-2 block">
                      {isPartnerUser ? "Current location" : "Primary Location"}
                    </Label>
                    <div className="flex items-start gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                      <div className="space-y-1">
                        {serviceLocationLines.map((line, index) => (
                          <p
                            key={`service-location-${index}`}
                            className="text-sm text-gray-600"
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {(cityLabel || partnerWorkAreas.length > 0) && (
                  <div>
                    {cityLabel && (
                      <div className="mb-3">
                        <Label className="text-sm font-medium text-gray-700 mb-2 block">
                          Service City
                        </Label>
                        <p className="text-sm text-gray-700">{cityLabel}</p>
                      </div>
                    )}
                    {workAreaZoneNames.length > 0 && (
                      <div className="mb-3">
                        <Label className="text-sm font-medium text-gray-700 mb-2 block">
                          Operational Zone
                        </Label>
                        <p className="text-sm text-gray-700">
                          {workAreaZoneNames.join(", ")}
                        </p>
                      </div>
                    )}
                    {partnerWorkAreas.length > 0 && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700 mb-2 block">
                          Service Area
                        </Label>
                        <div className="flex flex-wrap gap-2">
                          {partnerWorkAreas.map((area, index) => (
                            <Badge key={`${area}-${index}`} variant="outline">
                              {formatSkillLabel(area)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {partnerShiftLabels.length > 0 && (
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-2 block">
                      Selected Shift Timings
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {partnerShiftLabels.map((shift, index) => (
                        <Badge key={`${shift}-${index}`} variant="secondary">
                          {shift}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {user.savedAddresses && user.savedAddresses.length > 0 && (
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-2 block">
                      Saved Addresses ({user.savedAddresses.length})
                    </Label>
                    <div className="space-y-2">
                      {user.savedAddresses.map((address, index) => (
                        <div
                          key={index}
                          className="p-3 rounded-lg border border-gray-200 bg-gray-50"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <Badge variant="outline">{address.label}</Badge>
                            {address.isDefault && (
                              <Badge variant="secondary" className="text-xs">
                                Default
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-gray-900 mt-1">
                            {formatLocationNameForDisplay(address.address)}
                          </p>
                          {address.addressDetails && (
                            <div className="mt-1 text-xs text-gray-600">
                              {address.addressDetails.doorNo && (
                                <p>{address.addressDetails.doorNo}</p>
                              )}
                              {address.addressDetails.area && (
                                <p>{address.addressDetails.area}</p>
                              )}
                              {address.city && address.state && (
                                <p>
                                  {formatLocationNameForDisplay(address.city)}, {address.state}
                                </p>
                              )}
                              {address.addressDetails.pinCode && (
                                <p>PIN: {address.addressDetails.pinCode}</p>
                              )}
                            </div>
                          )}
                          {address.name && (
                            <p className="text-xs text-gray-500 mt-1">
                              Contact: {address.name}
                              {address.phone && ` - ${address.phone}`}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!user.location &&
                  (!user.savedAddresses ||
                    user.savedAddresses.length === 0) &&
                  partnerWorkAreas.length === 0 && (
                    <p className="text-sm text-gray-500 text-center py-4">
                      No location or addresses available
                    </p>
                  )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Partner Documents</CardTitle>
              <CardDescription>Documents and images uploaded during partner onboarding</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {partnerDocuments.map((document) => (
                  <a
                    key={`${document.label}-${document.url}`}
                    href={document.url}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-lg border border-gray-200 bg-gray-50"
                  >
                    <div className="border-b border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700">
                      {document.label}
                    </div>
                    <img
                      src={document.url}
                      alt={document.label}
                      className="h-48 w-full object-contain"
                    />
                  </a>
                ))}
              </div>
              {partnerDocuments.length === 0 && (
                <p className="py-6 text-center text-sm text-gray-500">
                  No uploaded partner documents available.
                </p>
              )}
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                <span className="font-medium">PAN:</span>{" "}
                {user.isPANVerified ? `Verified${user.maskedPan ? ` · ${user.maskedPan}` : ""}` : "Not verified"}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Verification Tab */}
        <TabsContent value="verification" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* KYC Verification */}
            <Card>
              <CardHeader>
                <CardTitle>KYC Verification</CardTitle>
                <CardDescription>
                  Identity and document verification
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Aadhaar */}
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-gray-400" />
                      <span className="font-medium text-sm">Aadhaar</span>
                    </div>
                    {user.isAadhaarVerified ? (
                      <Badge variant="success">Verified</Badge>
                    ) : isAadhaarFailed ? (
                      <Badge variant="destructive">Failed</Badge>
                    ) : hasAadhaarKycStatus ? (
                      <Badge variant="warning">{aadhaarStatus}</Badge>
                    ) : (
                      <Badge variant="secondary">Not Verified</Badge>
                    )}
                  </div>
                  {(user.isAadhaarVerified || aadhaarKyc) && (
                    <div className="mt-2 space-y-1 text-sm">
                      {user.maskedAadhaar && (
                        <p className="text-gray-600">
                          <span className="font-medium">Number:</span>{" "}
                          {user.maskedAadhaar}
                        </p>
                      )}
                      {user.aadhaarVerifiedAt && (
                        <p className="text-gray-600">
                          <span className="font-medium">Verified:</span>{" "}
                          {formatDateTime(user.aadhaarVerifiedAt)}
                        </p>
                      )}
                      {!user.isAadhaarVerified && aadhaarKyc && (
                        <>
                          <p className="text-gray-600">
                            <span className="font-medium">Status:</span>{" "}
                            {aadhaarStatus}
                          </p>
                          {isAadhaarFailed && aadhaarKyc.failureReason && (
                            <p className="text-red-700 wrap-break-word">
                              <span className="font-medium">
                                Failure reason:
                              </span>{" "}
                              {aadhaarKyc.failureReason}
                            </p>
                          )}
                          {aadhaarFailureDisplayAt && (
                            <p className="text-gray-600">
                              <span className="font-medium">Failed:</span>{" "}
                              {formatDateTime(aadhaarFailureDisplayAt)}
                            </p>
                          )}
                          {aadhaarKyc.updatedAt && (
                            <p className="text-gray-600">
                              <span className="font-medium">
                                Last updated:
                              </span>{" "}
                              {formatDateTime(aadhaarKyc.updatedAt)}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  {/* Upload button — shown for any non-verified Aadhaar status */}
                  {!user.isAadhaarVerified && (
                    <div className="mt-3 pt-3 border-t border-gray-100">
                      {isClaimedByOther ? (
                        <div className="mb-2 flex items-center gap-1.5 rounded-md bg-red-50 border border-red-200 px-2.5 py-1.5">
                          <Ban className="h-3.5 w-3.5 text-red-500 shrink-0" />
                          <span className="text-xs text-red-700 font-medium">
                            Claimed by {uploadStatus?.claimedBy?.name} · only they can upload
                          </span>
                        </div>
                      ) : uploadStatus?.hasUpload && !uploadStatusLoading ? (
                        <div className="mb-2 flex items-center gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5">
                          <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span className="text-xs text-amber-700 font-medium">
                            Photos uploaded · pending review
                          </span>
                        </div>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full gap-2 border-amber-300 text-amber-700 hover:bg-amber-50 hover:border-amber-400"
                        disabled={uploadStatusLoading || isClaimedByOther}
                        onClick={() => setAadhaarUploadOpen(true)}
                      >
                        {uploadStatusLoading ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : uploadStatus?.hasUpload ? (
                          <>
                            <RefreshCw className="h-4 w-4" />
                            Re-upload photos
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4" />
                            Upload photos for verification
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>

                {/* PAN */}
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-5 w-5 text-gray-400" />
                      <span className="font-medium text-sm">PAN</span>
                    </div>
                    {user.isPANVerified ? (
                      <Badge variant="success">Verified</Badge>
                    ) : (
                      <Badge variant="secondary">Not Verified</Badge>
                    )}
                  </div>
                  {user.isPANVerified && (
                    <div className="mt-2 space-y-1 text-sm">
                      {user.maskedPan && (
                        <p className="text-gray-600">
                          <span className="font-medium">Number:</span>{" "}
                          {user.maskedPan}
                        </p>
                      )}
                      {user.panVerifiedAt && (
                        <p className="text-gray-600">
                          <span className="font-medium">Verified:</span>{" "}
                          {formatDateTime(user.panVerifiedAt)}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Face Verification */}
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <User className="h-5 w-5 text-gray-400" />
                      <span className="font-medium text-sm">
                        Face Verification
                      </span>
                    </div>
                    {user.isFaceVerified ? (
                      <Badge variant="success">Verified</Badge>
                    ) : (
                      <Badge variant="secondary">Not Verified</Badge>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Payment Verification */}
            <Card>
              <CardHeader>
                <CardTitle>Payment Verification</CardTitle>
                <CardDescription>
                  Bank account and payment methods
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Bank Account */}
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-gray-400" />
                      <span className="font-medium text-sm">Bank Account</span>
                    </div>
                    {combinedBankVerified ? (
                      <Badge variant="success">Verified</Badge>
                    ) : (
                      <Badge variant="secondary">Not Verified</Badge>
                    )}
                  </div>
                  {user.isBankVerified && (
                    <div className="mt-2 space-y-1 text-sm">
                      {user.maskedBankAccount && (
                        <p className="text-gray-600">
                          <span className="font-medium">Account:</span>{" "}
                          {user.maskedBankAccount}
                        </p>
                      )}
                      {user.bankAccount && (
                        <div className="space-y-1">
                          {user.bankAccount.accountHolderName && (
                            <p className="text-gray-600">
                              <span className="font-medium">Holder:</span>{" "}
                              {user.bankAccount.accountHolderName}
                            </p>
                          )}
                          {user.bankAccount.bankName && (
                            <p className="text-gray-600">
                              <span className="font-medium">Bank:</span>{" "}
                              {user.bankAccount.bankName}
                            </p>
                          )}
                          {user.bankAccount.ifsc && (
                            <p className="text-gray-600">
                              <span className="font-medium">IFSC:</span>{" "}
                              {user.bankAccount.ifsc}
                            </p>
                          )}
                        </div>
                      )}
                      {user.bankVerifiedAt && (
                        <p className="text-gray-600">
                          <span className="font-medium">Verified:</span>{" "}
                          {formatDateTime(user.bankVerifiedAt)}
                        </p>
                      )}
                    </div>
                  )}
                  {isSuperAdmin && (
                    <div className="mt-4">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          setBankDetailsDialogOpen(true);
                          await refetchBankAccounts();
                        }}
                      >
                        View Details
                      </Button>
                    </div>
                  )}
                </div>

                {/* Verification Tier & Badge */}
                <div className="p-4 rounded-lg border">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">
                        Verification Tier
                      </span>
                      {user.verificationTier !== undefined ? (
                        <Badge variant="outline">
                          Tier {user.verificationTier}
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Not Set</Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">
                        Verification Badge
                      </span>
                      <Badge variant="outline" className="capitalize">
                        {user.verificationBadge || "None"}
                      </Badge>
                    </div>
                    {user.lastVerifiedAt && (
                      <p className="text-xs text-gray-500">
                        Last verified: {formatDateTime(user.lastVerifiedAt)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Role Verifications */}
                {user.roleVerifications && (
                  <div className="p-4 rounded-lg border">
                    <Label className="text-sm font-medium text-gray-700 mb-3 block">
                      Role-Specific Verifications
                    </Label>
                    <div className="space-y-3">
                      {user.roleVerifications.Helper && (
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium">Helper</span>
                            {user.roleVerifications.Helper.canAcceptTasks ? (
                              <Badge variant="success">Can Accept Tasks</Badge>
                            ) : (
                              <Badge variant="secondary">Cannot Accept</Badge>
                            )}
                          </div>
                          {user.roleVerifications.Helper.requirements && (
                            <div className="mt-2 space-y-1 text-xs text-gray-600">
                              <p>
                                Aadhaar:{" "}
                                {user.roleVerifications.Helper.requirements
                                  .aadhaar ? (
                                  <CheckCircle2 className="inline h-3 w-3 text-green-500" />
                                ) : (
                                  <XCircle className="inline h-3 w-3 text-gray-400" />
                                )}
                              </p>
                              <p>
                                PAN:{" "}
                                {user.roleVerifications.Helper.requirements
                                  .pan ? (
                                  <CheckCircle2 className="inline h-3 w-3 text-green-500" />
                                ) : (
                                  <XCircle className="inline h-3 w-3 text-gray-400" />
                                )}
                              </p>
                              <p>
                                Bank:{" "}
                                {user.roleVerifications.Helper.requirements
                                  .bank ? (
                                  <CheckCircle2 className="inline h-3 w-3 text-green-500" />
                                ) : (
                                  <XCircle className="inline h-3 w-3 text-gray-400" />
                                )}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                      {user.roleVerifications.Customer && (
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium">Customer</span>
                            {user.roleVerifications.Customer.canPostTasks ? (
                              <Badge variant="success">Can Post Tasks</Badge>
                            ) : (
                              <Badge variant="secondary">Cannot Post</Badge>
                            )}
                          </div>
                          {user.roleVerifications.Customer.requirements && (
                            <div className="mt-2 space-y-1 text-xs text-gray-600">
                              <p>
                                Aadhaar:{" "}
                                {user.roleVerifications.Customer.requirements
                                  .aadhaar ? (
                                  <CheckCircle2 className="inline h-3 w-3 text-green-500" />
                                ) : (
                                  <XCircle className="inline h-3 w-3 text-gray-400" />
                                )}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Statistics Tab */}
        <TabsContent value="statistics" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Rating & Reviews */}
            <Card>
              <CardHeader>
                <CardTitle>Rating & Reviews</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-center">
                  {user.rating !== undefined ? (
                    <>
                      <div className="flex items-center justify-center gap-2 mb-2">
                        <Star className="h-8 w-8 text-amber-500 fill-amber-500" />
                        <span className="text-3xl font-bold">
                          {user.rating.toFixed(1)}
                        </span>
                        <span className="text-gray-500">/ 5.0</span>
                      </div>
                      <p className="text-sm text-gray-600">
                        Based on {user.totalReviews || 0} reviews
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-gray-500">No rating available</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Task Statistics */}
            <Card>
              <CardHeader>
                <CardTitle>Task Statistics</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  {user.totalTasks !== undefined && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Total Tasks</span>
                      <span className="text-lg font-semibold">
                        {user.totalTasks}
                      </span>
                    </div>
                  )}
                  {user.completedTasks !== undefined && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Completed</span>
                      <span className="text-lg font-semibold text-green-600">
                        {user.completedTasks}
                      </span>
                    </div>
                  )}
                  {user.postedTasks !== undefined && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">Posted</span>
                      <span className="text-lg font-semibold text-blue-600">
                        {user.postedTasks}
                      </span>
                    </div>
                  )}
                  {user.totalTasks !== undefined &&
                    user.completedTasks !== undefined && (
                      <div className="pt-2 border-t">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">
                            Completion Rate
                          </span>
                          <span className="text-lg font-semibold">
                            {user.totalTasks > 0
                              ? (
                                  (user.completedTasks / user.totalTasks) *
                                  100
                                ).toFixed(1)
                              : 0}
                            %
                          </span>
                        </div>
                      </div>
                    )}
                </div>
              </CardContent>
            </Card>

            {/* Earnings */}
            <Card>
              <CardHeader>
                <CardTitle>Earnings</CardTitle>
              </CardHeader>
              <CardContent>
                {user.earnedAmount !== undefined ? (
                  <div className="text-center">
                    <div className="text-3xl font-bold text-green-600 mb-2">
                      {formatCurrency(user.earnedAmount)}
                    </div>
                    <p className="text-sm text-gray-600">Total earnings</p>
                  </div>
                ) : (
                  <p className="text-sm text-gray-500 text-center">
                    No earnings data
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {isPartnerUser && (
            <Card>
              <CardHeader>
                <CardTitle>Partner Performance</CardTitle>
                <CardDescription>Availability and work activity for this partner</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-4">
                <div className="rounded-lg border p-4 md:col-span-2">
                  <p className="text-sm text-gray-600">Shift Timings</p>
                  <div className="mt-2 space-y-1">
                    {partnerShiftLabels.length > 0 ? (
                      partnerShiftLabels.map((shift) => (
                        <p key={shift} className="text-sm font-medium text-gray-900">
                          {shift}
                        </p>
                      ))
                    ) : (
                      <p className="text-sm text-gray-500">No shift timings selected</p>
                    )}
                  </div>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="text-xs text-gray-500">Passes Used</p>
                  <p className="mt-2 text-2xl font-semibold text-gray-900">
                    {partnerPassesDisplay}
                  </p>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="text-xs text-gray-500">Works Accepted</p>
                  <p className="mt-2 text-2xl font-semibold text-gray-900">
                    {partnerAcceptedWorks}
                  </p>
                </div>
                <div className="rounded-lg border p-4 md:col-span-2">
                  <p className="text-xs text-gray-500">Works Cancelled</p>
                  <p className="mt-2 text-2xl font-semibold text-gray-900">
                    {partnerCancelledDisplay}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-gray-600">Active Task (Working)</p>
                <p className="text-2xl font-semibold">
                  {activeAssignedTasks.length > 0 ? "Yes" : "No"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-gray-600">Current Active Tasks</p>
                <p className="text-2xl font-semibold">
                  {activeTasksPagination.total || 0}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-gray-600">Offers Made</p>
                <p className="text-2xl font-semibold">
                  {offersPagination.total || 0}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-gray-600">Tasks Posted</p>
                <p className="text-2xl font-semibold">
                  {postedTasksPagination.total || 0}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Tasks currently working on */}
          {hasPermission("task.list") && (
            <Card>
              <CardHeader>
                <CardTitle>Tasks Currently Working On</CardTitle>
                <CardDescription>
                  Tasks where this user is assigned and actively working
                </CardDescription>
              </CardHeader>
              <CardContent>
                {activeTasksLoading ? (
                  <div className="space-y-3">
                    {[...Array(2)].map((_, i) => (
                      <Skeleton key={i} className="h-14 w-full" />
                    ))}
                  </div>
                ) : activeAssignedTasks.length === 0 ? (
                  <p className="text-sm text-gray-500">No active assigned tasks.</p>
                ) : (
                  <div className="space-y-3">
                    {activeAssignedTasks.map((task: any) => {
                      const taskIdentifier = getTaskIdentifier(task);
                      return (
                        <div
                          key={taskIdentifier || `${task.title}-${task.createdAt}`}
                          className="rounded-lg border p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-sm text-gray-900 truncate">
                                {task.title || "Untitled task"}
                              </p>
                              <p className="text-xs text-gray-500">
                                {formatDateTime(task.createdAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="warning">{task.status || "assigned"}</Badge>
                              {taskIdentifier ? (
                                <Button size="sm" variant="outline" asChild>
                                  <Link href={`/tasks/${taskIdentifier}`}>View</Link>
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {activeTasksPagination.pages > 1 && (
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setActiveTasksPage((prev) => Math.max(1, prev - 1))
                          }
                          disabled={activeTasksPagination.page <= 1}
                        >
                          Prev
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setActiveTasksPage((prev) =>
                              Math.min(activeTasksPagination.pages, prev + 1),
                            )
                          }
                          disabled={activeTasksPagination.page >= activeTasksPagination.pages}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Tasks user made offers on */}
          {hasPermission("task.application.list") && (
            <Card>
              <CardHeader>
                <CardTitle>Tasks User Made Offers On</CardTitle>
                <CardDescription>
                  Offer history and related task details
                </CardDescription>
              </CardHeader>
              <CardContent>
                {offersLoading ? (
                  <div className="space-y-3">
                    {[...Array(2)].map((_, i) => (
                      <Skeleton key={i} className="h-14 w-full" />
                    ))}
                  </div>
                ) : offers.length === 0 ? (
                  <p className="text-sm text-gray-500">No offers found for this user.</p>
                ) : (
                  <div className="space-y-3">
                    {offers.map((offer: any) => {
                      const task = offer.taskId;
                      const taskIdentifier = getTaskIdentifier(task);
                      const proposedAmount = offer.proposedAmount ?? offer.proposed_amount;
                      return (
                        <div
                          key={offer.id || offer._id}
                          className="rounded-lg border p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-sm text-gray-900 truncate">
                                {task?.title || "Unknown task"}
                              </p>
                              <p className="text-xs text-gray-500">
                                Offer status: {offer.status || "pending"}
                              </p>
                              <p className="text-xs text-gray-500">
                                Proposed: {proposedAmount !== undefined ? formatCurrency(proposedAmount) : "-"}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">{offer.status || "pending"}</Badge>
                              {taskIdentifier ? (
                                <Button size="sm" variant="outline" asChild>
                                  <Link href={`/tasks/${taskIdentifier}`}>View</Link>
                                </Button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {offersPagination.pages > 1 && (
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setOffersPage((prev) => Math.max(1, prev - 1))}
                          disabled={offersPagination.page <= 1}
                        >
                          Prev
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setOffersPage((prev) =>
                              Math.min(offersPagination.pages, prev + 1),
                            )
                          }
                          disabled={offersPagination.page >= offersPagination.pages}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Posted Tasks */}
          {hasPermission("task.list") && (
            <Card>
              <CardHeader>
                <CardTitle>Tasks Posted by User</CardTitle>
                <CardDescription>
                  Recent tasks created by this user profile
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!profileId ? (
                  <p className="text-sm text-gray-500">
                    User profile id not available for task lookup.
                  </p>
                ) : postedTasksLoading ? (
                  <div className="space-y-3">
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className="h-14 w-full" />
                    ))}
                  </div>
                ) : postedTasks.length === 0 ? (
                  <p className="text-sm text-gray-500">No posted tasks found.</p>
                ) : (
                  <div className="space-y-3">
                    {postedTasks.map((task: any) => {
                      const taskIdentifier = getTaskIdentifier(task);
                      return (
                        <div
                          key={taskIdentifier || `${task.title}-${task.createdAt}`}
                          className="rounded-lg border p-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-sm text-gray-900 truncate">
                                {task.title || "Untitled task"}
                              </p>
                              <p className="text-xs text-gray-500">
                                {formatDateTime(task.createdAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={
                                  task.status === "completed"
                                    ? "default"
                                    : task.status === "in_progress"
                                      ? "warning"
                                      : task.status === "cancelled"
                                        ? "destructive"
                                        : "success"
                                }
                              >
                                {task.status || "open"}
                              </Badge>
                              {taskIdentifier ? (
                                <Button size="sm" variant="outline" asChild>
                                  <Link href={`/tasks/${taskIdentifier}`}>
                                    View
                                  </Link>
                                </Button>
                              ) : null}
                            </div>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-xs text-gray-600">
                            <span>{task.category || "Uncategorized"}</span>
                            <span>{formatCurrency(Number(task.budget || 0))}</span>
                          </div>
                        </div>
                      );
                    })}

                    {postedTasksPagination.pages > 1 && (
                      <div className="flex items-center justify-between pt-2">
                        <p className="text-xs text-gray-600">
                          Showing {(postedTasksPagination.page - 1) * postedTasksPagination.limit + 1} to{" "}
                          {Math.min(
                            postedTasksPagination.page * postedTasksPagination.limit,
                            postedTasksPagination.total,
                          )}{" "}
                          of {postedTasksPagination.total}
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPostedTasksPage((prev) => Math.max(1, prev - 1))
                            }
                            disabled={postedTasksPagination.page <= 1}
                          >
                            Prev
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPostedTasksPage((prev) =>
                                Math.min(postedTasksPagination.pages, prev + 1),
                              )
                            }
                            disabled={
                              postedTasksPagination.page >= postedTasksPagination.pages
                            }
                          >
                            Next
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Business Tab */}
        {user.userType === "business" && user.business && (
          <TabsContent value="business" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Business Profile</CardTitle>
                <CardDescription>
                  Business information and details
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="space-y-4">
                    <div>
                      <Label className="text-sm font-medium text-gray-700">
                        Business Name
                      </Label>
                      <p className="mt-1 text-sm text-gray-900">
                        {user.business.name}
                      </p>
                    </div>
                    {user.business.type && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700">
                          Business Type
                        </Label>
                        <p className="mt-1 text-sm text-gray-900">
                          {user.business.type}
                        </p>
                      </div>
                    )}
                    {user.business.category && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700">
                          Category
                        </Label>
                        <p className="mt-1 text-sm text-gray-900">
                          {user.business.category}
                        </p>
                      </div>
                    )}
                    {user.business.description && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700">
                          Description
                        </Label>
                        <p className="mt-1 text-sm text-gray-900">
                          {user.business.description}
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-4">
                    {user.business.contactPerson && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700">
                          Contact Person
                        </Label>
                        <p className="mt-1 text-sm text-gray-900">
                          {user.business.contactPerson}
                        </p>
                        {user.business.contactPersonDesignation && (
                          <p className="mt-0.5 text-xs text-gray-600">
                            {user.business.contactPersonDesignation}
                          </p>
                        )}
                      </div>
                    )}
                    {user.business.businessEmail && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700">
                          Business Email
                        </Label>
                        <p className="mt-1 text-sm text-gray-900">
                          {user.business.businessEmail}
                        </p>
                      </div>
                    )}
                    {user.business.businessPhone && (
                      <div>
                        <Label className="text-sm font-medium text-gray-700">
                          Business Phone
                        </Label>
                        <p className="mt-1 text-sm text-gray-900">
                          {user.business.businessPhone}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {user.business.registeredAddress && (
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-2 block">
                      Registered Address
                    </Label>
                    <div className="p-3 rounded-lg border border-gray-200 bg-gray-50">
                      <p className="text-sm text-gray-900">
                        {user.business.registeredAddress.street}
                      </p>
                      <p className="text-sm text-gray-900">
                        {user.business.registeredAddress.city}
                        {user.business.registeredAddress.state &&
                          `, ${user.business.registeredAddress.state}`}
                      </p>
                      {user.business.registeredAddress.pincode && (
                        <p className="text-sm text-gray-900">
                          PIN: {user.business.registeredAddress.pincode}
                        </p>
                      )}
                      {user.business.registeredAddress.country && (
                        <p className="text-sm text-gray-900">
                          {user.business.registeredAddress.country}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <Separator />

                <div className="grid gap-6 md:grid-cols-2">
                  {user.business.pan && (
                    <div className="p-4 rounded-lg border">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-sm">
                          Business PAN
                        </span>
                        {user.business.pan.isPANVerified ? (
                          <Badge variant="success">Verified</Badge>
                        ) : (
                          <Badge variant="secondary">Not Verified</Badge>
                        )}
                      </div>
                      {user.business.pan.maskedPAN && (
                        <p className="text-sm text-gray-600 mt-1">
                          {user.business.pan.maskedPAN}
                        </p>
                      )}
                      {user.business.pan.verifiedAt && (
                        <p className="text-xs text-gray-500 mt-1">
                          Verified:{" "}
                          {formatDateTime(user.business.pan.verifiedAt)}
                        </p>
                      )}
                    </div>
                  )}

                  {user.business.bankAccount && (
                    <div className="p-4 rounded-lg border">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-sm">
                          Business Bank Account
                        </span>
                        {user.business.bankAccount.isBankVerified ? (
                          <Badge variant="success">Verified</Badge>
                        ) : (
                          <Badge variant="secondary">Not Verified</Badge>
                        )}
                      </div>
                      {user.business.bankAccount.maskedAccount && (
                        <p className="text-sm text-gray-600 mt-1">
                          {user.business.bankAccount.maskedAccount}
                        </p>
                      )}
                      {user.business.bankAccount.verifiedAt && (
                        <p className="text-xs text-gray-500 mt-1">
                          Verified:{" "}
                          {formatDateTime(user.business.bankAccount.verifiedAt)}
                        </p>
                      )}
                    </div>
                  )}

                  {user.business.gstNumber && (
                    <div className="p-4 rounded-lg border">
                      <span className="font-medium text-sm">GST Number</span>
                      <p className="text-sm text-gray-600 mt-1">
                        {user.business.gstNumber}
                      </p>
                    </div>
                  )}

                  {user.business.registrationNumber && (
                    <div className="p-4 rounded-lg border">
                      <span className="font-medium text-sm">
                        Registration Number
                      </span>
                      <p className="text-sm text-gray-600 mt-1">
                        {user.business.registrationNumber}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <Dialog
        open={bankDetailsDialogOpen}
        onOpenChange={(open) => setBankDetailsDialogOpen(open)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bank Account Details</DialogTitle>
            <DialogDescription>
              Full bank account details from the payment database for this user.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {bankAccountsLoading ? (
              <div className="text-center py-4 text-gray-500">Loading bank details...</div>
            ) : postgresBankAccounts.length === 0 ? (
              <div className="text-center py-4 text-gray-500">No bank accounts registered.</div>
            ) : (
              <div className="space-y-3">
                {postgresBankAccounts.map((acc: any, index: number) => (
                  <div key={acc.id || index} className="p-3 border rounded-lg bg-gray-50 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-gray-900">{acc.bankName || "Unknown Bank"}</span>
                      <div className="flex gap-2">
                        {acc.isDefault && (
                          <span className="text-xs px-2 py-0.5 bg-green-100 text-green-800 rounded-full font-medium">
                            Default
                          </span>
                        )}
                        {(acc.isVerified || acc.isBankVerified) && (
                          <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-800 rounded-full font-medium">
                            Verified
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-y-2 text-sm text-gray-700">
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500">Account Holder</span>
                        <span className="font-medium">{acc.accountHolderName || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500">Account Number</span>
                        <span className="font-mono font-medium">{acc.accountNumber || acc.accountNumberMasked || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500">IFSC Code</span>
                        <span className="font-mono font-medium">{acc.ifscCode || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-gray-500">Verified</span>
                        <span className={`font-medium ${acc.isVerified || acc.isBankVerified ? 'text-green-700' : 'text-gray-500'}`}>
                          {acc.isVerified || acc.isBankVerified ? 'Yes' : 'No'}
                        </span>
                      </div>
                      {acc.verifiedAt && (
                        <div className="flex justify-between gap-2">
                          <span className="text-gray-500">Verified At</span>
                          <span className="font-medium">{formatDateTime(acc.verifiedAt)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBankDetailsDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Action Confirmation Dialog */}
      <Dialog
        open={actionDialog.open}
        onOpenChange={(open) => setActionDialog({ ...actionDialog, open })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog.action === "ban" && "Ban User"}
              {actionDialog.action === "unban" && "Unban User"}
              {actionDialog.action === "suspend" && "Suspend User"}
              {actionDialog.action === "unsuspend" && "Unsuspend User"}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to {actionDialog.action}{" "}
              {user.name || user.email}?
              {(actionDialog.action === "ban" ||
                actionDialog.action === "suspend") && (
                <span className="block mt-2 text-red-600">
                  This action requires a reason.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
          {(actionDialog.action === "ban" ||
            actionDialog.action === "suspend") && (
            <div className="space-y-2">
              <Label htmlFor="reason">Reason *</Label>
              <Textarea
                id="reason"
                placeholder="Enter the reason for this action..."
                value={actionDialog.reason}
                onChange={(e) =>
                  setActionDialog({ ...actionDialog, reason: e.target.value })
                }
                rows={3}
              />
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                setActionDialog({ open: false, action: null, reason: "" })
              }
            >
              Cancel
            </Button>
            <Button
              variant={
                actionDialog.action === "ban" ? "destructive" : "default"
              }
              onClick={confirmAction}
              disabled={
                (actionDialog.action === "ban" ||
                  actionDialog.action === "suspend") &&
                !actionDialog.reason.trim()
              }
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Aadhaar Upload Dialog */}
      <AadhaarUploadDialog
        open={aadhaarUploadOpen}
        onOpenChange={setAadhaarUploadOpen}
        userId={userId}
        userName={user.name}
        sessionId={uploadStatus?.nextSessionId ?? `admin_upload_${userId}_${Date.now()}`}
        isReupload={uploadStatus?.hasUpload ?? false}
      />
    </div>
  );
}

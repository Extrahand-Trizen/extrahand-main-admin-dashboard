"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  Search,
  MoreVertical,
  Ban,
  UserX,
  UserCheck,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  listAllUsers,
  listUsers,
  getHyderabadSubAreas,
  banUser,
  unbanUser,
  suspendUser,
  unsuspendUser,
} from "@/lib/api/users";
import { getLocationAreas, getLocationCatalog } from "@/lib/api/locations";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { formatDate, formatLocationNameForDisplay } from "@/lib/utils";
import { usePartnerCategoryOptions } from "@/lib/hooks/usePartnerCategoryOptions";
import { toast } from "sonner";
import { User, UserFilters } from "@/types";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { TableSkeleton } from "@/components/LoadingSkeleton";

const statusColors: Record<string, string> = {
  active: "success",
  suspended: "warning",
  banned: "destructive",
  inactive: "secondary",
};

const USER_STATUS_FILTERS = ["all", "active", "suspended", "banned", "inactive"];

const getNormalizedRoleLabel = (role?: string) => {
  if (!role) return null;

  const normalizedRole = role.trim().toLowerCase();
  if (normalizedRole === "helper" || normalizedRole === "tasker") return "Helper";
  if (
    normalizedRole === "customer" ||
    normalizedRole === "poster" ||
    normalizedRole === "requester"
  ) {
    return "Customer";
  }
  if (normalizedRole === "partner") return "Partner";
  if (normalizedRole === "both") return "Customer & Helper";

  return null;
};

const getRoleLabel = (
  user: Pick<User, "role" | "roles" | "partnerProfile">,
) => {
  const roleLabels = (user.roles || [])
    .map((role) => getNormalizedRoleLabel(role))
    .filter(
      (role): role is NonNullable<ReturnType<typeof getNormalizedRoleLabel>> =>
        role !== null,
    );

  if (roleLabels.length === 0) {
    const single = getNormalizedRoleLabel(user.role);
    if (single) roleLabels.push(single);
  }

  const uniqueRoleLabels = Array.from(new Set(roleLabels));
  const partnerProfile = user.partnerProfile;

  if (
    uniqueRoleLabels.some((role) => role.includes("Helper")) &&
    partnerProfile?.status?.toLowerCase() === "approved" &&
    !uniqueRoleLabels.includes("Partner")
  ) {
    uniqueRoleLabels.push("Partner");
  }

  if (uniqueRoleLabels.length > 0) return uniqueRoleLabels.join(", ");
  if (user.role && String(user.role).toLowerCase() === "unknown") return "—";
  return "N/A";
};

const getPrimarySkillCategories = (user: User) => {
  const categories = [
    ...Object.keys(user.partnerProfile?.skills || {}),
    ...(user.skills?.list ?? [])
      .map((skill) => skill.category)
      .filter((category): category is string => Boolean(category?.trim())),
    ...(user.partnerProfile?.categories ?? []),
    ...(user.skills?.primaryCategory ? [user.skills.primaryCategory] : []),
  ];

  return Array.from(
    new Map(
      categories
        .map((category) => category.trim())
        .filter(Boolean)
        .map((category) => [
          category.toLowerCase(),
          category
            .replace(/[_-]+/g, " ")
            .replace(/\b\w/g, (char) => char.toUpperCase()),
        ]),
    ).values(),
  ).join(", ");
};

const PARTNER_REGISTRATION_PROGRESS_SEGMENTS = Array.from({ length: 8 }, (_, index) => index);
const SUBMITTED_PARTNER_STATUSES = new Set([
  "pending_review",
  "approved",
  "rejected",
  "suspended",
]);

const getPartnerRegistrationProgress = (user: User) => {
  const partnerProfile = user.partnerProfile;
  const categories = partnerProfile?.categories ?? [];
  const experience = partnerProfile?.experience ?? {};
  const workAreas = user.helperWorkAreas?.length
    ? user.helperWorkAreas
    : partnerProfile?.workAreas ?? [];
  const coordinates = user.location?.coordinates;
  const hasLocation = Boolean(
    (Array.isArray(coordinates) &&
      coordinates.length >= 2 &&
      (coordinates[0] !== 0 || coordinates[1] !== 0)) ||
      user.location?.address?.trim() ||
      user.location?.addressDetails?.city?.trim() ||
      user.location?.addressDetails?.area?.trim(),
  );
  const hasPartnerSkills = Object.values(partnerProfile?.skills ?? {}).some(
    (skills) => Array.isArray(skills) && skills.length > 0,
  );
  const hasLegacySkills = (user.skills?.list ?? []).length > 0;
  const normalizedCategories = categories.map((category) =>
    category
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, ""),
  );
  const isDeliveryLogistics = normalizedCategories.includes("delivery_logistics");
  const isDriving = normalizedCategories.includes("driving");
  const hasVehicleDetailsStep = isDeliveryLogistics || isDriving;
  const isSubmitted =
    partnerProfile?.onboardingCompleted === true ||
    SUBMITTED_PARTNER_STATUSES.has(partnerProfile?.status?.toLowerCase() ?? "");
  const partnerGender = partnerProfile?.gender ?? user.gender;
  const partnerDob = partnerProfile?.dob ?? user.dob;
  const vehicle = partnerProfile?.vehicle;
  const isDrivingLicenseVerified =
    partnerProfile?.isDrivingLicenseVerified === true ||
    partnerProfile?.drivingLicenseVerificationStatus === "verified";
  const experienceComplete =
    categories.length === 0 ||
    categories.every((category) => {
      const value = experience[category];
      return typeof value === "string" && value.trim().length > 0;
    });

  const steps = [
    {
      label: "Personal details",
      complete: Boolean(user.name?.trim() && partnerGender?.trim() && partnerDob),
    },
    {
      label: "Location",
      complete: hasLocation && workAreas.length > 0,
    },
    { label: "Category", complete: categories.length > 0 },
    { label: "Skills", complete: hasPartnerSkills || hasLegacySkills },
  ];
  if (hasVehicleDetailsStep) {
    steps.push({
      label: "Vehicle type, licence & details",
      complete: Boolean(
        vehicle?.type &&
          vehicle.number?.trim() &&
          isDrivingLicenseVerified &&
          partnerProfile?.dlNumber?.trim() &&
          partnerProfile.dlFront?.trim() &&
          partnerProfile.dlBack?.trim(),
      ),
    });
  }
  steps.push({ label: "Experience", complete: experienceComplete });
  if (isDeliveryLogistics) {
    steps.push({
      label: "Aadhaar, PAN, selfie",
      complete: Boolean(
        user.isAadhaarVerified === true &&
          user.isPANVerified === true &&
          partnerProfile?.selfie?.trim(),
      ),
    });
  }
  steps.push({ label: "Submission", complete: isSubmitted });
  if (partnerProfile?.status?.toLowerCase() !== "draft") {
    return {
      stoppedAt: "Unknown",
      currentStep: 0,
      totalSteps: steps.length,
      pending: ["Unknown"],
      isTracked: false,
    };
  }

  const savedStepLabel: Record<string, string> = {
    PERSONAL_DETAILS: "Personal details",
    LOCATION: "Location",
    WORK_AREAS: "Location",
    CATEGORIES: "Category",
    SKILLS: "Skills",
    EXPERIENCE: "Experience",
    REVIEW_PROFILE: "Submission",
  };
  const savedStep = user.registrationStatus?.currentStep;
  const savedLabel = savedStep ? savedStepLabel[savedStep] : undefined;
  const savedStepIndex = savedLabel
    ? steps.findIndex((step) => step.label === savedLabel)
    : -1;
  if (savedStepIndex >= 0 && savedLabel) {
    return {
      stoppedAt: savedLabel,
      currentStep: savedStepIndex + 1,
      totalSteps: steps.length,
      pending: steps
        .slice(savedStepIndex)
        .filter((step) => !step.complete)
        .map((step) => step.label),
      isTracked: true,
    };
  }

  const lastCompletedIndex = steps.reduce(
    (lastIndex, step, index) => (step.complete ? index : lastIndex),
    -1,
  );
  const allStepsComplete = steps.every((step) => step.complete);
  const stoppedAtIndex = allStepsComplete
    ? -1
    : lastCompletedIndex >= 0
      ? Math.min(lastCompletedIndex + 1, steps.length - 1)
      : steps.findIndex((step) => !step.complete);
  const pending = stoppedAtIndex >= 0
    ? steps
        .slice(stoppedAtIndex)
        .filter((step) => !step.complete)
        .map((step) => step.label)
    : [];

  return {
    stoppedAt: stoppedAtIndex >= 0 ? steps[stoppedAtIndex].label : "Complete",
    currentStep: stoppedAtIndex >= 0 ? stoppedAtIndex + 1 : steps.length,
    totalSteps: steps.length,
    pending,
    isTracked: true,
  };
};

const formatSkillLabel = (value: string) =>
  value.replace(/[_-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());

type PartnerServiceLocation = {
  city: string;
  zone?: string;
  area?: string;
};

type PartnerServiceLocationGroup = {
  city: string;
  zone?: string;
  areas: string[];
};

const getPartnerServiceLocationGroups = (
  user: User,
  locationsByWorkArea: ReadonlyMap<string, PartnerServiceLocation>,
): PartnerServiceLocationGroup[] => {
  const workAreas = user.helperWorkAreas?.length
    ? user.helperWorkAreas
    : user.partnerProfile?.workAreas ?? [];
  const groups = new Map<string, PartnerServiceLocationGroup>();

  workAreas.forEach((workArea) => {
    const location =
      locationsByWorkArea.get(workArea) ??
      locationsByWorkArea.get(workArea.trim().toLowerCase());
    if (!location) return;

    const key = `${location.city}\u0000${location.zone ?? ""}`;
    let group = groups.get(key);
    if (!group) {
      group = { city: location.city, zone: location.zone, areas: [] };
      groups.set(key, group);
    }

    if (location.area && !group.areas.includes(location.area)) {
      group.areas.push(location.area);
    }
  });

  return Array.from(groups.values());
};

const getPartnerSkillsLabel = (user: User) => {
  const groups = new Map<string, { label: string; skills: Map<string, string> }>();
  const ungroupedSkills = new Map<string, string>();
  const normalize = (value: string) =>
    value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");

  const addSkill = (category?: string, skill?: string) => {
    const trimmedCategory = category?.trim();
    const trimmedSkill = skill?.trim();

    if (trimmedCategory) {
      const key = normalize(trimmedCategory);
      let group = groups.get(key);
      if (!group) {
        group = { label: formatSkillLabel(trimmedCategory), skills: new Map() };
        groups.set(key, group);
      }
      if (trimmedSkill) {
        group.skills.set(normalize(trimmedSkill), formatSkillLabel(trimmedSkill));
      }
    } else if (trimmedSkill) {
      ungroupedSkills.set(normalize(trimmedSkill), formatSkillLabel(trimmedSkill));
    }
  };

  (user.partnerProfile?.categories ?? []).forEach((category) =>
    addSkill(category),
  );
  Object.entries(user.partnerProfile?.skills ?? {}).forEach(
    ([category, skills]) => {
      if (Array.isArray(skills)) {
        skills.forEach((skill) => {
          if (typeof skill === "string") addSkill(category, skill);
        });
      } else {
        addSkill(category);
      }
    },
  );
  addSkill(user.skills?.primaryCategory);
  (user.skills?.list ?? []).forEach((skill) =>
    addSkill(skill.category, skill.name),
  );

  return [
    ...Array.from(groups.values()).map(({ label, skills }) =>
      skills.size > 0 ? `${label}: ${Array.from(skills.values()).join(", ")}` : label,
    ),
    ...Array.from(ungroupedSkills.values()),
  ].join("; ");
};

const getUserCityLabel = (user: User) => {
  const city =
    user.location?.addressDetails?.city?.trim() ||
    user.location?.city?.trim() ||
    user.homeLocation?.addressDetails?.city?.trim() ||
    user.homeLocation?.city?.trim() ||
    user.savedAddresses?.find((address) => address.isDefault)?.city?.trim() ||
    user.savedAddresses?.[0]?.city?.trim();

  return city ? formatLocationNameForDisplay(city) : '—';
};

const getUserAddress = (user: User) => {
  const address = user.location?.address || user.homeLocation?.address;
  if (address) return address;

  const details =
    user.location?.addressDetails || user.homeLocation?.addressDetails;
  return [
    details?.doorNo,
    details?.area,
    details?.city,
    details?.state,
    details?.pinCode,
    details?.country,
  ]
    .filter(Boolean)
    .join(", ");
};

const escapeCsvCell = (value: unknown) => {
  const text = value == null ? "" : String(value);
  const safeText = /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
};

const formatRegistrationDate = (date: string) => {
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return `\t${date}`;

  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const day = String(parsedDate.getUTCDate()).padStart(2, "0");
  const month = months[parsedDate.getUTCMonth()];
  const year = String(parsedDate.getUTCFullYear()).slice(-2);
  return `\t${day}-${month}-${year}`;
};

const getPartnerApplicationStatus = (status?: string) => {
  if (status === "pending_review" || status === "under_review") {
    return "Under review";
  }
  if (!status) return "";
  return status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, " ");
};

export default function UsersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const { options: categoryOptions } = usePartnerCategoryOptions();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<
    "all" | "customer" | "helper" | "partner" | "both" | "empty"
  >("customer");
  const [locationFilter, setLocationFilter] = useState<"all" | "missing" | "has">("all");
  const [aadhaarFilter, setAadhaarFilter] = useState<string>("all");
  const [registrationFilter, setRegistrationFilter] = useState<
    "all" | "complete" | "incomplete"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [zoneFilter, setZoneFilter] = useState<string>("all");
  const [areaFilter, setAreaFilter] = useState<string>("all");
  const [nearbyTownFilter, setNearbyTownFilter] = useState<string>("all");
  const [createdFrom, setCreatedFrom] = useState<string>("");
  const [createdTo, setCreatedTo] = useState<string>("");
  const [isExporting, setIsExporting] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [actionDialog, setActionDialog] = useState<{
    open: boolean;
    action: "ban" | "unban" | "suspend" | "unsuspend" | null;
    reason: string;
  }>({
    open: false,
    action: null,
    reason: "",
  });

  const [isLoaded, setIsLoaded] = useState(false);

  // Load saved filters on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roleParam = params.get("role");
    try {
      const saved = sessionStorage.getItem("users_filters");
      if (saved) {
        const parsed = JSON.parse(saved);
        const savedRoleIsValid =
          parsed.roleFilter === "customer" ||
          parsed.roleFilter === "helper" ||
          parsed.roleFilter === "partner" ||
          parsed.roleFilter === "all" ||
          parsed.roleFilter === "both" ||
          parsed.roleFilter === "empty";
        const urlRoleIsValid =
          roleParam === "customer" ||
          roleParam === "helper" ||
          roleParam === "partner" ||
          roleParam === "all" ||
          roleParam === "both" ||
          roleParam === "empty";
        const isPartnerRole =
          urlRoleIsValid
            ? roleParam === "partner"
            : savedRoleIsValid && parsed.roleFilter === "partner";

        if (parsed.search !== undefined) setSearch(parsed.search);
        if (parsed.statusFilter !== undefined) {
          setStatusFilter(
            !isPartnerRole && USER_STATUS_FILTERS.includes(parsed.statusFilter)
              ? parsed.statusFilter
              : "all",
          );
        }
        if (savedRoleIsValid) {
          setRoleFilter(parsed.roleFilter);
        }
        if (
          parsed.locationFilter === "all" ||
          parsed.locationFilter === "missing" ||
          parsed.locationFilter === "has"
        ) {
          setLocationFilter(parsed.locationFilter);
        }
        if (parsed.aadhaarFilter !== undefined) setAadhaarFilter(parsed.aadhaarFilter);
        if (
          parsed.registrationFilter !== undefined &&
          ["all", "complete", "incomplete"].includes(parsed.registrationFilter)
        ) {
          setRegistrationFilter(parsed.registrationFilter);
        }
        if (parsed.categoryFilter !== undefined) setCategoryFilter(parsed.categoryFilter);
        if (parsed.cityFilter !== undefined) setCityFilter(parsed.cityFilter);
        if (parsed.zoneFilter !== undefined) setZoneFilter(parsed.zoneFilter);
        if (parsed.areaFilter !== undefined) setAreaFilter(parsed.areaFilter);
        if (parsed.nearbyTownFilter !== undefined) setNearbyTownFilter(parsed.nearbyTownFilter);
        if (parsed.createdFrom !== undefined) setCreatedFrom(parsed.createdFrom);
        if (parsed.createdTo !== undefined) setCreatedTo(parsed.createdTo);
        if (parsed.page !== undefined) setPage(parsed.page);
        if (parsed.limit !== undefined) setLimit(parsed.limit);
      }
    } catch (e) {
      console.error("Error loading filters from sessionStorage", e);
    }

    const aadhaarParam = params.get("aadhaar");
    if (
      roleParam === "customer" ||
      roleParam === "helper" ||
      roleParam === "partner" ||
      roleParam === "both" ||
      roleParam === "empty"
    ) {
      setRoleFilter(roleParam);
    } else if (roleParam === "all") {
      setRoleFilter("all");
    }
    if (aadhaarParam && ["all", "verified", "not_verified"].includes(aadhaarParam)) {
      setAadhaarFilter(aadhaarParam);
    }
    if (roleParam || aadhaarParam) setPage(1);

    setIsLoaded(true);
  }, []);

  // Save filters on state changes
  useEffect(() => {
    if (!isLoaded) return;
    try {
      sessionStorage.setItem("users_filters", JSON.stringify({
        search,
        statusFilter,
        roleFilter,
        locationFilter,
        aadhaarFilter,
        registrationFilter,
        categoryFilter,
        cityFilter,
        zoneFilter,
        areaFilter,
        nearbyTownFilter,
        createdFrom,
        createdTo,
        page,
        limit
      }));
    } catch (e) {
      console.error("Error saving filters to sessionStorage", e);
    }
  }, [search, statusFilter, roleFilter, locationFilter, aadhaarFilter, registrationFilter, categoryFilter, cityFilter, zoneFilter, areaFilter, nearbyTownFilter, createdFrom, createdTo, page, limit, isLoaded]);

  const {
    data: locationCatalogData,
    error: locationCatalogError,
    isLoading: isLoadingCities,
  } = useQuery({
    queryKey: ["location-catalog"],
    queryFn: getLocationCatalog,
    enabled: hasPermission("user.list") && isLoaded,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const cities = locationCatalogData?.data?.cities ?? [];
  const locationsByWorkArea = new Map<string, PartnerServiceLocation>();
  const addWorkAreaLocation = (
    area: { id: string; name: string },
    city: { id: string; name: string },
    zone?: { name: string },
  ) => {
    const location = { city: city.name, zone: zone?.name, area: area.name };
    locationsByWorkArea.set(area.id, location);
    const normalizedName = area.name.trim().toLowerCase();
    if (normalizedName && !locationsByWorkArea.has(normalizedName)) {
      locationsByWorkArea.set(normalizedName, location);
    }
  };
  cities.forEach((city) => {
    const cityLocation = { city: city.name, area: "" };
    locationsByWorkArea.set(city.id, cityLocation);
    const normalizedCityName = city.name.trim().toLowerCase();
    if (normalizedCityName && !locationsByWorkArea.has(normalizedCityName)) {
      locationsByWorkArea.set(normalizedCityName, cityLocation);
    }
    (city.areas ?? []).forEach((area) => {
      addWorkAreaLocation(area, city);
    });
    (city.zones ?? []).forEach((zone) => {
      (zone.areas ?? []).forEach((area) => {
        addWorkAreaLocation(area, city, zone);
      });
    });
  });
  const visibleUserFilterCities = cities.filter(
    (city) => city.name.trim().toLowerCase() !== "testing",
  );
  const userFilterCities = (
    visibleUserFilterCities.some(
      (city) => city.name.trim().toLowerCase() === "rajagopalpet",
    )
      ? visibleUserFilterCities
      : [...visibleUserFilterCities, { id: "rajagopalpet", name: "Rajagopalpet", enabled: true }]
  ).sort((first, second) =>
    first.name.trim().localeCompare(second.name.trim(), undefined, {
      sensitivity: "base",
    }),
  );
  const isPartnerRole = roleFilter.trim().toLowerCase() === "partner";
  const isPartnerServiceAreaRole =
    isPartnerRole ||
    roleFilter.trim().toLowerCase() === "both" ||
    roleFilter.trim().toLowerCase() === "all";
  const showPartnerRegistrationProgress =
    isPartnerRole && registrationFilter === "incomplete";
  const selectedCatalogCity = userFilterCities.find(
    (city) => city.name.trim().toLowerCase() === cityFilter.trim().toLowerCase(),
  ) ?? userFilterCities.find(
    (city) =>
      formatLocationNameForDisplay(city.name).trim().toLowerCase() ===
      formatLocationNameForDisplay(cityFilter).trim().toLowerCase(),
  );
  const selectedCityFilter =
    cityFilter === "all"
      ? "all"
      : selectedCatalogCity?.name ?? (locationCatalogData ? "all" : cityFilter);
  const selectedLocationCity = cities.find(
    (city) =>
      city.name.trim().toLowerCase() === selectedCityFilter.trim().toLowerCase(),
  );
  const partnerCityZones = (selectedLocationCity?.zones ?? []).filter(
    (zone) => zone.enabled !== false || zone.deleted,
  );
  const selectedPartnerZone = partnerCityZones.find(
    (zone) => zone.id === zoneFilter,
  );
  const partnerCityLocations = getLocationAreas(selectedLocationCity);
  const selectedPartnerZoneLocations = selectedPartnerZone
    ? getLocationAreas(selectedPartnerZone)
    : [];
  const partnerCityAreas = partnerCityLocations.filter((location) => location.type !== "town");
  const partnerCityTowns = partnerCityLocations.filter((location) => location.type === "town");
  const selectedPartnerZoneAreas = selectedPartnerZoneLocations.filter((location) => location.type !== "town");
  const selectedPartnerZoneTowns = selectedPartnerZoneLocations.filter((location) => location.type === "town");
  const partnerAreaOptions =
    partnerCityZones.length > 0
      ? selectedPartnerZoneAreas
      : partnerCityAreas;
  const partnerTownOptions =
    partnerCityZones.length > 0
      ? selectedPartnerZoneTowns
      : partnerCityTowns;
  const isOutsideCityOnly =
    partnerCityTowns.length > 0 && partnerCityAreas.length === 0;
  const partnerAreaIdsInScope =
    !isOutsideCityOnly && selectedPartnerZone
      ? selectedPartnerZoneLocations
      : partnerCityLocations;
  const isPartnerAreaFilterVisible =
    !isOutsideCityOnly &&
    (partnerCityZones.length > 0
      ? Boolean(selectedPartnerZone && selectedPartnerZoneAreas.length > 0)
      : partnerCityAreas.length > 0);
  const isPartnerCitySelected =
    isPartnerServiceAreaRole &&
    selectedCityFilter !== "all" &&
    Boolean(selectedLocationCity);
  const isHyderabadSelected =
    selectedCityFilter.trim().toLowerCase() === "hyderabad";
  const partnerWorkAreaIds =
    isPartnerCitySelected && selectedLocationCity
      ? partnerAreaIdsInScope.length > 0
        ? isPartnerAreaFilterVisible &&
          areaFilter !== "all" &&
          partnerAreaOptions.some((area) => area.id === areaFilter)
          ? [areaFilter]
          : partnerAreaIdsInScope.map((area) => area.id)
        : [selectedLocationCity.id]
      : undefined;
  const partnerServiceAreaIds =
    isPartnerCitySelected &&
    isPartnerAreaFilterVisible &&
    areaFilter !== "all" &&
    partnerAreaOptions.some((area) => area.id === areaFilter)
      ? [areaFilter]
      : undefined;
  const partnerNearbyTownIds =
    isPartnerCitySelected &&
    (isOutsideCityOnly ? partnerCityTowns : partnerTownOptions).some(
      (town) => town.id === nearbyTownFilter,
    )
      ? [nearbyTownFilter]
      : undefined;
  const activeUserFilters: UserFilters = {
    search: search || undefined,
    status:
      !isPartnerRole && statusFilter !== "all" ? statusFilter : undefined,
    role:
      roleFilter === "all"
        ? "customer_partner_all"
        : roleFilter === "customer"
          ? "customer_only"
          : roleFilter === "partner"
            ? "partner_only"
            : roleFilter === "both"
              ? "customer_partner_both"
              : roleFilter,
    category: categoryFilter !== "all" ? categoryFilter : undefined,
    city:
      selectedCityFilter !== "all" &&
      (roleFilter === "all" ||
        !isPartnerServiceAreaRole ||
        !selectedLocationCity)
        ? selectedCityFilter
        : undefined,
    workAreaIds: partnerWorkAreaIds,
    serviceAreaIds: partnerServiceAreaIds,
    nearbyTownIds: partnerNearbyTownIds,
    area:
      !isPartnerRole &&
      selectedCityFilter.trim().toLowerCase() === "hyderabad" &&
      areaFilter !== "all"
        ? areaFilter
        : undefined,
    isAadhaarVerified:
      aadhaarFilter === "verified"
        ? true
        : aadhaarFilter === "not_verified"
          ? false
          : undefined,
    hasLocation:
      locationFilter === "missing"
        ? false
        : locationFilter === "has"
          ? true
          : undefined,
    registrationCompletion:
      registrationFilter === "all" ? undefined : registrationFilter,
    createdFrom: createdFrom || undefined,
    createdTo: createdTo || undefined,
  };

  useEffect(() => {
    if (locationCatalogError) {
      toast.error(locationCatalogError.message || "Failed to load cities");
    }
  }, [locationCatalogError]);

  const {
    data: hyderabadAreasData,
    error: hyderabadAreasError,
    isLoading: isLoadingHyderabadAreas,
  } = useQuery({
    queryKey: ["hyderabad-user-areas"],
    queryFn: getHyderabadSubAreas,
    enabled:
      hasPermission("user.list") &&
      isLoaded &&
      !isPartnerRole &&
      isHyderabadSelected,
    retry: false,
  });

  useEffect(() => {
    if (hyderabadAreasError) {
      toast.error(hyderabadAreasError.message || "Failed to load Hyderabad areas");
    }
  }, [hyderabadAreasError]);

  const hyderabadAreas = hyderabadAreasData?.data ?? [];

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "users",
      search,
      statusFilter,
      roleFilter,
      locationFilter,
      aadhaarFilter,
      registrationFilter,
      categoryFilter,
      selectedCityFilter,
      zoneFilter,
      areaFilter,
      nearbyTownFilter,
      partnerWorkAreaIds,
      createdFrom,
      createdTo,
      page,
      limit,
    ],
    queryFn: () =>
      listUsers({
        ...activeUserFilters,
        page,
        limit,
      }),
    enabled: hasPermission("user.list") && isLoaded,
    retry: false,
  });

  const banMutation = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      banUser(userId, reason),
    onSuccess: () => {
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
      queryClient.invalidateQueries({ queryKey: ["users"] });
      toast.success("User unsuspended successfully");
      setActionDialog({ open: false, action: null, reason: "" });
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to unsuspend user");
    },
  });

  const handleAction = (
    user: User,
    action: "ban" | "unban" | "suspend" | "unsuspend",
  ) => {
    setSelectedUser(user);
    setActionDialog({ open: true, action, reason: "" });
  };

  const confirmAction = () => {
    if (!selectedUser || !actionDialog.action) return;

    const requiresReason =
      actionDialog.action === "ban" || actionDialog.action === "suspend";
    if (requiresReason && !actionDialog.reason.trim()) {
      toast.error("Reason is required");
      return;
    }

    switch (actionDialog.action) {
      case "ban":
        banMutation.mutate({
          userId: selectedUser.userId,
          reason: actionDialog.reason,
        });
        break;
      case "unban":
        unbanMutation.mutate(selectedUser.userId);
        break;
      case "suspend":
        suspendMutation.mutate({
          userId: selectedUser.userId,
          reason: actionDialog.reason,
        });
        break;
      case "unsuspend":
        unsuspendMutation.mutate(selectedUser.userId);
        break;
    }
  };

  const users = data?.data || [];
  const partnerServiceLocationsByUserId = new Map(
    users.map((user) => [
      user.userId,
      getPartnerServiceLocationGroups(user, locationsByWorkArea),
    ]),
  );
  const pagination = data?.pagination || {
    page: 1,
    limit: 20,
    total: 0,
    pages: 1,
  };

  const { data: registeredCountData } = useQuery({
    queryKey: ["users-registered-count", activeUserFilters],
    queryFn: () =>
      listUsers({
        ...activeUserFilters,
        page: 1,
        limit: 1,
      }),
    enabled: hasPermission("user.list") && isLoaded,
    retry: false,
  });

  const { data: verifiedCountData } = useQuery({
    queryKey: [
      "users-verified-count",
      { ...activeUserFilters, isAadhaarVerified: true },
    ],
    queryFn: () =>
      listUsers({
        ...activeUserFilters,
        isAadhaarVerified: true,
        page: 1,
        limit: 1,
      }),
    enabled: hasPermission("user.list") && isLoaded,
    retry: false,
  });

  const registeredInRange = registeredCountData?.pagination?.total ?? 0;
  const verifiedInRange = verifiedCountData?.pagination?.total ?? 0;
  const selectedRoleLabel =
    roleFilter === "empty"
      ? "users without a role"
      : roleFilter === "all"
        ? "users"
        : roleFilter === "both"
          ? "users with both roles"
          : roleFilter === "customer"
            ? "customers"
            : roleFilter === "helper"
              ? "helpers"
              : "partners";
  const registeredCountLabel = `Registered ${
    selectedRoleLabel
  }`;
  const verifiedCountLabel = `Aadhaar verified ${
    selectedRoleLabel
  }`;

  const handleExportUsers = async () => {
    setIsExporting(true);
    try {
      const allUsers = await listAllUsers(activeUserFilters);
      const headers = [
        "Name",
        "Mobile Number",
        "Email",
        "Roles",
        "Partner Skills",
        "Address",
        "Account Status",
        "Registration Date",
        "Aadhaar Verified",
        "Partner Application Status",
      ];
      const rows = allUsers.map((user) => [
        user.name,
        user.phone,
        user.email,
        getRoleLabel(user),
        getPartnerSkillsLabel(user),
        getUserAddress(user),
        user.status || (user.isActive === false ? "inactive" : "active"),
        formatRegistrationDate(user.createdAt),
        user.isAadhaarVerified ? "Yes" : "No",
        getPartnerApplicationStatus(user.partnerProfile?.status),
      ]);
      const csv = [headers, ...rows]
        .map((row) => row.map(escapeCsvCell).join(","))
        .join("\r\n");
      const blob = new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8;",
      });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      toast.success(`Exported ${allUsers.length.toLocaleString()} users`);
    } catch (exportError) {
      const message =
        exportError instanceof Error
          ? exportError.message
          : "Failed to export users";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  if (!hasPermission("user.list")) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">
          You don't have permission to view users.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Users</h1>
        <p className="mt-2 text-sm text-gray-600">
          Manage platform users and their accounts
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <CardTitle className="text-lg">Filters</CardTitle>
          <Button
            type="button"
            variant="outline"
            className="h-9 px-4"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setRoleFilter("customer");
              setLocationFilter("all");
              setAadhaarFilter("all");
              setRegistrationFilter("all");
              setCategoryFilter("all");
              setCityFilter("all");
              setZoneFilter("all");
              setAreaFilter("all");
              setNearbyTownFilter("all");
              setCreatedFrom("");
              setCreatedTo("");
              setPage(1);
              sessionStorage.removeItem("users_filters");
            }}
          >
            Reset
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="search"
                  placeholder="Search by name or email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Role</Label>
              <Select
                value={roleFilter}
                onValueChange={(value) => {
                  if (
                    value !== "customer" &&
                    value !== "helper" &&
                    value !== "partner" &&
                    value !== "all" &&
                    value !== "both" &&
                    value !== "empty"
                  ) return;
                  setRoleFilter(value);
                  setStatusFilter("all");
                  setZoneFilter("all");
                  setAreaFilter("all");
                  setNearbyTownFilter("all");
                  setPage(1);
                }}
              >
                <SelectTrigger id="role">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All users</SelectItem>
                  <SelectItem value="customer">Customer only</SelectItem>
                  <SelectItem value="partner">Partner only</SelectItem>
                  <SelectItem value="both">Both customer and partner</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="location-filter">Location</Label>
              <Select
                value={locationFilter}
                onValueChange={(value) => {
                  if (value !== "all" && value !== "missing" && value !== "has") return;
                  setLocationFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="location-filter">
                  <SelectValue placeholder="All locations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All locations</SelectItem>
                  <SelectItem value="missing">Missing location</SelectItem>
                  <SelectItem value="has">Has location</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="aadhaar">Aadhaar</Label>
              <Select
                value={aadhaarFilter}
                onValueChange={(value) => {
                  setAadhaarFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="aadhaar">
                  <SelectValue placeholder="All users" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All users</SelectItem>
                  <SelectItem value="verified">Aadhaar verified</SelectItem>
                  <SelectItem value="not_verified">Aadhaar not verified</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="registration">Registration</Label>
              <Select
                value={registrationFilter}
                onValueChange={(value) => {
                  if (
                    value !== "all" &&
                    value !== "complete" &&
                    value !== "incomplete"
                  ) {
                    return;
                  }
                  setRegistrationFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="registration">
                  <SelectValue placeholder="All registrations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All registrations</SelectItem>
                  <SelectItem value="complete">Complete</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {roleFilter !== "partner" && (
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select
                  value={statusFilter}
                  onValueChange={(value) => {
                    if (!USER_STATUS_FILTERS.includes(value)) return;
                    setStatusFilter(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger id="status">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                    <SelectItem value="banned">Banned</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="category">Category</Label>
              <Select
                value={categoryFilter}
                onValueChange={(value) => {
                  setCategoryFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="category">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categoryOptions.map((category) => (
                    <SelectItem key={category.value} value={category.value}>
                      {category.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="city">
                {isPartnerRole ? "Service City" : "City"}
              </Label>
              <Select
                value={selectedCityFilter}
                disabled={isLoadingCities || Boolean(locationCatalogError)}
                onValueChange={(value) => {
                  setCityFilter(value);
                  setZoneFilter("all");
                  setAreaFilter("all");
                  setNearbyTownFilter("all");
                  setPage(1);
                }}
              >
                <SelectTrigger id="city">
                  <SelectValue
                    placeholder={
                      isLoadingCities
                        ? "Loading cities..."
                        : locationCatalogError
                          ? "Cities unavailable"
                          : "All cities"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Cities</SelectItem>
                  {userFilterCities.map((city) => (
                    <SelectItem key={city.id} value={city.name}>
                      {formatLocationNameForDisplay(city.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {locationCatalogError && (
                <p className="text-sm text-red-600">
                  Failed to load cities: {locationCatalogError.message}
                </p>
              )}
            </div>
            {isPartnerRole &&
              selectedCityFilter !== "all" &&
              !isOutsideCityOnly &&
              partnerCityZones.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="zone">Operational Zone</Label>
                  <Select
                    value={zoneFilter}
                    onValueChange={(value) => {
                      setZoneFilter(value);
                      setAreaFilter("all");
                      setNearbyTownFilter("all");
                      setPage(1);
                    }}
                  >
                    <SelectTrigger id="zone">
                      <SelectValue placeholder="All operational zones" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All operational zones</SelectItem>
                      {partnerCityZones.map((zone) => (
                        <SelectItem key={zone.id} value={zone.id}>
                          {zone.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            {isPartnerRole &&
              selectedCityFilter !== "all" &&
              isPartnerAreaFilterVisible && (
                <div className="space-y-2">
                  <Label htmlFor="area">Service Area</Label>
                  <Select
                    value={areaFilter}
                    onValueChange={(value) => {
                      setAreaFilter(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger id="area">
                      <SelectValue placeholder="All service areas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All service areas</SelectItem>
                      {partnerAreaOptions.map((area) => (
                        <SelectItem key={area.id} value={area.id}>
                          {area.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            {isPartnerRole &&
              selectedCityFilter !== "all" &&
              (isOutsideCityOnly ? partnerCityTowns : partnerTownOptions).length > 0 &&
              (isOutsideCityOnly ||
                partnerCityZones.length === 0 ||
                Boolean(selectedPartnerZone)) && (
                <div className="space-y-2">
                  <Label htmlFor="nearbyTown">
                    {isOutsideCityOnly ? "Outside City" : "Nearby Town"}
                  </Label>
                  <Select
                    value={nearbyTownFilter}
                    onValueChange={(value) => {
                      setNearbyTownFilter(value);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger id="nearbyTown">
                      <SelectValue
                        placeholder={
                          isOutsideCityOnly
                            ? "All outside-city towns"
                            : "All nearby towns"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {isOutsideCityOnly
                          ? "All outside-city towns"
                          : "All nearby towns"}
                      </SelectItem>
                      {(isOutsideCityOnly ? partnerCityTowns : partnerTownOptions).map(
                        (town) => (
                          <SelectItem key={town.id} value={town.id}>
                            {town.name}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )}
            {!isPartnerRole && isHyderabadSelected && (
              <div className="space-y-2">
                <Label htmlFor="area">Hyderabad work area</Label>
                <Select
                  value={areaFilter}
                  disabled={isLoadingHyderabadAreas || Boolean(hyderabadAreasError)}
                  onValueChange={(value) => {
                    setAreaFilter(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger id="area">
                    <SelectValue
                      placeholder={
                        isLoadingHyderabadAreas
                          ? "Loading areas..."
                          : hyderabadAreasError
                            ? "Areas unavailable"
                            : "All sub-areas"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Hyderabad areas</SelectItem>
                    {hyderabadAreas.map((area) => (
                      <SelectItem key={area} value={area}>
                        {area}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {hyderabadAreasError && (
                  <p className="text-sm text-red-600">
                    Failed to load Hyderabad areas: {hyderabadAreasError.message}
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="createdFrom">Created from</Label>
              <Input
                id="createdFrom"
                type="date"
                value={createdFrom}
                onChange={(e) => {
                  setCreatedFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="createdTo">Created to</Label>
              <Input
                id="createdTo"
                type="date"
                value={createdTo}
                onChange={(e) => {
                  setCreatedTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-gray-600">
              {registeredCountLabel}
              {createdFrom || createdTo ? " in selected date range" : ""}
            </p>
            <p className="text-2xl font-semibold text-gray-900">
              {Number(registeredInRange).toLocaleString()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-gray-600">
              {verifiedCountLabel}
              {createdFrom || createdTo ? " in selected date range" : ""}
            </p>
            <p className="text-2xl font-semibold text-gray-900">
              {Number(verifiedInRange).toLocaleString()}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Users Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Users List</CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">
                {pagination.total} {pagination.total === 1 ? "user" : "users"}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportUsers}
                disabled={isExporting || isLoading || pagination.total === 0}
              >
                <Download className="mr-2 h-4 w-4" />
                {isExporting ? "Exporting..." : "Export CSV"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <TableSkeleton rows={5} />
          ) : !data || error || users.length === 0 ? (
            <div className="text-center py-8 text-gray-500">No users found</div>
          ) : (
            <>
              <div className="rounded-md border border-gray-200 overflow-x-auto">
                <Table className={showPartnerRegistrationProgress ? "min-w-[1450px]" : undefined}>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="hidden sm:table-cell">
                        User
                      </TableHead>
                      <TableHead className="sm:hidden">Details</TableHead>
                      <TableHead className="hidden md:table-cell">
                        Role
                      </TableHead>
                      <TableHead className="hidden md:table-cell">
                        Primary Skill
                      </TableHead>
                      <TableHead className="hidden md:table-cell">
                        {roleFilter === "partner"
                          ? "Service location"
                          : "City / District"}
                      </TableHead>
                      {showPartnerRegistrationProgress && (
                        <>
                          <TableHead>Stopped at</TableHead>
                          <TableHead>Progress</TableHead>
                          <TableHead>Pending</TableHead>
                        </>
                      )}
                      {registrationFilter !== "incomplete" && (
                        <TableHead className="hidden lg:table-cell">
                          Status
                        </TableHead>
                      )}
                      <TableHead className="hidden lg:table-cell">
                        Created
                      </TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((user) => {
                      const registrationProgress = showPartnerRegistrationProgress
                        ? getPartnerRegistrationProgress(user)
                        : null;
                      return (
                      <TableRow
                        key={user.userId}
                        className="cursor-pointer hover:bg-gray-50 transition-colors"
                        onClick={() =>
                          router.push(`/users/${encodeURIComponent(user.userId)}`)
                        }
                      >
                        <TableCell>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <div className="flex items-center gap-3">
                              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-yellow-100 text-yellow-700 font-medium">
                                {user.name?.charAt(0).toUpperCase() ||
                                  user.email.charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="font-medium text-gray-900 truncate">
                                  {user.name || "No name"}
                                </div>
                                <div className="text-sm text-gray-500 truncate">
                                  {user.email}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 sm:hidden">
                              <Badge variant={statusColors[user.status] as any}>
                                {user.status}
                              </Badge>
                              <Badge variant="outline">{getRoleLabel(user)}</Badge>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <Badge variant="outline">{getRoleLabel(user)}</Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm text-gray-500">
                          <span className="truncate max-w-[150px] sm:max-w-[200px] block font-medium text-gray-700">
                            {getPrimarySkillCategories(user) || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-sm text-gray-500">
                          {roleFilter === "partner" ? (
                            <div className="max-w-[260px] space-y-2 whitespace-normal">
                              {(partnerServiceLocationsByUserId.get(user.userId) ?? []).map(
                                (location, index) => (
                                  <div
                                    key={`${location.city}-${location.zone ?? "areas"}-${index}`}
                                  >
                                    <p className="font-medium text-gray-700">
                                      {formatLocationNameForDisplay(location.city)}
                                    </p>
                                    {location.zone && <p>{location.zone}</p>}
                                    {location.areas.length > 0 && (
                                      <p>
                                        {location.areas.slice(0, 2).join(", ")}
                                        {location.areas.length > 2 &&
                                          ` +${location.areas.length - 2} more`}
                                      </p>
                                    )}
                                  </div>
                                ),
                              )}
                              {partnerServiceLocationsByUserId.get(user.userId)
                                ?.length === 0 && "—"}
                            </div>
                          ) : (
                            getUserCityLabel(user)
                          )}
                        </TableCell>
                        {registrationProgress && (
                          <>
                            <TableCell className="whitespace-nowrap">
                              <Badge variant="outline">
                                {registrationProgress.stoppedAt}
                              </Badge>
                            </TableCell>
                            <TableCell className="min-w-[150px]">
                              {registrationProgress.isTracked ? (
                                <>
                                  <div
                                    className="flex items-center gap-1"
                                    aria-label={`Step ${registrationProgress.currentStep} of ${registrationProgress.totalSteps}`}
                                  >
                                    {PARTNER_REGISTRATION_PROGRESS_SEGMENTS
                                      .slice(0, registrationProgress.totalSteps)
                                      .map((segment) => (
                                      <span
                                        key={segment}
                                        className={`h-2 flex-1 rounded-full ${
                                          segment < registrationProgress.currentStep
                                            ? "bg-green-600"
                                            : "bg-gray-200"
                                        }`}
                                      />
                                      ))}
                                  </div>
                                  <span className="mt-1 block text-xs text-gray-500">
                                    {registrationProgress.currentStep} of {registrationProgress.totalSteps}
                                  </span>
                                </>
                              ) : (
                                <span className="text-sm text-gray-500">
                                  Unknown
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="min-w-[210px] text-sm text-gray-600">
                              {registrationProgress.pending.join(", ") || "—"}
                            </TableCell>
                          </>
                        )}
                        {registrationFilter !== "incomplete" && (
                          <TableCell className="hidden lg:table-cell">
                            <Badge variant={statusColors[user.status] as any}>
                              {user.status}
                            </Badge>
                          </TableCell>
                        )}
                        <TableCell className="hidden lg:table-cell text-sm text-gray-500">
                          {formatDate(user.createdAt)}
                        </TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link
                                  href={`/users/${encodeURIComponent(user.userId)}`}
                                >
                                  <Eye className="mr-2 h-4 w-4" />
                                  View Details
                                </Link>
                              </DropdownMenuItem>
                              {user.status === "banned" &&
                                hasPermission("user.unban") && (
                                  <DropdownMenuItem
                                    onClick={() => handleAction(user, "unban")}
                                  >
                                    <UserCheck className="mr-2 h-4 w-4" />
                                    Unban User
                                  </DropdownMenuItem>
                                )}
                              {user.status !== "banned" &&
                                hasPermission("user.ban") && (
                                  <DropdownMenuItem
                                    onClick={() => handleAction(user, "ban")}
                                    className="text-red-600"
                                  >
                                    <Ban className="mr-2 h-4 w-4" />
                                    Ban User
                                  </DropdownMenuItem>
                                )}
                              {user.status === "suspended" &&
                                hasPermission("user.unsuspend") && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleAction(user, "unsuspend")
                                    }
                                  >
                                    <UserCheck className="mr-2 h-4 w-4" />
                                    Unsuspend User
                                  </DropdownMenuItem>
                                )}
                              {user.status !== "suspended" &&
                                hasPermission("user.suspend") && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleAction(user, "suspend")
                                    }
                                    className="text-yellow-600"
                                  >
                                    <UserX className="mr-2 h-4 w-4" />
                                    Suspend User
                                  </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col sm:flex-row items-center justify-between mt-4 gap-4">
                <div className="flex items-center gap-2">
                  <p className="text-sm text-gray-600">Rows per page</p>
                  <Select
                    value={limit.toString()}
                    onValueChange={(value) => {
                      setLimit(Number(value));
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-8 w-[70px]">
                      <SelectValue placeholder={limit.toString()} />
                    </SelectTrigger>
                    <SelectContent side="top">
                      {[10, 20, 30, 40, 50].map((pageSize) => (
                        <SelectItem key={pageSize} value={pageSize.toString()}>
                          {pageSize}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-sm text-gray-600">
                    Showing {(page - 1) * limit + 1} to{" "}
                    {Math.min(page * limit, pagination.total)} of{" "}
                    {pagination.total} users
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(1)}
                      disabled={page === 1}
                    >
                      <ChevronsLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(page - 1)}
                      disabled={page === 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <div className="text-sm text-gray-600 px-2">
                      Page {page} of {pagination.pages}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(page + 1)}
                      disabled={page >= pagination.pages}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(pagination.pages)}
                      disabled={page >= pagination.pages}
                    >
                      <ChevronsRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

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
              {selectedUser && (
                <>
                  Are you sure you want to {actionDialog.action}{" "}
                  {selectedUser.name || selectedUser.email}?
                  {(actionDialog.action === "ban" ||
                    actionDialog.action === "suspend") && (
                    <span className="block mt-2 text-red-600">
                      This action requires a reason.
                    </span>
                  )}
                </>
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
    </div>
  );
}

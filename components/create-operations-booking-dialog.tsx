"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listUsers, getUser } from "@/lib/api/users";
import { createOperationsBooking, getOperationsBookingSlots } from "@/lib/api/operations-booking";
import {
  getGooglePlaceDetails,
  searchLocations,
  type GoogleLocationResult,
} from "@/lib/api/location-pricing";
import { listServiceCatalog, type CatalogService, type ServiceCategory } from "@/lib/api/services";
import { User } from "@/types";

type AddressOption = {
  ref: string;
  label: string;
  address: string;
  city: string;
  area?: string;
  state?: string;
  pinCode?: string;
  coordinates?: [number, number];
  isComplete: boolean;
  missingDetails: string[];
};

type CustomerLocation = {
  label?: string;
  address?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  postalCode?: string;
  coordinates?: [number, number];
  addressDetails?: {
    doorNo?: string;
    landmark?: string;
    area?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    postalCode?: string;
  };
};

type OneTimeAddressInput = {
  address: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  coordinates?: [number, number];
};

const EMPTY_SERVICE_CATALOG: ServiceCategory[] = [];
const EMPTY_ONE_TIME_ADDRESS: OneTimeAddressInput = {
  address: "",
  area: "",
  city: "",
  state: "",
  pinCode: "",
};

function makeAttemptId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function formatAddress(address: AddressOption): string {
  return [address.address, address.area, address.city, address.state, address.pinCode]
    .filter(Boolean)
    .join(", ");
}

function resolveLocationParts(
  address: string,
  source: CustomerLocation,
): { city: string; pinCode: string } {
  const details = source.addressDetails || {};
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  const pinFromAddress = parts.find((part) => /^\d{6}$/.test(part)) || "";
  let city = String(source.city || details.city || "").trim();
  let pinCode = String(
    source.pinCode || details.pinCode || source.postalCode || details.postalCode || "",
  ).trim();

  if (/^\d{6}$/.test(city)) {
    if (!pinCode) pinCode = city;
    city = "";
  }
  if (!/^\d{6}$/.test(pinCode) && pinFromAddress) pinCode = pinFromAddress;
  if (!/^\d{6}$/.test(pinCode)) pinCode = "";

  const cityParts = parts
    .map((part) => part.replace(/\b\d{6}\b/g, "").trim())
    .filter((part) => part && !part.includes("+"));
  const inferredCity =
    cityParts.length >= 3
      ? cityParts[cityParts.length - 3]
      : cityParts.length >= 2
        ? cityParts[cityParts.length - 2]
        : cityParts[0] || "";
  if (
    !city ||
    (cityParts.length > 0 &&
      !parts.some((part) => part.toLowerCase() === city.toLowerCase()))
  ) {
    city = inferredCity || String(details.area || "").trim();
  }

  return { city, pinCode };
}

function toAddressOption(source: CustomerLocation | undefined, ref: string, label: string): AddressOption | null {
  if (!source) return null;
  const details = source.addressDetails || {};
  const address = String(
    source.address ||
    [details.doorNo, details.landmark, details.area].filter(Boolean).join(", "),
  ).trim();
  if (!address) return null;
  const { city, pinCode } = resolveLocationParts(address, source);
  const missingDetails = [
    ...(!city ? ["city"] : []),
  ];
  const coordinates = Array.isArray(source.coordinates) && source.coordinates.length === 2
    ? [Number(source.coordinates[0]), Number(source.coordinates[1])] as [number, number]
    : undefined;
  return {
    ref,
    label,
    address,
    city,
    area: String(details.area || "").trim() || undefined,
    state: String(source.state || details.state || "").trim() || undefined,
    pinCode: pinCode || undefined,
    coordinates,
    isComplete: missingDetails.length === 0,
    missingDetails,
  };
}

function localDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getServiceDisplayName(categorySlug: string, name: string): string {
  if (categorySlug !== "hourly-helper") return name;
  return name.replace(/^Helper(?=\s|$)/i, "ExtraHand Assist");
}

export function CreateOperationsBookingDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<User | null>(null);
  const [addressRef, setAddressRef] = useState("");
  const [newAddress, setNewAddress] = useState<OneTimeAddressInput>({
    ...EMPTY_ONE_TIME_ADDRESS,
  });
  const [locationSearch, setLocationSearch] = useState("");
  const [debouncedLocationSearch, setDebouncedLocationSearch] = useState("");
  const [selectedMapLocation, setSelectedMapLocation] = useState<GoogleLocationResult | null>(null);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [serviceSearch, setServiceSearch] = useState("");
  const [servicesOpen, setServicesOpen] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(localDateString);
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [razorpayPaymentId, setRazorpayPaymentId] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [checkoutAttemptId, setCheckoutAttemptId] = useState(makeAttemptId);

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedLocationSearch(locationSearch.trim()),
      300,
    );
    return () => clearTimeout(timer);
  }, [locationSearch]);

  const customerSearchQuery = useQuery({
    queryKey: ["operations-booking-customers", customerSearch],
    queryFn: async () => {
      const response = await listUsers({
        role: "Customer",
        status: "active",
        search: customerSearch.trim(),
        page: 1,
        limit: 20,
      });
      if (!response?.success || !Array.isArray(response.data)) {
        throw new Error(response?.error || "Failed to search customers");
      }
      return response.data;
    },
    enabled: open && customerSearch.trim().length >= 2 && !selectedCustomer,
    staleTime: 15_000,
    retry: false,
  });

  const selectedCustomerId = selectedCustomer
    ? String(selectedCustomer.uid || selectedCustomer.profileId || selectedCustomer._id || selectedCustomer.userId)
    : "";
  const customerProfileQuery = useQuery({
    queryKey: ["operations-booking-customer", selectedCustomerId],
    queryFn: async () => (await getUser(selectedCustomerId)).data,
    enabled: open && Boolean(selectedCustomerId),
    retry: false,
  });

  const serviceCatalogQuery = useQuery({
    queryKey: ["operations-booking-service-catalog"],
    queryFn: listServiceCatalog,
    enabled: open,
    staleTime: 60_000,
    retry: false,
  });

  const addressOptions = useMemo(() => {
    const customer = customerProfileQuery.data;
    if (!customer) return [];
    const options: AddressOption[] = [];
    (customer.savedAddresses || []).forEach((address, index) => {
      const ref = `saved:${index}`;
      const label = address?.label || `Saved location ${index + 1}`;
      const option = toAddressOption(address, ref, label);
      options.push(
        option || {
          ref,
          label,
          address: "Address details missing",
          city: "",
          isComplete: false,
          missingDetails: ["address details", "city", "six-digit PIN code"],
        },
      );
    });
    const home = toAddressOption(customer.homeLocation, "home", "Home location");
    const current = toAddressOption(customer.location, "current", "Current location");
    if (home) options.push(home);
    if (current) options.push(current);
    return options;
  }, [customerProfileQuery.data]);

  const isNewAddressSelected =
    addressRef === "new" ||
    (!customerProfileQuery.isLoading &&
      !customerProfileQuery.isError &&
      Boolean(selectedCustomer) &&
      addressOptions.length === 0);
  const mapLocationSearchQuery = useQuery({
    queryKey: ["operations-booking-map-location", debouncedLocationSearch],
    queryFn: async () => {
      const response = await searchLocations(debouncedLocationSearch);
      if (!response?.success || !Array.isArray(response.data)) {
        throw new Error(response?.error || "Failed to search map locations");
      }
      return response.data;
    },
    enabled:
      open &&
      isNewAddressSelected &&
      !selectedMapLocation &&
      debouncedLocationSearch.length >= 2,
    retry: false,
  });
  const mapLocationDetailsMutation = useMutation({
    mutationFn: async (location: GoogleLocationResult) => {
      const response = await getGooglePlaceDetails(location.placeId);
      if (!response?.success || !response.data) {
        throw new Error(response?.error || "Failed to fetch the selected map location");
      }
      return { suggestion: location, details: response.data };
    },
    onSuccess: ({ suggestion, details }) => {
      const address = details.formattedAddress || details.address || suggestion.address;
      setSelectedMapLocation({
        ...suggestion,
        ...details,
        name: details.name || suggestion.name,
        address,
        formattedAddress: address,
      });
      setNewAddress({
        address,
        area: details.area || "",
        city: details.city || "",
        state: details.state || "",
        pinCode: details.pincode || "",
        coordinates: details.coordinates,
      });
      setLocationSearch("");
      setSelectedSlotId("");
      refreshAttempt();
    },
    onError: (error: Error) =>
      toast.error(error.message || "Failed to fetch the selected map location"),
  });
  const oneTimeAddressOption =
    isNewAddressSelected
    ? toAddressOption(
        {
          address: newAddress.address,
          city: newAddress.city,
          state: newAddress.state,
          pinCode: newAddress.pinCode,
          coordinates: newAddress.coordinates,
          addressDetails: { area: newAddress.area },
        },
        "new",
        "Address for this booking",
      )
    : null;
  const selectedAddress =
    (oneTimeAddressOption?.isComplete ? oneTimeAddressOption : null) ||
    addressOptions.find((address) => address.ref === addressRef && address.isComplete);
  const selectedCustomerProfileId = String(
    customerProfileQuery.data?._id || selectedCustomer?.profileId || selectedCustomer?._id || "",
  );
  const catalog = serviceCatalogQuery.data || EMPTY_SERVICE_CATALOG;
  const serviceOptions = useMemo(() => {
    return catalog.flatMap((category: ServiceCategory) =>
      (category.services || [])
        .filter((service: CatalogService) => service.isActive)
        .map((service: CatalogService) => ({
          categorySlug: category.slug,
          categoryName: category.name,
          service,
          displayName: getServiceDisplayName(category.slug, service.name),
          key: `${category.slug}::${service.slug}`,
          price: service.offerPrice > 0 ? service.offerPrice : service.basePrice,
        })),
    );
  }, [catalog]);
  const selectedServiceOptions = serviceOptions.filter((option) => selectedServices.includes(option.key));
  const normalizedServiceSearch = serviceSearch.trim().toLowerCase();
  const visibleServiceOptions = serviceOptions.filter((option) =>
    !normalizedServiceSearch ||
    option.displayName.toLowerCase().includes(normalizedServiceSearch) ||
    option.categoryName.toLowerCase().includes(normalizedServiceSearch),
  );
  const totalDuration = selectedServiceOptions.reduce(
    (sum, option) => sum + Math.max(0, Number(option.service.durationMinutes) || 0),
    0,
  );
  const selectedSlotQuery = useQuery({
    queryKey: [
      "operations-booking-slots",
      scheduledDate,
      selectedAddress?.city,
      selectedAddress?.area,
      selectedAddress?.address,
      selectedAddress?.coordinates?.[0],
      selectedAddress?.coordinates?.[1],
      totalDuration,
      selectedServices,
    ],
    queryFn: () =>
      getOperationsBookingSlots({
        date: scheduledDate,
        city: selectedAddress!.city,
        durationMinutes: Math.max(totalDuration, 30),
        area: selectedAddress!.area,
        serviceArea: selectedAddress!.area,
        serviceAddress: selectedAddress!.address,
        state: selectedAddress!.state,
        lat: selectedAddress!.coordinates?.[1],
        lng: selectedAddress!.coordinates?.[0],
      }),
    enabled: open && Boolean(selectedAddress && selectedServices.length && scheduledDate),
    retry: false,
  });
  const availableSlots = (selectedSlotQuery.data || []).filter((slot) => slot.available);
  const selectedSlot = availableSlots.find((slot) => slot.id === selectedSlotId);

  const createMutation = useMutation({
    mutationFn: createOperationsBooking,
    onSuccess: (response) => {
      const taskCount = response.data?.tasks.length || 0;
      const paymentNote = razorpayPaymentId.trim()
        ? " Payment linked and verified."
        : " Payment can be linked later from the task row.";
      toast.success(
        `Booking created for ${selectedCustomer?.name || "customer"} (${taskCount} service${taskCount === 1 ? "" : "s"}).${paymentNote}`,
      );
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      resetForm();
    },
    onError: (error: Error) => toast.error(error.message || "Failed to create booking"),
  });

  function resetForm() {
    setOpen(false);
    setCustomerSearch("");
    setSelectedCustomer(null);
    setAddressRef("");
    resetOneTimeAddress();
    setSelectedServices([]);
    setServiceSearch("");
    setServicesOpen(false);
    setScheduledDate(localDateString());
    setSelectedSlotId("");
    setRazorpayPaymentId("");
    setCouponApplied(false);
    setCheckoutAttemptId(makeAttemptId());
  }

  function refreshAttempt() {
    setCheckoutAttemptId(makeAttemptId());
  }

  function resetOneTimeAddress() {
    setNewAddress({ ...EMPTY_ONE_TIME_ADDRESS });
    setLocationSearch("");
    setDebouncedLocationSearch("");
    setSelectedMapLocation(null);
  }

  function updateNewAddressField(
    field: "address" | "area" | "city" | "state" | "pinCode",
    value: string,
  ) {
    setNewAddress((current) => ({
      ...current,
      [field]: value,
      ...(field === "address" ? {} : { coordinates: undefined }),
    }));
    if (field !== "address") setSelectedMapLocation(null);
    setSelectedSlotId("");
    refreshAttempt();
  }

  function toggleService(key: string) {
    setSelectedServices((current) =>
      current.includes(key) ? current.filter((value) => value !== key) : [...current, key],
    );
    setSelectedSlotId("");
    refreshAttempt();
  }

  function submit() {
    if (!selectedCustomer || !selectedAddress || !selectedSlot || !selectedServices.length) return;
    createMutation.mutate({
      customerProfileId: selectedCustomerProfileId,
      ...(selectedAddress.ref === "new"
        ? { newAddress }
        : { addressRef: selectedAddress.ref }),
      items: selectedServiceOptions.map((option) => ({
        skuSlug: option.service.slug,
        categorySlug: option.categorySlug,
      })),
      scheduledDate,
      scheduledTimeStart: selectedSlot.startTime,
      scheduledTimeEnd: selectedSlot.endTime,
      timeSlot: selectedSlot.timeSlot,
      ...(razorpayPaymentId.trim()
        ? {
            paymentReference: razorpayPaymentId.trim(),
            couponApplied,
          }
        : {}),
      checkoutAttemptId,
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="mr-2 h-4 w-4" />
        Create booking
      </Button>
      <Dialog open={open} onOpenChange={(value) => value ? setOpen(true) : resetForm()}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create a customer booking</DialogTitle>
            <DialogDescription>
              Book one or more services for a customer. Any linked payment is verified against the customer and the GST-inclusive booking total.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="operations-customer-search">Customer</Label>
              {selectedCustomer ? (
                <div className="flex items-center justify-between rounded-md border bg-gray-50 px-3 py-2 text-sm">
                  <span>{selectedCustomer.name} · {selectedCustomer.phone || selectedCustomer.email}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedCustomer(null);
                      setAddressRef("");
                      resetOneTimeAddress();
                      setSelectedSlotId("");
                      refreshAttempt();
                    }}
                  >
                    Change
                  </Button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                    <Input
                      id="operations-customer-search"
                      className="pl-9"
                      placeholder="Search by name, phone, or email"
                      value={customerSearch}
                      onChange={(event) => {
                        setCustomerSearch(event.target.value);
                        refreshAttempt();
                      }}
                    />
                  </div>
                  {customerSearch.trim().length >= 2 && (
                    <div className="max-h-40 overflow-y-auto rounded-md border">
                      {customerSearchQuery.isLoading ? (
                        <p className="p-3 text-sm text-gray-500">Searching customers…</p>
                      ) : customerSearchQuery.isError ? (
                        <p role="alert" className="p-3 text-sm text-red-600">
                          {(customerSearchQuery.error as Error).message}
                        </p>
                      ) : customerSearchQuery.data?.length ? (
                        customerSearchQuery.data.map((customer) => (
                          <button
                            type="button"
                            key={customer.profileId || customer._id || customer.userId}
                            className="block w-full border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-gray-50"
                            onClick={() => {
                              setSelectedCustomer(customer);
                              setCustomerSearch("");
                              setAddressRef("");
                              resetOneTimeAddress();
                              setSelectedSlotId("");
                              refreshAttempt();
                            }}
                          >
                            <span className="font-medium">{customer.name}</span>
                            <span className="ml-2 text-gray-500">{customer.phone || customer.email}</span>
                          </button>
                        ))
                      ) : (
                        <p className="p-3 text-sm text-gray-500">No active customers found.</p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {selectedCustomer && (
              <div className="space-y-2">
                <Label htmlFor="operations-address">Customer location</Label>
                {customerProfileQuery.isLoading ? (
                  <p className="text-sm text-gray-500">Loading saved locations…</p>
                ) : customerProfileQuery.isError ? (
                  <p role="alert" className="text-sm text-red-600">
                    {(customerProfileQuery.error as Error).message}
                  </p>
                ) : (
                  <>
                    {addressOptions.length ? (
                      <select
                        id="operations-address"
                        className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm"
                        value={isNewAddressSelected ? "new" : addressRef}
                        onChange={(event) => {
                          const nextAddressRef = event.target.value;
                          setAddressRef(nextAddressRef);
                          if (nextAddressRef === "new") resetOneTimeAddress();
                          setSelectedSlotId("");
                          refreshAttempt();
                        }}
                      >
                        <option value="">Select a saved customer location</option>
                        {addressOptions.map((address) => (
                          <option
                            key={address.ref}
                            value={address.ref}
                            disabled={!address.isComplete}
                          >
                            {address.label} — {formatAddress(address)}
                            {!address.isComplete
                              ? ` — Missing ${address.missingDetails.join(" and ")}`
                              : ""}
                          </option>
                        ))}
                        <option value="new">Add address for this booking</option>
                      </select>
                    ) : (
                      <p className="text-sm text-amber-700">
                        This customer has no complete saved locations. Enter an address for this booking.
                      </p>
                    )}
                    {isNewAddressSelected && (
                      <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor="operations-map-location">Search location on map</Label>
                          {selectedMapLocation ? (
                            <div className="flex items-center justify-between gap-3 rounded-md border bg-gray-50 px-3 py-2">
                              <div className="flex min-w-0 items-start gap-2">
                                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">
                                    {selectedMapLocation.name}
                                  </p>
                                  <p className="text-xs text-gray-500">
                                    {selectedMapLocation.formattedAddress || selectedMapLocation.address}
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  resetOneTimeAddress();
                                  setSelectedSlotId("");
                                  refreshAttempt();
                                }}
                              >
                                Change
                              </Button>
                            </div>
                          ) : (
                            <>
                              <div className="relative">
                                <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                                <Input
                                  id="operations-map-location"
                                  className="pl-9"
                                  value={locationSearch}
                                  onChange={(event) => setLocationSearch(event.target.value)}
                                  placeholder="Type an address, area, or landmark"
                                  autoComplete="off"
                                />
                              </div>
                              {locationSearch.trim().length >= 2 &&
                                locationSearch.trim() === debouncedLocationSearch && (
                                  <div className="max-h-44 overflow-y-auto rounded-md border bg-white">
                                    {mapLocationSearchQuery.isLoading ? (
                                      <p className="p-3 text-sm text-gray-500">
                                        Searching map locations…
                                      </p>
                                    ) : mapLocationSearchQuery.isError ? (
                                      <p role="alert" className="p-3 text-sm text-red-600">
                                        {(mapLocationSearchQuery.error as Error).message}
                                      </p>
                                    ) : mapLocationSearchQuery.data?.length ? (
                                      mapLocationSearchQuery.data.map((location) => (
                                        <button
                                          key={location.placeId}
                                          type="button"
                                          className="block w-full border-b px-3 py-2 text-left last:border-b-0 hover:bg-gray-50 disabled:opacity-60"
                                          disabled={mapLocationDetailsMutation.isPending}
                                          onClick={() => mapLocationDetailsMutation.mutate(location)}
                                        >
                                          <span className="block text-sm font-medium">
                                            {location.name}
                                          </span>
                                          <span className="block text-xs text-gray-500">
                                            {location.address}
                                          </span>
                                        </button>
                                      ))
                                    ) : (
                                      <p className="p-3 text-sm text-gray-500">
                                        No map locations found.
                                      </p>
                                    )}
                                  </div>
                                )}
                              {mapLocationDetailsMutation.isPending && (
                                <p className="flex items-center gap-2 text-xs text-gray-500">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Fetching address details…
                                </p>
                              )}
                              <p className="text-xs text-gray-500">
                                Select a Google Maps result to fill the address, locality, city, and state. PIN code is optional.
                              </p>
                            </>
                          )}
                        </div>
                        <div className="space-y-1 sm:col-span-2">
                          <Label htmlFor="operations-new-address">Address</Label>
                          <Input
                            id="operations-new-address"
                            value={newAddress.address}
                            onChange={(event) =>
                              updateNewAddressField("address", event.target.value)
                            }
                            placeholder="House/flat, street"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="operations-new-area">Area / locality</Label>
                          <Input
                            id="operations-new-area"
                            value={newAddress.area}
                            onChange={(event) =>
                              updateNewAddressField("area", event.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="operations-new-city">City</Label>
                          <Input
                            id="operations-new-city"
                            value={newAddress.city}
                            onChange={(event) =>
                              updateNewAddressField("city", event.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="operations-new-state">State</Label>
                          <Input
                            id="operations-new-state"
                            value={newAddress.state}
                            onChange={(event) =>
                              updateNewAddressField("state", event.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="operations-new-pincode">PIN code (optional)</Label>
                          <Input
                            id="operations-new-pincode"
                            inputMode="numeric"
                            maxLength={6}
                            value={newAddress.pinCode}
                            onChange={(event) =>
                              updateNewAddressField("pinCode", event.target.value)
                            }
                          />
                          {newAddress.pinCode && !/^\d{6}$/.test(newAddress.pinCode) && (
                            <p role="alert" className="text-xs text-red-600">
                              Enter a valid 6-digit PIN code.
                            </p>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 sm:col-span-2">
                          This address will be used for this booking only and won’t change the customer’s saved profile locations.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Services</Label>
              {serviceCatalogQuery.isLoading ? (
                <p className="text-sm text-gray-500">Loading services…</p>
              ) : serviceCatalogQuery.isError ? (
                <p role="alert" className="text-sm text-red-600">
                  {(serviceCatalogQuery.error as Error).message}
                </p>
              ) : (
                <div className="relative">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-between font-normal"
                    aria-expanded={servicesOpen}
                    onClick={() => setServicesOpen((current) => !current)}
                  >
                    <span>
                      {selectedServiceOptions.length
                        ? `${selectedServiceOptions.length} service${selectedServiceOptions.length === 1 ? "" : "s"} selected`
                        : "Search and select services"}
                    </span>
                    <Search className="h-4 w-4 text-gray-400" />
                  </Button>
                  {servicesOpen && (
                    <div className="absolute z-20 mt-1 w-full rounded-md border bg-white p-2 shadow-lg">
                      <Input
                        autoFocus
                        aria-label="Search services"
                        placeholder="Search by service or category"
                        value={serviceSearch}
                        onChange={(event) => setServiceSearch(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") setServicesOpen(false);
                        }}
                      />
                      <div className="mt-2 max-h-56 space-y-3 overflow-y-auto">
                        {catalog.filter((category) => category.isActive).map((category) => {
                          const categoryServices = visibleServiceOptions.filter(
                            (option) => option.categorySlug === category.slug,
                          );
                          if (!categoryServices.length) return null;
                          return (
                            <section key={category.slug}>
                              <h3 className="mb-1 text-sm font-semibold">{category.name}</h3>
                              <div className="space-y-1">
                                {categoryServices.map((option) => (
                                  <label key={option.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-gray-50">
                                    <input
                                      type="checkbox"
                                      checked={selectedServices.includes(option.key)}
                                      onChange={() => toggleService(option.key)}
                                    />
                                    <span className="flex-1">{option.displayName}</span>
                                    <span className="text-gray-500">
                                      ₹{Number(option.price || 0).toLocaleString("en-IN")} · {option.service.durationMinutes} min
                                    </span>
                                  </label>
                                ))}
                              </div>
                            </section>
                          );
                        })}
                        {visibleServiceOptions.length === 0 && (
                          <p className="px-2 py-3 text-sm text-gray-500">No services match that search.</p>
                        )}
                      </div>
                      <div className="mt-2 flex justify-end border-t pt-2">
                        <Button type="button" size="sm" onClick={() => setServicesOpen(false)}>
                          Done
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {selectedServiceOptions.length > 0 && (
                <p className="text-xs text-gray-500">
                  Package subtotal: ₹{selectedServiceOptions.reduce((sum, option) => sum + Number(option.price || 0), 0).toLocaleString("en-IN")}. Final payment validation also includes server-calculated fees and taxes.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="operations-date">Booking date</Label>
                <Input
                  id="operations-date"
                  type="date"
                  min={localDateString()}
                  value={scheduledDate}
                  onChange={(event) => {
                    setScheduledDate(event.target.value);
                    setSelectedSlotId("");
                    refreshAttempt();
                  }}
                  disabled={!selectedAddress || !selectedServices.length}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="operations-slot">Available time slot</Label>
                <select
                  id="operations-slot"
                  className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm disabled:bg-gray-100"
                  value={selectedSlotId}
                  onChange={(event) => {
                    setSelectedSlotId(event.target.value);
                    refreshAttempt();
                  }}
                  disabled={!selectedAddress || !selectedServices.length || selectedSlotQuery.isLoading}
                >
                  <option value="">
                    {selectedSlotQuery.isLoading ? "Loading available slots…" : "Select an available slot"}
                  </option>
                  {availableSlots.map((slot) => (
                    <option key={slot.id} value={slot.id}>{slot.label}</option>
                  ))}
                </select>
                {selectedSlotQuery.isError && (
                  <p role="alert" className="text-xs text-red-600">
                    {(selectedSlotQuery.error as Error).message}
                  </p>
                )}
                {!selectedSlotQuery.isLoading && selectedAddress && selectedServices.length > 0 && !availableSlots.length && !selectedSlotQuery.isError && (
                  <p className="text-xs text-amber-700">No available slots for this date and service duration.</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="operations-payment-id">Razorpay payment ID or Payins escrow ID (optional)</Label>
              <Input
                id="operations-payment-id"
                placeholder="pay_... or escrow_..."
                value={razorpayPaymentId}
                onChange={(event) => {
                  setRazorpayPaymentId(event.target.value);
                  if (!event.target.value.trim()) setCouponApplied(false);
                  refreshAttempt();
                }}
              />
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  className="accent-amber-600"
                  checked={couponApplied}
                  disabled={!razorpayPaymentId.trim()}
                  onChange={(event) => setCouponApplied(event.target.checked)}
                />
                Coupon applied to the original payment
              </label>
              <p className="text-xs text-gray-500">
                If selected, the source escrow and original coupon redemption must verify. Payment amount is checked against the GST-inclusive booking total.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={resetForm} disabled={createMutation.isPending}>Cancel</Button>
            <Button
              onClick={submit}
              disabled={
                createMutation.isPending ||
                !selectedCustomer ||
                !selectedCustomerProfileId ||
                !selectedAddress ||
                !selectedServices.length ||
                !scheduledDate ||
                !selectedSlot
              }
            >
              {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create booking
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

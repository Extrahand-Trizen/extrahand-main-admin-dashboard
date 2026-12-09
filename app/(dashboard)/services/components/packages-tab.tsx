"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createSkuContent,
  listOperationalSkus,
  listServiceContent,
  listSkuContent,
  updateOperationalSkuOffer,
  updateSkuContent,
  deleteSkuContent,
  type OperationalSku,
  type ServiceContent,
  type SkuContent,
} from "@/lib/api/coupon-management";
import { createCatalogService, listServiceCatalog, type ServiceCategory } from "@/lib/api/services";
import { Field, FormDialog, Notice, Pager, PanelHeader, StatusBadge, fieldClass, textareaClass } from "../../coupons/components/shared";

type PackageForm = {
  categorySlug: string;
  skuSlug: string;
  displayName: string;
  shortDescription: string;
  longDescription: string;
  includesText: string;
  excludesText: string;
  sortOrder: string;
  isActive: boolean;
  originalPrice: string;
  offerDiscountType: "percent" | "flat";
  offerDiscountValue: string;
  isOfferActive: boolean;
  isFeaturedOnHome: boolean;
  featuredSortOrder: string;
  durationMinutes: string;
  visitCount: string;
  validityDays: string;
  minimumGapDays: string;
  reschedulingCutoffHours: string;
  allDaysPrice: string;
  samePartnerPreference: boolean;
  expiryPolicyText: string;
  cancellationPolicyText: string;
};
const emptyForm = (categorySlug = "full-house", visitCount = "1"): PackageForm => ({
  categorySlug, skuSlug: "", displayName: "", shortDescription: "", longDescription: "",
  includesText: "", excludesText: "", sortOrder: "0", isActive: true, originalPrice: "0",
  offerDiscountType: "percent", offerDiscountValue: "0", isOfferActive: false, durationMinutes: "30",
  isFeaturedOnHome: false, featuredSortOrder: "0",
  visitCount, validityDays: "30", minimumGapDays: "0",
  reschedulingCutoffHours: "24", allDaysPrice: "0", samePartnerPreference: false,
  expiryPolicyText: getDefaultExpiryPolicy("30"),
  cancellationPolicyText: "Completed visits cannot be cancelled. Unused visits follow the standard cancellation policy.",
});
function getDefaultExpiryPolicy(validityDays: string): string {
  const days = Number(validityDays);
  const period = Number.isFinite(days) && days > 0
    ? `${days} ${days === 1 ? "day" : "days"}`
    : "the package validity period";
  return `Use all visits within ${period} of purchase. Unused visits expire after this period.`;
}
const linesToArray = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
const toPackageSlug = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
function resolvePartnerCategoryId(categorySlug: string): string | undefined {
  const slug = categorySlug.toLowerCase();
  if (
    ["full-house", "home-cleaning", "bathroom", "kitchen", "sofa", "mattress", "window-glass"]
      .some((value) => slug.includes(value))
  ) return "cleaning";
  if (slug.includes("ac-") || slug.includes("air-condition")) return "ac_service";
  if (slug.includes("appliance")) return "appliance_repair";
  if (slug.includes("plumb") || slug.includes("basin") || slug.includes("bath-shower")) {
    return "plumbing";
  }
  if (slug.includes("car-wash") || slug.includes("car-clean")) return "car_wash";
  if (slug.includes("laundry") || slug.includes("ironing")) return "laundry";
  if (slug.includes("pest")) return "pest_control";
  if (slug.includes("paint")) return "painting";
  if (slug.includes("beauty") || slug.includes("grooming")) return "beauty_services";
  return undefined;
}

type PackagesTabProps = {
  mode?: "standard" | "maintenance";
};

export default function PackagesTab({ mode = "standard" }: PackagesTabProps) {
  const isMaintenanceMode = mode === "maintenance";
  const [rows, setRows] = useState<SkuContent[]>([]);
  const [operational, setOperational] = useState<OperationalSku[]>([]);
  const [services, setServices] = useState<ServiceContent[]>([]);
  const [catalogRows, setCatalogRows] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editing, setEditing] = useState<SkuContent | null>(null);
  const [form, setForm] = useState<PackageForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [serviceSearch, setServiceSearch] = useState("");
  const [serviceSelectOpen, setServiceSelectOpen] = useState(false);

  const operationalMap = useMemo(() => new Map(operational.map((row) => [`${row.categorySlug}::${row.slug}`, row])), [operational]);
  const serviceLabel = useMemo(() => {
    const map = new Map<string, string>([
      ["hourly-helper", "Hourly Based Services (All Durations)"], ["hourly-1h", "Hourly Helper · 1 hour"],
      ["hourly-1-5h", "Hourly Helper · 1.5 hours"], ["hourly-2h", "Hourly Helper · 2 hours"],
      ["hourly-3h", "Hourly Helper · 3 hours"], ["hourly-4h", "Hourly Helper · 4 hours"],
      ["full-house", "Full House Cleaning"], ["bathroom", "Bathroom Cleaning"], ["kitchen", "Kitchen Cleaning"],
      ["sofa", "Sofa Cleaning"], ["mattress", "Mattress Cleaning"], ["window-glass", "Window & Glass Cleaning"],
      ["ac-services", "AC Services"], ["appliance-repair", "Appliance Repair"], ["womens-beauty", "Women's Beauty"],
      ["womens-hair", "Women's Hair"], ["mens-grooming", "Men's Grooming"], ["massage", "Massage"],
    ]);
    for (const service of services) map.set(service.categorySlug, service.title);
    for (const row of operational) if (!map.has(row.categorySlug)) map.set(row.categorySlug, row.categorySlug);
    for (const row of rows) if (!map.has(row.categorySlug)) map.set(row.categorySlug, row.categorySlug);
    return map;
  }, [operational, rows, services]);
  const serviceOptions = useMemo(() => [...serviceLabel.entries()].map(([slug, label]) => ({ slug, label })).sort((a, b) => a.label.localeCompare(b.label)), [serviceLabel]);
  const filteredServiceOptions = useMemo(() => {
    const search = serviceSearch.trim().toLowerCase();
    if (!search) return serviceOptions;
    return serviceOptions.filter((option) =>
      `${option.label} ${option.slug}`.toLowerCase().includes(search),
    );
  }, [serviceOptions, serviceSearch]);
  const selectedServiceLabel =
    serviceOptions.find((option) => option.slug === form?.categorySlug)?.label || "";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [skuRows, operationalRows, serviceRows, catalogRows] = await Promise.all([
        listSkuContent(),
        listOperationalSkus(),
        listServiceContent(),
        listServiceCatalog(),
      ]);
      setRows(skuRows);
      setOperational(operationalRows);
      setServices(serviceRows);
      setCatalogRows(catalogRows);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load packages");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const visibleRows = useMemo(
    () => rows.filter((row) => (Number(row.packageConfig?.visitCount || 1) > 1) === isMaintenanceMode),
    [isMaintenanceMode, rows],
  );
  const filtered = useMemo(() => {
    const ordered = [...visibleRows].sort((a, b) => (serviceLabel.get(a.categorySlug) || a.categorySlug).localeCompare(serviceLabel.get(b.categorySlug) || b.categorySlug) || a.displayName.localeCompare(b.displayName));
    const q = query.trim().toLowerCase();
    return q ? ordered.filter((row) => [row.displayName, row.skuSlug, row.categorySlug, serviceLabel.get(row.categorySlug)].join(" ").toLowerCase().includes(q)) : ordered;
  }, [query, serviceLabel, visibleRows]);
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);
  const closeForm = () => { setForm(null); setEditing(null); setFormError(null); };
  const openNew = () => { setEditing(null); setForm(emptyForm(serviceOptions[0]?.slug || "full-house", isMaintenanceMode ? "2" : "1")); setFormError(null); };
  const openEdit = (row: SkuContent) => {
    const pricing = operationalMap.get(`${row.categorySlug}::${row.skuSlug}`);
    setEditing(row);
    setForm({
      categorySlug: row.categorySlug, skuSlug: row.skuSlug, displayName: row.displayName,
      shortDescription: row.shortDescription || "", longDescription: row.longDescription || "",
      includesText: (row.includes || []).join("\n"), excludesText: (row.excludes || []).join("\n"),
      isFeaturedOnHome: row.isFeaturedOnHome === true,
      featuredSortOrder: String(row.featuredSortOrder ?? 0),
      sortOrder: String(row.sortOrder ?? 0), isActive: row.isActive,
      originalPrice: String(pricing?.basePrice ?? 0), offerDiscountType: pricing?.pricing?.offerDiscountType || "percent",
      offerDiscountValue: String(pricing?.pricing?.offerDiscountValue ?? 0), isOfferActive: Boolean(pricing?.pricing?.isOfferActive),
      durationMinutes: String(pricing?.durationMinutes ?? 30),
      visitCount: String(row.packageConfig?.visitCount ?? 1),
      validityDays: String(row.packageConfig?.validityDays ?? 30),
      minimumGapDays: String(row.packageConfig?.minimumGapDays ?? 0),
      reschedulingCutoffHours: String(row.packageConfig?.reschedulingCutoffHours ?? 24),
      allDaysPrice: String(row.packageConfig?.schedulingPlans?.find((plan) => plan.planId === "all_days")?.price ?? pricing?.basePrice ?? 0),
      samePartnerPreference: row.packageConfig?.samePartnerPreference === true,
      expiryPolicyText:
        row.packageConfig?.expiryPolicyText &&
        row.packageConfig.expiryPolicyText !== "Unused visits expire at the end of package validity."
          ? row.packageConfig.expiryPolicyText
          : getDefaultExpiryPolicy(String(row.packageConfig?.validityDays ?? 30)),
      cancellationPolicyText: row.packageConfig?.cancellationPolicyText ||
        "Completed visits cannot be cancelled. Unused visits follow the standard cancellation policy.",
    });
    setFormError(null);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form) return;
    const payload = {
      categorySlug: form.categorySlug.trim(), skuSlug: form.skuSlug.trim().toLowerCase(), displayName: form.displayName.trim(),
      shortDescription: form.shortDescription.trim(), longDescription: form.longDescription.trim(),
      includes: linesToArray(form.includesText), excludes: linesToArray(form.excludesText),
      sortOrder: Number(form.sortOrder) || 0, isActive: form.isActive,
      isFeaturedOnHome: form.isFeaturedOnHome,
      featuredSortOrder: Number(form.featuredSortOrder) || 0,
      ...(isMaintenanceMode
        ? {
            packageConfig: {
              visitCount: Number(form.visitCount),
              validityDays: Number(form.validityDays),
              minimumGapDays: Number(form.minimumGapDays),
              advanceBookingWindowDays: Number(form.validityDays),
              reschedulingCutoffHours: Number(form.reschedulingCutoffHours),
              samePartnerPreference: form.samePartnerPreference,
              expiryPolicyText: form.expiryPolicyText.trim(),
              schedulingPlans: [
                {
                  planId: "weekdays_only" as const,
                  label: "Weekdays Only",
                  allowedWeekdays: [1, 2, 3, 4, 5],
                  price: Number(form.originalPrice),
                },
                {
                  planId: "all_days" as const,
                  label: "All Days",
                  allowedWeekdays: [0, 1, 2, 3, 4, 5, 6],
                  price: Number(form.allDaysPrice),
                },
              ],
              cancellationPolicyText: form.cancellationPolicyText.trim(),
            },
          }
        : {}),
    };
    if (!payload.categorySlug || !payload.skuSlug || !payload.displayName) {
      setFormError("Parent service, SKU slug, and package name are required");
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.skuSlug.toLowerCase())) {
      setFormError("SKU slug must use lowercase letters, numbers, and hyphens");
      return;
    }
    if (Number(form.originalPrice) < 0 || Number(form.offerDiscountValue) < 0) {
      setFormError("Price and offer value cannot be negative");
      return;
    }
    if (isMaintenanceMode) {
      if (!Number.isInteger(Number(form.visitCount)) || Number(form.visitCount) < 2 || Number(form.visitCount) > 20) {
        setFormError("Maintenance packages must include between 2 and 20 visits");
        return;
      }
      if (!Number.isInteger(Number(form.validityDays)) || Number(form.validityDays) < 1 || Number(form.validityDays) > 365) {
        setFormError("Package validity must be between 1 and 365 days");
        return;
      }
      if (!Number.isInteger(Number(form.minimumGapDays)) || Number(form.minimumGapDays) < 0 || Number(form.minimumGapDays) > 365) {
        setFormError("Minimum gap must be between 0 and 365 days");
        return;
      }
      if (!Number.isInteger(Number(form.reschedulingCutoffHours)) || Number(form.reschedulingCutoffHours) < 0 || Number(form.reschedulingCutoffHours) > 720) {
        setFormError("Rescheduling cutoff must be between 0 and 720 hours");
        return;
      }
      if (Number(form.originalPrice) <= 0 || Number(form.allDaysPrice) <= 0) {
        setFormError("Both maintenance scheduling plans must have a price greater than zero");
        return;
      }
    }
    setSaving(true);
    setFormError(null);
    try {
      const currentOperational = operationalMap.get(`${payload.categorySlug}::${payload.skuSlug}`);
      let operationalSkuId = currentOperational?._id;
      if (!operationalSkuId) {
        const category = catalogRows.find((row) => row.slug === payload.categorySlug);
        const partnerCategoryId =
          category?.services.find((service) => service.partnerCategoryId)?.partnerCategoryId ||
          resolvePartnerCategoryId(payload.categorySlug);
        if (!partnerCategoryId) {
          throw new Error(
            "This service category does not have a partner skill group mapping. Add an operational service first or contact an administrator.",
          );
        }
        if (Number(form.originalPrice) <= 0) {
          throw new Error("Package price must be greater than zero");
        }
        const created = await createCatalogService({
          categorySlug: payload.categorySlug,
          categoryName: serviceLabel.get(payload.categorySlug) || payload.categorySlug,
          filterId: payload.skuSlug.toLowerCase(),
          filterLabel: payload.displayName,
          name: payload.skuSlug.toLowerCase().replace(/-/g, " "),
          description: payload.shortDescription || payload.longDescription,
          basePrice: Number(form.originalPrice),
          durationMinutes: Math.max(15, Number(form.durationMinutes) || 30),
          pricingUnit: "fixed",
          partnerCategoryId,
        });
        if (created.service.slug !== payload.skuSlug.toLowerCase()) {
          throw new Error(`Created operational SKU slug "${created.service.slug}" does not match the requested slug`);
        }
        operationalSkuId = created.service._id;
      }
      if (editing) await updateSkuContent(editing._id, payload);
      else await createSkuContent(payload);
      await updateOperationalSkuOffer(operationalSkuId, {
        basePrice: Number(form.originalPrice) || 0,
        offerDiscountType: form.offerDiscountType,
        offerDiscountValue: Number(form.offerDiscountValue) || 0,
        isOfferActive: form.isOfferActive,
        durationMinutes: Number(form.durationMinutes) || 30,
      });
      closeForm();
      await load();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Save failed");
    } finally { setSaving(false); }
  };
  const toggle = async (row: SkuContent) => {
    setError(null);
    try { await updateSkuContent(row._id, { isActive: !row.isActive }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Status update failed"); }
  };
  const removeMaintenancePackage = async (row: SkuContent) => {
    if (!window.confirm(
      `Delete "${row.displayName}"? It will be removed from the Customer App. Existing purchased packages will remain available to customers.`,
    )) {
      return;
    }
    setError(null);
    setDeletingId(row._id);
    try {
      await deleteSkuContent(row._id);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Package deletion failed");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section>
      <PanelHeader
        title={isMaintenanceMode ? "Maintenance Packages" : "Packages / SKUs"}
        description={isMaintenanceMode
          ? "Create multi-visit service plans customers purchase once and schedule across selected weekdays."
          : "Manage Book Now packages, SKU content and the operational offer/pricing fields."}
        action={<Button onClick={openNew}><Plus />{isMaintenanceMode ? "Add maintenance package" : "Add package"}</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="max-w-sm" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search package, SKU, or service…" />
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? "animate-spin" : ""} />Refresh</Button>
      </div>
      {error ? <Notice error>{error}</Notice> : null}
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className={`w-full ${isMaintenanceMode ? "min-w-[1240px]" : "min-w-[1120px]"} text-left text-sm`}>
          <thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{["Service", "Package", "SKU", ...(isMaintenanceMode ? ["Visits"] : []), "Price", "Offer", "Home featured", "Status", "Actions"].map((item) => <th className="px-4 py-3" key={item}>{item}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-100">
            {paged.map((row) => {
              const sku = operationalMap.get(`${row.categorySlug}::${row.skuSlug}`);
              const original = sku?.pricing?.originalPrice ?? sku?.basePrice ?? 0;
              const offer = sku?.pricing?.offerPrice ?? original;
              return <tr key={row._id}>
                <td className="px-4 py-3">{serviceLabel.get(row.categorySlug) || row.categorySlug}</td>
                <td className="px-4 py-3 font-medium">{row.displayName}</td>
                <td className="px-4 py-3 font-mono text-xs">{row.skuSlug}</td>
                {isMaintenanceMode ? <td className="px-4 py-3">{row.packageConfig?.visitCount} · {row.packageConfig?.validityDays} days</td> : null}
                <td className="px-4 py-3">{isMaintenanceMode
                  ? `Weekdays ₹${original} · All days ₹${row.packageConfig?.schedulingPlans?.find((plan) => plan.planId === "all_days")?.price ?? original}`
                  : `₹${original}`}</td>
                <td className="px-4 py-3">{sku?.pricing?.isOfferActive ? `₹${offer} (${sku.pricing.appliedPercent}% off)` : "No offer"}</td>
                <td className="px-4 py-3">{row.isFeaturedOnHome ? `Yes · ${row.featuredSortOrder ?? 0}` : "No"}</td>
                <td className="px-4 py-3"><StatusBadge active={row.isActive} /></td>
                <td className="px-4 py-3"><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => openEdit(row)}>Edit</Button><Button size="sm" variant={row.isActive ? "secondary" : "default"} onClick={() => void toggle(row)}>{row.isActive ? "Deactivate" : "Activate"}</Button>{isMaintenanceMode ? <Button size="sm" variant="destructive" disabled={deletingId === row._id} onClick={() => void removeMaintenancePackage(row)}><Trash2 className="h-4 w-4" />{deletingId === row._id ? "Deleting…" : "Delete"}</Button> : null}</div></td>
              </tr>;
            })}
            {!paged.length ? <tr><td colSpan={isMaintenanceMode ? 9 : 8} className="px-4 py-10 text-center text-gray-500">{loading ? "Loading…" : error ? "Packages could not be loaded." : isMaintenanceMode ? "No maintenance packages found." : "No packages found."}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
      {form ? <FormDialog title={editing ? "Edit package" : "Add package"} onClose={closeForm} onSubmit={submit} saving={saving} error={formError} submitLabel={editing ? "Save changes" : "Add package"}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Service category">
            <div className="relative">
              <Input
                role="combobox"
                aria-expanded={serviceSelectOpen}
                aria-controls="maintenance-parent-service-options"
                aria-autocomplete="list"
                autoComplete="off"
                placeholder="Search service or slug…"
                value={serviceSelectOpen ? serviceSearch : selectedServiceLabel}
                onFocus={() => {
                  setServiceSearch("");
                  setServiceSelectOpen(true);
                }}
                onChange={(event) => {
                  setServiceSearch(event.target.value);
                  setServiceSelectOpen(true);
                }}
                onBlur={() => {
                  setServiceSelectOpen(false);
                  setServiceSearch("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setServiceSelectOpen(false);
                }}
              />
              {serviceSelectOpen ? (
                <div
                  id="maintenance-parent-service-options"
                  role="listbox"
                  className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg"
                >
                  {filteredServiceOptions.length ? filteredServiceOptions.map((option) => (
                    <button
                      key={option.slug}
                      type="button"
                      role="option"
                      aria-selected={form.categorySlug === option.slug}
                      className={`w-full px-3 py-2 text-left text-sm hover:bg-amber-50 ${
                        form.categorySlug === option.slug
                          ? "bg-amber-100 text-amber-900"
                          : "text-gray-800"
                      }`}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setForm((current) =>
                          current
                            ? { ...current, categorySlug: option.slug }
                            : current,
                        );
                        setServiceSearch("");
                        setServiceSelectOpen(false);
                      }}
                    >
                      <span className="block">{option.label}</span>
                      <span className="block text-xs text-gray-500">{option.slug}</span>
                    </button>
                  )) : (
                    <p className="px-3 py-2 text-sm text-gray-500">
                      No matching services.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          </Field>
          <p className="-mt-3 text-xs text-gray-500 md:col-span-2">Choose the category where this package will appear in the Customer App.</p>
          <Field label="Package slug (auto-generated)"><Input required readOnly value={form.skuSlug} className="bg-gray-50" /></Field>
          <Field label="Package name"><Input required value={form.displayName} onChange={(event) => setForm((current) => current ? {
            ...current,
            displayName: event.target.value,
            ...(editing ? {} : { skuSlug: toPackageSlug(event.target.value) }),
          } : current)} /></Field>
          <Field label="Short description"><Input value={form.shortDescription} onChange={(event) => setForm((current) => current ? { ...current, shortDescription: event.target.value } : current)} /></Field>
          <Field label="Long description"><textarea className={textareaClass} rows={3} value={form.longDescription} onChange={(event) => setForm((current) => current ? { ...current, longDescription: event.target.value } : current)} /></Field>
          <Field label="Includes (one per line)"><textarea className={textareaClass} rows={5} value={form.includesText} onChange={(event) => setForm((current) => current ? { ...current, includesText: event.target.value } : current)} /></Field>
          <Field label="Excludes (one per line)"><textarea className={textareaClass} rows={4} value={form.excludesText} onChange={(event) => setForm((current) => current ? { ...current, excludesText: event.target.value } : current)} /></Field>
          {isMaintenanceMode ? (
            <div className="grid gap-4 md:col-span-2 md:grid-cols-2">
              <Field label="Weekdays Only plan price (₹)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.originalPrice}
                  onChange={(event) => setForm((current) =>
                    current ? { ...current, originalPrice: event.target.value } : current,
                  )}
                />
              </Field>
              <Field label="All Days plan price (₹)">
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.allDaysPrice}
                  onChange={(event) => setForm((current) =>
                    current ? { ...current, allDaysPrice: event.target.value } : current,
                  )}
                />
              </Field>
            </div>
          ) : (
            <Field label="Original price (₹)">
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.originalPrice}
                onChange={(event) => setForm((current) =>
                  current ? { ...current, originalPrice: event.target.value } : current,
                )}
              />
            </Field>
          )}
          <Field label="Offer type"><select className={fieldClass} value={form.offerDiscountType} onChange={(event) => setForm((current) => current ? { ...current, offerDiscountType: event.target.value as PackageForm["offerDiscountType"] } : current)}><option value="percent">Percent</option><option value="flat">Flat</option></select></Field>
          <Field label="Offer value"><Input type="number" min="0" step="0.01" value={form.offerDiscountValue} onChange={(event) => setForm((current) => current ? { ...current, offerDiscountValue: event.target.value } : current)} /></Field>
          <Field label="Duration (minutes)"><Input type="number" min="15" value={form.durationMinutes} onChange={(event) => setForm((current) => current ? { ...current, durationMinutes: event.target.value } : current)} /></Field>
          {isMaintenanceMode ? <>
            <Field label="Visits included"><Input type="number" min="2" max="20" step="1" value={form.visitCount} onChange={(event) => setForm((current) => current ? { ...current, visitCount: event.target.value } : current)} /></Field>
            <Field label="Package validity after purchase (days)"><Input type="number" min="1" max="365" step="1" value={form.validityDays} onChange={(event) => setForm((current) => {
              if (!current) return current;
              const isUsingGeneratedPolicy =
                current.expiryPolicyText === getDefaultExpiryPolicy(current.validityDays) ||
                current.expiryPolicyText === "Unused visits expire at the end of package validity.";
              return {
                ...current,
                validityDays: event.target.value,
                ...(isUsingGeneratedPolicy
                  ? { expiryPolicyText: getDefaultExpiryPolicy(event.target.value) }
                  : {}),
              };
            })} /><span className="text-xs font-normal text-gray-500">Customers can schedule and use visits any time up to the package expiry date.</span></Field>
            <Field label="Minimum gap between visits (days)"><Input type="number" min="0" max="365" step="1" value={form.minimumGapDays} onChange={(event) => setForm((current) => current ? { ...current, minimumGapDays: event.target.value } : current)} /></Field>
            <Field label="Rescheduling cutoff (hours)"><Input type="number" min="0" max="720" step="1" value={form.reschedulingCutoffHours} onChange={(event) => setForm((current) => current ? { ...current, reschedulingCutoffHours: event.target.value } : current)} /></Field>
            <Field label="Expiry policy"><textarea className={textareaClass} rows={2} maxLength={1000} value={form.expiryPolicyText} onChange={(event) => setForm((current) => current ? { ...current, expiryPolicyText: event.target.value } : current)} /><span className="text-xs font-normal text-gray-500">Auto-filled from package validity. You can edit this policy if needed.</span></Field>
            <Field label="Cancellation terms"><textarea className={textareaClass} rows={3} maxLength={1000} value={form.cancellationPolicyText} onChange={(event) => setForm((current) => current ? { ...current, cancellationPolicyText: event.target.value } : current)} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-600" checked={form.samePartnerPreference} onChange={(event) => setForm((current) => current ? { ...current, samePartnerPreference: event.target.checked } : current)} />Prefer the same partner for each visit</label>
          </> : null}
          <Field label="Sort order"><Input type="number" value={form.sortOrder} onChange={(event) => setForm((current) => current ? { ...current, sortOrder: event.target.value } : current)} /></Field>
          <Field label="Featured order (lower appears first)"><Input type="number" value={form.featuredSortOrder} onChange={(event) => setForm((current) => current ? { ...current, featuredSortOrder: event.target.value } : current)} /></Field>
        </div>
        <div className="flex flex-wrap gap-5">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-600" checked={form.isActive} onChange={(event) => setForm((current) => current ? { ...current, isActive: event.target.checked } : current)} />Active</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-600" checked={form.isOfferActive} onChange={(event) => setForm((current) => current ? { ...current, isOfferActive: event.target.checked } : current)} />Offer active</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-amber-600" checked={form.isFeaturedOnHome} onChange={(event) => setForm((current) => current ? { ...current, isFeaturedOnHome: event.target.checked } : current)} />Show in home Featured Services</label>
        </div>
        {!editing && !operationalMap.has(`${form.categorySlug}::${form.skuSlug}`) ? <p className="text-xs text-amber-800">Saving creates the matching operational catalog SKU and package listing.</p> : null}
      </FormDialog> : null}
    </section>
  );
}

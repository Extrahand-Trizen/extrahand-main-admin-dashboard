"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getCancellationPolicy,
  listCancellationPolicyCategories,
  saveCancellationPolicy,
  type CancellationPolicy,
  type CancellationFees,
  type CancellationPolicyCategory,
} from "@/lib/api/fee-management";

const queryKey = ["cancellation-policy"];
const DEFAULT_CATEGORY_FEES: CancellationFees = {
  within24Hours: 99,
  withinShortWindow: 199,
  partnerReached: 299,
};

function getCategoryFees(
  category: CancellationPolicyCategory,
  feesByCategory: Record<string, CancellationFees>,
): CancellationFees {
  for (const key of [category.categoryKey, ...category.categorySlugs]) {
    if (feesByCategory[key]) return feesByCategory[key];
  }
  return feesByCategory.default ?? DEFAULT_CATEGORY_FEES;
}

export default function CancellationPolicySettings() {
  const queryClient = useQueryClient();
  const policyQuery = useQuery({
    queryKey,
    queryFn: getCancellationPolicy,
  });
  const categoriesQuery = useQuery({
    queryKey: ["cancellation-policy-categories"],
    queryFn: listCancellationPolicyCategories,
  });
  const [draft, setDraft] = useState<CancellationPolicy | null>(null);
  const currentDraft = draft ?? policyQuery.data?.policy ?? null;
  const categories = (categoriesQuery.data ?? []).filter(
    (category) => category.categoryKey !== "hourly-helper",
  );

  function updateDraft(
    update: (current: CancellationPolicy) => CancellationPolicy,
  ) {
    setDraft((current) => {
      const base = current ?? policyQuery.data?.policy;
      return base ? update(base) : current;
    });
  }

  const saveMutation = useMutation({
    mutationFn: saveCancellationPolicy,
    onSuccess: async (result) => {
      if (result.policy) {
        setDraft(result.policy);
        queryClient.setQueryData(queryKey, result);
      }
      toast.success("Cancellation policies saved.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function updateBookNowWindow(
    field: "freeWindowHours" | "shortWindowHours",
    rawValue: string,
  ) {
    updateDraft((current) => ({
      ...current,
      bookNow: { ...current.bookNow, [field]: Number(rawValue) },
    }));
  }

  function updateCategoryFee(
    category: CancellationPolicyCategory,
    field: "within24Hours" | "withinShortWindow" | "partnerReached",
    rawValue: string,
  ) {
    updateDraft((current) => {
      const updatedFees = {
        ...getCategoryFees(category, current.bookNow.feesByCategory),
        [field]: Number(rawValue),
      };
      const feesByCategory = { ...current.bookNow.feesByCategory };
      for (const key of new Set([
        category.categoryKey,
        ...category.categorySlugs,
      ])) {
        feesByCategory[key] = updatedFees;
      }
      return {
        ...current,
        bookNow: { ...current.bookNow, feesByCategory },
      };
    });
  }

  function updateHourly(
    field: "freeWindowMinutes" | "lateCancellationFeeRupees",
    rawValue: string,
  ) {
    updateDraft((current) => ({
      ...current,
      hourly: { ...current.hourly, [field]: Number(rawValue) },
    }));
  }

  function submit() {
    if (!currentDraft) return;
    const feesByCategory = { ...currentDraft.bookNow.feesByCategory };
    for (const category of categories) {
      const categoryFees = getCategoryFees(category, feesByCategory);
      for (const key of new Set([
        category.categoryKey,
        ...category.categorySlugs,
      ])) {
        feesByCategory[key] = categoryFees;
      }
    }
    saveMutation.mutate({
      bookNow: { ...currentDraft.bookNow, feesByCategory },
      hourly: currentDraft.hourly,
    });
  }

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-950">
            Cancellation fees
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Set what customers pay when they cancel a service.
          </p>
        </div>
        {policyQuery.data?.policy ? (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
            Revision {policyQuery.data.policy.revision}
          </span>
        ) : null}
      </header>

      {policyQuery.isLoading ? (
        <p className="py-8 text-center text-sm text-gray-500">
          Loading cancellation policies…
        </p>
      ) : policyQuery.isError ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          {policyQuery.error.message}
        </p>
      ) : currentDraft ? (
        <>
          <div className="space-y-4 rounded-lg border border-gray-200 p-4">
            <div className="space-y-2">
              <h3 className="font-semibold text-gray-900">Book Now</h3>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-green-50 px-2.5 py-1 font-medium text-green-700">
                  Before partner assignment: free
                </span>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                  After assignment: time-based fee
                </span>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
                  After arrival: arrival fee applies
                </span>
              </div>
            </div>
            <div className="grid gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span>Free if cancelled more than</span>
                <div className="relative">
                  <Input
                    className="bg-white pr-36"
                    type="number"
                    min="0"
                    step="0.5"
                    value={currentDraft.bookNow.freeWindowHours}
                    onChange={(event) =>
                      updateBookNowWindow("freeWindowHours", event.target.value)
                    }
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                    hours before service
                  </span>
                </div>
              </label>
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span>Last-minute fee starts within</span>
                <div className="relative">
                  <Input
                    className="bg-white pr-36"
                    type="number"
                    min="0"
                    step="0.5"
                    value={currentDraft.bookNow.shortWindowHours}
                    onChange={(event) =>
                      updateBookNowWindow(
                        "shortWindowHours",
                        event.target.value,
                      )
                    }
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                    hours before service
                  </span>
                </div>
              </label>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-gray-800">
                Fees by category
              </h4>
              <p className="mb-2 text-xs text-gray-500">
                New categories start at ₹99 / ₹199 / ₹299. You can change each
                fee below.
              </p>
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="min-w-[680px] w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
                    <tr>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">
                        {currentDraft.bookNow.shortWindowHours}–
                        {currentDraft.bookNow.freeWindowHours} hours before
                      </th>
                      <th className="px-3 py-2.5">
                        Less than {currentDraft.bookNow.shortWindowHours} hours
                        before
                      </th>
                      <th className="px-3 py-2.5">Partner has arrived</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr
                        key={category.categoryKey}
                        className="border-t border-gray-200"
                      >
                        <th className="px-3 py-2 text-left font-medium text-gray-800">
                          {category.displayName || category.categoryKey}
                        </th>
                        {(
                          [
                            "within24Hours",
                            "withinShortWindow",
                            "partnerReached",
                          ] as const
                        ).map((field) => (
                          <td key={field} className="px-3 py-2">
                            <label className="relative block">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                                ₹
                              </span>
                              <Input
                                className="bg-white pl-7"
                                aria-label={`${category.displayName || category.categoryKey} ${field} fee in rupees`}
                                type="number"
                                min="0"
                                step="1"
                                value={
                                  getCategoryFees(
                                    category,
                                    currentDraft.bookNow.feesByCategory,
                                  )[field]
                                }
                                onChange={(event) =>
                                  updateCategoryFee(
                                    category,
                                    field,
                                    event.target.value,
                                  )
                                }
                              />
                            </label>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {categoriesQuery.isLoading ? (
                <p className="mt-2 text-xs text-gray-500">
                  Loading Book Now categories…
                </p>
              ) : categoriesQuery.isError ? (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  {categoriesQuery.error.message}
                </p>
              ) : categories.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">
                  No Book Now categories are available to configure.
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-3 rounded-lg border border-gray-200 p-4">
            <div className="space-y-2">
              <h3 className="font-semibold text-gray-900">Hourly Helper</h3>
              <p className="text-xs text-gray-600">
                After arrival, the charge is capped at the first-hour rate or
                amount paid, whichever is lower.
              </p>
            </div>
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-[720px] w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
                  <tr>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Free cancellation window</th>
                    <th className="px-3 py-2.5">Late cancellation fee</th>
                    <th className="px-3 py-2.5">After partner arrives</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-gray-200">
                    <th className="px-3 py-2 text-left font-medium text-gray-800">
                      Hourly Helper
                    </th>
                    <td className="px-3 py-2">
                      <div className="relative">
                        <Input
                          className="pr-32"
                          aria-label="Hourly Helper free cancellation window in minutes"
                          type="number"
                          min="0"
                          step="1"
                          value={currentDraft.hourly.freeWindowMinutes}
                          onChange={(event) =>
                            updateHourly(
                              "freeWindowMinutes",
                              event.target.value,
                            )
                          }
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                          min before start
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <label className="relative block">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                          ₹
                        </span>
                        <Input
                          className="pl-7"
                          aria-label="Hourly Helper late cancellation fee in rupees"
                          type="number"
                          min="0"
                          step="1"
                          value={currentDraft.hourly.lateCancellationFeeRupees}
                          onChange={(event) =>
                            updateHourly(
                              "lateCancellationFeeRupees",
                              event.target.value,
                            )
                          }
                        />
                      </label>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      Capped at the first-hour rate or amount paid, whichever is
                      lower.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              onClick={submit}
              disabled={
                saveMutation.isPending ||
                categoriesQuery.isLoading ||
                categoriesQuery.isError ||
                categories.length === 0
              }
            >
              <Save className="mr-2 h-4 w-4" />
              {saveMutation.isPending ? "Saving…" : "Save policies"}
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}

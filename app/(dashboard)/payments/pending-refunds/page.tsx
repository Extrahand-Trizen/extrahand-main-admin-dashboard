"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, Clock3, RefreshCw, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listPendingRefundFollowUps, updateRefundFollowUpStatus } from "@/lib/api/payments";
import { usePermissions } from "@/lib/hooks/usePermissions";

const PAGE_SIZE = 20;
const REFUND_FOLLOW_UP_STATUSES = [
  { value: "pending_admin", label: "Not updated" },
  { value: "initiated", label: "ExtraHand initiated your refund" },
  { value: "bank_processing", label: "Bank is processing" },
  { value: "refund_credited", label: "Refund credited" },
] as const;
type RefundFollowUpStatus = (typeof REFUND_FOLLOW_UP_STATUSES)[number]["value"];

function formatDate(value?: string): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      });
}

function formatIdentifier(value: string): string {
  return value.length > 28 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value;
}

function getRefundErrorMessage(value?: string): string {
  const message = (value || "")
    .replace(/your cancellation has not been completed\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return message || "The automatic refund could not be confirmed.";
}

export default function PendingRefundsPage() {
  const { hasPermission, isSuperAdmin } = usePermissions();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [postedBy, setPostedBy] = useState<"all" | "customer" | "team_member">("customer");
  const [statusFilter, setStatusFilter] = useState<"all" | RefundFollowUpStatus>("all");

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["pending-refund-follow-ups", page, debouncedSearch, postedBy, statusFilter],
    queryFn: () =>
      listPendingRefundFollowUps({
        q: debouncedSearch,
        postedBy: postedBy === "all" ? undefined : postedBy,
        status: statusFilter === "all" ? undefined : statusFilter,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
    enabled: hasPermission("payment.list"),
    retry: false,
    staleTime: 30_000,
  });
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: {
      id: string;
      status: RefundFollowUpStatus;
    }) => {
      const response = await updateRefundFollowUpStatus(id, status);
      if (
        !response.success ||
        !response.data ||
        response.data.id !== id ||
        response.data.refundFollowUpStatus !== status
      ) {
        throw new Error("The server did not confirm the updated refund status.");
      }
      return response.data;
    },
    onSuccess: async () => {
      toast.success("Refund follow-up status updated");
      await queryClient.invalidateQueries({ queryKey: ["pending-refund-follow-ups"] });
    },
    onError: (mutationError) => {
      toast.error(
        mutationError instanceof Error
          ? mutationError.message
          : "Failed to update refund follow-up status"
      );
    },
  });
  const canUpdateStatus = isSuperAdmin || hasPermission("payment.update");

  if (!hasPermission("payment.list")) {
    return (
      <div className="flex h-64 items-center justify-center text-gray-500">
        You do not have permission to view refund follow-ups.
      </div>
    );
  }

  const rows = data?.data ?? [];
  const total = data?.pagination?.total ?? 0;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">Payments</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-950 sm:text-3xl">
            Refund Follow-ups
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500">
            Track refund progress for cancelled services and update each stage as it advances.
          </p>
        </div>
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          {isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </div>

      <Card className="overflow-hidden border-gray-200 shadow-sm">
        <CardHeader className="border-b border-gray-100 bg-gray-50/70 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <AlertCircle className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">Refund follow-ups</CardTitle>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    {isLoading ? "Loading" : `${total.toLocaleString()} follow-ups`}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">
                  Review refund status and progress.
                </p>
              </div>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_14rem] lg:max-w-4xl">
              <label>
                <span className="sr-only">Search refund follow-ups</span>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    type="search"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Search booking, service, customer"
                    className="h-10 border-gray-200 bg-white pl-9"
                    aria-label="Search refund follow-ups by booking ID, service, or customer"
                  />
                </div>
              </label>
              <label>
                <span className="sr-only">Filter by refund status</span>
                <Select
                  value={statusFilter}
                  onValueChange={(value) => {
                    if (value === "all") {
                      setStatusFilter("all");
                      setPage(1);
                      return;
                    }
                    const selectedStatus = REFUND_FOLLOW_UP_STATUSES.find(
                      (status) => status.value === value
                    );
                    if (selectedStatus) {
                      setStatusFilter(selectedStatus.value);
                      setPage(1);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Filter refunds by status">
                    <SelectValue placeholder="Refund status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {REFUND_FOLLOW_UP_STATUSES.map((status) => (
                      <SelectItem key={status.value} value={status.value}>
                        {status.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label>
                <span className="sr-only">Filter by who posted the task</span>
                <Select
                  value={postedBy}
                  onValueChange={(value) => {
                    if (value === "all" || value === "customer" || value === "team_member") {
                      setPostedBy(value);
                      setPage(1);
                    }
                  }}
                >
                  <SelectTrigger aria-label="Filter refunds by task poster">
                    <SelectValue placeholder="Posted by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="customer">Customer</SelectItem>
                    <SelectItem value="team_member">Team</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isError ? (
            <div className="m-4 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:m-6">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="text-sm font-semibold text-red-900">
                  Refund follow-ups couldn’t be loaded
                </p>
                <p className="mt-1 text-sm text-red-800">
                  {error instanceof Error ? error.message : "Please try again."}
                </p>
                <Button
                  className="mt-3"
                  size="sm"
                  variant="outline"
                  onClick={() => void refetch()}
                >
                  Try again
                </Button>
              </div>
            </div>
          ) : isLoading ? (
            <Table className="min-w-[1080px]">
              <TableHeader className="bg-gray-50/80">
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Booking</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Posted at</TableHead>
                  <TableHead>Refund issue</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 4 }, (_, index) => (
                  <TableRow key={`pending-refund-loading-${index}`}>
                    {Array.from({ length: 7 }, (_, cell) => (
                      <TableCell key={cell}>
                        <div className="h-4 animate-pulse rounded bg-gray-100" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : rows.length === 0 ? (
            <div className="px-4 py-16 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <Clock3 className="h-6 w-6" />
              </span>
              <p className="mt-3 font-semibold text-gray-900">You’re all caught up</p>
              <p className="mt-1 text-sm text-gray-500">
                Refund follow-ups will appear here when they need an update.
              </p>
            </div>
          ) : (
            <Table className="min-w-[1080px]">
              <TableHeader className="bg-gray-50/80">
                <TableRow>
                  <TableHead className="w-[13%]">Service</TableHead>
                  <TableHead className="w-[12%]">Booking</TableHead>
                  <TableHead className="w-[15%]">Customer</TableHead>
                  <TableHead className="w-[14%]">Posted at</TableHead>
                  <TableHead className="w-[22%]">Refund issue</TableHead>
                  <TableHead className="w-[14%]">Status</TableHead>
                  <TableHead className="w-[10%] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-semibold text-gray-950">
                      {row.serviceName}
                    </TableCell>
                    <TableCell>
                      <code
                        className="block max-w-[140px] truncate text-xs font-medium text-gray-700"
                        title={row.bookingOrderId}
                      >
                        {formatIdentifier(row.bookingOrderId)}
                      </code>
                    </TableCell>
                    <TableCell>
                      <div className="min-w-0">
                        <span
                          className="block max-w-[180px] truncate font-medium text-gray-800"
                          title={row.customerName || row.customerUid}
                        >
                          {row.customerName || "Name unavailable"}
                        </span>
                        {row.customerPhone ? (
                          <span className="mt-0.5 block whitespace-nowrap text-xs text-gray-500">
                            {row.customerPhone}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-gray-500">
                        <Clock3 className="h-4 w-4 shrink-0" />
                        {formatDate(row.occurredAt || row.updatedAt)}
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.refundFollowUpStatus === "pending_admin" ? (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                            <div className="flex gap-2">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-amber-900">
                                  Automatic refund needs review
                                </p>
                                <p
                                  className="mt-0.5 line-clamp-2 break-words text-xs leading-4 text-amber-900/90"
                                  title={getRefundErrorMessage(row.refundError)}
                                >
                                  {getRefundErrorMessage(row.refundError)}
                                </p>
                              </div>
                          </div>
                          </div>
                      ) : (
                          <p className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2.5 text-xs font-semibold text-blue-900">
                            {REFUND_FOLLOW_UP_STATUSES.find(
                              (status) => status.value === row.refundFollowUpStatus
                            )?.label}
                          </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={row.refundFollowUpStatus}
                        disabled={!canUpdateStatus || updateStatusMutation.isPending}
                        onValueChange={(value) => {
                          const selectedStatus = REFUND_FOLLOW_UP_STATUSES.find(
                            (status) => status.value === value
                          );
                          if (selectedStatus) {
                            updateStatusMutation.mutate({
                              id: row.id,
                              status: selectedStatus.value,
                            });
                          }
                        }}
                      >
                        <SelectTrigger
                          className="min-w-[165px]"
                          aria-label={`Refund status for ${row.serviceName}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {REFUND_FOLLOW_UP_STATUSES.map((status) => (
                            <SelectItem key={status.value} value={status.value}>
                              {status.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-stretch gap-2">
                        {row.taskId ? (
                          <Link
                            className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                            href={`/tasks/${encodeURIComponent(row.taskId)}`}
                            title={row.taskTitle || row.taskId}
                          >
                            Open task
                            <ArrowUpRight className="h-4 w-4" />
                          </Link>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>

        <div className="flex flex-col gap-3 border-t border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="text-sm text-gray-500">
            {isLoading || total === 0
              ? `Page ${page}`
              : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total}`}
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <Button
              variant="outline"
              disabled={page === 1 || isLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={page * PAGE_SIZE >= total || isLoading || isError}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ExternalLink,
  ImageIcon,
  Search,
  XCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  History,
  Loader2,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatDate, formatDateTime } from "@/lib/utils";
import {
  acceptKycReview,
  KycFollowUpStatus,
  KycReviewRow,
  KycReviewStatus,
  rejectKycReview,
  updateKycFollowUp,
} from "@/lib/api/kyc-reviews";
import {
  createAadhaarWhatsAppCampaign,
  getAadhaarWhatsAppRecipient,
  getAadhaarWhatsAppTemplate,
  listAadhaarWhatsAppHistory,
  listAadhaarWhatsAppTemplates,
  sendAadhaarWhatsAppNotification,
  sendAadhaarWhatsAppNotificationsBulk,
  type AadhaarWhatsAppBulkSendResult,
  type AadhaarWhatsAppNotificationHistoryItem,
  listAadhaarFollowUps,
  listAllAadhaarFollowUps,
} from "@/lib/api/aadhaar-followups";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const MAX_BULK_WHATSAPP_RECIPIENTS = 100;

function formatAadhaarFailureReason(reason?: string): string {
  const normalized = String(reason || "").trim();
  if (/document failed security checks/i.test(normalized)) {
    return "Aadhaar verification failed due to image quality or document issues (e.g., blurry images, improper cropping, or incomplete document visibility).";
  }
  if (/session expired/i.test(normalized)) {
    return "Aadhaar verification session expired before completion. The Aadhaar images were not fully submitted or stored. Images may not be available for review.";
  }
  return normalized || "-";
}

const reviewStatusLabels: Record<KycReviewStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
};

const reviewStatusClasses: Record<KycReviewStatus, string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  accepted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

const followUpLabels: Record<KycFollowUpStatus, string> = {
  none: "Pending",
  follow_up: "Contacted",
  not_interested: "Not Lifted",
  followup_uploaded: "Uploaded",
};

const followUpFilterOptions = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "contacted", label: "Contacted" },
  { value: "uploaded", label: "Uploaded" },
  { value: "not_lifted", label: "Not Lifted" },
  { value: "refused", label: "Not Interested" },
] as const;

const sortOptions = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
] as const;

function formatFollowUpStatusLabel(row: KycReviewRow) {
  if (row.followUpStatus && row.followUpStatus !== "none") {
    return followUpLabels[row.followUpStatus] || "-";
  }
  if (row.reviewStatus === "rejected") return "Not Interested";
  return "Pending";
}

function formatPartnerProfileStatus(status?: string | null) {
  if (!status) return "-";
  return status
    .split(/[_-]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function isOperationsRole(role?: string | null) {
  return ["operations_admin", "operation_admin", "operations"].includes(role || "");
}

function isAllReviewsRole(role?: string | null, isSuperAdmin?: boolean) {
  return Boolean(isSuperAdmin || role === "platform_admin");
}

function validWhatsAppPhone(value?: string | null) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 10 || (digits.length >= 11 && digits.length <= 15);
}

function expectedWhatsAppPhone(value?: string | null) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return "";
}

function CallComingSoonButton({ className }: { className?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      disabled
      aria-label="Call feature coming soon"
      title="Call feature coming soon"
    >
      <Phone className="h-4 w-4" />
      Coming soon
    </Button>
  );
}

function automaticTemplateVariable(
  variable: { index: number; name?: string },
  row: KycReviewRow,
  variableCount: number,
): string | undefined {
  const name = variable.name;
  if (!name || /^\d+$/.test(name)) {
    if (variableCount === 1 && variable.index === 1) {
      return row.userName.trim() || undefined;
    }
    return undefined;
  }
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (
    ["name", "username", "customername", "partnername", "firstname", "recipientname"].includes(key)
  ) {
    return row.userName;
  }
  if (["phone", "phonenumber", "mobile", "mobilenumber"].includes(key)) {
    return row.userPhone;
  }
  if (
    [
      "context",
      "aadhaarcontext",
      "aadhaarfollowupcontext",
      "followupcontext",
      "verificationcontext",
    ].includes(key)
  ) {
    return "Aadhaar verification follow-up";
  }
  if (["aadhaarstatus", "verificationstatus", "status"].includes(key)) {
    return row.aadhaar || "Not verified";
  }
  return undefined;
}

function messageStatusLabel(item: AadhaarWhatsAppNotificationHistoryItem) {
  if (item.sendStatus === "unknown") return "Outcome unknown";
  if (item.sendStatus === "failed") return "Submission failed";
  if (item.sendStatus === "sending") return "Sending";
  if (item.deliveryStatus === "failed") return "Delivery failed";
  if (item.deliveryStatus === "read") return "Read";
  if (item.deliveryStatus === "delivered") return "Delivered";
  if (item.deliveryStatus === "sent") return "Sent";
  return "Accepted; awaiting delivery";
}

function renderTemplateText(text: string | undefined, variables: Record<string, string>) {
  if (!text) return "";
  return text.replace(/\{\{(\d+)\}\}/g, (placeholder, index: string) =>
    variables[index]?.trim() || placeholder,
  );
}

type FollowUpStatusUpdate = {
  row: KycReviewRow;
  followUpStatus: KycFollowUpStatus;
  reviewStatus: KycReviewStatus;
};

function FollowUpStatusMenu({
  row,
  disabled,
  isUpdating,
  onSelect,
}: {
  row: KycReviewRow;
  disabled: boolean;
  isUpdating: boolean;
  onSelect: (update: FollowUpStatusUpdate) => void;
}) {
  const options: Array<{
    label: string;
    followUpStatus: KycFollowUpStatus;
    reviewStatus: KycReviewStatus;
  }> = [
    { label: "Pending", followUpStatus: "none", reviewStatus: "pending" },
    { label: "Contacted", followUpStatus: "follow_up", reviewStatus: "rejected" },
    { label: "Uploaded", followUpStatus: "followup_uploaded", reviewStatus: "rejected" },
    { label: "Not Lifted", followUpStatus: "not_interested", reviewStatus: "rejected" },
    { label: "Not Interested", followUpStatus: "none", reviewStatus: "rejected" },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          disabled={disabled}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{formatFollowUpStatusLabel(row)}</span>
          {isUpdating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        {options.map((option) => (
          <DropdownMenuItem
            key={option.label}
            onClick={(event) => {
              event.stopPropagation();
              onSelect({
                row,
                followUpStatus: option.followUpStatus,
                reviewStatus: option.reviewStatus,
              });
            }}
            className="cursor-pointer rounded-md px-2.5 py-2 text-sm"
          >
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FollowUpMobileCard({
  row,
  selected,
  selectionDisabled,
  statusDisabled,
  isUpdating,
  onToggle,
  onStatusSelect,
  onSend,
  onHistory,
}: {
  row: KycReviewRow;
  selected: boolean;
  selectionDisabled: boolean;
  statusDisabled: boolean;
  isUpdating: boolean;
  onToggle: (row: KycReviewRow, checked: boolean) => void;
  onStatusSelect: (update: FollowUpStatusUpdate) => void;
  onSend: () => void;
  onHistory: () => void;
}) {
  const phoneIsValid = validWhatsAppPhone(row.userPhone);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          aria-label={`Select ${row.userName} for WhatsApp`}
          checked={selected}
          disabled={!phoneIsValid || selectionDisabled}
          onChange={(event) => onToggle(row, event.target.checked)}
          className="mt-2 h-4 w-4 shrink-0 accent-slate-900"
        />
        <Avatar className="h-10 w-10 shrink-0 ring-1 ring-slate-100">
          <AvatarFallback>
            {row.userName?.charAt(0)?.toUpperCase() || "U"}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <Link
            href={`/users/${encodeURIComponent(row.userId)}`}
            className="block truncate font-semibold text-slate-900 hover:text-slate-700"
          >
            {row.userName}
          </Link>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {row.userEmail || row.userId}
          </p>
          <Badge
            variant="outline"
            className={`mt-2 ${
              row.isAadhaarVerified
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            Aadhaar {row.isAadhaarVerified ? "verified" : "not verified"}
          </Badge>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-slate-100 py-3 text-sm">
        <div className="col-span-2 min-w-0">
          <p className="text-xs font-medium text-slate-500">Phone</p>
          <p className="mt-0.5 break-all font-medium text-slate-800">
            {row.userPhone || "Not available"}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Registered</p>
          <p className="mt-0.5 text-slate-800">
            {row.registeredAt ? formatDate(row.registeredAt) : "-"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Partner profile</p>
          <p className="mt-0.5 truncate text-slate-800">
            {formatPartnerProfileStatus(row.partnerProfileStatus) || "-"}
          </p>
        </div>
        <div className="col-span-2 min-w-0">
          <p className="text-xs font-medium text-slate-500">Assigned to</p>
          <p className="mt-0.5 truncate text-slate-800">
            {row.assignedTo.length > 0
              ? row.assignedTo.map((admin) => admin.name).join(", ")
              : "-"}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">Follow-up status</p>
          <FollowUpStatusMenu
            row={row}
            disabled={statusDisabled}
            isUpdating={isUpdating}
            onSelect={onStatusSelect}
          />
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-slate-500">Follow-up date</p>
          <p className="mt-1 text-sm text-slate-800">
            {row.followUpDate ? formatDate(row.followUpDate) : "-"}
          </p>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-10 flex-1"
          disabled={!phoneIsValid}
          onClick={onSend}
        >
          <MessageCircle className="mr-2 h-4 w-4" />
          Send WhatsApp
        </Button>
        <CallComingSoonButton className="min-h-10 flex-1" />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          aria-label={`View WhatsApp history for ${row.userName}`}
          title="WhatsApp history"
          onClick={onHistory}
        >
          <History className="h-4 w-4" />
        </Button>
      </div>
    </article>
  );
}

// ─── Pagination Component ────────────────────────────────────────────────────

function Pagination({
  page,
  pages,
  total,
  limit,
  onPage,
  onLimit,
}: {
  page: number;
  pages: number;
  total: number;
  limit: number;
  onPage: (p: number) => void;
  onLimit: (l: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      {/* left: count + page size */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500 sm:justify-start">
        <span>
          {total === 0 ? "No results" : `${start}–${end} of ${total}`}
        </span>
        <span className="hidden sm:inline text-slate-300">|</span>
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:inline">Rows per page</span>
          <Select
            value={String(limit)}
            onValueChange={(v) => {
              onLimit(Number(v));
              onPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-[68px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* right: nav buttons */}
      <div className="flex items-center justify-center gap-1 sm:justify-end">
        <Button
          variant="outline"
          size="icon"
          className="hidden h-8 w-8 sm:flex"
          onClick={() => onPage(1)}
          disabled={page === 1}
          aria-label="First page"
        >
          <ChevronsLeft className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onPage(page - 1)}
          disabled={page === 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <span className="px-2 text-xs text-slate-500 sm:hidden">
          Page {page} of {pages || 1}
        </span>

        {/* page number pills */}
        <div className="hidden items-center gap-1 sm:flex">
          {Array.from({ length: Math.min(pages, 5) }, (_, i) => {
            let p: number;
            if (pages <= 5) {
              p = i + 1;
            } else if (page <= 3) {
              p = i + 1;
            } else if (page >= pages - 2) {
              p = pages - 4 + i;
            } else {
              p = page - 2 + i;
            }
            return (
              <Button
                key={p}
                variant={p === page ? "default" : "outline"}
                size="icon"
                className="h-8 w-8 text-xs"
                onClick={() => onPage(p)}
                aria-label={`Page ${p}`}
                aria-current={p === page ? "page" : undefined}
              >
                {p}
              </Button>
            );
          })}
        </div>

        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onPage(page + 1)}
          disabled={page === pages || pages === 0}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="hidden h-8 w-8 sm:flex"
          onClick={() => onPage(pages)}
          disabled={page === pages || pages === 0}
          aria-label="Last page"
        >
          <ChevronsRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ─── Review Dialog ───────────────────────────────────────────────────────────

function ReviewDialog({
  row,
  open,
  onOpenChange,
}: {
  row: KycReviewRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [followUpStatus, setFollowUpStatus] =
    useState<KycFollowUpStatus>("none");
  const [followUpDate, setFollowUpDate] = useState("");

  useEffect(() => {
    if (!open || !row) {
      setReason("");
      setFollowUpStatus("none");
      setFollowUpDate("");
      return;
    }

    setFollowUpStatus(row.followUpStatus || "none");
    setFollowUpDate(row.followUpDate || "");
    setReason("");
  }, [open, row?.userId]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["aadhaar-followups"] });

  const acceptMutation = useMutation({
    mutationFn: () => {
      if (!row) throw new Error("No review selected");
      return acceptKycReview(row);
    },
    onSuccess: () => {
      toast.success("Aadhaar accepted");
      invalidate();
      onOpenChange(false);
    },
    onError: (error: any) => toast.error(error.message || "Failed to accept Aadhaar"),
  });

  const rejectMutation = useMutation({
    mutationFn: () => {
      if (!row) throw new Error("No review selected");
      if (followUpStatus === "follow_up" && !followUpDate) {
        throw new Error("Follow-up date is required");
      }
      return rejectKycReview({
        ...row,
        reason,
        followUpStatus,
        followUpDate,
      });
    },
    onSuccess: () => {
      toast.success("Aadhaar rejected");
      invalidate();
      onOpenChange(false);
    },
    onError: (error: any) => toast.error(error.message || "Failed to reject Aadhaar"),
  });

  const loading = acceptMutation.isPending || rejectMutation.isPending;
  const isVerified = Boolean(row?.isAadhaarVerified);
  const effectiveReviewStatus: KycReviewStatus = row?.isAadhaarVerified
    ? "accepted"
    : row?.reviewStatus || "pending";
  const canReject = !isVerified && row?.reviewStatus !== "accepted";
  const canAccept = !isVerified && followUpStatus !== "follow_up";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Aadhaar Review</DialogTitle>
          <DialogDescription>
            {row?.userName || "User"} {row?.userPhone ? `- ${row.userPhone}` : ""}
          </DialogDescription>
        </DialogHeader>

        {row && (
          <div className="space-y-5">
            <div className="grid gap-3 text-sm md:grid-cols-3">
              <div>
                <p className="text-gray-500">Aadhaar</p>
                <p className="font-medium text-gray-900">{row.aadhaar || "-"}</p>
              </div>
              {row.isManualUpload ? (
                <div>
                  <p className="text-gray-500">Uploaded by</p>
                  <p className="font-medium text-gray-900">
                    {row.uploadedBy?.name || "-"}
                  </p>
                  {row.uploadedBy?.email && (
                    <p className="text-xs text-gray-400">{row.uploadedBy.email}</p>
                  )}
                </div>
              ) : (
                <div>
                  <p className="text-gray-500">Failure reason</p>
                  <p className="font-medium text-gray-900">
                    {formatAadhaarFailureReason(row.failureReason)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-gray-500">Last updated</p>
                <p className="font-medium text-gray-900">
                  {row.aadhaarUpdatedAt ? formatDateTime(row.aadhaarUpdatedAt) : "-"}
                </p>
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-900">Aadhaar photos</h3>
                <Button asChild variant="outline" size="sm">
                  <Link href={row.profileUrl}>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Open profile
                  </Link>
                </Button>
              </div>
              {row.documents.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 px-4 py-10 text-center text-sm text-gray-500">
                  No Aadhaar images found for this KYC session.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {row.documents.map((document) => (
                    <a
                      key={document.url}
                      href={document.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group overflow-hidden rounded-lg border border-gray-200 bg-gray-50 transition-shadow hover:shadow-md"
                    >
                      <div className="flex items-center justify-between border-b border-gray-200 bg-white px-3 py-2">
                        <span className="text-sm font-medium text-gray-700">{document.label}</span>
                        <span className="flex items-center gap-1 text-xs text-gray-400 opacity-0 transition-opacity group-hover:opacity-100">
                          <ExternalLink className="h-3 w-3" />
                          Open
                        </span>
                      </div>
                      <div className="relative">
                        <img
                          src={document.url}
                          alt={document.label}
                          className="h-72 w-full object-contain"
                          onError={(e) => {
                            const img = e.currentTarget;
                            img.style.display = "none";
                            const placeholder = img.nextElementSibling as HTMLElement | null;
                            if (placeholder) placeholder.style.display = "flex";
                          }}
                        />
                        <div
                          className="hidden h-72 w-full flex-col items-center justify-center gap-2 bg-gray-100 text-sm text-gray-400"
                          aria-label="Image failed to load"
                        >
                          <ImageIcon className="h-8 w-8 opacity-40" />
                          <p>Image unavailable — click to open in new tab</p>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {isVerified ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                Aadhaar is already verified for this user. Reject is not allowed.
              </div>
            ) : null}

            {canReject ? (
            <>
              <div className="space-y-2">
                <Label>Follow-up status</Label>
                <Select
                  value={followUpStatus}
                  onValueChange={(value) =>
                    setFollowUpStatus(value as KycFollowUpStatus)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Pending</SelectItem>
                    <SelectItem value="follow_up">Contacted</SelectItem>
                    <SelectItem value="not_interested">Not Lifted</SelectItem>
                    <SelectItem value="followup_uploaded">Uploaded</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {followUpStatus === "follow_up" && (
                <div className="space-y-2">
                  <Label>Follow-up date</Label>
                  <Input
                    type="date"
                    value={followUpDate}
                    onChange={(event) => setFollowUpDate(event.target.value)}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label>Note</Label>
                <Textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Add reason or internal note..."
                  className="min-h-[72px]"
                />
              </div>
            </>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          {canReject ? (
          <Button
            variant="outline"
            onClick={() => rejectMutation.mutate()}
            disabled={loading || !row}
            className="border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <XCircle className="mr-2 h-4 w-4" />
            Save
          </Button>
          ) : null}
          <Button
            onClick={() => acceptMutation.mutate()}
            disabled={loading || !row || !canAccept}
          >
            <Check className="mr-2 h-4 w-4" />
            {isVerified ? "Already verified" : "Accept"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function getSavedFollowUpFilters() {
  try {
    const saved = sessionStorage.getItem("aadhaar_followups_filters");
    if (saved) return JSON.parse(saved);
  } catch {
    // ignore
  }
  return null;
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function AadhaarFollowUpsPage() {
  const router = useRouter();
  const { user, isSuperAdmin } = useAuth();
  const searchParams = useSearchParams();
  const reviewUserId = searchParams.get("userId");

  // Initialise directly from sessionStorage — no useEffect round-trip needed
  const savedFilters = useMemo(() => getSavedFollowUpFilters(), []);
  const [search, setSearch] = useState<string>(savedFilters?.search ?? "");
  const [debouncedSearch, setDebouncedSearch] = useState<string>(savedFilters?.search ?? "");
  const [statusFilter, setStatusFilter] = useState<string>(savedFilters?.statusFilter ?? "all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">(savedFilters?.sortOrder ?? "newest");
  const [page, setPage] = useState<number>(savedFilters?.page ?? 1);
  const [limit, setLimit] = useState<number>(savedFilters?.limit ?? 20);
  const [selectedRow, setSelectedRow] = useState<KycReviewRow | null>(null);
  const [sendRow, setSendRow] = useState<KycReviewRow | null>(null);
  const [historyRow, setHistoryRow] = useState<KycReviewRow | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [templateVariables, setTemplateVariables] = useState<Record<string, string>>({});
  const [selectedRows, setSelectedRows] = useState<KycReviewRow[]>([]);
  const [selectedEligibleCount, setSelectedEligibleCount] = useState<number | null>(null);
  const [isSelectingAll, setIsSelectingAll] = useState(false);
  const [bulkSendOpen, setBulkSendOpen] = useState(false);
  const [bulkBatchId, setBulkBatchId] = useState("");
  const [bulkSendResult, setBulkSendResult] = useState<AadhaarWhatsAppBulkSendResult | null>(null);
  const [bulkSendProgress, setBulkSendProgress] = useState<{
    completed: number;
    total: number;
    currentBatch: number;
    totalBatches: number;
  } | null>(null);
  const bulkChunkBatchIds = useRef(new Map<string, string>());
  const selectionRequestId = useRef(0);

  const queryClient = useQueryClient();

  const resetSelectionScope = () => {
    selectionRequestId.current += 1;
    setSelectedEligibleCount(null);
    setIsSelectingAll(false);
  };

  const clearSelection = () => {
    resetSelectionScope();
    setSelectedRows([]);
  };

  // Debounce search input — don't hammer the API on every keystroke
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  // Persist filters whenever they change
  useEffect(() => {
    try {
      sessionStorage.setItem("aadhaar_followups_filters", JSON.stringify({
        search,
        statusFilter,
        sortOrder,
        page,
        limit,
      }));
    } catch {
      // ignore
    }
  }, [search, statusFilter, sortOrder, page, limit]);

  // Reset to page 1 when filters change
  const handleStatusFilter = (v: string) => {
    resetSelectionScope();
    setStatusFilter(v);
    setPage(1);
  };
  const handleSortOrder = (v: "newest" | "oldest") => {
    resetSelectionScope();
    setSortOrder(v);
    setPage(1);
  };
  const handleSearch = (v: string) => {
    resetSelectionScope();
    setSearch(v);
    setPage(1);
  };

  const updateStatusMutation = useMutation({
    mutationFn: (variables: {
      row: KycReviewRow;
      followUpStatus: KycFollowUpStatus;
      reviewStatus: KycReviewStatus;
    }) =>
      updateKycFollowUp({
        userId: variables.row.userId,
        sessionId: variables.row.sessionId,
        verificationId: variables.row.verificationId,
        followUpStatus: variables.followUpStatus,
        reviewStatus: variables.reviewStatus,
      }),
    onMutate: async (variables) => {
      await queryClient.cancelQueries({ queryKey: ["aadhaar-followups"] });
      const previousData = queryClient.getQueriesData({ queryKey: ["aadhaar-followups"] });

      queryClient.setQueriesData(
        { queryKey: ["aadhaar-followups"] },
        (old: any) => {
          if (!old?.data) return old;
          return {
            ...old,
            data: old.data.map((r: KycReviewRow) => {
              if (r.userId !== variables.row.userId) return r;
              return {
                ...r,
                followUpStatus: variables.followUpStatus,
                reviewStatus: variables.reviewStatus,
              };
            }),
          };
        }
      );

      return { previousData };
    },
    onSuccess: (_, variables) => {
      let label = "Pending";
      if (variables.followUpStatus !== "none") {
        label = followUpLabels[variables.followUpStatus];
      } else if (variables.reviewStatus === "rejected") {
        label = "Not Interested";
      }
      toast.success(`Follow-up status updated to ${label}`);
    },
    onError: (error: any, _variables, context: any) => {
      if (context?.previousData) {
        for (const [queryKey, data] of context.previousData) {
          queryClient.setQueryData(queryKey as any, data);
        }
      }
      toast.error(error.message || "Failed to update follow-up status");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["aadhaar-followups"] });
    },
  });

  const allowed = isAllReviewsRole(user?.role, isSuperAdmin) || isOperationsRole(user?.role);

  const templatesQuery = useQuery({
    queryKey: ["aadhaar-whatsapp-templates"],
    queryFn: listAadhaarWhatsAppTemplates,
    enabled: allowed && Boolean(sendRow || bulkSendOpen),
    retry: false,
  });
  const selectedTemplateQuery = useQuery({
    queryKey: ["aadhaar-whatsapp-template", selectedTemplateId],
    queryFn: () => getAadhaarWhatsAppTemplate(selectedTemplateId),
    enabled: allowed && Boolean((sendRow || bulkSendOpen) && selectedTemplateId),
    retry: false,
  });
  const recipientQuery = useQuery({
    queryKey: ["aadhaar-whatsapp-recipient", sendRow?.userId],
    queryFn: () => getAadhaarWhatsAppRecipient(sendRow!.userId),
    enabled: allowed && Boolean(sendRow),
    retry: false,
  });
  const historyQuery = useQuery({
    queryKey: ["aadhaar-whatsapp-history", historyRow?.userId || sendRow?.userId],
    queryFn: () => listAadhaarWhatsAppHistory((historyRow || sendRow)!.userId),
    enabled: allowed && Boolean(historyRow || sendRow),
    retry: false,
    refetchInterval: (query) =>
      (historyRow || sendRow) &&
      query.state.data?.some(
        (item) =>
          item.active &&
          ["pending", "sent"].includes(item.deliveryStatus) &&
          Boolean(item.dilogMessageId),
      )
        ? 10000
        : false,
  });
  const activeSentNotification = historyQuery.data?.find(
    (item) =>
      item.active &&
      item.sendStatus === "accepted" &&
      item.deliveryStatus === "sent",
  );
  const activeUnresolvedNotification = historyQuery.data?.find(
    (item) =>
      item.active &&
      !(
        item.sendStatus === "accepted" &&
        item.deliveryStatus === "sent"
      ),
  );
  const selectedTemplate = selectedTemplateQuery.data;
  const currentSendRow = useMemo(
    () =>
      sendRow
        ? {
            ...sendRow,
            userName: recipientQuery.data?.name || sendRow.userName,
            userPhone: recipientQuery.data?.phoneNumber
              ? `+${recipientQuery.data.phoneNumber}`
              : sendRow.userPhone,
            aadhaar: recipientQuery.data?.aadhaarStatus || sendRow.aadhaar,
          }
        : null,
    [sendRow, recipientQuery.data],
  );

  const effectiveTemplateVariables = useMemo(() => {
    if (!selectedTemplate || !currentSendRow) return templateVariables;
    return Object.fromEntries(
      selectedTemplate.variables.map((variable) => {
        const key = String(variable.index);
        return [
          key,
          templateVariables[key] ??
            automaticTemplateVariable(
              variable,
              currentSendRow,
              selectedTemplate.variables.length,
            ) ??
            "",
        ];
      }),
    );
  }, [selectedTemplate, currentSendRow, templateVariables]);

  const sendWhatsAppMutation = useMutation({
    mutationFn: async (input: {
      userId: string;
      templateId: string;
      variables: Record<string, string>;
      idempotencyKey: string;
      campaignId: string;
      userName: string;
      phoneNumber: string;
    }) => {
      await createAadhaarWhatsAppCampaign({
        campaignId: input.campaignId,
        templateId: input.templateId,
        recipients: [{
          userId: input.userId,
          userName: input.userName,
          phoneNumber: input.phoneNumber,
        }],
      });
      return sendAadhaarWhatsAppNotification({
        ...input,
        expectedPhone: input.phoneNumber,
      });
    },
    onSuccess: (result) => {
      const notification = result.data.notification;
      if (notification.sendStatus === "unknown") {
        toast.warning("Dilog's response was inconclusive. Do not retry until the message status is confirmed.");
      } else if (notification.sendStatus === "failed") {
        toast.error(notification.failureReason || "Dilog rejected the message request");
      } else {
        toast.success("WhatsApp message accepted by Dilog; delivery is still being tracked");
      }
      setSendRow(null);
      setSelectedTemplateId("");
      setTemplateVariables({});
      queryClient.invalidateQueries({ queryKey: ["aadhaar-whatsapp-history", notification.userId] });
      queryClient.invalidateQueries({ queryKey: ["aadhaar-whatsapp-campaign-history"] });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to send WhatsApp notification"),
  });

  const bulkSendWhatsAppMutation = useMutation({
    mutationFn: async (input: {
      rows: KycReviewRow[];
      templateId: string;
      batchId: string;
    }) => {
      const totalBatches = Math.ceil(input.rows.length / MAX_BULK_WHATSAPP_RECIPIENTS);
      const aggregate: AadhaarWhatsAppBulkSendResult = {
        batchId: input.batchId,
        total: input.rows.length,
        accepted: 0,
        unknown: 0,
        failed: 0,
        results: [],
      };

      await createAadhaarWhatsAppCampaign({
        campaignId: input.batchId,
        templateId: input.templateId,
        recipients: input.rows.map((row) => ({
          userId: row.userId,
          userName: row.userName,
          phoneNumber: expectedWhatsAppPhone(row.userPhone),
        })),
      });

      for (let batchIndex = 0; batchIndex < totalBatches; batchIndex += 1) {
        const start = batchIndex * MAX_BULK_WHATSAPP_RECIPIENTS;
        const rows = input.rows.slice(start, start + MAX_BULK_WHATSAPP_RECIPIENTS);
        const chunkKey = `${input.batchId}:${batchIndex}`;
        let chunkBatchId = input.batchId;
        if (batchIndex > 0) {
          chunkBatchId = bulkChunkBatchIds.current.get(chunkKey) ?? crypto.randomUUID();
          bulkChunkBatchIds.current.set(chunkKey, chunkBatchId);
        }

        setBulkSendProgress({
          completed: start,
          total: input.rows.length,
          currentBatch: batchIndex + 1,
          totalBatches,
        });

        try {
          const response = await sendAadhaarWhatsAppNotificationsBulk({
            userIds: rows.map((row) => row.userId),
            expectedPhones: Object.fromEntries(
              rows.map((row) => [row.userId, expectedWhatsAppPhone(row.userPhone)]),
            ),
            templateId: input.templateId,
            batchId: chunkBatchId,
            campaignId: input.batchId,
          });
          aggregate.accepted += response.data.accepted;
          aggregate.unknown += response.data.unknown;
          aggregate.failed += response.data.failed;
          aggregate.results.push(...response.data.results);
        } catch (error) {
          const reason =
            error instanceof Error
              ? error.message
              : "The batch response could not be confirmed.";
          aggregate.unknown += rows.length;
          aggregate.results.push(
            ...rows.map((row) => ({
              userId: row.userId,
              status: "unknown" as const,
              error: `Batch outcome is unknown (${reason}). Check notification history before retrying.`,
            })),
          );
        }

        setBulkSendProgress({
          completed: start + rows.length,
          total: input.rows.length,
          currentBatch: batchIndex + 1,
          totalBatches,
        });
      }

      return aggregate;
    },
    onSuccess: (response) => {
      setBulkSendResult(response);
      setBulkSendProgress(null);
      queryClient.invalidateQueries({ queryKey: ["aadhaar-whatsapp-history"] });
      queryClient.invalidateQueries({ queryKey: ["aadhaar-whatsapp-campaign-history"] });
      if (response.unknown > 0 || response.failed > 0) {
        toast.warning(
          `Bulk send completed: ${response.accepted} accepted, ${response.unknown} outcome(s) unknown, ${response.failed} failed.`,
        );
      } else {
        toast.success(
          `Bulk send completed: ${response.accepted} accepted, ${response.failed} failed.`,
        );
      }
    },
    onError: (error: Error) => {
      setBulkSendProgress(null);
      toast.error(error.message || "Failed to send bulk Aadhaar WhatsApp notifications");
    },
  });

  // Build server-side query params
  const kycReviewQuery = useMemo(() => {
    const params: {
      search?: string;
      reviewStatus?: string;
      followUpStatus?: string;
      page: number;
      limit: number;
      sortOrder: "newest" | "oldest";
      assignedTo?: string;
    } = { page, limit, sortOrder };

    if (debouncedSearch) params.search = debouncedSearch;

    switch (statusFilter) {
      case "pending":
        params.reviewStatus = "pending";
        params.followUpStatus = "none";
        break;
      case "contacted":
        params.followUpStatus = "follow_up";
        break;
      case "uploaded":
        params.followUpStatus = "followup_uploaded";
        break;
      case "not_lifted":
        params.followUpStatus = "not_interested";
        break;
      case "refused":
        params.reviewStatus = "rejected";
        break;
      default:
        break;
    }

    return params;
  }, [debouncedSearch, statusFilter, page, limit, sortOrder]);

  const { data, isLoading } = useQuery({
    queryKey: ["aadhaar-followups", debouncedSearch, statusFilter, page, limit, sortOrder],
    queryFn: () => listAadhaarFollowUps(kycReviewQuery),
    // No isLoaded gate — state is already initialised on first render
    enabled: allowed,
    retry: false,
    placeholderData: (prev) => prev,
    staleTime: 60_000,   // 60 s — reuse cache on revisit
    gcTime: 5 * 60_000,
  });

  const rows = useMemo(() => data?.data || [], [data]);
  const pagination = data?.pagination;
  const selectedUserIds = useMemo(
    () => new Set(selectedRows.map((row) => row.userId)),
    [selectedRows],
  );
  const toggleSelectedRow = (row: KycReviewRow, checked: boolean) => {
    setSelectedEligibleCount(null);
    setSelectedRows((current) =>
      checked
        ? current.some((selected) => selected.userId === row.userId)
          ? current
          : [...current, row]
        : current.filter((selected) => selected.userId !== row.userId),
    );
  };
  const allSelectableRowsSelected =
    selectedEligibleCount !== null &&
    selectedEligibleCount > 0 &&
    selectedRows.length === selectedEligibleCount;
  const selectAllMatchingUsers = async (checked: boolean) => {
    const requestId = selectionRequestId.current + 1;
    selectionRequestId.current = requestId;
    setIsSelectingAll(true);
    try {
      const allRows = await listAllAadhaarFollowUps({
        search: kycReviewQuery.search,
        reviewStatus: kycReviewQuery.reviewStatus,
        followUpStatus: kycReviewQuery.followUpStatus,
        sortOrder: kycReviewQuery.sortOrder,
        assignedTo: kycReviewQuery.assignedTo,
      });
      if (selectionRequestId.current !== requestId) return;

      if (!checked) {
        const matchingIds = new Set(allRows.map((row) => row.userId));
        setSelectedRows((current) =>
          current.filter((row) => !matchingIds.has(row.userId)),
        );
        setSelectedEligibleCount(null);
        return;
      }

      const eligibleRows = allRows.filter((row) => validWhatsAppPhone(row.userPhone));
      if (eligibleRows.length === 0) {
        setSelectedEligibleCount(null);
        toast.info("No matching users have a valid WhatsApp phone number.");
        return;
      }
      const existingIds = new Set(selectedRows.map((row) => row.userId));
      const mergedRows = [
        ...selectedRows,
        ...eligibleRows.filter((row) => !existingIds.has(row.userId)),
      ];
      setSelectedRows(mergedRows);
      setSelectedEligibleCount(mergedRows.length);
    } catch (error) {
      if (selectionRequestId.current === requestId) {
        toast.error(
          error instanceof Error ? error.message : "Failed to select all matching users.",
        );
      }
    } finally {
      if (selectionRequestId.current === requestId) setIsSelectingAll(false);
    }
  };
  const bulkTemplateVariables = useMemo(() => {
    const firstSelectedRow = selectedRows[0];
    if (!selectedTemplate || !firstSelectedRow) return {};
    return Object.fromEntries(
      selectedTemplate.variables.map((variable) => [
        String(variable.index),
        automaticTemplateVariable(
          variable,
          firstSelectedRow,
          selectedTemplate.variables.length,
        ) || "",
      ]),
    );
  }, [selectedTemplate, selectedRows]);
  const bulkTemplateResolvable = Boolean(
    selectedTemplate &&
      selectedRows.length > 0 &&
      selectedTemplate.variables.every((variable) =>
        selectedRows.every((row) =>
          Boolean(
            automaticTemplateVariable(
              variable,
              row,
              selectedTemplate.variables.length,
            )?.trim(),
          ),
        ),
      ),
  );

  // Collect assignee options from ALL loaded rows for the filter dropdown


  useEffect(() => {
    if (!reviewUserId || isLoading || rows.length === 0) return;
    const match = rows.find((row) => row.userId === reviewUserId);
    if (match) setSelectedRow(match);
  }, [reviewUserId, rows, isLoading]);

  if (!allowed) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-gray-500">
          Aadhaar follow-ups are available only for operations admins and super admins.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-amber-50 p-2.5 text-amber-700">
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Aadhaar Follow-ups
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-600">
              Helpers and partners registered but Aadhaar not verified. Operations admins see only their assigned users; super admins see all follow-up cases.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="w-fit border-amber-200 bg-amber-50 text-amber-800"
          >
            Aadhaar verification queue
          </Badge>
          <Button asChild variant="outline">
            <Link href="/aadhaar-followups/campaign-history">
              <History className="mr-2 h-4 w-4" />
              Campaign history
            </Link>
          </Button>
        </div>
      </header>

      {/* Filters */}
      <Card className="border-slate-200 shadow-sm">
        <CardContent className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(0,1fr)_220px_220px]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(event) => handleSearch(event.target.value)}
              placeholder="Search by name, phone, or assigned admin"
              aria-label="Search Aadhaar follow-ups"
              className="h-10 pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={handleStatusFilter}>
            <SelectTrigger className="h-10" aria-label="Filter by follow-up status">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {followUpFilterOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sortOrder} onValueChange={handleSortOrder}>
            <SelectTrigger className="h-10" aria-label="Sort follow-ups">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Table card */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base">Follow-up queue</CardTitle>
            <Badge variant="secondary" className="whitespace-nowrap">
              {pagination ? (
                <>
                  {pagination.total} {pagination.total === 1 ? "user" : "users"}
                </>
              ) : (
                <>{rows.length} {rows.length === 1 ? "review" : "reviews"}</>
              )}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {(selectedRows.length > 0 || isSelectingAll) && (
              <>
                {selectedRows.length > 0 && (
                  <span className="text-sm text-gray-600">
                    {selectedRows.length} selected
                  </span>
                )}
                {selectedRows.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={bulkSendWhatsAppMutation.isPending}
                    onClick={clearSelection}
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    Unselect all
                  </Button>
                )}
                {isSelectingAll && (
                  <span role="status" className="text-sm text-gray-500">
                    Selecting all matching users…
                  </span>
                )}
                {selectedRows.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSelectingAll || bulkSendWhatsAppMutation.isPending}
                    onClick={() => {
                      setSendRow(null);
                      setSelectedTemplateId("");
                      setTemplateVariables({});
                      setBulkSendResult(null);
                      setBulkSendProgress(null);
                      bulkChunkBatchIds.current.clear();
                      setBulkBatchId(crypto.randomUUID());
                      setBulkSendOpen(true);
                    }}
                  >
                    <Send className="mr-2 h-4 w-4" />
                    Send WhatsApp
                  </Button>
                )}
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <>
              <div className="hidden space-y-3 p-6 md:block">
                {[...Array(6)].map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))}
              </div>
              <div className="space-y-3 p-3 md:hidden">
                {[...Array(4)].map((_, index) => (
                  <div key={index} className="space-y-3 rounded-xl border p-4">
                    <Skeleton className="h-10 w-2/3" />
                    <Skeleton className="h-14 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ))}
              </div>
            </>
          ) : rows.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <div className="rounded-full bg-slate-100 p-3 text-slate-500">
                <Search className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">
                No matching follow-ups
              </h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Try changing your search or status filter.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table className="min-w-[1040px] [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5">
                  <TableHeader>
                    <TableRow className="bg-slate-50/80">
                      <TableHead className="w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all eligible users matching the current filters"
                          title="Select all eligible users matching the current filters"
                          checked={allSelectableRowsSelected}
                          disabled={
                            rows.length === 0 ||
                            isSelectingAll ||
                            bulkSendWhatsAppMutation.isPending
                          }
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => void selectAllMatchingUsers(event.target.checked)}
                        />
                      </TableHead>
                      <TableHead className="whitespace-nowrap">User</TableHead>
                      <TableHead className="whitespace-nowrap">Registered</TableHead>
                      <TableHead className="whitespace-nowrap">Partner profile</TableHead>
                      <TableHead className="whitespace-nowrap">Aadhaar</TableHead>
                      <TableHead>Assigned to</TableHead>
                      <TableHead className="whitespace-nowrap">Follow-up</TableHead>
                      <TableHead className="whitespace-nowrap">Contact</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow
                        key={`${row.notificationId}-${row.userId}`}
                        className="cursor-pointer hover:bg-gray-50 transition-colors"
                        onClick={() => router.push(`/users/${encodeURIComponent(row.userId)}`)}
                      >
                        <TableCell onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${row.userName} for WhatsApp`}
                            checked={selectedUserIds.has(row.userId)}
                            disabled={
                              !validWhatsAppPhone(row.userPhone) ||
                              isSelectingAll ||
                              bulkSendWhatsAppMutation.isPending
                            }
                            onChange={(event) => toggleSelectedRow(row, event.target.checked)}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9 ring-1 ring-slate-100">
                              <AvatarFallback>
                                {row.userName?.charAt(0)?.toUpperCase() || "U"}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-semibold text-slate-900">
                                {row.userName}
                              </div>
                              <div className="whitespace-nowrap text-xs font-medium text-slate-700">
                                {row.userPhone || "Phone unavailable"}
                              </div>
                              <div className="max-w-[180px] truncate text-xs text-gray-500">
                                {row.userEmail || row.userId}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-slate-600">
                          {row.registeredAt ? formatDate(row.registeredAt) : "-"}
                        </TableCell>
                        <TableCell>
                          {row.partnerProfileStatus ? (
                            <Badge
                              variant="outline"
                              className={
                                row.partnerProfileStatus === "approved"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 bg-slate-50 text-slate-700"
                              }
                            >
                              {formatPartnerProfileStatus(row.partnerProfileStatus)}
                            </Badge>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              row.isAadhaarVerified
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-amber-200 bg-amber-50 text-amber-700"
                            }
                          >
                            {row.isAadhaarVerified ? "Verified" : "Not verified"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div
                            className="max-w-[160px] truncate text-slate-700"
                            title={row.assignedTo.map((admin) => admin.name).join(", ") || undefined}
                          >
                            {row.assignedTo.length > 0
                              ? row.assignedTo.map((admin) => admin.name).join(", ")
                              : "-"}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <FollowUpStatusMenu
                              row={row}
                              disabled={updateStatusMutation.isPending}
                              isUpdating={
                                updateStatusMutation.isPending &&
                                updateStatusMutation.variables?.row.userId === row.userId
                              }
                              onSelect={(update) => updateStatusMutation.mutate(update)}
                            />
                            <span className="text-xs text-slate-500">
                              {row.followUpDate
                                ? `Date: ${formatDate(row.followUpDate)}`
                                : "Date not set"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!validWhatsAppPhone(row.userPhone)}
                              title={!validWhatsAppPhone(row.userPhone) ? "No valid registered phone number" : "Send WhatsApp follow-up"}
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelectedTemplateId("");
                                setTemplateVariables({});
                                setSendRow(row);
                              }}
                            >
                              <MessageCircle className="mr-1 h-4 w-4" />
                              Send
                            </Button>
                            <CallComingSoonButton />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`View WhatsApp history for ${row.userName}`}
                              title="WhatsApp history"
                              onClick={(event) => {
                                event.stopPropagation();
                                setHistoryRow(row);
                              }}
                            >
                              <History className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3 p-3 md:hidden">
                <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
                  <label className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      aria-label="Select all eligible users matching the current filters"
                      checked={allSelectableRowsSelected}
                      disabled={
                        rows.length === 0 ||
                        isSelectingAll ||
                        bulkSendWhatsAppMutation.isPending
                      }
                      onChange={(event) => void selectAllMatchingUsers(event.target.checked)}
                      className="h-4 w-4 shrink-0 accent-slate-900"
                    />
                    <span className="truncate">Select all matching</span>
                  </label>
                  {selectedRows.length > 0 && (
                    <span className="shrink-0 text-xs text-slate-500">
                      {selectedRows.length} selected
                    </span>
                  )}
                </div>
                {rows.map((row) => (
                  <FollowUpMobileCard
                    key={`mobile-${row.notificationId}-${row.userId}`}
                    row={row}
                    selected={selectedUserIds.has(row.userId)}
                    selectionDisabled={
                      isSelectingAll || bulkSendWhatsAppMutation.isPending
                    }
                    statusDisabled={updateStatusMutation.isPending}
                    isUpdating={
                      updateStatusMutation.isPending &&
                      updateStatusMutation.variables?.row.userId === row.userId
                    }
                    onToggle={toggleSelectedRow}
                    onStatusSelect={(update) => updateStatusMutation.mutate(update)}
                    onSend={() => {
                      setSelectedTemplateId("");
                      setTemplateVariables({});
                      setSendRow(row);
                    }}
                    onHistory={() => setHistoryRow(row)}
                  />
                ))}
              </div>

              {/* Pagination */}
              {pagination && pagination.pages > 0 && (
                <Pagination
                  page={pagination.page}
                  pages={pagination.pages}
                  total={pagination.total}
                  limit={limit}
                  onPage={(nextPage) => setPage(nextPage)}
                  onLimit={(nextLimit) => {
                    setLimit(nextLimit);
                    setPage(1);
                  }}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      <ReviewDialog
        row={selectedRow}
        open={Boolean(selectedRow)}
        onOpenChange={(open) => {
          if (!open) setSelectedRow(null);
        }}
      />

      <Dialog
        open={Boolean(sendRow)}
        onOpenChange={(open) => {
          if (!open && !sendWhatsAppMutation.isPending) {
            setSendRow(null);
            setSelectedTemplateId("");
            setTemplateVariables({});
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Confirm Aadhaar WhatsApp campaign</DialogTitle>
            <DialogDescription>
              This one-recipient send is tracked as a campaign. It does not change Aadhaar verification or follow-up status.
            </DialogDescription>
          </DialogHeader>
          {sendRow && (
            <div className="space-y-4">
              <div className="rounded-md border bg-slate-50 p-3 text-sm">
                {recipientQuery.isLoading ? (
                  <p className="flex items-center gap-2 text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Checking current registered details…
                  </p>
                ) : recipientQuery.isError ? (
                  <p role="alert" className="text-red-600">
                    {recipientQuery.error instanceof Error
                      ? recipientQuery.error.message
                      : "Could not verify this recipient."}
                  </p>
                ) : (
                  <>
                    <p><span className="font-medium">User:</span> {currentSendRow?.userName}</p>
                    <p><span className="font-medium">Registered phone:</span> {currentSendRow?.userPhone}</p>
                  </>
                )}
              </div>
              {historyQuery.isLoading ? (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking previous WhatsApp messages…
                </p>
              ) : historyQuery.isError ? (
                <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  Could not check the previous message status. Sending is disabled to avoid an accidental duplicate.
                </p>
              ) : activeSentNotification ? (
                <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  The previous message is marked sent. You can send another template without waiting for delivery confirmation; the user may receive both if the first message is still in transit.
                </p>
              ) : activeUnresolvedNotification ? (
                <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  A previous message is still being processed or its outcome is unknown. Wait for its status before sending again.
                </p>
              ) : null}
              {historyQuery.data?.some(
                (item) => item.active && item.statusRefreshError,
              ) && (
                <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  Delivery status could not be refreshed. You can still send another template when the saved status is Sent.
                </p>
              )}
              {templatesQuery.isLoading ? (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading approved templates…
                </p>
              ) : templatesQuery.isError ? (
                <p role="alert" className="text-sm text-red-600">
                  {templatesQuery.error instanceof Error
                    ? templatesQuery.error.message
                    : "Failed to load approved Aadhaar follow-up templates."}
                </p>
              ) : (
                <div className="space-y-2">
                  <Label>Approved Aadhaar follow-up template</Label>
                  <Select
                    value={selectedTemplateId}
                    onValueChange={(value) => {
                      setSelectedTemplateId(value);
                      setTemplateVariables({});
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select an approved template" />
                    </SelectTrigger>
                    <SelectContent>
                      {(templatesQuery.data || []).map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.metaTemplateName} · {template.language}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {templatesQuery.data?.length === 0 && (
                    <p className="text-sm text-amber-700">
                      No Aadhaar template is configured. Ask an administrator to configure approved Dilog template names.
                    </p>
                  )}
                </div>
              )}
              {selectedTemplateId && selectedTemplateQuery.isLoading && (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading template details…
                </p>
              )}
              {selectedTemplateQuery.isError && (
                <p role="alert" className="text-sm text-red-600">
                  {selectedTemplateQuery.error instanceof Error
                    ? selectedTemplateQuery.error.message
                    : "Failed to load the selected template."}
                </p>
              )}
              {selectedTemplate && (
                <div className="space-y-3">
                  <div className="rounded-md border p-3 text-sm">
                    <p className="mb-1 font-medium">
                      {selectedTemplate.metaTemplateName} · {selectedTemplate.category} · {selectedTemplate.language}
                    </p>
                    {selectedTemplate.preview?.headerText && (
                      <p className="font-medium text-gray-800">
                        {renderTemplateText(selectedTemplate.preview.headerText, effectiveTemplateVariables)}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap text-gray-700">
                      {renderTemplateText(
                        selectedTemplate.preview?.bodyText || "Approved template preview is unavailable.",
                        effectiveTemplateVariables,
                      )}
                    </p>
                    {selectedTemplate.preview?.footerText && (
                      <p className="mt-1 text-xs text-gray-500">
                        {renderTemplateText(selectedTemplate.preview.footerText, effectiveTemplateVariables)}
                      </p>
                    )}
                  </div>
                  {selectedTemplate.variables.map((variable) => {
                    const key = String(variable.index);
                    const usesProfileNameFallback =
                      selectedTemplate.variables.length === 1 &&
                      variable.index === 1 &&
                      (!variable.name || /^\d+$/.test(variable.name));
                    const automaticValue = currentSendRow
                      ? automaticTemplateVariable(
                          variable,
                          currentSendRow,
                          selectedTemplate.variables.length,
                        )
                      : undefined;
                    return (
                      <div key={key} className="space-y-1">
                        <Label htmlFor={`aadhaar-wa-variable-${key}`}>
                          {usesProfileNameFallback
                            ? "User name (from profile)"
                            : variable.name || `Template variable ${key}`}
                        </Label>
                        <Input
                          id={`aadhaar-wa-variable-${key}`}
                          value={effectiveTemplateVariables[key] || ""}
                          readOnly={Boolean(automaticValue)}
                          onChange={(event) =>
                            setTemplateVariables((current) => ({
                              ...current,
                              [key]: event.target.value,
                            }))
                          }
                          placeholder={automaticValue ? "" : "Enter this approved template value"}
                          maxLength={1024}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={sendWhatsAppMutation.isPending}
              onClick={() => {
                setSendRow(null);
                setSelectedTemplateId("");
                setTemplateVariables({});
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                !sendRow ||
                !recipientQuery.data ||
                historyQuery.isLoading ||
                historyQuery.isError ||
                Boolean(activeUnresolvedNotification) ||
                !selectedTemplate ||
                selectedTemplateQuery.isError ||
                sendWhatsAppMutation.isPending ||
                selectedTemplate.variables.some(
                  (variable) =>                   !effectiveTemplateVariables[String(variable.index)]?.trim(),
                )
              }
              onClick={() => {
                if (!sendRow || !selectedTemplate || !recipientQuery.data) return;
                sendWhatsAppMutation.mutate({
                  userId: sendRow.userId,
                  templateId: selectedTemplate.id,
                  variables: effectiveTemplateVariables,
                  idempotencyKey: crypto.randomUUID(),
                  campaignId: crypto.randomUUID(),
                  userName: currentSendRow?.userName || sendRow.userName,
                  phoneNumber: recipientQuery.data.phoneNumber,
                });
              }}
            >
              {sendWhatsAppMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              {sendWhatsAppMutation.isPending
                ? "Sending…"
                : activeSentNotification
                  ? "Send another template"
                  : "Confirm and send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={bulkSendOpen}
        onOpenChange={(open) => {
          if (!open && !bulkSendWhatsAppMutation.isPending) {
            setBulkSendOpen(false);
            clearSelection();
            setSelectedTemplateId("");
            setTemplateVariables({});
            setBulkBatchId("");
            setBulkSendResult(null);
            setBulkSendProgress(null);
            bulkChunkBatchIds.current.clear();
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {bulkSendResult ? "Aadhaar WhatsApp campaign results" : "Confirm Aadhaar WhatsApp campaign"}
            </DialogTitle>
            <DialogDescription>
              {bulkSendResult
                ? "All batches are grouped under one campaign. Delivery status continues to update in Campaign history."
                : `This creates one campaign for ${selectedRows.length} selected user${selectedRows.length === 1 ? "" : "s"} and sends it in batches of up to ${MAX_BULK_WHATSAPP_RECIPIENTS}. Template variables are filled from each user's profile.`}
            </DialogDescription>
          </DialogHeader>

          {bulkSendResult ? (
            <div className="space-y-3">
              <p className="text-sm font-medium">
                {bulkSendResult.total} total · {bulkSendResult.accepted} accepted · {bulkSendResult.unknown} unknown · {bulkSendResult.failed} failed
              </p>
              <p className="break-all text-xs text-gray-500">
                Campaign ID: {bulkSendResult.batchId}
              </p>
              <div className="max-h-[55vh] space-y-2 overflow-y-auto">
                {bulkSendResult.results.map((result) => {
                  const row = selectedRows.find((selected) => selected.userId === result.userId);
                  const statusLabel =
                    result.status === "accepted" && result.notification
                      ? messageStatusLabel(result.notification)
                      : result.status === "unknown"
                        ? "Outcome unknown"
                        : "Failed";
                  return (
                    <div key={result.userId} className="rounded-md border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium">
                          {result.notification?.userName || row?.userName || result.userId}
                        </p>
                        <Badge
                          variant={
                            result.status === "failed"
                              ? "destructive"
                              : result.status === "unknown"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {statusLabel}
                        </Badge>
                      </div>
                      <p className="mt-1 text-gray-600">
                        {result.notification?.phoneNumber
                          ? `+${result.notification.phoneNumber}`
                          : row?.userPhone || "Phone unavailable"}
                      </p>
                      {result.error && <p className="mt-1 text-xs text-red-700">{result.error}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="max-h-44 space-y-2 overflow-y-auto rounded-md border p-3 text-sm">
                {selectedRows.map((row) => (
                  <div key={row.userId} className="flex justify-between gap-3">
                    <span className="font-medium">{row.userName}</span>
                    <span className="text-gray-600">{row.userPhone}</span>
                  </div>
                ))}
              </div>
              {selectedRows.length > MAX_BULK_WHATSAPP_RECIPIENTS && (
                <p className="text-sm text-gray-600">
                  {selectedRows.length} users will be sent in batches of{" "}
                  {MAX_BULK_WHATSAPP_RECIPIENTS}.
                </p>
              )}

              {templatesQuery.isLoading ? (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading approved templates…
                </p>
              ) : templatesQuery.isError ? (
                <p role="alert" className="text-sm text-red-600">
                  {templatesQuery.error instanceof Error
                    ? templatesQuery.error.message
                    : "Failed to load approved Aadhaar follow-up templates."}
                </p>
              ) : (
                <div className="space-y-2">
                  <Label>Approved Aadhaar follow-up template</Label>
                  <Select
                    value={selectedTemplateId}
                    onValueChange={(value) => {
                      setSelectedTemplateId(value);
                      setTemplateVariables({});
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select an approved template" />
                    </SelectTrigger>
                    <SelectContent>
                      {(templatesQuery.data || []).map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.metaTemplateName} · {template.language}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {templatesQuery.data?.length === 0 && (
                    <p className="text-sm text-amber-700">
                      No Aadhaar template is configured. Ask an administrator to configure approved Dilog template names.
                    </p>
                  )}
                </div>
              )}

              {selectedTemplateId && selectedTemplateQuery.isLoading && (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading template details…
                </p>
              )}
              {selectedTemplateQuery.isError && (
                <p role="alert" className="text-sm text-red-600">
                  {selectedTemplateQuery.error instanceof Error
                    ? selectedTemplateQuery.error.message
                    : "Failed to load the selected template."}
                </p>
              )}
              {selectedTemplate && (
                <div className="space-y-2">
                  <div className="rounded-md border p-3 text-sm">
                    <p className="mb-1 font-medium">
                      {selectedTemplate.metaTemplateName} · {selectedTemplate.category} · {selectedTemplate.language}
                    </p>
                    <p className="whitespace-pre-wrap text-gray-700">
                      {renderTemplateText(
                        selectedTemplate.preview?.bodyText || "Approved template preview is unavailable.",
                        bulkTemplateVariables,
                      )}
                    </p>
                  </div>
                  {selectedRows[0] && (
                    <p className="text-xs text-gray-500">
                      Preview uses {selectedRows[0].userName}&apos;s profile. Each recipient gets
                      message variables from their own profile.
                    </p>
                  )}
                  {!bulkTemplateResolvable && (
                    <p role="alert" className="text-sm text-amber-700">
                      This template has variables that cannot be filled from every selected profile. Choose a fully profile-resolvable template for bulk sending.
                    </p>
                  )}
                </div>
              )}
              {bulkSendWhatsAppMutation.isPending && (
                <p role="status" className="flex items-center gap-2 text-sm text-gray-600">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {bulkSendProgress
                    ? `Sending batch ${bulkSendProgress.currentBatch} of ${bulkSendProgress.totalBatches} · ${bulkSendProgress.completed} of ${bulkSendProgress.total} processed. Keep this dialog open.`
                    : "Preparing batches. Keep this dialog open; results will appear here."}
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            {bulkSendResult ? (
              <Button
                type="button"
                asChild
              >
                <Link href="/aadhaar-followups/campaign-history">
            View campaign history
                </Link>
              </Button>
            ) : null}
            {bulkSendResult ? (
              <Button
                type="button"
                onClick={() => {
                  setBulkSendOpen(false);
                  clearSelection();
                  setSelectedTemplateId("");
                  setTemplateVariables({});
                  setBulkBatchId("");
                  setBulkSendResult(null);
                  setBulkSendProgress(null);
                  bulkChunkBatchIds.current.clear();
                }}
              >
                Done
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={bulkSendWhatsAppMutation.isPending}
                  onClick={() => setBulkSendOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={
                    !selectedRows.length ||
                    !selectedTemplate ||
                    selectedTemplateQuery.isError ||
                    !bulkTemplateResolvable ||
                    !bulkBatchId ||
                    bulkSendWhatsAppMutation.isPending
                  }
                  onClick={() => {
                    if (!selectedTemplate || !bulkBatchId || !bulkTemplateResolvable) return;
                    bulkSendWhatsAppMutation.mutate({
                      rows: selectedRows,
                      templateId: selectedTemplate.id,
                      batchId: bulkBatchId,
                    });
                  }}
                >
                  {bulkSendWhatsAppMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="mr-2 h-4 w-4" />
                  )}
                  {bulkSendWhatsAppMutation.isPending
                    ? "Sending…"
                    : `Confirm and send to ${selectedRows.length}`}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(historyRow)}
        onOpenChange={(open) => {
          if (!open) setHistoryRow(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>WhatsApp notification history</DialogTitle>
            <DialogDescription>
              {historyRow
                ? `${historyRow.userName} · ${historyRow.userPhone || "No phone"}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto">
            {historyQuery.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading notification history…
              </p>
            ) : historyQuery.isError ? (
              <p role="alert" className="text-sm text-red-600">
                {historyQuery.error instanceof Error
                  ? historyQuery.error.message
                  : "Failed to load notification history."}
              </p>
            ) : historyQuery.data?.length ? (
              historyQuery.data.map((item) => (
                <div key={item.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{item.templateName} · {item.templateLanguage}</p>
                    <Badge variant={item.deliveryStatus === "failed" || item.sendStatus === "failed" ? "destructive" : item.sendStatus === "unknown" ? "warning" : "secondary"}>
                      {messageStatusLabel(item)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-gray-600">
                    {item.phoneNumber} · Submitted {formatDateTime(item.submittedAt)} · By {item.sentBy.name}
                  </p>
                  {item.dilogMessageId && (
                    <p className="mt-1 break-all text-xs text-gray-500">
                      Dilog message ID: {item.dilogMessageId}
                    </p>
                  )}
                  {item.failureReason && (
                    <p className="mt-1 text-xs text-red-700">{item.failureReason}</p>
                  )}
                  {item.statusRefreshError && (
                    <p role="status" className="mt-1 text-xs text-amber-700">
                      {item.statusRefreshError}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-gray-500">
                No WhatsApp notifications have been sent for this user.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

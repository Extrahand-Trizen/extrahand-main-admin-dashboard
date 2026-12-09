"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, ListFilter, Send, ShieldCheck, ShieldX, MessageCircle } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  getOperationsBookingDispatchPreview,
  getWorkWhatsAppDispatchStatuses,
  OperationsDispatchPreviewPartner,
  OperationsDispatchSelection,
  notifyBookNowDispatchStage,
  startOperationsBookingDispatch,
  updateOperationsBookingDispatchSelection,
  resendWorkWhatsApp,
  sendWorkWhatsAppToEligible,
  WorkWhatsAppDispatchStatus,
} from "@/lib/api/tasks";
import { Task, DispatchAreaLog, DispatchCandidateLog } from "@/types";
import { toast } from "sonner";
import { usePermissions } from "@/lib/hooks/usePermissions";

interface BookNowDispatchLogCardProps {
  task: Task;
}

const GENDER_ICON: Record<string, string> = { male: "♂", female: "♀" };
const GENDER_LABEL: Record<string, string> = { male: "Male", female: "Female", any: "Any" };
const LEGACY_SHIFT_LABELS: Record<string, string> = {
  "8am-4pm": "7am-8pm",
  "9am-1pm": "7am-1pm",
  "3:30-7:30pm": "2-8pm",
  "1-9pm": "11:30am-7:30pm",
};
const LEGACY_SHIFT_LABEL_PATTERN = /8am-4pm|9am-1pm|3:30-7:30pm|1-9pm/gi;
const PREVIEW_PAGE_SIZE = 5;
const STAGES = [
  {
    key: "area_rule",
    label: "Preferred partners",
    description: "Preferred partners receive the first offer.",
  },
  {
    key: "all",
    label: "Other eligible partners",
    description: "Other eligible partners are invited 45 minutes later if no preferred partner accepts.",
  },
] as const;

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function formatTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatShiftTiming(value: string): string {
  return LEGACY_SHIFT_LABELS[value.trim().toLowerCase().replace(/\s+/g, "")] ?? value;
}

function formatShiftTimingInDetails(value?: string): string | undefined {
  return value?.replace(
    LEGACY_SHIFT_LABEL_PATTERN,
    (label) => formatShiftTiming(label),
  );
}

function taskLocationLabel(location?: unknown): string {
  if (typeof location === "string" && location.trim()) return location.trim();
  if (location && typeof location === "object") {
    const value = location as unknown as {
      city?: unknown;
      address?: unknown;
      addressDetails?: { area?: unknown; city?: unknown };
    };
    return String(
      value.city ||
      value.address ||
      value.addressDetails?.area ||
      value.addressDetails?.city ||
      "your area",
    );
  }
  return "your area";
}

function isHourlyPartnerOfferTask(task: Task): boolean {
  const title = String(task.title || "").trim();
  const subcategory = String(task.subcategory || "").trim();
  const category = String(task.category || "").trim().toLowerCase();
  const categorySlug = String(task.categorySlug || "").trim().toLowerCase();
  const isHourlySignal =
    task.bookingSource === "book_now" ||
    task.isHourly === true ||
    task.budgetType === "hourly" ||
    categorySlug === "hourly-helper" ||
    categorySlug === "hourly-based";
  const isCleaningHourly =
    (category === "cleaning" || categorySlug.includes("clean") || categorySlug === "hourly-helper") &&
    (/hourly/i.test(subcategory) || /^ExtraHand Assist(?:\s*[·-])?/i.test(title));

  return isHourlySignal || isCleaningHourly ||
    /^ExtraHand Assist(?:\s*[·-])?/i.test(title);
}

function stageStatusLabel(status?: string): string {
  if (!status) return "Not started";
  return status.replace("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function responseLabel(candidate: DispatchCandidateLog, offerActive: boolean): string {
  if (offerActive && candidate.responseStatus === "timed_out") {
    return "Offer active in app";
  }
  switch (candidate.responseStatus) {
    case "accepted":
      return "Accepted";
    case "rejected":
      return "Rejected";
    case "timed_out":
      return "Timed Out";
    case "closed":
      return "Closed - offer stage ended";
    case "pending":
      return offerActive ? "Offer active in app" : "Offer pending";
    default:
      return offerActive ? "Offer active in app" : "Not offered yet";
  }
}

function responseClass(candidate: DispatchCandidateLog, offerActive: boolean): string {
  if (offerActive && candidate.responseStatus === "timed_out") {
    return "bg-blue-50 text-blue-700";
  }
  switch (candidate.responseStatus) {
    case "accepted":
      return "bg-emerald-50 text-emerald-700";
    case "rejected":
      return "bg-red-50 text-red-700";
    case "timed_out":
      return "bg-amber-50 text-amber-700";
    case "closed":
      return "bg-gray-100 text-gray-600";
    default:
      return offerActive
        ? "bg-blue-50 text-blue-700"
        : "bg-gray-100 text-gray-600";
  }
}

function stageCandidates(area: DispatchAreaLog, stage: string): DispatchCandidateLog[] {
  return (area.candidates || []).filter((candidate) => candidate.dispatchStage === stage);
}

function whatsappStatusLabel(
  status?: WorkWhatsAppDispatchStatus["status"],
  statusRefreshError?: string,
): string {
  if (statusRefreshError) return "Status unavailable";
  if (!status) return "Not sent";
  return status === "sending" ? "Sending" : status.charAt(0).toUpperCase() + status.slice(1);
}

function whatsappStatusClass(
  status?: WorkWhatsAppDispatchStatus["status"],
  statusRefreshError?: string,
): string {
  if (statusRefreshError) return "bg-amber-50 text-amber-700";
  if (status === "sent" || status === "delivered" || status === "read") {
    return "bg-emerald-50 text-emerald-700";
  }
  if (status === "queued") return "bg-blue-50 text-blue-700";
  if (status === "sending") return "bg-amber-50 text-amber-700";
  if (status === "failed") return "bg-red-50 text-red-700";
  if (status === "suppressed" || status === "disabled") return "bg-gray-100 text-gray-600";
  return "bg-gray-100 text-gray-600";
}

function AreaCandidates({
  area,
  candidates,
  stage,
  activeOfferUids,
  getWhatsAppStatus,
  onResendWhatsApp,
  resendPending,
  canResendWhatsApp,
  scheduledNotificationAt,
  allowNotifications,
}: {
  area: DispatchAreaLog;
  candidates: DispatchCandidateLog[];
  stage: "preferred" | "area_rule" | "all";
  activeOfferUids: Set<string>;
  getWhatsAppStatus: (partnerUid?: string) => WorkWhatsAppDispatchStatus | undefined;
  onResendWhatsApp: (candidate: DispatchCandidateLog, stage: "preferred" | "area_rule" | "all") => void;
  resendPending: boolean;
  canResendWhatsApp: boolean;
  scheduledNotificationAt?: string;
  allowNotifications: boolean;
}) {
  const { hasPermission } = usePermissions();
  const counts = {
    eligible: candidates.filter((candidate) => candidate.status !== "ineligible").length,
    notified: candidates.filter((candidate) => Boolean(candidate.notifiedAt)).length,
    accepted: candidates.filter((candidate) => candidate.responseStatus === "accepted").length,
    rejected: candidates.filter((candidate) => candidate.responseStatus === "rejected").length,
    timedOut: candidates.filter(
      (candidate) =>
        candidate.responseStatus === "timed_out" &&
        !activeOfferUids.has(candidate.partnerUid || ""),
    ).length,
  };

  return (
    <div className="pl-3.5 border-l-[3px] border-amber-500">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-gray-900">
          {area.area}
          {area.isJobArea || area.distanceKm === 0 ? (
            <span className="text-gray-500 font-normal ml-1">(job area)</span>
          ) : null}
        </span>
        <span className="text-xs text-gray-500 font-medium">
          {area.distanceKm === 0 ? "0 km" : `${area.distanceKm.toFixed(1)} km from work location`}
        </span>
      </div>
      <div className="mt-2 space-y-2">
        {candidates.map((candidate, index) => {
          const ineligible = candidate.status === "ineligible";
          const rawReason = candidate.reasons?.filter(Boolean).join(", ") || candidate.details;
          const reason = formatShiftTimingInDetails(rawReason);
          const shiftTiming = candidate.shiftTiming
            ? formatShiftTiming(candidate.shiftTiming)
            : undefined;
          const genderFailed = candidate.genderCheckResult === "failed";
          const genderPassed = candidate.genderCheckResult === "passed";
          const offerActive = Boolean(
            candidate.partnerUid && activeOfferUids.has(candidate.partnerUid),
          );
          const pushScheduledAt =
            !candidate.notifiedAt && stage === "all" ? scheduledNotificationAt : undefined;
          const whatsappStatus = getWhatsAppStatus(candidate.partnerUid);

          return (
            <div key={`${candidate.partnerUid || candidate.partnerId || candidate.name}-${index}`} className="rounded-md border border-gray-100 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {hasPermission("user.view") && candidate.partnerId ? (
                  <Link
                    href={`/users/${encodeURIComponent(candidate.partnerId)}`}
                    className="font-medium text-sm text-blue-700 hover:underline"
                  >
                    {candidate.name}
                  </Link>
                ) : (
                  <span className="font-medium text-sm text-gray-900">{candidate.name}</span>
                )}
                <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${ineligible ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
                  {ineligible ? "Ineligible" : "Eligible"}
                </span>
                {candidate.gender && (
                  <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    genderFailed
                      ? "border-red-200 bg-red-50 text-red-700"
                      : genderPassed
                        ? candidate.gender === "female"
                          ? "border-pink-200 bg-pink-50 text-pink-700"
                          : "border-blue-200 bg-blue-50 text-blue-700"
                        : "border-gray-200 bg-gray-50 text-gray-500"
                  }`}>
                    {GENDER_ICON[candidate.gender] ?? "?"} {GENDER_LABEL[candidate.gender] ?? candidate.gender}
                    {genderFailed ? <ShieldX className="h-2.5 w-2.5" /> : null}
                    {genderPassed ? <ShieldCheck className="h-2.5 w-2.5" /> : null}
                  </span>
                )}
                <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${responseClass(candidate, offerActive)}`}>
                  {responseLabel(candidate, offerActive)}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    candidate.notifiedAt
                      ? "bg-emerald-50 text-emerald-700"
                      : pushScheduledAt
                        ? "bg-blue-50 text-blue-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                  title={
                    candidate.notifiedAt
                      ? "The notification service confirmed a device send."
                      : pushScheduledAt
                        ? `Expected push notification at ${formatDateTime(pushScheduledAt)} after the preferred-partner window ends.`
                      : "No successful push send has been recorded."
                  }
                >
                  {candidate.notifiedAt
                    ? "Push sent"
                    : pushScheduledAt
                      ? `Push at ${formatTime(pushScheduledAt)}`
                      : "Push not confirmed"}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${whatsappStatusClass(whatsappStatus?.status, whatsappStatus?.statusRefreshError)}`}
                  title={
                    whatsappStatus?.statusRefreshError ||
                    whatsappStatus?.lastError ||
                    undefined
                  }
                >
                  WhatsApp{" "}
                  {whatsappStatusLabel(
                    whatsappStatus?.status,
                    whatsappStatus?.statusRefreshError,
                  )}
                </span>
                {allowNotifications && candidate.partnerUid ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="ml-auto h-7 gap-1 px-2 text-[11px]"
                    disabled={ineligible || resendPending || (stage === "all" && !canResendWhatsApp)}
                    title={
                      stage === "all" && !canResendWhatsApp
                        ? "Other eligible partners can only be notified after the preferred-partner window ends without an acceptance."
                        : undefined
                    }
                    onClick={() => onResendWhatsApp(candidate, stage)}
                  >
                    <MessageCircle className="h-3 w-3 text-emerald-600" />
                    Resend WhatsApp
                  </Button>
                ) : null}
              </div>
              <div className="mt-1 text-xs text-gray-600">
                <span>{candidate.distanceKm == null ? "Distance unavailable" : `${candidate.distanceKm.toFixed(1)} km from work location`}</span>
                {shiftTiming ? <span> · Shift: {shiftTiming}</span> : null}
                <span> · Push sent: {formatDateTime(candidate.notifiedAt)}</span>
                {candidate.respondedAt ? <span> · Responded: {formatDateTime(candidate.respondedAt)}</span> : null}
              </div>
              {reason ? <p className="mt-1 text-xs text-gray-600">{reason}</p> : null}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-gray-500">
        {counts.eligible} eligible · {counts.notified} push sent · {counts.accepted} accepted · {counts.rejected} rejected · {counts.timedOut} timed out
      </p>
    </div>
  );
}

export function BookNowDispatchLogCard({ task }: BookNowDispatchLogCardProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [previewPageState, setPreviewPageState] = useState(() => ({
    taskId: task.taskId,
    preferred: 1,
    other: 1,
  }));
  const [recipientSelectionState, setRecipientSelectionState] = useState(() => ({
    taskId: task.taskId,
    preferredPartnerUids: task.operationsDispatchPreferredUids || [],
    otherEligiblePartnerUids: task.operationsDispatchOtherUids || [],
  }));
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const queryClient = useQueryClient();
  const isOperationsTask = task.operationsCreated === true;
  const dispatchPreviewQuery = useQuery({
    queryKey: ["operations-booking-dispatch-preview", task.taskId],
    queryFn: () => getOperationsBookingDispatchPreview(task.taskId),
    enabled: isOperationsTask && Boolean(task.taskId),
    staleTime: 30_000,
  });
  const dispatchPreview = dispatchPreviewQuery.data?.data;
  const recipientSelection: OperationsDispatchSelection & { taskId: string } =
    recipientSelectionState.taskId === task.taskId
      ? recipientSelectionState
      : {
          taskId: task.taskId,
          preferredPartnerUids: task.operationsDispatchPreferredUids || [],
          otherEligiblePartnerUids: task.operationsDispatchOtherUids || [],
        };
  const setRecipientGroup = (
    group: "preferredPartnerUids" | "otherEligiblePartnerUids",
    partnerUids: string[],
  ) => {
    setRecipientSelectionState((current) => {
      const currentTaskState =
        current.taskId === task.taskId
          ? current
          : recipientSelection;
      return { ...currentTaskState, [group]: partnerUids };
    });
  };
  const previewPages =
    previewPageState.taskId === task.taskId
      ? previewPageState
      : { taskId: task.taskId, preferred: 1, other: 1 };
  const setPreviewPage = (key: "preferred" | "other", page: number) => {
    setPreviewPageState((current) => {
      const currentTaskState =
        current.taskId === task.taskId
          ? current
          : { taskId: task.taskId, preferred: 1, other: 1 };
      return { ...currentTaskState, [key]: page };
    });
  };
  const dispatchLogs = task.dispatchLogs || [];
  const { data: whatsappStatusResponse } = useQuery({
    queryKey: ["task-whatsapp-dispatch-status", task.taskId],
    queryFn: () => getWorkWhatsAppDispatchStatuses(task.taskId),
    enabled: !isOperationsTask && Boolean(task.taskId),
    refetchInterval: (query) =>
      query.state.data?.data?.some((status) =>
        ["sending", "queued", "sent"].includes(status.status),
      )
        ? 10000
        : false,
  });
  const whatsappStatuses = new Map(
    (whatsappStatusResponse?.data || []).map((status) => [`${status.partnerUid}:${status.stage}`, status]),
  );
  const progress = task.dispatchProgress;
  const activeOfferUids = new Set(
    task.status === "open" &&
      task.assignmentOffer &&
      task.assignmentOffer.stage !== "closed"
      ? task.assignmentOffer.recipientUids || []
      : [],
  );
  const isTeamPosted = task.isTeamPosted === true || task.postedBy === "team";
  const isAssigned = Boolean(
    task.assigneeId ||
      task.assigneeUid ||
      task.partnerId ||
      task.partnerUid ||
      task.assigneeName ||
      task.assignedHelperName,
  );
  const canNotifyImmediately =
    !isOperationsTask &&
    isHourlyPartnerOfferTask(task) &&
    task.status === "open" &&
    !isAssigned &&
    progress?.currentStage !== "assigned";
  const operationsDispatchAlreadyStarted = Boolean(task.operationsDispatchStartedAt);
  const operationsDispatchNeedsRestart = Boolean(task.operationsDispatchStoppedAt);
  const operationsDispatchClosed =
    task.assignmentOffer?.stage === "closed" && !operationsDispatchNeedsRestart;
  const canEditActiveRecipients =
    operationsDispatchAlreadyStarted &&
    ((
      task.assignmentOffer?.stage === "area_rule" &&
      Boolean(task.assignmentOffer.expiresAt) &&
      Date.parse(task.assignmentOffer.expiresAt || "") > now
    ) || (
      task.assignmentOffer?.stage === "all" &&
      !task.assignmentOffer.expiresAt
    ));
  const isActiveOtherDispatchStage =
    operationsDispatchAlreadyStarted && task.assignmentOffer?.stage === "all";
  const canEditBeforeDispatch =
    !operationsDispatchAlreadyStarted &&
    (operationsDispatchNeedsRestart ||
      !task.assignmentOffer ||
      (task.assignmentOffer.stage === "area_rule" &&
        Boolean(task.assignmentOffer.expiresAt) &&
        Date.parse(task.assignmentOffer.expiresAt || "") > now));
  const canEditOperationsSelection =
    isOperationsTask &&
    task.status === "open" &&
    !isAssigned &&
    !operationsDispatchClosed &&
    (canEditBeforeDispatch || canEditActiveRecipients);
  const hasSelectedRecipients =
    recipientSelection.preferredPartnerUids.length +
      recipientSelection.otherEligiblePartnerUids.length >
    0;
  const canSaveRecipientSelection =
    isActiveOtherDispatchStage
      ? recipientSelection.otherEligiblePartnerUids.length > 0
      : hasSelectedRecipients;
  const hasSelectionChanged = (
    selected: string[],
    saved: string[] | undefined,
  ) =>
    selected.length !== (saved || []).length ||
    selected.some((uid) => !(saved || []).includes(uid));
  const recipientSelectionDirty =
    hasSelectionChanged(
      recipientSelection.preferredPartnerUids,
      task.operationsDispatchPreferredUids,
    ) ||
    hasSelectionChanged(
      recipientSelection.otherEligiblePartnerUids,
      task.operationsDispatchOtherUids,
    );
  const canStartOperationsDispatch =
    isOperationsTask &&
    task.status === "open" &&
    !isAssigned &&
    !operationsDispatchAlreadyStarted &&
    !operationsDispatchClosed &&
    hasSelectedRecipients &&
    (operationsDispatchNeedsRestart ||
      !task.assignmentOffer ||
      (task.assignmentOffer.stage === "area_rule" &&
        Boolean(task.assignmentOffer.expiresAt) &&
        Date.parse(task.assignmentOffer.expiresAt || "") > now));
  const preferredProgress = progress?.stages.find((stage) => stage.stage === "area_rule");
  const preferredCandidates = dispatchLogs.flatMap((area) =>
    (area.candidates || []).filter((candidate) => candidate.dispatchStage === "area_rule"),
  );
  const hasEligiblePreferredPartners =
    preferredCandidates.some((candidate) => candidate.status !== "ineligible") ||
    (preferredProgress?.eligibleCount || 0) > 0;
  const hasAcceptedPreferredPartner =
    preferredCandidates.some((candidate) => candidate.responseStatus === "accepted") ||
    (preferredProgress?.acceptedCount || 0) > 0;
  const preferredExpiry =
    task.assignmentOffer?.stage === "area_rule"
    ? task.assignmentOffer.expiresAt
    : preferredProgress?.expiresAt;
  const preferredWindowExpired =
    preferredExpiry ? Date.parse(preferredExpiry) <= now : false;
  const canStartOtherStage =
    !hasEligiblePreferredPartners ||
    (!hasAcceptedPreferredPartner && preferredWindowExpired);
  const otherStageProgress = progress?.stages.find((stage) => stage.stage === "all");
  const scheduledOtherStageNotificationAt =
    canNotifyImmediately &&
    hasEligiblePreferredPartners &&
    !hasAcceptedPreferredPartner &&
    otherStageProgress?.status === "pending" &&
    preferredExpiry &&
    !preferredWindowExpired
      ? preferredExpiry
      : undefined;
  const notifyStageMutation = useMutation({
    mutationFn: (stage: "area_rule" | "all") =>
      notifyBookNowDispatchStage(task.taskId, stage),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ["task", task.taskId] });
      await queryClient.invalidateQueries({ queryKey: ["tasks"] });
      const notifiedCount = response.data?.notifiedCount ?? 0;
      if (notifiedCount > 0) {
        toast.success(`Notification sent to ${notifiedCount} eligible partner${notifiedCount === 1 ? "" : "s"}.`);
      } else {
        toast.warning("The offer stage started, but no notifications were handed off successfully. Pending offers will be retried.");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to notify eligible partners.");
    },
  });
  const startOperationsDispatchMutation = useMutation({
    mutationFn: () =>
      startOperationsBookingDispatch(task.taskId, {
        preferredPartnerUids: recipientSelection.preferredPartnerUids,
        otherEligiblePartnerUids: recipientSelection.otherEligiblePartnerUids,
      }),
    onSuccess: async (response) => {
      setRecipientSelectionState({
        taskId: task.taskId,
        preferredPartnerUids: recipientSelection.preferredPartnerUids,
        otherEligiblePartnerUids: recipientSelection.otherEligiblePartnerUids,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["task", task.taskId] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({
          queryKey: ["operations-booking-dispatch-preview", task.taskId],
        }),
      ]);
      if (response.data?.offered) {
        toast.success(
          response.data.reason ||
            "Dispatch started. Preferred partners receive offers first; other eligible partners follow after 45 minutes if nobody accepts.",
        );
      } else {
        toast.warning(response.data?.reason || "No eligible partners could be offered this work.");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to start dispatch.");
    },
  });
  const updateOperationsDispatchSelectionMutation = useMutation({
    mutationFn: () =>
      updateOperationsBookingDispatchSelection(task.taskId, {
        preferredPartnerUids: recipientSelection.preferredPartnerUids,
        otherEligiblePartnerUids: recipientSelection.otherEligiblePartnerUids,
      }),
    onSuccess: async (response) => {
      const savedSelection = response.data;
      if (!savedSelection) {
        toast.error("Dispatch recipient update returned no saved selection.");
        return;
      }
      setRecipientSelectionState({
        taskId: task.taskId,
        preferredPartnerUids: savedSelection.preferredPartnerUids,
        otherEligiblePartnerUids: savedSelection.otherEligiblePartnerUids,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["task", task.taskId] }),
        queryClient.invalidateQueries({ queryKey: ["tasks"] }),
        queryClient.invalidateQueries({
          queryKey: ["operations-booking-dispatch-preview", task.taskId],
        }),
      ]);
      if (savedSelection.dispatchStopped) {
        toast.warning("Push delivery failed. Dispatch was stopped; review recipients and press Retry dispatch.");
      } else if (savedSelection.notifiedCount > 0) {
        toast.success(
          `Recipient changes saved; ${savedSelection.notifiedCount} newly selected partner${savedSelection.notifiedCount === 1 ? "" : "s"} notified.`,
        );
      } else if (savedSelection.notificationAttemptedCount > 0) {
        toast.warning("Recipients were saved, but no new push send was confirmed. Pending offers will be retried.");
      } else if (savedSelection.stage === "all" && !operationsDispatchAlreadyStarted) {
        toast.success("No preferred partners remain selected; selected other partners were notified immediately.");
      } else if (savedSelection.stage === "all") {
        toast.success("Other-partner recipients updated.");
      } else {
        toast.success("Dispatch recipients updated.");
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update dispatch recipients.");
    },
  });
  const whatsappMutation = useMutation({
    mutationFn: ({ stage, recipientUids }: { stage: "preferred" | "area_rule" | "all"; recipientUids: string[] }) =>
      sendWorkWhatsAppToEligible(task.taskId, {
        stage,
        recipientUids,
        title: task.title,
        category: task.category || "work",
        locationLabel: taskLocationLabel(task.location),
      }),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ["task-whatsapp-dispatch-status", task.taskId] });
      const data = response.data;
      if (data?.queuedCount) toast.success(`WhatsApp queued for ${data.queuedCount} eligible partner${data.queuedCount === 1 ? "" : "s"}.`);
      else if (data?.disabledCount) toast.warning("WhatsApp notifications are disabled in Admin Settings.");
      else toast.info("No new WhatsApp messages were queued; existing records or eligibility preferences prevented sending.");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to send WhatsApp notifications."),
  });
  const resendMutation = useMutation({
    mutationFn: ({ candidate, stage }: { candidate: DispatchCandidateLog; stage: "preferred" | "area_rule" | "all" }) =>
      resendWorkWhatsApp(task.taskId, {
        stage,
        partnerUid: candidate.partnerUid || "",
        title: task.title,
        category: task.category || "work",
        locationLabel: taskLocationLabel(task.location),
      }),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: ["task-whatsapp-dispatch-status", task.taskId] });
      const data = response.data;
      if (data?.queuedCount) toast.success("WhatsApp resend queued.");
      else if (data?.disabledCount) toast.warning("WhatsApp notifications are disabled in Admin Settings.");
      else if (data?.suppressedCount) toast.warning("WhatsApp resend was suppressed by the partner preference or profile.");
      else toast.error("WhatsApp resend failed.");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to resend WhatsApp notification."),
  });
  const preferredGender = task.preferredHelperGender;
  const isHourlyTask = isHourlyPartnerOfferTask(task);
  const hasStrictGenderCheck = isHourlyTask && preferredGender && preferredGender !== "any";
  const currentStage = progress?.stages.find((stage) => stage.stage === progress.currentStage);

  return (
    <Card className="mt-4 overflow-hidden border border-gray-200 shadow-sm">
      <CardHeader
        className="py-3 px-4 bg-gray-50/70 cursor-pointer hover:bg-gray-100/70 transition-colors"
        onClick={() => setIsOpen(!isOpen)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListFilter className="h-4 w-4 text-gray-600" />
            <span className="text-sm font-semibold text-gray-900">Dispatch log</span>
          </div>
          <button
            type="button"
            className="text-gray-500 hover:text-gray-700 transition-colors p-1"
            aria-label={isOpen ? "Collapse dispatch log" : "Expand dispatch log"}
          >
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </CardHeader>

      {isOpen && (
        <CardContent className="p-4 pt-3 space-y-5">
          {isOperationsTask && (
            <section className="space-y-4 rounded-lg border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    Eligible partners
                  </h3>
                  <p className="mt-1 max-w-2xl text-xs text-gray-600">
                    Select recipients for this task only. Offers go only to selected
                    partners: preferred first, then selected other partners after
                    45 minutes if nobody accepts. If no preferred partners are
                    selected, selected other partners are notified immediately.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => dispatchPreviewQuery.refetch()}
                    disabled={dispatchPreviewQuery.isFetching}
                  >
                    {dispatchPreviewQuery.isFetching ? "Checking…" : "Refresh"}
                  </Button>
                  {operationsDispatchAlreadyStarted || operationsDispatchClosed ? (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium ${
                        operationsDispatchClosed
                          ? "bg-gray-100 text-gray-600"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                      role="status"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {operationsDispatchClosed ? "Dispatch closed" : "Dispatch active"}
                    </span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canStartOperationsDispatch || startOperationsDispatchMutation.isPending}
                      title={
                        operationsDispatchNeedsRestart
                          ? "Retry dispatch with the selected partners"
                          : canStartOperationsDispatch
                          ? "Send push offers to eligible partners"
                          : "Select at least one eligible partner; dispatch also requires open, unassigned work before its scheduled start"
                      }
                      onClick={() => startOperationsDispatchMutation.mutate()}
                    >
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                      {startOperationsDispatchMutation.isPending
                        ? "Starting…"
                        : operationsDispatchNeedsRestart
                          ? "Retry dispatch"
                          : task.assignmentOffer?.stage && task.assignmentOffer.stage !== "closed"
                          ? "Resume dispatch"
                          : "Start dispatch"}
                    </Button>
                  )}
                  {operationsDispatchAlreadyStarted && canEditActiveRecipients ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      title={
                        updateOperationsDispatchSelectionMutation.isPending
                          ? "Saving recipient changes"
                          : !recipientSelectionDirty
                            ? "Change a partner selection below to enable saving"
                            : !canSaveRecipientSelection
                              ? "Keep at least one other eligible partner selected"
                              : "Save the recipient changes"
                      }
                      disabled={
                          !recipientSelectionDirty ||
                          !canSaveRecipientSelection ||
                          updateOperationsDispatchSelectionMutation.isPending
                      }
                      onClick={() => updateOperationsDispatchSelectionMutation.mutate()}
                    >
                      {updateOperationsDispatchSelectionMutation.isPending
                          ? "Saving…"
                          : !isActiveOtherDispatchStage &&
                            recipientSelection.preferredPartnerUids.length === 0
                            ? "Save & notify others now"
                            : "Save recipients"}
                    </Button>
                  ) : null}
                </div>
              </div>
              {canEditOperationsSelection ? (
                <p className="rounded-md bg-white/70 px-3 py-2 text-xs text-gray-600">
                  {operationsDispatchNeedsRestart
                    ? "The previous notification attempt failed and dispatch was stopped. Review the selected recipients and use Retry dispatch. Partners with a confirmed previous push will not be notified again."
                    : isActiveOtherDispatchStage
                    ? "The other-partner stage is active. You can change its recipients; newly selected partners are notified when you save, and removed partners can no longer accept. Preferred recipients are locked. A push already sent cannot be recalled."
                    : operationsDispatchAlreadyStarted
                      ? "Unselected partners won’t receive offers. While preferred offers are active, you can change either list; newly selected preferred partners are notified when you save. A push already sent cannot be recalled, but a removed partner can no longer accept this offer."
                      : "Select recipients before starting. Only selected partners receive offers; with no preferred partners selected, selected other partners are notified immediately."}
                </p>
              ) : null}
              {operationsDispatchAlreadyStarted && isActiveOtherDispatchStage && !canEditOperationsSelection ? (
                <p className="rounded-md bg-white/70 px-3 py-2 text-xs text-gray-600">
                  Dispatch recipient changes require open, unassigned work before its scheduled start.
                </p>
              ) : null}
              {!canStartOperationsDispatch && !operationsDispatchAlreadyStarted ? (
                <p className="rounded-md bg-white/70 px-3 py-2 text-xs text-gray-600">
                  {operationsDispatchClosed
                    ? "This dispatch has already closed."
                    : !hasSelectedRecipients
                      ? "Select at least one partner before starting dispatch."
                      : "Dispatch requires open, unassigned work before its scheduled start."}
                </p>
              ) : null}
              {operationsDispatchAlreadyStarted && !canEditActiveRecipients ? (
                <p className="rounded-md bg-white/70 px-3 py-2 text-xs text-gray-600">
                  Recipient selection is locked because the other-partner stage has started or this dispatch has closed.
                </p>
              ) : null}
              {operationsDispatchClosed && operationsDispatchAlreadyStarted ? (
                <p className="rounded-md bg-white/70 px-3 py-2 text-xs text-gray-600">
                  This dispatch has already closed.
                </p>
              ) : null}
              {dispatchPreviewQuery.isError ? (
                <p className="text-xs text-red-700">
                  {dispatchPreviewQuery.error instanceof Error
                    ? dispatchPreviewQuery.error.message
                    : "Could not load eligible partners."}
                </p>
              ) : dispatchPreviewQuery.isLoading ? (
                <p className="text-xs text-gray-600">Checking eligible partners…</p>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {([
                    {
                      key: "preferred",
                      title: "Preferred partners",
                      partners: dispatchPreview?.preferredPartners || [],
                    },
                    {
                      key: "other",
                      title: "Other eligible partners",
                      partners: dispatchPreview?.otherEligiblePartners || [],
                    },
                  ] as const).map(({ key, title, partners }) => {
                    const pageCount = Math.max(1, Math.ceil(partners.length / PREVIEW_PAGE_SIZE));
                    const page = Math.min(previewPages[key], pageCount);
                    const firstIndex = (page - 1) * PREVIEW_PAGE_SIZE;
                    const visiblePartners = partners.slice(firstIndex, firstIndex + PREVIEW_PAGE_SIZE);

                    return (
                      <div key={key} className="space-y-2">
                        {(() => {
                          const selectionKey =
                            key === "preferred"
                              ? "preferredPartnerUids"
                              : "otherEligiblePartnerUids";
                          const selectedUids = recipientSelection[selectionKey];
                          const canEditThisGroup =
                            canEditOperationsSelection &&
                            !(key === "preferred" && isActiveOtherDispatchStage);
                          return (
                            <>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-xs font-semibold text-gray-800">
                                  {title} ({partners.length} · {selectedUids.length} selected)
                                </h4>
                                {partners.length > 0 && canEditThisGroup ? (
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      className="text-[11px] font-medium text-blue-700 hover:underline"
                                      onClick={() =>
                                        setRecipientGroup(
                                          selectionKey,
                                          partners.map((partner) => partner.uid),
                                        )
                                      }
                                    >
                                      Select all
                                    </button>
                                    <button
                                      type="button"
                                      className="text-[11px] font-medium text-gray-600 hover:underline"
                                      onClick={() => setRecipientGroup(selectionKey, [])}
                                    >
                                      Clear
                                    </button>
                                  </div>
                                ) : key === "preferred" && isActiveOtherDispatchStage ? (
                                  <span className="text-[11px] text-gray-500">
                                    Locked after preferred stage
                                  </span>
                                ) : null}
                              </div>
                              {partners.length > 0 ? (
                                <ul className="space-y-1.5">
                                  {visiblePartners.map((partner: OperationsDispatchPreviewPartner) => (
                                    <li
                                      key={partner.uid}
                                      className="rounded-md border border-gray-200 bg-white px-2.5 py-2 text-xs"
                                    >
                                      <label className="flex cursor-pointer items-start gap-2">
                                        <input
                                          type="checkbox"
                                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-blue-600"
                                          checked={selectedUids.includes(partner.uid)}
                                          disabled={!canEditThisGroup}
                                          aria-label={`Select ${partner.name} for dispatch`}
                                          onChange={(event) => {
                                            const nextSelection = event.target.checked
                                              ? [...selectedUids, partner.uid]
                                              : selectedUids.filter((uid) => uid !== partner.uid);
                                            setRecipientGroup(selectionKey, nextSelection);
                                          }}
                                        />
                                        <span>
                                          <span className="font-medium text-gray-900">
                                            {partner.name}
                                          </span>
                                          <span className="text-gray-600">
                                            {" · "}{partner.workArea}
                                            {partner.distKm != null
                                              ? ` · ${partner.distKm.toFixed(1)} km`
                                              : ""}
                                            {partner.shiftTiming ? ` · ${partner.shiftTiming}` : ""}
                                          </span>
                                        </span>
                                      </label>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-xs text-gray-500">
                                  No currently eligible partners in this group.
                                </p>
                              )}
                            </>
                          );
                        })()}
                        {partners.length > PREVIEW_PAGE_SIZE ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <span className="text-[11px] text-gray-500">
                              Showing {firstIndex + 1}-{Math.min(firstIndex + PREVIEW_PAGE_SIZE, partners.length)} of {partners.length}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={page <= 1}
                                onClick={() => setPreviewPage(key, page - 1)}
                              >
                                Previous
                              </Button>
                              <span className="text-[11px] text-gray-600">
                                {page}/{pageCount}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px]"
                                disabled={page >= pageCount}
                                onClick={() => setPreviewPage(key, page + 1)}
                              >
                                Next
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {isTeamPosted ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              Team-posted work: only eligible partners whose phone is listed in Task-Posted Email exclusions can receive notifications.
            </div>
          ) : null}

          {isHourlyTask && (
            <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium border ${
              hasStrictGenderCheck
                ? preferredGender === "female"
                  ? "bg-pink-50 border-pink-200 text-pink-800"
                  : "bg-blue-50 border-blue-200 text-blue-800"
                : "bg-gray-50 border-gray-200 text-gray-600"
            }`}>
              <ShieldCheck className="h-3.5 w-3.5 flex-shrink-0" />
              <span>
                {hasStrictGenderCheck
                  ? <>Strict gender check active — customer requested <strong>{GENDER_LABEL[preferredGender!] ?? preferredGender}</strong> helper only.</>
                  : preferredGender === "any" || !preferredGender
                    ? "No gender preference — any otherwise eligible partner can be assigned."
                    : `Gender preference: ${GENDER_LABEL[preferredGender] ?? preferredGender}`}
              </span>
            </div>
          )}

          {progress ? (
            <section className="rounded-lg border border-gray-200 p-3 space-y-3">
              <p className="text-xs text-gray-600">
                {isOperationsTask
                  ? "Dispatch starts only after an administrator selects Start dispatch above."
                  : isTeamPosted
                  ? "For team-posted work, offers are sent only to eligible team partners identified by the Task-Posted Email exclusion list."
                  : "Preferred partners are notified first. Other eligible partners are notified after 45 minutes if no one accepts. Each sent offer remains available until someone accepts, the work is cancelled, or its scheduled start time arrives. “Push sent” is recorded only when the notification service confirms a device send."}
              </p>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-gray-900">Dispatch progress</p>
                  <p className="text-xs text-gray-600">
                    Current stage: {progress.currentStage === "assigned" ? "Assigned" : progress.currentStage === "closed" ? "Closed" : STAGES.find((stage) => stage.key === progress.currentStage)?.label || "Not started"}
                    {currentStage ? ` · ${stageStatusLabel(currentStage.status)}` : ""}
                  </p>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {progress.stages.filter((stage) => stage.stage !== "preferred").map((stage) => (
                  <div key={stage.stage} className="rounded-md bg-gray-50 p-2">
                    <p className="text-xs font-medium text-gray-800">
                      {stage.stage === "area_rule" ? "Preferred partners" : "Other eligible partners"}
                    </p>
                    <p className="text-[11px] text-gray-600">
                      {stageStatusLabel(stage.status)} · {stage.eligibleCount} eligible · {stage.notifiedCount} push sent
                    </p>
                    {stage.stage !== "all" ? (
                      <p className="text-[11px] text-gray-500">
                        {stage.acceptedCount} accepted · {stage.rejectedCount} rejected · {stage.timedOutCount} timed out
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
              {isAssigned || progress.currentStage === "assigned" ? (
                <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  Assigned to {progress.assignedPartnerName || task.assignedHelperName || task.assigneeName || "partner"}{progress.assignedAt ? ` at ${formatDateTime(progress.assignedAt)}` : ""}. Further dispatch stopped.
                </p>
              ) : null}
              <p className={`text-xs ${
                progress.supportEscalation.status === "escalated" ? "font-semibold text-amber-800" : "text-gray-600"
              }`}>
                {progress.supportEscalation.status === "escalated"
                  ? `Support escalation: escalated at ${formatDateTime(progress.supportEscalation.escalatedAt)}`
                  : progress.supportEscalation.status === "stopped"
                    ? "Support escalation stopped because a partner was assigned."
                    : `Support escalation pending; due ${formatDateTime(progress.supportEscalation.dueAt)} if still unassigned.`}
              </p>
            </section>
          ) : (
            <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">
              No persisted dispatch progress is available for this work.
            </p>
          )}

          {STAGES.map((stage) => {
            const stageProgress = progress?.stages.find((item) => item.stage === stage.key);
            const seenPartnerIds = new Set<string>();
            const areaRows = dispatchLogs
              .map((area) => ({
                area,
                candidates: stageCandidates(area, stage.key).filter((candidate) => {
                  const partnerId = candidate.partnerUid || candidate.partnerId;
                  if (!partnerId) return true;
                  if (seenPartnerIds.has(partnerId)) return false;
                  seenPartnerIds.add(partnerId);
                  return true;
                }),
              }))
              .filter((row) => row.candidates.length > 0);
            const eligibleUids = Array.from(new Set(
              areaRows
                .flatMap(({ candidates }) => candidates)
                .filter((candidate) => candidate.status !== "ineligible" && candidate.partnerUid)
                .map((candidate) => candidate.partnerUid as string),
            ));
            const canNotifyThisStage =
              canNotifyImmediately && (stage.key !== "all" || canStartOtherStage);

            return (
              <section key={stage.key} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-gray-900">{stage.label}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isOperationsTask && (
                    <>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5 px-2 text-xs"
                        disabled={!canNotifyThisStage || notifyStageMutation.isPending}
                        title={
                          canNotifyThisStage
                            ? `Send a push notification now to eligible ${stage.label.toLowerCase()}`
                            : isTeamPosted
                              ? "Notifications are available only for open, unassigned work"
                            : stage.key === "all" && hasAcceptedPreferredPartner
                              ? "A preferred partner has accepted this work."
                              : stage.key === "all" && hasEligiblePreferredPartners
                                ? "Other eligible partners can be notified after the 45-minute preferred-partner window ends."
                                : "Notifications are unavailable for assigned or closed work"
                        }
                        onClick={() => notifyStageMutation.mutate(stage.key)}
                      >
                        <Send className="h-3 w-3" />
                        Notify immediately
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 border-emerald-200 px-2 text-xs text-emerald-700 hover:bg-emerald-50"
                      disabled={whatsappMutation.isPending || !canNotifyThisStage || eligibleUids.length === 0}
                      title={
                        isTeamPosted
                          ? "Only eligible partners listed in Task-Posted Email exclusions will receive WhatsApp"
                          : stage.key === "all" && !canStartOtherStage
                          ? "Other eligible partners can be notified after the 45-minute preferred-partner window ends without an acceptance."
                          : "Send WhatsApp to all eligible partners in this dispatch stage"
                      }
                      onClick={() => {
                        whatsappMutation.mutate({ stage: stage.key, recipientUids: eligibleUids });
                      }}
                    >
                      <MessageCircle className="h-3 w-3" />
                      Send WhatsApp to all
                    </Button>
                    </>
                    )}
                    <span className="text-xs text-gray-500">
                      {stageStatusLabel(stageProgress?.status)}
                      {stageProgress?.startedAt ? ` · Started ${formatDateTime(stageProgress.startedAt)}` : ""}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  {isTeamPosted
                    ? "Only candidates whose phone is in Task-Posted Email exclusions are notified; other candidates are shown for Operations."
                    : isOperationsTask
                      ? "Dispatch history is separate from the live eligibility preview above."
                      : stage.description}
                </p>
                {areaRows.length ? (
                  areaRows.map(({ area, candidates }) => (
                  <AreaCandidates
                    key={`${stage.key}-${area.area}`}
                    area={area}
                    candidates={candidates}
                    stage={stage.key}
                    activeOfferUids={activeOfferUids}
                    getWhatsAppStatus={(partnerUid) =>
                      partnerUid ? whatsappStatuses.get(`${partnerUid}:${stage.key}`) : undefined}
                    onResendWhatsApp={(candidate, candidateStage) =>
                      resendMutation.mutate({ candidate, stage: candidateStage })}
                    resendPending={resendMutation.isPending}
                    canResendWhatsApp={canNotifyImmediately && canStartOtherStage}
                    allowNotifications={!isOperationsTask}
                    scheduledNotificationAt={
                      stage.key === "all" ? scheduledOtherStageNotificationAt : undefined
                    }
                  />
                  ))
                ) : (
                  <p className="text-xs text-gray-500">
                    {!progress
                      ? isOperationsTask
                        ? "Dispatch has not started. Use Start dispatch above when ready."
                        : "Dispatch has not started for this stage."
                      : stageProgress?.eligibleCount
                      ? "Partner-level dispatch records are not available for this stage."
                      : isOperationsTask
                        ? "No dispatch records have been recorded for this stage."
                        : "No eligible partner records for this stage."}
                  </p>
                )}
              </section>
            );
          })}

          {!dispatchLogs.length && !progress ? (
            <p className="text-xs text-gray-500">
              {isOperationsTask
                ? "No dispatch history has been recorded yet; see the live eligibility preview above."
                : "No backend dispatch data has been recorded."}
            </p>
          ) : null}
        </CardContent>
      )}
    </Card>
  );
}

export default BookNowDispatchLogCard;

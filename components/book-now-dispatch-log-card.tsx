"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, ListFilter, Send, ShieldCheck, ShieldX, MessageCircle } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  getWorkWhatsAppDispatchStatuses,
  notifyBookNowDispatchStage,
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
                {candidate.partnerUid ? (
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
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const queryClient = useQueryClient();
  const dispatchLogs = task.dispatchLogs || [];
  const { data: whatsappStatusResponse } = useQuery({
    queryKey: ["task-whatsapp-dispatch-status", task.taskId],
    queryFn: () => getWorkWhatsAppDispatchStatuses(task.taskId),
    enabled: Boolean(task.taskId),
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
    isHourlyPartnerOfferTask(task) &&
    task.status === "open" &&
    !isAssigned &&
    progress?.currentStage !== "assigned";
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
                {isTeamPosted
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
                    <span className="text-xs text-gray-500">
                      {stageStatusLabel(stageProgress?.status)}
                      {stageProgress?.startedAt ? ` · Started ${formatDateTime(stageProgress.startedAt)}` : ""}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  {isTeamPosted
                    ? "Only candidates whose phone is in Task-Posted Email exclusions are notified; other candidates are shown for Operations."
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
                    scheduledNotificationAt={
                      stage.key === "all" ? scheduledOtherStageNotificationAt : undefined
                    }
                  />
                  ))
                ) : (
                  <p className="text-xs text-gray-500">
                    {!progress
                      ? "Dispatch has not started for this stage."
                      : stageProgress?.eligibleCount
                      ? "Partner-level dispatch records are not available for this stage."
                      : "No eligible partner records for this stage."}
                  </p>
                )}
              </section>
            );
          })}

          {!dispatchLogs.length && !progress ? (
            <p className="text-xs text-gray-500">No backend dispatch data has been recorded.</p>
          ) : null}
        </CardContent>
      )}
    </Card>
  );
}

export default BookNowDispatchLogCard;

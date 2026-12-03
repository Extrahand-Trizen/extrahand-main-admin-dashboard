import { Briefcase, Store, Users } from "lucide-react";
import type { BadgeProps } from "@/components/ui/badge";
import type { User } from "@/types";
import {
  BROADCAST_APP_OPTIONS,
  type BroadcastApp,
  type BroadcastStatus,
  type NotificationBroadcast,
} from "@/lib/api/notifications";

export const NOTIFICATION_HISTORY_QUERY_KEY = "notification-broadcasts";

export const APP_ICONS: Record<BroadcastApp, React.ComponentType<{ className?: string }>> = {
  customer_app: Users,
  helper_app: Briefcase,
  seller_app: Store,
};

export const STATUS_BADGES: Record<BroadcastStatus, { label: string; variant: BadgeProps["variant"] }> = {
  queued: { label: "Queued", variant: "outline" },
  scheduled: { label: "Scheduled", variant: "outline" },
  sending: { label: "Sending", variant: "warning" },
  sent: { label: "Sent", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "secondary" },
};

export type SelectedRecipient = { userId: string; name: string; contact: string };

export function appLabel(app: BroadcastApp | null | undefined): string {
  return BROADCAST_APP_OPTIONS.find((option) => option.value === app)?.label || "Unknown app";
}

export function toRecipient(user: User): SelectedRecipient | null {
  const userId = user.userId || user.uid;
  if (!userId) return null;
  return {
    userId,
    name: user.name || user.fullName || "Unnamed user",
    contact: user.phone || user.email || "",
  };
}

/** Selected broadcasts must count stored IDs, not the worker's later audienceSize. */
export function recipientCount(row: NotificationBroadcast): number | null {
  if (row.recipientType === "selected" && Array.isArray(row.userIds) && row.userIds.length > 0) {
    return row.userIds.length;
  }
  return row.recipientCount;
}

export function recipientCountLabel(row: NotificationBroadcast): string {
  const count = recipientCount(row);
  return count === null ? "Calculating..." : count.toLocaleString("en-IN");
}

export function recipientSummary(row: NotificationBroadcast): string {
  const count = recipientCount(row);
  if (row.recipientType === "selected") {
    const selectedCount = count ?? 0;
    return `${selectedCount.toLocaleString("en-IN")} selected user${selectedCount === 1 ? "" : "s"}`;
  }
  if (row.recipientType === "location") {
    return row.audienceFilter?.city
      ? `Location: ${row.audienceFilter.city}`
      : "Location users";
  }
  return "All Users";
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, History, Loader2, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getAadhaarWhatsAppCampaign,
  listAadhaarWhatsAppCampaigns,
  type AadhaarWhatsAppCampaign,
  type AadhaarWhatsAppCampaignRecipient,
} from "@/lib/api/aadhaar-followups";
import { useAuth } from "@/lib/hooks/useAuth";
import { formatDateTime } from "@/lib/utils";

const HISTORY_QUERY_KEY = ["aadhaar-whatsapp-campaign-history"];

function recipientStatus(status: AadhaarWhatsAppCampaignRecipient["status"]) {
  if (status === "failed") return { label: "Failed", variant: "destructive" as const };
  if (status === "unknown") return { label: "Outcome unknown", variant: "warning" as const };
  if (status === "pending") return { label: "Not sent yet", variant: "outline" as const };
  if (status === "sending") return { label: "Sending", variant: "warning" as const };
  if (status === "accepted") return { label: "Accepted", variant: "secondary" as const };
  if (status === "sent") return { label: "Sent", variant: "success" as const };
  if (status === "delivered") return { label: "Delivered", variant: "success" as const };
  return { label: "Read", variant: "success" as const };
}

function campaignStatus(campaign: AadhaarWhatsAppCampaign) {
  if (campaign.counts.pending > 0) {
    return { label: campaign.counts.accepted > 0 ? "Sending" : "Not sent yet", variant: "warning" as const };
  }
  if (campaign.counts.failed > 0 || campaign.counts.unknown > 0) {
    return { label: "Completed with issues", variant: "secondary" as const };
  }
  return {
    label: campaign.counts.accepted > 0 ? "Sent" : "Not sent",
    variant: campaign.counts.accepted > 0 ? "success" as const : "outline" as const,
  };
}

export default function AadhaarWhatsAppCampaignHistoryPage() {
  const router = useRouter();
  const { isSuperAdmin, user, loading: authLoading } = useAuth();
  const isOperationsAdmin = ["operations_admin", "operation_admin", "operations"].includes(user?.role || "");
  const canAccess = isSuperAdmin || user?.role === "platform_admin" || isOperationsAdmin;
  const [page, setPage] = useState(1);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [recipientStatusFilter, setRecipientStatusFilter] = useState("all");

  const historyQuery = useQuery({
    queryKey: [...HISTORY_QUERY_KEY, page],
    queryFn: () => listAadhaarWhatsAppCampaigns(page),
    enabled: canAccess && !authLoading,
    refetchInterval: (query) =>
      query.state.data?.data.some(
        (campaign) =>
          campaign.counts.pending > 0 || campaign.counts.accepted > campaign.counts.delivered,
      )
        ? 10000
        : false,
  });
  const campaignQuery = useQuery({
    queryKey: ["aadhaar-whatsapp-campaign", selectedCampaignId],
    queryFn: () => getAadhaarWhatsAppCampaign(selectedCampaignId!),
    enabled: canAccess && !authLoading && Boolean(selectedCampaignId),
    refetchInterval: (query) =>
      query.state.data &&
      (query.state.data.counts.pending > 0 ||
        query.state.data.counts.accepted > query.state.data.counts.delivered)
        ? 10000
        : false,
  });

  const campaignRecipients = useMemo(() => {
    const search = recipientSearch.trim().toLowerCase();
    const recipients = campaignQuery.data?.recipients || [];
    return recipients.filter((recipient) => {
      const matchesStatus =
        recipientStatusFilter === "all" || recipient.status === recipientStatusFilter;
      const matchesSearch =
        !search ||
        [recipient.userName, recipient.userId, recipient.phoneNumber]
          .join(" ")
          .toLowerCase()
          .includes(search);
      return matchesStatus && matchesSearch;
    });
  }, [campaignQuery.data, recipientSearch, recipientStatusFilter]);

  if (!authLoading && !canAccess) {
    router.replace("/dashboard");
    return null;
  }
  if (authLoading || !canAccess) {
    return <div className="p-8 text-sm text-gray-500">Checking access...</div>;
  }

  const campaigns = historyQuery.data?.data || [];
  const pagination = historyQuery.data?.pagination;
  const selectedCampaign = campaignQuery.data;

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
            Aadhaar WhatsApp campaign history
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-gray-600">
            Each selected group is one campaign, even when it is sent in batches of 100. Open a campaign to see the result for every recipient.
          </p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link href="/aadhaar-followups">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to follow-ups
          </Link>
        </Button>
      </header>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b bg-slate-50/70 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50">
              <History className="h-4 w-4 text-amber-600" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-lg sm:text-xl">Campaigns</CardTitle>
              <CardDescription>
                {pagination?.total.toLocaleString("en-IN") || "0"} campaign{pagination?.total === 1 ? "" : "s"}
              </CardDescription>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => historyQuery.refetch()}
            disabled={historyQuery.isFetching}
            aria-label="Refresh Aadhaar campaign history"
          >
            <RefreshCw className={historyQuery.isFetching ? "animate-spin" : undefined} />
          </Button>
        </CardHeader>
        <CardContent className="space-y-2 px-4 py-3">
          {historyQuery.isLoading ? (
            <div className="py-10 text-center text-sm text-gray-500">
              <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
              Loading campaign history...
            </div>
          ) : historyQuery.isError ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-8 text-center text-sm text-red-700">
              {historyQuery.error instanceof Error
                ? historyQuery.error.message
                : "Could not load campaign history."}
            </p>
          ) : campaigns.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center">
              <History className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">No campaigns yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Aadhaar WhatsApp campaigns will appear here after they are sent.
              </p>
            </div>
          ) : (
            campaigns.map((campaign) => {
              const status = campaignStatus(campaign);
              const metrics = [
                {
                  label: "Recipients",
                  value: campaign.counts.total,
                  className: "text-slate-900",
                },
                {
                  label: "Sent",
                  value: campaign.counts.accepted,
                  className: "text-emerald-700",
                },
                {
                  label: "Failed",
                  value: campaign.counts.failed,
                  className: "text-red-700",
                },
                {
                  label: "Unknown / pending",
                  value: campaign.counts.unknown + campaign.counts.pending,
                  className: "text-amber-700",
                },
              ];
              return (
                <article
                  key={campaign.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-all text-sm font-semibold text-slate-900 sm:text-base">
                          {campaign.templateName}
                        </h3>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-slate-500" title={campaign.id}>
                        {campaign.id}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(campaign.createdAt)} <span className="px-1">·</span>
                        Created by <span className="font-medium text-slate-700">{campaign.createdBy.name}</span>
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full shrink-0 sm:w-auto"
                      onClick={() => {
                        setRecipientSearch("");
                        setRecipientStatusFilter("all");
                        setSelectedCampaignId(campaign.id);
                      }}
                    >
                      View recipients
                    </Button>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {metrics.map((metric) => (
                      <div key={metric.label} className="rounded-lg bg-slate-50 px-2.5 py-1.5">
                        <p className="text-xs leading-4 text-slate-500">{metric.label}</p>
                        <p className={`mt-0.5 text-base font-semibold tabular-nums ${metric.className}`}>
                          {metric.value.toLocaleString("en-IN")}
                        </p>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })
          )}
          {pagination && pagination.pages > 1 && (
            <div className="flex items-center justify-between border-t pt-3">
              <p className="text-sm text-gray-500">
                Page {pagination.page} of {pagination.pages}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || historyQuery.isFetching}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= pagination.pages || historyQuery.isFetching}
                  onClick={() => setPage((current) => Math.min(pagination.pages, current + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(selectedCampaignId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedCampaignId(null);
            setRecipientSearch("");
            setRecipientStatusFilter("all");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedCampaign?.templateName || "Campaign recipients"}
            </DialogTitle>
            <DialogDescription>
              {selectedCampaign
                ? `${formatDateTime(selectedCampaign.createdAt)} · Created by ${selectedCampaign.createdBy.name} · ${selectedCampaign.counts.total.toLocaleString("en-IN")} recipients`
                : "Loading campaign recipients"}
            </DialogDescription>
          </DialogHeader>
          {campaignQuery.isLoading && (
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading campaign recipients...
            </p>
          )}
          {campaignQuery.isError && (
            <p role="alert" className="text-sm text-red-600">
              {campaignQuery.error instanceof Error
                ? campaignQuery.error.message
                : "Could not load campaign recipients."}
            </p>
          )}
          {selectedCampaign && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["Accepted", selectedCampaign.counts.accepted, "text-emerald-700"],
                  ["Failed", selectedCampaign.counts.failed, "text-red-700"],
                  ["Not sent yet", selectedCampaign.counts.pending, "text-slate-600"],
                ].map(([label, count, color]) => (
                  <div key={label} className="rounded-lg border bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className={`mt-1 text-xl font-semibold ${color}`}>{Number(count).toLocaleString("en-IN")}</p>
                  </div>
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={recipientSearch}
                  onChange={(event) => setRecipientSearch(event.target.value)}
                  placeholder="Search recipients by name, phone, or user ID"
                  aria-label="Search campaign recipients"
                  className="pl-9"
                />
              </div>
              <select
                value={recipientStatusFilter}
                onChange={(event) => setRecipientStatusFilter(event.target.value)}
                aria-label="Filter campaign recipients by status"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-56"
              >
                <option value="all">All statuses</option>
                <option value="accepted">Accepted</option>
                <option value="sent">Sent</option>
                <option value="failed">Failed</option>
                <option value="pending">Not sent yet</option>
                <option value="sending">Sending</option>
              </select>
              <div className="max-h-[52vh] overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Phone</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead>Failure reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {campaignQuery.isLoading ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-gray-500">
                          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                          Loading recipients...
                        </TableCell>
                      </TableRow>
                    ) : campaignQuery.isError ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-red-600">
                          {campaignQuery.error instanceof Error
                            ? campaignQuery.error.message
                            : "Could not load campaign recipients."}
                        </TableCell>
                      </TableRow>
                    ) : campaignRecipients.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-gray-500">
                          No recipients match this search.
                        </TableCell>
                      </TableRow>
                    ) : (
                      campaignRecipients.map((recipient) => {
                        const status = recipientStatus(recipient.status);
                        return (
                          <TableRow key={recipient.userId}>
                            <TableCell>
                              <p className="font-medium">{recipient.userName}</p>
                              <p className="text-xs text-gray-500">{recipient.userId}</p>
                            </TableCell>
                            <TableCell className="whitespace-nowrap">{recipient.phoneNumber}</TableCell>
                            <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
                            <TableCell className="whitespace-nowrap text-sm text-gray-600">
                              {recipient.submittedAt ? formatDateTime(recipient.submittedAt) : "—"}
                            </TableCell>
                            <TableCell className="max-w-[360px] whitespace-normal text-sm text-red-700">
                              {recipient.failureReason || "—"}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
              <p className="text-xs text-slate-500">
                Showing {campaignRecipients.length.toLocaleString("en-IN")} of {selectedCampaign.counts.total.toLocaleString("en-IN")} recipients.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

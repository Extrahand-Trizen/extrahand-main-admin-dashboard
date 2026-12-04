"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  MoreVertical,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  MessageSquare,
  CheckCircle,
  Clock,
  XCircle,
  Trash2,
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
import { deleteTicket, listTickets, updateTicketStatus } from "@/lib/api/support";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";
import { SupportTicket } from "@/types";
import Link from "next/link";
import { TableSkeleton } from "@/components/LoadingSkeleton";
import { useRouter } from "next/navigation";

const statusColors: Record<string, string> = {
  new: "secondary",
  read: "warning",
  replied: "warning",
  closed: "default",
};

const statusIcons: Record<string, any> = {
  new: Clock,
  read: Eye,
  replied: CheckCircle,
  closed: XCircle,
};

export default function SupportTicketsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasPermission, isSuperAdmin } = usePermissions();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(
    null,
  );
  const [ticketToDelete, setTicketToDelete] = useState<SupportTicket | null>(null);
  const [statusDialog, setStatusDialog] = useState<{
    open: boolean;
    status: "new" | "read" | "replied" | "closed" | null;
  }>({
    open: false,
    status: null,
  });

  const deleteTicketMutation = useMutation({
    mutationFn: (ticketId: string) => deleteTicket(ticketId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      toast.success("Support ticket permanently deleted");
      setTicketToDelete(null);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete support ticket");
    },
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["tickets", search, statusFilter, page, limit],
    queryFn: () =>
      listTickets({
        search: search.trim() || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        page,
        limit,
      }),
    enabled: hasPermission("support.ticket.list"),
    retry: false,
  });

  const {
    data: statusCounts,
    isLoading: isLoadingStatusCounts,
    error: statusCountsError,
  } = useQuery({
    queryKey: ["tickets", "status-counts", search],
    queryFn: async () => {
      const [newTickets, pendingTickets, repliedTickets, closedTickets] =
        await Promise.all(
          (["new", "read", "replied", "closed"] as const).map((status) =>
            listTickets({
              search: search.trim() || undefined,
              status,
              page: 1,
              limit: 1,
            }),
          ),
        );
      const totals = [
        newTickets.pagination?.total,
        pendingTickets.pagination?.total,
        repliedTickets.pagination?.total,
        closedTickets.pagination?.total,
      ];

      if (!totals.every((total): total is number => typeof total === "number")) {
        throw new Error("Ticket status counts were not included in the response");
      }

      return {
        new: totals[0],
        pending: totals[1],
        replied: totals[2],
        closed: totals[3],
      };
    },
    enabled: hasPermission("support.ticket.list"),
    retry: false,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({
      ticketId,
      status,
    }: {
      ticketId: string;
      status: "new" | "read" | "replied" | "closed";
    }) => updateTicketStatus(ticketId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
      toast.success("Ticket status updated successfully");
      setStatusDialog({ open: false, status: null });
      setSelectedTicket(null);
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to update ticket status");
    },
  });

  const handleStatusChange = (
    ticket: SupportTicket,
    status: "new" | "read" | "replied" | "closed",
  ) => {
    setSelectedTicket(ticket);
    setStatusDialog({ open: true, status });
  };

  const confirmStatusChange = () => {
    if (!selectedTicket || !statusDialog.status) return;
    updateStatusMutation.mutate({
      ticketId: selectedTicket._id,
      status: statusDialog.status,
    });
  };

  const tickets = data?.data || [];
  const pagination = data?.pagination || {
    page: 1,
    limit: 20,
    total: 0,
    pages: 1,
  };

  if (!hasPermission("support.ticket.list")) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-500">
          You don't have permission to view support tickets.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Support Tickets</h1>
        <p className="mt-2 text-sm text-gray-600">
          Manage customer support requests and inquiries
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="search">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="search"
                  placeholder="Search by name, email, or subject..."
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
              <Label htmlFor="status">Status</Label>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="read">Read</SelectItem>
                  <SelectItem value="replied">Replied</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Ticket Status Counts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            ["New", statusCounts?.new],
            ["Pending", statusCounts?.pending],
            ["Replied", statusCounts?.replied],
            ["Closed", statusCounts?.closed],
          ] as const
        ).map(([label, count]) => (
          <Card
            key={label}
            className="flex items-center justify-between px-4 py-2.5"
          >
            <CardTitle className="text-sm font-medium text-gray-600">
              {label}
            </CardTitle>
            <div className="text-xl font-bold text-gray-900">
              {isLoadingStatusCounts ? "—" : count?.toLocaleString() ?? "—"}
            </div>
          </Card>
        ))}
      </div>
      {statusCountsError && (
        <p className="text-sm text-red-600">
          Failed to load ticket status counts. Please try again.
        </p>
      )}

      {/* Tickets Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Tickets List</CardTitle>
            <Badge variant="secondary">
              {pagination.total} {pagination.total === 1 ? "ticket" : "tickets"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <TableSkeleton rows={5} />
          ) : error ? (
            <div className="text-center py-8 text-red-600">
              Failed to load tickets. Please try again.
            </div>
          ) : tickets.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No tickets found
            </div>
          ) : (
            <>
              <div className="rounded-md border border-gray-200 overflow-hidden">
                <Table className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[42%] sm:w-[38%]">
                        Ticket
                      </TableHead>
                      <TableHead className="w-[30%] sm:w-[25%] md:w-[22%]">
                        Customer
                      </TableHead>
                      <TableHead className="hidden md:table-cell md:w-[15%]">
                        Status
                      </TableHead>
                      <TableHead className="hidden lg:table-cell lg:w-[16%]">
                        Created
                      </TableHead>
                      <TableHead className="w-[4.5rem] text-right sm:w-[5rem]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tickets.map((ticket) => {
                      const StatusIcon =
                        statusIcons[ticket.status] || MessageSquare;
                      const customerId = ticket.userId || ticket.userUid;
                      return (
                        <TableRow
                          key={ticket._id}
                          role="link"
                          tabIndex={0}
                          aria-label={`View support ticket: ${ticket.subject}`}
                          className="cursor-pointer hover:bg-amber-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500"
                          onClick={() => router.push(`/support/tickets/${ticket._id}`)}
                          onKeyDown={(event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              router.push(`/support/tickets/${ticket._id}`);
                            }
                          }}
                        >
                          <TableCell className="w-[42%] sm:w-[38%]">
                            <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                                <MessageSquare className="h-5 w-5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="line-clamp-1 break-all font-medium text-gray-900">
                                  {ticket.subject}
                                </div>
                                <div className="line-clamp-2 break-words text-sm text-gray-500">
                                  {ticket.message}
                                </div>
                                <div className="mt-2 md:hidden">
                                  <Badge variant={statusColors[ticket.status] as any}>
                                    {ticket.status}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="w-[30%] break-words sm:w-[25%] md:w-[22%]">
                            <div className="min-w-0">
                              {customerId ? (
                                <Link
                                  className="break-all text-sm font-medium text-amber-800 hover:underline"
                                  href={`/users/${encodeURIComponent(customerId)}`}
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  {ticket.name}
                                </Link>
                              ) : (
                                <div className="break-all text-sm font-medium text-gray-900">
                                  {ticket.name}
                                </div>
                              )}
                              <div className="mt-1 break-all text-xs text-gray-700">
                                {ticket.phone || ticket.mobile || ticket.phoneNumber || "No phone number"}
                              </div>
                              {ticket.email && (
                                <div className="mt-1 hidden break-all text-xs text-gray-500 sm:block">
                                  {ticket.email}
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell md:w-[15%]">
                            <Badge variant={statusColors[ticket.status] as any}>
                              <StatusIcon className="mr-1 h-3 w-3" />
                              {ticket.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden lg:table-cell lg:w-[16%] text-sm text-gray-500">
                            {formatDate(ticket.createdAt)}
                          </TableCell>
                          <TableCell
                            className="w-[4.5rem] text-right sm:w-[5rem]"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Actions for ${ticket.subject}`}
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link href={`/support/tickets/${ticket._id}`}>
                                    <Eye className="mr-2 h-4 w-4" />
                                    View Details
                                  </Link>
                                </DropdownMenuItem>
                                {hasPermission("support.ticket.update") && (
                                  <>
                                    {ticket.status !== "new" && (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleStatusChange(ticket, "new")
                                        }
                                      >
                                        <Clock className="mr-2 h-4 w-4" />
                                        Mark as New
                                      </DropdownMenuItem>
                                    )}
                                    {ticket.status !== "read" && (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleStatusChange(ticket, "read")
                                        }
                                      >
                                        <Eye className="mr-2 h-4 w-4" />
                                        Mark as Read
                                      </DropdownMenuItem>
                                    )}
                                    {ticket.status !== "replied" && (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleStatusChange(ticket, "replied")
                                        }
                                      >
                                        <CheckCircle className="mr-2 h-4 w-4" />
                                        Mark as Replied
                                      </DropdownMenuItem>
                                    )}
                                    {ticket.status !== "closed" && (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleStatusChange(ticket, "closed")
                                        }
                                      >
                                        <XCircle className="mr-2 h-4 w-4" />
                                        Close Ticket
                                      </DropdownMenuItem>
                                    )}
                                  </>
                                )}
                                {isSuperAdmin && ticket.source !== "Support Service" && (
                                  <DropdownMenuItem
                                    className="text-amber-800 focus:bg-amber-50 focus:text-amber-900"
                                    onSelect={() => setTicketToDelete(ticket)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete Ticket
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
              {pagination.pages > 1 && (
                <div className="flex items-center justify-between mt-4">
                  <div className="text-sm text-gray-600">
                    Showing {(page - 1) * limit + 1} to{" "}
                    {Math.min(page * limit, pagination.total)} of{" "}
                    {pagination.total} tickets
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
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Status Update Dialog */}
      <Dialog
        open={statusDialog.open}
        onOpenChange={(open) => setStatusDialog({ ...statusDialog, open })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Ticket Status</DialogTitle>
            <DialogDescription>
              {selectedTicket && statusDialog.status && (
                <>
                  Are you sure you want to mark this ticket as "
                  {statusDialog.status}"?
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setStatusDialog({ open: false, status: null })}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmStatusChange}
              disabled={updateStatusMutation.isPending}
            >
              {updateStatusMutation.isPending ? "Updating..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(ticketToDelete)}
        onOpenChange={(open) => {
          if (!deleteTicketMutation.isPending && !open) setTicketToDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete support ticket?</DialogTitle>
            <DialogDescription>
              {`This permanently deletes "${ticketToDelete?.subject || "this ticket"}". This action cannot be undone.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTicketToDelete(null)}
              disabled={deleteTicketMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => ticketToDelete && deleteTicketMutation.mutate(ticketToDelete._id)}
              disabled={deleteTicketMutation.isPending}
            >
              {deleteTicketMutation.isPending ? "Deleting..." : "Delete Permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

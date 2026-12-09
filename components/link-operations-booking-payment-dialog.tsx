"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  getOperationsBookingPaymentLinks,
  linkOperationsBookingPayment,
  type OperationsBookingPaymentLink,
} from "@/lib/api/operations-booking";

export function LinkOperationsBookingPaymentDialog({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [paymentReference, setPaymentReference] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [linkedTasks, setLinkedTasks] = useState<OperationsBookingPaymentLink[]>([]);
  const [isCheckingLinks, setIsCheckingLinks] = useState(false);
  const mutation = useMutation({
    mutationFn: (reassignExistingTask: boolean) =>
      linkOperationsBookingPayment(
        orderId,
        paymentReference.trim(),
        couponApplied,
        reassignExistingTask,
      ),
    onSuccess: () => {
      toast.success("Payment linked to booking.");
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["task"] });
      queryClient.invalidateQueries({ queryKey: ["task-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["task-payouts"] });
      queryClient.invalidateQueries({ queryKey: ["task-refunds"] });
      onClose();
    },
    onError: (error: Error) =>
      toast.error(error.message || "Failed to link payment to booking"),
  });

  const checkAndLinkPayment = async () => {
    setIsCheckingLinks(true);
    setLinkedTasks([]);
    try {
      const response = await getOperationsBookingPaymentLinks(
        orderId,
        paymentReference.trim(),
      );
      const existingTasks = response.data?.linkedTasks || [];
      if (existingTasks.length > 0) {
        setLinkedTasks(existingTasks);
        return;
      }
      mutation.mutate(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to check payment links",
      );
    } finally {
      setIsCheckingLinks(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending && !isCheckingLinks) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Link payment</DialogTitle>
          <DialogDescription>
            The payment must match the customer and GST-inclusive total. Existing task links will be shown before you confirm moving the payment. Confirm coupon use only when the original payment used one.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="operations-link-payment-id">Razorpay payment ID or Payins escrow ID</Label>
          <Input
            id="operations-link-payment-id"
            autoFocus
            placeholder="pay_... or escrow_..."
            value={paymentReference}
            onChange={(event) => {
              setPaymentReference(event.target.value);
              setLinkedTasks([]);
              if (!event.target.value.trim()) setCouponApplied(false);
            }}
          />
        </div>
        {linkedTasks.length > 0 && (
          <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <p className="font-medium">
              This payment is already linked to the following task(s):
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {linkedTasks.map((task) => (
                <li key={task.taskId}>
                  {task.title}
                  {task.bookingOrderId && (
                    <span className="ml-1 text-xs text-amber-800">
                      (booking {task.bookingOrderId})
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p>
              Updating will unlink the payment from these task(s) and link it to this booking.
            </p>
            <Button
              type="button"
              variant="outline"
              className="border-amber-500 text-amber-900 hover:bg-amber-100"
              onClick={() => mutation.mutate(true)}
              disabled={mutation.isPending || isCheckingLinks}
            >
              Update anyway
            </Button>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            className="accent-amber-600"
            checked={couponApplied}
            disabled={!paymentReference.trim()}
            onChange={(event) => setCouponApplied(event.target.checked)}
          />
          Coupon applied to the original payment
        </label>
        <p className="text-xs text-gray-500">
          If selected, the source escrow and original coupon redemption must verify.
        </p>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending || isCheckingLinks}
          >
            Cancel
          </Button>
          <Button
            onClick={checkAndLinkPayment}
            disabled={!paymentReference.trim() || mutation.isPending || isCheckingLinks}
          >
            {(mutation.isPending || isCheckingLinks) && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Link payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

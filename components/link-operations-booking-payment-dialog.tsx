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
import { linkOperationsBookingPayment } from "@/lib/api/operations-booking";

export function LinkOperationsBookingPaymentDialog({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [paymentReference, setPaymentReference] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      linkOperationsBookingPayment(orderId, paymentReference.trim()),
    onSuccess: () => {
      toast.success("Captured payment linked to booking.");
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

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Link captured payment</DialogTitle>
          <DialogDescription>
            The payment must be captured, unused, match the booking customer, and equal the server-calculated total. Escrow IDs already linked to another booking or task cannot be reused.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="operations-link-payment-id">Razorpay payment ID or Payins escrow ID</Label>
          <Input
            id="operations-link-payment-id"
            autoFocus
            placeholder="pay_... or escrow_..."
            value={paymentReference}
            onChange={(event) => setPaymentReference(event.target.value)}
          />
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={mutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={!paymentReference.trim() || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Link payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

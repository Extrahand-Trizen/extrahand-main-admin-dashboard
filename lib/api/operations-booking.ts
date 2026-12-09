import { apiRequest } from './client';
import { ApiResponse, Task } from '@/types';

export type OperationsBookingSlot = {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  timeSlot: 'morning' | 'midday' | 'afternoon' | 'evening';
  available: boolean;
};

type BookNowAvailability = {
  occupiedTimeStarts?: string[];
  occupiedBookingAnchors?: string[];
  partnerCapacityBySlot?: Record<string, number>;
};

const BOOK_NOW_STANDARD_MIN_LEAD_TIME_MINUTES = 3 * 60;
const BOOK_NOW_START_MINUTES: number[] = [];
for (let minute = 7 * 60; minute <= 19 * 60 + 30; minute += 30) {
  BOOK_NOW_START_MINUTES.push(minute);
}

function parseSlotMinutes(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (match[3].toUpperCase() === 'PM' && hour !== 12) hour += 12;
  if (match[3].toUpperCase() === 'AM' && hour === 12) hour = 0;
  return hour * 60 + minute;
}

function slotLabelAt(minutes: number): string {
  const hour24 = Math.floor(minutes / 60) % 24;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minutes % 60).padStart(2, '0')} ${period}`;
}

function timeSlotFor(startMinutes: number): OperationsBookingSlot['timeSlot'] {
  if (startMinutes < 11 * 60) return 'morning';
  if (startMinutes < 14 * 60) return 'midday';
  if (startMinutes < 17 * 60) return 'afternoon';
  return 'evening';
}

function slotIsUnavailable(
  startMinutes: number,
  startTime: string,
  date: string,
  durationMinutes: number,
  occupiedTimeStarts: string[],
  occupiedBookingAnchors: string[],
  partnerCapacityBySlot: Record<string, number>,
): boolean {
  if (startMinutes < 7 * 60 || startMinutes >= 20 * 60) return true;

  const today = new Date();
  const isToday =
    date ===
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (
    isToday &&
    startMinutes <
      today.getHours() * 60 +
        today.getMinutes() +
        BOOK_NOW_STANDARD_MIN_LEAD_TIME_MINUTES
  ) {
    return true;
  }

  const candidateEnd = startMinutes + durationMinutes;
  const occupiedStarts = [...occupiedTimeStarts, ...occupiedBookingAnchors];
  const normalizedOccupiedStarts = new Set(
    occupiedStarts
      .map(parseSlotMinutes)
      .filter((minute): minute is number => minute !== null),
  );
  const overlapsBooking = [...normalizedOccupiedStarts].some(
    (anchorStart) => startMinutes < anchorStart + 30 && anchorStart < candidateEnd,
  );
  if (overlapsBooking) return true;

  return (
    Object.keys(partnerCapacityBySlot).length > 0 &&
    !(partnerCapacityBySlot[startTime] > 0)
  );
}

export async function getOperationsBookingSlots(params: {
  date: string;
  city: string;
  durationMinutes: number;
  area?: string;
  serviceArea?: string;
  serviceAddress?: string;
  state?: string;
  lat?: number;
  lng?: number;
}): Promise<OperationsBookingSlot[]> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  const response = await apiRequest<ApiResponse<BookNowAvailability>>(
    `/api/v1/tasks/operations/slots?${query.toString()}`,
    {},
    { throwOnError: true },
  );
  if (!response?.success || !response.data) {
    throw new Error(response?.error || 'Failed to load available slots');
  }

  const occupiedTimeStarts = response.data.occupiedTimeStarts || [];
  const occupiedBookingAnchors = response.data.occupiedBookingAnchors || [];
  const partnerCapacityBySlot = response.data.partnerCapacityBySlot || {};
  const durationMinutes = Math.max(30, Math.round(Number(params.durationMinutes) || 30));
  return BOOK_NOW_START_MINUTES.map((startMinutes) => {
    const startTime = slotLabelAt(startMinutes);
    return {
      id: startTime,
      label: startTime,
      startTime,
      endTime: slotLabelAt(startMinutes + durationMinutes),
      timeSlot: timeSlotFor(startMinutes),
      available: !slotIsUnavailable(
        startMinutes,
        startTime,
        params.date,
        durationMinutes,
        occupiedTimeStarts,
        occupiedBookingAnchors,
        partnerCapacityBySlot,
      ),
    };
  });
}

export async function createOperationsBooking(payload: {
  customerProfileId: string;
  addressRef?: string;
  newAddress?: {
    address: string;
    area: string;
    city: string;
    state: string;
    pinCode: string;
    coordinates?: [number, number];
  };
  items: Array<{ skuSlug: string; categorySlug: string }>;
  scheduledDate: string;
  scheduledTimeStart: string;
  scheduledTimeEnd: string;
  timeSlot: 'morning' | 'midday' | 'afternoon' | 'evening';
  paymentReference?: string;
  couponApplied?: boolean;
  razorpayPaymentId?: string;
  checkoutAttemptId: string;
}): Promise<ApiResponse<{ order: { orderId: string }; tasks: Task[] }>> {
  const response = await apiRequest<ApiResponse<{ order: { orderId: string }; tasks: Task[] }>>(
    '/api/v1/tasks/operations',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { throwOnError: true },
  );
  if (!response?.success || !response.data?.order || !Array.isArray(response.data.tasks)) {
    throw new Error(response?.error || 'Failed to create booking');
  }
  return response;
}

export async function linkOperationsBookingPayment(
  orderId: string,
  paymentReference: string,
  couponApplied: boolean,
  reassignExistingTask = false,
): Promise<ApiResponse<{ order: { orderId: string }; tasks: Task[] }>> {
  const response = await apiRequest<ApiResponse<{ order: { orderId: string }; tasks: Task[] }>>(
    `/api/v1/tasks/operations/${encodeURIComponent(orderId)}/payment`,
    {
      method: 'POST',
      body: JSON.stringify({ paymentReference, couponApplied, reassignExistingTask }),
    },
    { throwOnError: true },
  );
  if (!response?.success || !response.data?.order || !Array.isArray(response.data.tasks)) {
    throw new Error(response?.error || 'Failed to link payment to booking');
  }
  return response;
}

export type OperationsBookingPaymentLink = {
  taskId: string;
  title: string;
  bookingOrderId: string;
};

export async function getOperationsBookingPaymentLinks(
  orderId: string,
  paymentReference: string,
): Promise<ApiResponse<{ linkedTasks: OperationsBookingPaymentLink[] }>> {
  const response = await apiRequest<
    ApiResponse<{ linkedTasks: OperationsBookingPaymentLink[] }>
  >(
    `/api/v1/tasks/operations/${encodeURIComponent(orderId)}/payment/check`,
    {
      method: 'POST',
      body: JSON.stringify({ paymentReference }),
    },
    { throwOnError: true },
  );
  if (!response?.success || !Array.isArray(response.data?.linkedTasks)) {
    throw new Error(response?.error || 'Failed to check payment links');
  }
  return response;
}

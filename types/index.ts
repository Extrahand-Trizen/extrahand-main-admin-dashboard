// User Types
export interface UserRegisteredAddress {
  type?: 'Point';
  coordinates?: [number, number];
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  addressDetails?: {
    doorNo?: string | null;
    landmark?: string | null;
    area?: string | null;
    city?: string | null;
    state?: string | null;
    pinCode?: string | null;
    country?: string | null;
  };
}

export interface User {
  _id?: string;
  profileId?: string;
  userId: string;
  uid?: string; // Firebase UID
  email: string;
  name: string;
  fullName?: string;
  phone?: string;
  gender?: string;
  dob?: string;
  role: 'Helper' | 'Customer' | 'Partner' | 'unknown';
  roles?: ('Helper' | 'Customer' | 'Partner')[];
  userType?: 'individual' | 'business';
  status: 'active' | 'suspended' | 'banned' | 'inactive';
  isVerified: boolean;
  isPaymentTester?: boolean;
  isEmailVerified?: boolean;
  isActive?: boolean;
  photoURL?: string;
  createdAt: string;
  updatedAt: string;
  lastActive?: string;
  registrationStatus?: {
    currentStep?: string;
    completedSteps?: string[];
  } | null;
  
  // Profile Details
  location?: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
    address?: string;
    city?: string;
    addressDetails?: {
      doorNo?: string;
      area?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      country?: string;
    };
    isPublic?: boolean;
  };
  homeLocation?: {
    type: 'Point';
    coordinates: [number, number];
    address?: string;
    city?: string;
    addressDetails?: {
      doorNo?: string;
      area?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      country?: string;
    };
    isPublic?: boolean;
  };
  customerRegisteredAddress?: UserRegisteredAddress | null;
  partnerRegisteredAddress?: UserRegisteredAddress | null;
  savedAddresses?: Array<{
    _id?: string;
    label: 'Home' | 'Work' | 'Other';
    address: string;
    coordinates: [number, number];
    city?: string;
    state?: string;
    country?: string;
    addressDetails?: {
      doorNo?: string;
      landmark?: string;
      area?: string;
      pinCode?: string;
    };
    name?: string;
    phone?: string;
    isDefault?: boolean;
    createdAt?: string;
  }>;
  
  // Skills
  skills?: {
    primaryCategory?: string;
    list?: Array<{
      name: string;
      category?: string;
      yearsOfExperience?: number;
      certified?: boolean;
      certificates?: Array<{
        title: string;
        issuedBy: string;
        issuedDate: string;
        documentUrl: string;
      }>;
      verified?: boolean;
    }>;
    updatedAt?: string;
  };
  
  // Statistics
  rating?: number;
  totalReviews?: number;
  totalTasks?: number;
  completedTasks?: number;
  postedTasks?: number;
  earnedAmount?: number;
  
  // Verification Details
  isAadhaarVerified?: boolean;
  aadhaarVerifiedAt?: string;
  maskedAadhaar?: string;
  aadhaarKyc?: {
    id?: string;
    verificationId?: string | null;
    sessionType?: string | null;
    status?: boolean | string | null;
    internalStatus?: string | null;
    visibleStatus?: string | null;
    failureReason?: string | null;
    visibleFailureAt?: string | null;
    createdAt?: string | null;
    updatedAt?: string | null;
    documents?: Array<{ label: string; url: string }>;
    imageUrls?: string[];
  } | null;
  isPANVerified?: boolean;
  panVerifiedAt?: string;
  maskedPan?: string;
  isBankVerified?: boolean;
  bankVerifiedAt?: string;
  maskedBankAccount?: string;
  bankAccount?: {
    accountHolderName?: string;
    bankName?: string;
    ifsc?: string;
  };
  partnerProfile?: {
    status?: string;
    onboardingCompleted?: boolean;
    gender?: string;
    dob?: string;
    categories?: string[];
    skills?: Record<string, string[]>;
    experience?: Record<string, unknown>;
    workAreas?: string[];
    serviceCityId?: string;
    vehicle?: {
      type?: string;
      number?: string;
    };
    businessName?: string;
    selfie?: string;
    dlNumber?: string;
    dlFront?: string;
    dlBack?: string;
    rc?: string;
    isDrivingLicenseVerified?: boolean;
    drivingLicenseVerificationStatus?: string;
    workPhotos?: string[];
    experienceProofs?: Record<string, string[]>;
  };
  helperWorkAreas?: string[];
  isFaceVerified?: boolean;
  phoneVerified?: boolean;
  isAdminVerified?: boolean;
  verificationTier?: number; // 0-3
  verificationBadge?: 'none' | 'basic' | 'verified' | 'trusted';
  lastVerifiedAt?: string;
  
  // Role Verifications
  roleVerifications?: {
    Helper?: {
      canAcceptTasks?: boolean;
      verifiedAt?: string;
      requirements?: {
        aadhaar?: boolean;
        pan?: boolean;
        bank?: boolean;
        skills?: boolean;
        emergency?: boolean;
      };
    };
    Customer?: {
      canPostTasks?: boolean;
      verifiedAt?: string;
      requirements?: {
        aadhaar?: boolean;
        paymentMethod?: boolean;
        businessPAN?: boolean;
        businessBank?: boolean;
      };
    };
  };
  
  // Business Profile
  business?: {
    name: string;
    type?: 'Private Limited' | 'LLP' | 'Partnership' | 'Sole Proprietorship' | 'Other';
    category?: string;
    description?: string;
    contactPerson?: string;
    contactPersonDesignation?: string;
    businessEmail?: string;
    businessPhone?: string;
    registeredAddress?: {
      street?: string;
      city?: string;
      state?: string;
      pincode?: string;
      country?: string;
    };
    pan?: {
      maskedPAN?: string;
      isPANVerified?: boolean;
      verifiedAt?: string;
    };
    bankAccount?: {
      maskedAccount?: string;
      isBankVerified?: boolean;
      verifiedAt?: string;
    };
    gstNumber?: string;
    registrationNumber?: string;
  };
  
  // Onboarding
  onboardingStatus?: {
    isCompleted: boolean;
    completedSteps: {
      location: boolean;
      roles: boolean;
      profile: boolean;
    };
    completedAt?: string;
    lastStep?: 'location' | 'roles' | 'profile';
  };
}

// Task Types
export interface Task {
  taskId: string;
  title: string;
  description: string;
  serviceIncludes?: string[];
  serviceNotIncludes?: string[];
  category: string;
  categorySlug?: string;
  categoryLabel?: string;
  subcategory?: string;
  status:
    | 'open'
    | 'assigned'
    | 'started'
    | 'in_progress'
    | 'review'
    | 'completed'
    | 'cancelled';
  customerId: string;
  CustomerId?: string;
  customerUid?: string;
  requesterId?: string;
  customerName?: string;
  budget: number;
  /** Budget type from original task: 'hourly' | 'fixed'. Populated by normalizeTask in admin server. */
  budgetType?: 'hourly' | 'fixed';
  isHourly?: boolean;
  paymentAmount?: number;
  isFreeCoupon?: boolean;
  couponCode?: string | null;
  couponDiscount?: number | null;
  couponRedemption?: {
    couponCode: string;
    discountAmount: number | null;
    flowType: string | null;
    redemptionScope: string | null;
    bookingOrderId: string | null;
    redeemedAt: string | null;
  } | null;
  location?: string;
  createdAt: string;
  updatedAt: string;
  assignedTo?: { userId: string; name: string; email?: string } | null;
  assigneeId?: string;
  assigneeUid?: string | null;
  assigneeName?: string | null;
  assignedHelperName?: string | null;
  assignedToName?: string | null;
  partnerId?: string | null;
  partnerUid?: string | null;
  postedBy?: 'customer' | 'team';
  isTeamPosted?: boolean;
  operationsCreated?: boolean;
  operationsDispatchStartedAt?: string | null;
  operationsDispatchStoppedAt?: string | null;
  operationsDispatchPreferredUids?: string[];
  operationsDispatchOtherUids?: string[];
  operationsPaymentStatus?: 'pending' | 'paid';
  bookingOrderId?: string;
  scheduledDate?: string;
  dateOption?: string;
  timeSlot?: string;
  bookingSource?: string;
  scheduledTimeStart?: string;
  scheduledTimeEnd?: string;
  estimatedDuration?: number;
  assignedAt?: string | null;
  executionPhase?: 'assigned' | 'on_the_way' | 'arrived' | null;
  journeyStarted?: {
    at: string;
    location?: { lat: number; lng: number } | null;
  } | null;
  onTheWayAt?: string | null;
  arrivedAt?: string | null;
  journeyStartedLocation?: { lat: number; lng: number; recordedAt?: string | null };
  partnerLocation?: { lat: number; lng: number; recordedAt?: string | null };
  startOtp?: { verifiedAt?: string | null } | null;
  startedAt?: string | null;
  inProgressAt?: string | null;
  reviewAt?: string | null;
  completionSubmittedAt?: string | null;
  completionApprovedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancelledById?: string | null;
  cancellationReason?: string | null;
  assignmentAttempts?: Array<{
    attempt: number;
    partnerId?: string | null;
    partnerUid?: string | null;
    partnerName?: string | null;
    assignedAt: string;
    status: 'assigned' | 'cancelled' | 'started' | 'in_progress' | 'completed';
    cancelledAt?: string | null;
    cancellationReason?: string | null;
    journeyStartedAt?: string | null;
    arrivedAt?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
  }>;
  confirmed?: boolean | null;
  confirmedAt?: string | null;
  completionProof?: { url: string; type: string; uploadedAt?: string | null }[] | null;
  completionStatus?: string | null;
  completionNotes?: string | null;
  customerRating?: number | null;
  customerReview?: string | null;
  paymentStatus?: string | null;
  escrowStatus?: string | null;
  razorpayPaymentId?: string | null;
  payoutStatus?: string | null;
  dispatchLogs?: DispatchAreaLog[];
  dispatchProgress?: DispatchProgress;
  assignmentOffer?: {
    stage: 'preferred' | 'area_rule' | 'all' | 'closed';
    recipientUids?: string[];
    expiresAt?: string | null;
  } | null;
  preferredHelperGender?: 'any' | 'male' | 'female' | null;
}

export interface DispatchProgress {
  currentStage: 'preferred' | 'area_rule' | 'all' | 'assigned' | 'closed';
  startedAt: string;
  acceptanceWindowMinutes?: number;
  stages: Array<{
    stage: 'preferred' | 'area_rule' | 'all';
    status: 'pending' | 'in_progress' | 'completed' | 'skipped';
    eligibleCount: number;
    notifiedCount: number;
    acceptedCount: number;
    rejectedCount: number;
    timedOutCount: number;
    startedAt?: string;
    expiresAt?: string;
    completedAt?: string;
  }>;
  assignedPartnerName?: string;
  assignedPartnerUid?: string;
  assignedAt?: string;
  supportEscalation: {
    status: 'pending' | 'escalated' | 'stopped';
    dueAt: string;
    escalatedAt?: string;
  };
}

export interface DispatchCandidateLog {
  partnerId?: string;
  partnerUid?: string;
  name: string;
  status: 'eligible' | 'ineligible' | 'assigned' | 'notified' | 'timed_out' | 'declined';
  reasons?: string[];
  details?: string;
  shiftTiming?: string;
  distanceKm?: number | null;
  notifiedAt?: string | null;
  respondedAt?: string | null;
  dispatchStage?: 'preferred' | 'area_rule' | 'all';
  responseStatus?: 'pending' | 'accepted' | 'rejected' | 'timed_out' | 'closed';
  gender?: string | null;
  genderCheckResult?: 'passed' | 'failed' | null;
}

export interface DispatchAreaLog {
  area: string;
  isJobArea?: boolean;
  distanceKm: number;
  matchedCategoryCount: number;
  eligibleCount: number;
  notifiedCount: number;
  acceptedCount?: number;
  rejectedCount?: number;
  timedOutCount?: number;
  assignedCount?: number;
  candidates: DispatchCandidateLog[];
}

export interface TaskApplication {
  applicationId: string;
  taskId: string;
  helperId: string;
  status: 'pending' | 'accepted' | 'rejected';
  proposedAmount?: number;
  message?: string;
  createdAt: string;
}

export interface PaymentOverview {
  metrics: {
    totalPayins: string | null;
    totalPayouts: string | null;
    revenue: string | null;
    totalTax: string | null;
  };
  alerts: Array<{
    type: string;
    count: number;
    windowHours?: number;
  }>;
}

export interface PaymentTransaction {
  id: number;
  escrowId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  razorpayPaymentIdLookupFailed?: boolean;
  taskId: string;
  posterUid: string;
  performerUid: string;
  status: string;
  paymentStatus: string | null;
  amountInRupees: string | null;
  taskAmount?: string | null;
  customerTaxAmount?: string | null;
  payoutAmount?: string | null;
  platformCommission?: string | null;
  gstOnCommission?: string | null;
  tds?: string | null;
  platformFeePercentage?: number | null;
  commissionGstPercentage?: number | null;
  createdAt: string;
  teamTest?: boolean;
  teamTestTransferred?: boolean;
  links?: {
    customerUserId?: string;
    helperUserId?: string;
    taskId?: string;
    customerName?: string;
    taskTitle?: string;
    helperName?: string;
  };
}

export interface PaymentPayout {
  id: number;
  payoutId: string;
  performerUid: string;
  taskId?: string;
  CustomerUid?: string;
  amount: string;
  netAmount: string;
  platformCommission?: string | null;
  gstOnCommission?: string | null;
  tds?: string | null;
  platformFeePercentage?: number | null;
  commissionGstPercentage?: number | null;
  status: string;
  source?: string;
  type?: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  teamTest?: boolean;
  links?: {
    customerUserId?: string;
    helperUserId?: string;
    taskId?: string;
    customerName?: string;
    taskTitle?: string;
    helperName?: string;
  };
}

export interface PaymentRefund {
  id: number;
  refundId: string;
  paymentId: string;
  taskId?: string;
  CustomerUid?: string;
  performerUid?: string;
  refundAmount: string;
  status: string;
  createdAt: string;
  teamTest?: boolean;
  links?: {
    customerUserId?: string;
    helperUserId?: string;
    taskId?: string;
    customerName?: string;
    taskTitle?: string;
    helperName?: string;
  };
}

export type PaymentRefundFollowUpStatus =
  | "pending_admin"
  | "initiated"
  | "bank_processing"
  | "refund_credited";

export interface PaymentRefundFollowUp {
  id: string;
  refundFollowUpStatus: PaymentRefundFollowUpStatus;
  bookingOrderId: string;
  bookingItemId?: string;
  taskId?: string;
  taskTitle?: string;
  customerUid?: string;
  customerName?: string;
  customerPhone?: string;
  postedBy: 'customer' | 'team_member';
  teamMemberId?: string;
  teamMemberName?: string;
  serviceName: string;
  serviceAmount: number;
  refundError?: string;
  occurredAt?: string;
  updatedAt?: string;
}

export interface PaymentRefundDetails {
  refund: {
    refundId: string;
    paymentId: string;
    taskId?: string | null;
    razorpayRefundId?: string | null;
    status: string;
    providerStatus?: string | null;
    refundAmount: string;
    cancellationFee?: string | null;
    toOtherParty?: string | null;
    toPlatform?: string | null;
    reason?: string | null;
    cancelledBy?: 'poster' | 'performer' | null;
    createdAt: string;
    updatedAt?: string;
    completedAt?: string | null;
    providerProcessedAt?: string | null;
    escrow?: {
      taskId?: string | null;
      amountInRupees?: string | null;
      posterUid?: string | null;
      performerUid?: string | null;
    } | null;
  };
  timeline: Array<{
    eventType: 'refund.created' | 'refund.processed' | 'refund.failed';
    occurredAt: string;
  }>;
}

export interface PaymentLedgerEntry {
  id: number;
  transactionId: string;
  type: string;
  amount: string;
  taskId?: string;
  CustomerUid?: string;
  performerUid?: string;
  createdAt: string;
  links?: {
    customerUserId?: string;
    helperUserId?: string;
    taskId?: string;
    customerName?: string;
    taskTitle?: string;
    helperName?: string;
  };
}

// Support Types
export interface SupportTicket {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  mobile?: string;
  phoneNumber?: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied' | 'closed';
  userId?: string;
  userUid?: string;
  issueType?: 'payment' | 'task' | 'chat' | 'general';
  pageContext?: string;
  source?: string;
  platform?: string;
  taskId?: string;
  paymentId?: string;
  refundId?: string;
  ipAddress?: string;
  userAgent?: string;
  replies?: Array<{
    message: string;
    repliedBy?: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}



export interface SupportArticle {
  _id: string;
  title: string;
  description: string;
  category: string;
  content: string;
  imageUrl?: string;
  views: number;
  isPublished: boolean;
  author: string;
  createdAt: string;
  updatedAt: string;
}

// Admin Types
export interface AdminUser {
  userId: string;
  email: string;
  name: string;
  dashboardType: string;
  role: string;
  isSuperAdmin: boolean;
  permissions: string[];
}

export interface AdminNotification {
  id: string;
  type:
    | 'aadhaar_verification_failed'
    | 'aadhaar_verification_under_review'
    | 'task_posted'
    | 'customer_booking_cancelled';
  title: string;
  message: string;
  linkUrl?: string;
  /** Firebase uid for Aadhaar KYC — used when linkUrl is missing (legacy notifications). */
  kycUserId?: string;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
}

// Auth Types
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface LoginResponse {
  success: boolean;
  data: {
    user: AdminUser;
    tokens: AuthTokens;
  };
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  summary?: Record<string, number>;
}

export interface AnalyticsOverview {
  platform: {
    totalRegisteredUsers: number;
  };
  Customers: {
    totalRegistered: number;
  };
  Helpers: {
    totalRegistered: number;
    categoryCounts?: Array<{
      category: string;
      helperCount: number;
    }>;
    categorySummary?: {
      totalHelpers: number;
      categorizedHelpers: number;
      uncategorizedHelpers: number;
    };
  };
  Partners: {
    aadhaarVerified?: number;
  };
  tasks: {
    total: number;
    open: number;
    overdue: number;
    cancelled: number;
    completed: number;
  };
  cityComparison?: Array<{
    city: string;
    customers: number;
    partners: number;
    worksPosted: number;
    completionRate: number;
    cancellationRate: number;
    openWorks: number;
    completedWorks: number;
    cancelledWorks: number;
    partnersPerWork: number;
  }>;
  generatedAt: string;
  partial?: {
    taskServiceUnavailable?: boolean;
  };
}
export type {
  AnalyticsRange,
  MissingLocationAnalytics,
  CustomerAnalytics,
  CustomerVerificationComparison,
  TaskCategoryBreakdown,
  TaskCategoryPerformance,
  TaskCancellationAnalytics,
  PartnerRegistrationAnalytics,
  PartnerRegistrationCounts,
  UserAnalytics,
} from './analytics-contracts';

// Filter Types
export interface UserFilters {
  search?: string;
  status?: string;
  role?: string;
  category?: string;
  city?: string;
  workArea?: string;
  workAreaIds?: string[];
  serviceAreaIds?: string[];
  nearbyTownIds?: string[];
  area?: string;
  hasLocation?: boolean;
  includeSummary?: boolean;
  isAadhaarVerified?: boolean;
  registrationCompletion?: 'complete' | 'incomplete';
  submittedPartnersOnly?: boolean;
  isCertified?: boolean;
  isPaymentTester?: boolean;
  createdFrom?: string;
  createdTo?: string;
  page?: number;
  limit?: number;
  uids?: string;
}

export interface TaskFilters {
  search?: string;
  status?: string;
  category?: string;
  customerId?: string;
  assigneeId?: string;
  assignedTo?: string;
  postedBy?: 'customer' | 'team';
  bookingSource?: string;
  paymentType?: string; // 'paid' | 'pending' | 'free_coupon' | 'all'
  scheduledDateFrom?: string;
  scheduledDateTo?: string;
  createdFrom?: string;
  createdTo?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface TicketFilters {
  status?: string;
  page?: number;
  limit?: number;
}

export * from './qcommerce';

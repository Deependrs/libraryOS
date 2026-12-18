"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import {
  Building2,
  Users,
  Armchair,
  CreditCard,
  IndianRupee,
  MessageSquare,
  BarChart3,
  Shield,
  LogOut,
  FileSpreadsheet,
  Lock,
  CalendarClock,
  Tag,
  PhoneCall,
  UserCheck,
  Banknote,
  ExternalLink,
  Sparkles,
  Search,
  X,
  Eye,
  TrendingUp,
  CheckCircle2,
  Trash2,
  UserPlus,
  QrCode,
  UserMinus,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  FolderKanban,
  Megaphone,
  Wallet,
  Sun,
  Sunset,
  Moon,
  Clock,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { buildDueWhatsappLink } from "@/lib/whatsapp-link";
import { EnquiriesPanel, type EnquiryItem } from "@/components/admin/EnquiriesPanel";
import { CashCollectionPanel } from "@/components/admin/CashCollectionPanel";
import {
  FinanceDashboardPanel,
  type OverdueMemberRow,
} from "@/components/admin/FinanceDashboardPanel";
import { LibraryQrCard } from "@/components/admin/LibraryQrCard";
import { TenantWhatsappBillingPanel } from "@/components/admin/TenantWhatsappBillingPanel";
import { VerifiedReviewCard } from "@/components/reviews/VerifiedReviewCard";
import { LivingLibrary3DBackground } from "@/components/owner/LivingLibrary3DBackground";
import { SculpturalMini3DWidget } from "@/components/sculptural/SculpturalMini3DWidget";

type TabId =
  | "overview"
  | "branches"
  | "enquiries"
  | "students"
  | "seats"
  | "memberships"
  | "requests"
  | "offers"
  | "qr"
  | "cash"
  | "payments"
  | "whatsapp"
  | "reports"
  | "staff"
  | "billing"
  | "privacy";

interface OrgContext {
  organization: {
    id: string;
    slug: string;
    name: string;
    status: string;
    city: string;
    gstin?: string | null;
    isPublicListed?: boolean;
    termsAndConditions?: string;
  };
  subscription: {
    entitlements: {
      planCode: string;
      planDisplayName: string;
      subscriptionStatus: string;
      trialEndsAt?: string | null;
      limits: Record<string, number | null>;
    };
    usage: Record<string, number>;
  };
  currentUser: {
    id: string;
    fullName: string;
    email: string;
    isOrgOwner: boolean;
    roleCodes?: string[];
    permissions?: string[];
  };
}

interface BranchRow {
  id: string;
  name: string;
  code: string;
  city: string;
  state: string;
  status: string;
}

interface SubscriptionPlanOption {
  id: string;
  code: string;
  displayName: string;
  description: string | null;
  monthlyPricePaise: number;
  annualPricePaise: number;
  trialDays: number;
  features: Array<{
    featureKey: string;
    valueType: string;
    intValue: number | null;
    boolValue: boolean | null;
  }>;
}

export default function LibraryOwnerDashboardPage() {
  const tNav = useTranslations("nav");
  const tDash = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();

  const [tab, setTab] = useState<TabId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [orgCtx, setOrgCtx] = useState<OrgContext | null>(null);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [branchReport, setBranchReport] = useState<{
    slots?: {
      morning: number;
      evening: number;
      night: number;
      fullTime: number;
      halfTime: number;
    };
    seats: {
      total: number;
      occupied: number;
      available: number;
      occupancyPct: number;
      reservedTotal?: number;
      reservedOccupied?: number;
      reservedAvailable?: number;
      nonReservedTotal?: number;
      nonReservedAvailable?: number;
    };
    students: {
      active: number;
      total: number;
      reserved?: number;
      nonReserved?: number;
    };
    memberships: { expiredCount: number; upcomingRenewals7d: number; pendingDuesPaise: number };
    finance: {
      dailyCollectionPaise: number;
      monthlyRevenuePaise: number;
      methodBreakdown?: Array<{
        paymentMethod: string;
        verificationSource: string;
        count: number;
        totalPaise: number;
      }>;
    };
  } | null>(null);

  const [studentsList, setStudentsList] = useState<Array<{
    id: string;
    studentCode: string;
    fullName: string;
    mobileE164: string;
    email?: string | null;
    joiningDate?: string;
    notes?: string | null;
    status: string;
    aadhaarLast4?: string | null;
    registrationSource?: string;
    hasPhoto?: boolean;
    hasAadhaarDoc?: boolean;
    assignedSeatNumber: string | null;
  }>>([]);
  const [selectedStudentProfile, setSelectedStudentProfile] = useState<{
    id: string;
    studentCode: string;
    fullName: string;
    mobileE164: string;
    email?: string | null;
    joiningDate?: string;
    notes?: string | null;
    status: string;
    aadhaarLast4?: string | null;
    registrationSource?: string;
    hasPhoto?: boolean;
    hasAadhaarDoc?: boolean;
    assignedSeatNumber: string | null;
  } | null>(null);
  const [extRequests, setExtRequests] = useState<Array<{
    request: {
      id: string;
      requestType: "MEMBERSHIP_EXTEND" | "RENEWAL_GRACE_EXTEND";
      requestedDays: number | null;
      requestedUntilDate: string | null;
      reason: string;
      status: string;
      adminNote: string | null;
    };
    studentName: string;
    studentCode: string;
    planName: string;
    currentEndDate: string;
    currentGraceUntil: string | null;
  }>>([]);
  const [termsInput, setTermsInput] = useState("");
  const [publicListedInput, setPublicListedInput] = useState(true);
  const [studentQuery, setStudentQuery] = useState("");
  const [membershipsList, setMembershipsList] = useState<Array<{
    membership: {
      id: string;
      planNameSnapshot: string;
      selectedShift?: string | null;
      startDate: string;
      endDate: string;
      netPayablePaise: number;
      amountPaidPaise: number;
      paymentStatus: string;
      status: string;
    };
    studentName: string;
    studentCode: string;
    studentMobile?: string;
  }>>([]);
  const [paymentsList, setPaymentsList] = useState<Array<{
    payment: {
      id: string;
      amountPaise: number;
      paymentMethod: string;
      verificationSource: string;
      status: string;
      paidAt: string;
    };
    studentName: string;
    receiptNumber: string | null;
  }>>([]);
  const [waMessages, setWaMessages] = useState<Array<{
    message: {
      id: string;
      templateKey: string;
      deliveryStatus: string;
      recipientE164: string;
      createdAt: string;
    };
    studentName: string;
  }>>([]);
  const [staffList, setStaffList] = useState<Array<{
    id: string;
    fullName: string;
    email: string;
    mobileE164: string;
    isOwner?: boolean;
    roles: Array<{ roleCode: string; roleName: string }>;
    branchIds?: string[];
    branches?: Array<{ id: string; name: string; code: string }>;
  }>>([]);
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffMobile, setNewStaffMobile] = useState("");
  const [newStaffEmail, setNewStaffEmail] = useState("");
  const [newStaffPassword, setNewStaffPassword] = useState("");
  const [newStaffRole, setNewStaffRole] = useState<"BRANCH_MANAGER" | "ACCOUNTANT" | "RECEPTIONIST" | "STAFF">("STAFF");
  const [newStaffBranchId, setNewStaffBranchId] = useState("");
  const [staffSubmitting, setStaffSubmitting] = useState(false);
  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null);
  const [vacatingStudentId, setVacatingStudentId] = useState<string | null>(null);
  const [seatMapData, setSeatMapData] = useState<{
    seats: Array<{
      id: string;
      seatNumber: string;
      floorZone: string;
      status: string;
      categoryName: string;
      isReservedType: boolean;
      occupantStudentId: string | null;
      occupantName: string | null;
      occupantCode: string | null;
    }>;
    summary: {
      total: number;
      available: number;
      occupied: number;
      blocked: number;
      maintenance: number;
    };
  } | null>(null);
  const [selectedDashboardSeatId, setSelectedDashboardSeatId] = useState<string | null>(null);
  const [seatActionLoading, setSeatActionLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Forms
  const [availablePlans, setAvailablePlans] = useState<SubscriptionPlanOption[]>([]);
  const [billingCycleInput, setBillingCycleInput] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [upgradingPlanCode, setUpgradingPlanCode] = useState<string | null>(null);
  const [membershipPlansList, setMembershipPlansList] = useState<Array<{ id: string; name: string; feePaise: number }>>([]);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanFeeRupees, setNewPlanFeeRupees] = useState("1000");
  const [assignMemStudentId, setAssignMemStudentId] = useState("");
  const [assignMemPlanId, setAssignMemPlanId] = useState("");
  const [showFeePlanControls, setShowFeePlanControls] = useState(false);
  const [selectedSlotFilter, setSelectedSlotFilter] = useState<
    "MORNING" | "EVENING" | "NIGHT" | "FULL_TIME" | "HALF_TIME" | null
  >(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<{
    validCount: number;
    invalidCount: number;
    errors: Array<{ rowIndex: number; fullName: string; reason: string }>;
  } | null>(null);
  const [offersList, setOffersList] = useState<Array<{
    id: string;
    title: string;
    description: string | null;
    promoCode: string | null;
    discountType: "PERCENTAGE" | "FLAT_PAISE";
    discountValue: number;
    audience: string;
    validFrom: string;
    validUntil: string;
    isActive: boolean;
  }>>([]);
  const [offerTitle, setOfferTitle] = useState("");
  const [offerPromo, setOfferPromo] = useState("");
  const [offerDiscountType, setOfferDiscountType] = useState<"PERCENTAGE" | "FLAT_PAISE">("PERCENTAGE");
  const [offerDiscountVal, setOfferDiscountVal] = useState("20");
  const [offerAudience, setOfferAudience] = useState<"NEW_STUDENTS" | "EXISTING_STUDENTS" | "ALL">("ALL");
  const [offerValidUntil, setOfferValidUntil] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [broadcastSendWa, setBroadcastSendWa] = useState(false);
  const [overdueFollowups, setOverdueFollowups] = useState<OverdueMemberRow[]>([]);
  const [pendingEnquiryForAdmission, setPendingEnquiryForAdmission] = useState<EnquiryItem | null>(null);
  const [preDueOffsetsStr, setPreDueOffsetsStr] = useState("3, 0");
  const [postDueOffsetsStr, setPostDueOffsetsStr] = useState("1, 3, 7");
  const [gracePeriodDaysInput, setGracePeriodDaysInput] = useState("3");

  // Auto-dismiss transient popups after 4s and clear immediately when switching tabs
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => setErrorMsg(null), 4500);
    return () => clearTimeout(t);
  }, [errorMsg]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  function handleTabChange(nextTab: TabId) {
    setNotice(null);
    setErrorMsg(null);
    setTab(nextTab);
    setMobileNavOpen(false);
    // Ensure parent group expands when navigating directly into a child feature
    const targetGroup = navGroups.find((g) => g.items.some((it) => it.id === nextTab));
    if (targetGroup) {
      setCollapsedGroups((prev) => ({ ...prev, [targetGroup.group]: false }));
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function scrollToOverviewSection(sectionId: string) {
    setTab("overview");
    setMobileNavOpen(false);
    if (typeof window !== "undefined") {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }

  function toggleNavGroup(groupName: string) {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  }

  const formatMoney = (paise: number) =>
    new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(paise / 100);

  const loadInitial = useCallback(async () => {
    const meRes = await fetch("/api/organizations/current");
    if (meRes.status === 401) {
      router.push("/login");
      return;
    }
    const meJson = await meRes.json();
    if (meJson.success) {
      setOrgCtx(meJson.data);
      setTermsInput(meJson.data.organization.termsAndConditions || "");
      setPublicListedInput(meJson.data.organization.isPublicListed ?? true);
    }

    const bRes = await fetch("/api/branches");
    const bJson = await bRes.json();
    if (bJson.success) {
      setBranches(bJson.data.branches);
      if (bJson.data.branches.length > 0 && !selectedBranchId) {
        setSelectedBranchId(bJson.data.branches[0].id);
      }
    }
  }, [router, selectedBranchId]);

  const loadBranchData = useCallback(async (branchId: string) => {
    if (!branchId) return;
    const [repRes, stuRes, memRes, planRes, payRes, finRes, seatRes, extRes] = await Promise.all([
      fetch(`/api/reports/branch?branchId=${branchId}`),
      fetch(`/api/students?branchId=${branchId}&q=${encodeURIComponent(studentQuery)}`),
      fetch(`/api/memberships?branchId=${branchId}`),
      fetch(`/api/membership-plans?branchId=${branchId}`),
      fetch(`/api/payments?branchId=${branchId}`),
      fetch(`/api/finance/dashboard?branchId=${branchId}`),
      fetch(`/api/seats?branchId=${branchId}`),
      fetch(`/api/extension-requests?branchId=${branchId}`),
    ]);
    const [repJ, stuJ, memJ, planJ, payJ, finJ, seatJ, extJ] = await Promise.all([
      repRes.json(),
      stuRes.json(),
      memRes.json(),
      planRes.json(),
      payRes.json(),
      finRes.json(),
      seatRes.json(),
      extRes.json(),
    ]);
    if (repJ.success) setBranchReport(repJ.data.report);
    if (stuJ.success) setStudentsList(stuJ.data.students);
    if (finJ.success) setOverdueFollowups(finJ.data.overdueMemberships ?? []);
    if (memJ.success) setMembershipsList(memJ.data.memberships);
    if (planJ.success) setMembershipPlansList(planJ.data.membershipPlans ?? []);
    if (payJ.success) setPaymentsList(payJ.data.payments);
    if (seatJ.success) {
      setSeatMapData({ seats: seatJ.data.seats ?? [], summary: seatJ.data.summary });
    }
    if (extJ.success) setExtRequests(extJ.data.requests ?? []);
  }, [studentQuery]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab") as TabId | null;
    if (t) {
      if (t === "memberships") {
        setTab("students");
        setShowFeePlanControls(true);
      } else {
        setTab(t);
      }
    }
    if (sp.get("branchCreated") === "1") {
      setNotice("Library branch payment verified and branch registered successfully!");
    }
    if (sp.get("studentAdded") === "1") {
      setNotice("Student registered and added successfully!");
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (selectedBranchId) loadBranchData(selectedBranchId);
  }, [selectedBranchId, loadBranchData]);

  useEffect(() => {
    if (tab === "whatsapp") {
      fetch("/api/whatsapp/messages")
        .then((r) => r.json())
        .then((j) => j.success && setWaMessages(j.data.messages));
      if (selectedBranchId) {
        fetch(`/api/branches/${selectedBranchId}/settings`)
          .then((r) => r.json())
          .then((sJ) => {
            if (sJ.success) {
              if (sJ.data.branchSettings) {
                setPreDueOffsetsStr((sJ.data.branchSettings.reminderOffsetsDays ?? [3, 0]).join(", "));
                setPostDueOffsetsStr(
                  (sJ.data.branchSettings.postExpiryReminderDays ?? [1, 3, 7]).join(", ")
                );
              }
              setGracePeriodDaysInput(String(sJ.data.defaultGracePeriodDays ?? 3));
            }
          });
      }
    } else if (tab === "staff") {
      fetch("/api/staff")
        .then((r) => r.json())
        .then((j) => j.success && setStaffList(j.data.staff));
    } else if (tab === "requests") {
      fetch(`/api/extension-requests?branchId=${selectedBranchId}`)
        .then((r) => r.json())
        .then((j) => j.success && setExtRequests(j.data.requests));
    } else if (tab === "students" && selectedBranchId) {
      fetch(`/api/membership-plans?branchId=${selectedBranchId}`)
        .then((r) => r.json())
        .then((j) => j.success && setMembershipPlansList(j.data.membershipPlans));
    } else if (tab === "billing") {
      fetch("/api/subscriptions/current")
        .then((r) => r.json())
        .then((j) => j.success && setAvailablePlans(j.data.availablePlans ?? []));
    } else if (tab === "offers") {
      fetch("/api/offers")
        .then((r) => r.json())
        .then((j) => j.success && setOffersList(j.data.offers));
    }
  }, [tab, selectedBranchId]);

  async function handleCreateOffer(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const discountValue =
      offerDiscountType === "FLAT_PAISE"
        ? Math.round(Number(offerDiscountVal) * 100)
        : Number(offerDiscountVal);

    const res = await fetch("/api/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: offerTitle,
        promoCode: offerPromo,
        discountType: offerDiscountType,
        discountValue,
        audience: offerAudience,
        validUntil: offerValidUntil,
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setOfferTitle("");
    setOfferPromo("");
    setNotice("Offer created and visible on public library search (if New Students / All).");
    fetch("/api/offers")
      .then((r) => r.json())
      .then((oJ) => oJ.success && setOffersList(oJ.data.offers));
  }

  async function handleBulkBroadcastOffer(offerId: string) {
    setErrorMsg(null);
    const res = await fetch(`/api/offers/${offerId}/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetSegment: "ALL",
        sendWhatsapp: broadcastSendWa,
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setNotice(
      `Offer sent to ${j.data.totalTargeted} students (In-App: ${j.data.inAppDelivered}, WhatsApp: ${j.data.whatsappDispatched}).`
    );
  }

  async function handleCreateMembershipPlan(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/membership-plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: selectedBranchId,
        name: newPlanName,
        durationType: "MONTHLY",
        feePaise: Math.round(Number(newPlanFeeRupees) * 100),
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setNewPlanName("");
    setNotice("Membership plan created.");
    fetch(`/api/membership-plans?branchId=${selectedBranchId}`)
      .then((r) => r.json())
      .then((pJ) => pJ.success && setMembershipPlansList(pJ.data.membershipPlans));
  }

  async function handleAssignMembership(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/memberships", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: selectedBranchId,
        studentId: assignMemStudentId,
        membershipPlanId: assignMemPlanId,
        startDate: new Date().toISOString().slice(0, 10),
        ...(pendingEnquiryForAdmission ? { enquiryId: pendingEnquiryForAdmission.id } : {}),
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setNotice(
      pendingEnquiryForAdmission
        ? "Membership activated and enquiry marked as JOINED."
        : "Membership assigned to student."
    );
    setPendingEnquiryForAdmission(null);
    loadBranchData(selectedBranchId);
  }

  async function handleSaveReminderRules(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBranchId) return;
    setErrorMsg(null);
    const parseNums = (s: string) =>
      s
        .split(",")
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 60);

    const res = await fetch(`/api/branches/${selectedBranchId}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reminderOffsetsDays: parseNums(preDueOffsetsStr),
        postExpiryReminderDays: parseNums(postDueOffsetsStr).filter((n) => n >= 1),
        defaultGracePeriodDays: Number(gracePeriodDaysInput || "3"),
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setNotice("Monthly reminder schedule & grace period rules saved.");
  }

  function handleProceedEnquiryToRegister(enq: EnquiryItem) {
    setErrorMsg(null);
    setNotice(null);
    setPendingEnquiryForAdmission(enq);
    setSelectedBranchId(enq.branchId);
    const slug = orgCtx?.organization.slug;
    if (slug) {
      const q = new URLSearchParams({
        branchId: enq.branchId,
        name: enq.fullName,
        mobile: enq.mobileE164.replace(/^\+91/, ""),
        shift: enq.preferredShift || "FULL_TIME",
        seatType: enq.seatPreference === "RESERVED" ? "RESERVED" : "NON_RESERVED",
        enquiryId: enq.id,
        staffMode: "1",
        returnTo: "/app?tab=students",
      });
      router.push(`/libraries/${slug}/join?${q.toString()}`);
      return;
    }
    setTab("students");
  }

  async function refreshStaffList() {
    const [sRes, meRes] = await Promise.all([
      fetch("/api/staff"),
      fetch("/api/organizations/current"),
    ]);
    const [sJ, meJ] = await Promise.all([sRes.json(), meRes.json()]);
    if (sJ.success) setStaffList(sJ.data.staff);
    if (meJ.success) setOrgCtx(meJ.data);
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    const assignedBranchId = newStaffBranchId || selectedBranchId;
    if (!assignedBranchId) {
      return setErrorMsg("Please select a library branch for this staff member.");
    }
    setErrorMsg(null);
    setStaffSubmitting(true);
    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newStaffName.trim(),
          mobile: newStaffMobile.trim(),
          ...(newStaffEmail.trim() ? { email: newStaffEmail.trim() } : {}),
          ...(newStaffPassword ? { password: newStaffPassword } : {}),
          roleCode: newStaffRole,
          branchIds: [assignedBranchId],
        }),
      });
      const j = await res.json();
      if (!j.success) return setErrorMsg(j.error?.message || "Failed to add staff member");

      setNewStaffName("");
      setNewStaffMobile("");
      setNewStaffEmail("");
      setNewStaffPassword("");
      setNewStaffRole("STAFF");
      setNotice(
        `Staff "${j.data.staff.fullName}" added to selected library. They can now sign in with mobile ${j.data.staff.mobileE164}.`
      );
      await refreshStaffList();
    } finally {
      setStaffSubmitting(false);
    }
  }

  async function handleUpdateStaff(
    staffId: string,
    payload: { roleCode?: "BRANCH_MANAGER" | "ACCOUNTANT" | "RECEPTIONIST" | "STAFF"; branchIds?: string[] }
  ) {
    setErrorMsg(null);
    const res = await fetch(`/api/staff/${staffId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message || "Failed to update staff");
    setNotice("Staff role / library assignment updated.");
    await refreshStaffList();
  }

  async function handleDeleteStaff(staffId: string, staffName: string) {
    if (!window.confirm(`Remove staff member "${staffName}"? They will immediately lose login access.`)) {
      return;
    }
    setErrorMsg(null);
    setDeletingStaffId(staffId);
    try {
      const res = await fetch(`/api/staff/${staffId}`, { method: "DELETE" });
      const j = await res.json();
      if (!j.success) return setErrorMsg(j.error?.message || "Failed to remove staff");
      setNotice(`Staff "${staffName}" deleted.`);
      await refreshStaffList();
    } finally {
      setDeletingStaffId(null);
    }
  }

  async function handleBulkImport(mode: "preview" | "commit") {
    if (!importFile) return;
    setErrorMsg(null);
    const fd = new FormData();
    fd.append("branchId", selectedBranchId);
    fd.append("mode", mode);
    fd.append("file", importFile);
    const res = await fetch("/api/students/import", { method: "POST", body: fd });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    if (mode === "preview") {
      setImportPreview(j.data);
    } else {
      setImportPreview(null);
      setImportFile(null);
      setNotice(`Imported ${j.data.importedCount} existing students.`);
      loadBranchData(selectedBranchId);
    }
  }

  async function handleReviewRequest(id: string, decision: "APPROVE" | "DENY") {
    setErrorMsg(null);
    const res = await fetch(`/api/extension-requests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        adminNote: decision === "APPROVE" ? "Approved by library owner" : "Declined by library owner",
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setNotice(`Extension request ${decision === "APPROVE" ? "approved" : "denied"}.`);
    fetch(`/api/extension-requests?branchId=${selectedBranchId}`)
      .then((r) => r.json())
      .then((rJ) => rJ.success && setExtRequests(rJ.data.requests));
    loadBranchData(selectedBranchId);
  }

  async function handleSaveTerms(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/organizations/current", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        termsAndConditions: termsInput,
        isPublicListed: publicListedInput,
      }),
    });
    const j = await res.json();
    if (!j.success) return setErrorMsg(j.error?.message);
    setNotice("Public directory & Terms & Conditions saved.");
    loadInitial();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  async function handleReleaseDashboardSeat(seatId: string) {
    if (!selectedBranchId) return;
    setErrorMsg(null);
    setNotice(null);
    setSeatActionLoading(true);
    try {
      const res = await fetch("/api/seats/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId: selectedBranchId, seatId }),
      });
      const j = await res.json();
      if (!j.success) return setErrorMsg(j.error?.message || "Failed to release seat");
      setNotice("Seat released and marked available.");
      setSelectedDashboardSeatId(null);
      await loadBranchData(selectedBranchId);
    } finally {
      setSeatActionLoading(false);
    }
  }

  async function handleToggleDashboardSeatStatus(
    seatId: string,
    status: "AVAILABLE" | "MAINTENANCE" | "BLOCKED"
  ) {
    if (!selectedBranchId) return;
    setErrorMsg(null);
    setNotice(null);
    setSeatActionLoading(true);
    try {
      const res = await fetch("/api/seats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_status", branchId: selectedBranchId, seatId, status }),
      });
      const j = await res.json();
      if (!j.success) return setErrorMsg(j.error?.message || "Failed to update seat status");
      setNotice(`Seat marked as ${status}.`);
      await loadBranchData(selectedBranchId);
    } finally {
      setSeatActionLoading(false);
    }
  }

  async function handleVacateOverdueStudent(studentId: string, studentName: string) {
    if (
      !window.confirm(
        `Vacate seat for ${studentName}? Their profile, payment history, and membership history will remain saved, and only their seat will become free.`
      )
    ) {
      return;
    }
    setErrorMsg(null);
    setNotice(null);
    setVacatingStudentId(studentId);
    try {
      const res = await fetch(`/api/students/${studentId}/vacate`, { method: "POST" });
      const j = await res.json();
      if (!j.success) {
        return setErrorMsg(j.error?.message || "Failed to vacate overdue student seat");
      }
      setNotice(`Seat freed for ${studentName}. Student data and payment history remain saved.`);
      await loadBranchData(selectedBranchId);
      await loadInitial();
    } finally {
      setVacatingStudentId(null);
    }
  }

  async function handleUpgradePlan(planCode: "STARTER" | "PROFESSIONAL" | "BUSINESS") {
    setErrorMsg(null);
    setNotice(null);
    setUpgradingPlanCode(planCode);
    try {
      const res = await fetch("/api/subscriptions/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode, billingCycle: billingCycleInput }),
      });
      const j = await res.json();
      if (!j.success) {
        throw new Error(j.error?.message || "Failed to initiate plan upgrade");
      }
      const checkout = j.data as {
        razorpayConfigured: boolean;
        razorpayKeyId?: string | null;
        razorpayOrderId?: string | null;
        checkoutProof?: string | null;
        totalPaise: number;
        plan: { displayName: string };
      };

      const verifyUpgrade = async (paymentVerification: Record<string, unknown>) => {
        const vRes = await fetch("/api/subscriptions/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planCode,
            billingCycle: billingCycleInput,
            paymentVerification,
          }),
        });
        const vJson = await vRes.json();
        if (!vJson.success) {
          throw new Error(vJson.error?.message || "Plan activation failed");
        }
        setNotice(`Upgraded to ${checkout.plan.displayName} plan successfully!`);
        await loadInitial();
        const sRes = await fetch("/api/subscriptions/current");
        const sJson = await sRes.json();
        if (sJson.success) setAvailablePlans(sJson.data.availablePlans ?? []);
      };

      if (checkout.razorpayConfigured && checkout.razorpayOrderId && checkout.razorpayKeyId) {
        const win = window as unknown as {
          Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
        };
        if (!win.Razorpay) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Could not load Razorpay SDK"));
            document.body.appendChild(script);
          });
        }
        await new Promise<void>((resolve, reject) => {
          const RazorpayCtor = win.Razorpay;
          if (!RazorpayCtor) return reject(new Error("Razorpay unavailable"));
          const rzp = new RazorpayCtor({
            key: checkout.razorpayKeyId,
            amount: checkout.totalPaise,
            currency: "INR",
            name: orgCtx?.organization.name || "ChapterAtoZ Libraries",
            description: `${checkout.plan.displayName} Subscription (${billingCycleInput})`,
            order_id: checkout.razorpayOrderId,
            handler: async (resp: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              try {
                await verifyUpgrade({
                  mode: "RAZORPAY",
                  gatewayOrderId: resp.razorpay_order_id,
                  gatewayPaymentId: resp.razorpay_payment_id,
                  gatewaySignature: resp.razorpay_signature,
                });
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => reject(new Error("Upgrade checkout cancelled")),
            },
          });
          rzp.open();
        });
      } else {
        await verifyUpgrade({
          mode: "DEV_CHECKOUT",
          checkoutProof: checkout.checkoutProof,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upgrade failed");
    } finally {
      setUpgradingPlanCode(null);
    }
  }

  const navGroups: Array<{
    group: string;
    groupIcon: React.ComponentType<{ className?: string }>;
    items: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }>;
  }> = [
    {
      group: "Overview",
      groupIcon: BarChart3,
      items: [{ id: "overview", label: tNav("overview"), icon: BarChart3 }],
    },
    {
      group: "Library Operations",
      groupIcon: FolderKanban,
      items: [
        { id: "enquiries", label: "Enquiries", icon: UserCheck },
        { id: "students", label: `${tNav("students")} & Plans`, icon: Users },
        { id: "seats", label: "Seat Map", icon: Armchair },
        { id: "requests", label: "Extension Requests", icon: CalendarClock },
      ],
    },
    {
      group: "Growth & Communication",
      groupIcon: Megaphone,
      items: [
        { id: "offers", label: "Offers & Bulk Send", icon: Tag },
        { id: "qr", label: "Library QR & Link", icon: QrCode },
        { id: "whatsapp", label: tNav("whatsapp"), icon: MessageSquare },
      ],
    },
    {
      group: "Finance",
      groupIcon: Wallet,
      items: [
        { id: "cash", label: "Cash Collection", icon: Banknote },
        { id: "payments", label: "Finance & Payments", icon: IndianRupee },
      ],
    },
    {
      group: "Reports & Insights",
      groupIcon: FileSpreadsheet,
      items: [{ id: "reports", label: tNav("reports"), icon: FileSpreadsheet }],
    },
    {
      group: "Team & Settings",
      groupIcon: Building2,
      items: [
        { id: "branches", label: tNav("branches"), icon: Building2 },
        { id: "staff", label: tNav("staff"), icon: Shield },
        { id: "billing", label: tNav("billing"), icon: CreditCard },
        { id: "privacy", label: tNav("privacy"), icon: Lock },
      ],
    },
  ];

  const isOwner = Boolean(orgCtx?.currentUser?.isOrgOwner);
  const canVacateOverdue =
    isOwner || Boolean(orgCtx?.currentUser?.permissions?.includes("students:write"));

  const activeNavMeta = (() => {
    for (const grp of navGroups) {
      const found = grp.items.find((item) => item.id === tab);
      if (found) return { group: grp.group, label: found.label, icon: found.icon, siblings: grp.items };
    }
    return {
      group: "Overview",
      label: tNav("overview"),
      icon: BarChart3,
      siblings: navGroups[0].items,
    };
  })();

  const ActiveHeaderIcon = activeNavMeta.icon;
  const activeBranchObj = branches.find((b) => b.id === selectedBranchId);

  const renderSlotsSection = () => {
    const totalSeats = branchReport?.seats.total ?? 0;
    const slots = branchReport?.slots ?? {
      morning: 0,
      evening: 0,
      night: 0,
      fullTime: 0,
      halfTime: 0,
    };
    const flexPool = Math.max(0, totalSeats - slots.fullTime);

    const slotDefs: Array<{
      code: "MORNING" | "EVENING" | "NIGHT" | "FULL_TIME" | "HALF_TIME";
      title: string;
      timeHint: string;
      activeCount: number;
      openSlots: number;
      icon: React.ComponentType<{ className?: string }>;
      iconStyle: string;
      badgeStyle: string;
    }> = [
      {
        code: "MORNING",
        title: "Morning Slot",
        timeHint: "Morning batch",
        activeCount: slots.morning,
        openSlots: Math.max(0, flexPool - slots.morning),
        icon: Sun,
        iconStyle: "bg-[#F39A43]/15 text-[#c76a12]",
        badgeStyle: "border-[#F39A43]/40 bg-[#F39A43]/12 text-[#9a520a]",
      },
      {
        code: "EVENING",
        title: "Evening Slot",
        timeHint: "Afternoon / Evening batch",
        activeCount: slots.evening,
        openSlots: Math.max(0, flexPool - slots.evening),
        icon: Sunset,
        iconStyle: "bg-[#365CFF]/12 text-[#365CFF]",
        badgeStyle: "border-[#365CFF]/30 bg-[#365CFF]/10 text-[#365CFF]",
      },
      {
        code: "NIGHT",
        title: "Night Slot",
        timeHint: "Late evening / Night batch",
        activeCount: slots.night,
        openSlots: Math.max(0, flexPool - slots.night),
        icon: Moon,
        iconStyle: "bg-[#7551E8]/12 text-[#7551E8]",
        badgeStyle: "border-[#7551E8]/30 bg-[#7551E8]/10 text-[#7551E8]",
      },
      {
        code: "FULL_TIME",
        title: "Full Time",
        timeHint: "All-day dedicated access",
        activeCount: slots.fullTime,
        openSlots: Math.max(0, totalSeats - slots.fullTime),
        icon: Clock,
        iconStyle: "bg-[#C9EA45]/35 text-[#171A23]",
        badgeStyle: "border-[#C9EA45]/70 bg-[#C9EA45]/25 text-[#171A23]",
      },
    ];

    const activeSlotMembers = selectedSlotFilter
      ? membershipsList.filter(
          (m) =>
            m.membership.status === "ACTIVE" &&
            (m.membership.selectedShift || "FULL_TIME").toUpperCase() === selectedSlotFilter
        )
      : [];

    return (
      <section id="sec-slots" className="scroll-mt-24 lw-data-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-base font-extrabold text-[#171A23]">
              Shift &amp; Slot Breakdown (Morning · Evening · Night · Full Time)
            </h3>
            <p className="text-xs text-[#646A75]">
              Tap any shift card to see which students are studying in that slot right now (Half Time:{" "}
              <strong>{slots.halfTime}</strong>).
            </p>
          </div>
          {selectedSlotFilter && (
            <button
              type="button"
              onClick={() => setSelectedSlotFilter(null)}
              className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-xs font-bold text-[#171A23] hover:border-[#365CFF]"
            >
              Clear Slot Filter
            </button>
          )}
        </div>

        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          {slotDefs.map((sl) => {
            const SlotIcon = sl.icon;
            const selected = selectedSlotFilter === sl.code;
            return (
              <button
                key={sl.code}
                type="button"
                onClick={() =>
                  setSelectedSlotFilter((cur) => (cur === sl.code ? null : sl.code))
                }
                className={`rounded-2xl border p-4 text-left transition ${
                  selected
                    ? "border-[#365CFF] bg-[#F7F9FF] ring-2 ring-[#365CFF]/20"
                    : "border-[#E5E5E2] bg-[#F7F7F5]/75 hover:border-[#365CFF]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${sl.iconStyle}`}>
                    <SlotIcon className="h-4 w-4" />
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${sl.badgeStyle}`}>
                    {sl.openSlots} open
                  </span>
                </div>
                <div className="mt-3 text-xs font-bold text-[#646A75]">{sl.title}</div>
                <div className="mt-0.5 text-2xl font-extrabold text-[#171A23] tabular-nums">
                  {sl.activeCount}
                </div>
                <div className="text-[11px] text-[#8A9099] truncate">{sl.timeHint}</div>
              </button>
            );
          })}
        </div>

        {selectedSlotFilter && (
          <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#171A23]">
              <span>
                Students in {selectedSlotFilter.replace("_", " ")} ({activeSlotMembers.length})
              </span>
              <span className="text-[#646A75] font-normal">Tap mobile number to call</span>
            </div>
            {activeSlotMembers.length === 0 ? (
              <p className="text-xs text-[#646A75]">
                No active students currently enrolled in this slot for the selected branch.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                {activeSlotMembers.map((m) => (
                  <div
                    key={m.membership.id}
                    className="rounded-xl border border-[#E5E5E2] bg-white p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#171A23] truncate">{m.studentName}</div>
                      <div className="text-[11px] text-[#646A75] truncate">
                        {m.studentCode} • Until {m.membership.endDate}
                      </div>
                    </div>
                    {m.studentMobile && (
                      <a
                        href={`tel:${m.studentMobile}`}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#365CFF] px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        <PhoneCall className="h-3 w-3" /> Call
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    );
  };

  const renderOverdueSection = () => (
    <section id="sec-urgent" className="scroll-mt-24 lw-data-panel p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F18B82]/18 text-[#c24136]">
            <PhoneCall className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-heading text-base font-extrabold text-[#171A23]">
              Overdue Renewal Calls &amp; Due Items ({overdueFollowups.length})
            </h3>
            <p className="text-xs text-[#646A75]">
              Call, send 1-click WhatsApp fee link, or vacate seat for expired unpaid memberships.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => handleTabChange("payments")}
          className="lw-btn-secondary px-4 py-1.5 text-xs font-bold"
        >
          Open Finance Dashboard →
        </button>
      </div>

      {overdueFollowups.length === 0 ? (
        <div className="rounded-2xl border border-[#C9EA45]/70 bg-[#C9EA45]/20 px-4 py-3.5 text-xs font-semibold text-[#171A23]">
          All active renewals for this branch are up to date.
        </div>
      ) : (
        <>
          {/* Mobile Phone Cards */}
          <div className="md:hidden space-y-2.5">
            {overdueFollowups.map((ov) => {
              const waHref = buildDueWhatsappLink({
                studentName: ov.studentName,
                studentMobile: ov.studentMobile,
                libraryName: orgCtx?.organization.name,
                branchName: ov.branchName,
                planName: ov.planName,
                endDate: ov.endDate,
                duePaise: ov.duePaise,
              });
              return (
                <div key={ov.membershipId} className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#171A23] text-sm">{ov.studentName}</div>
                      <div className="text-[#646A75]">{ov.studentMobile} • {ov.planName}</div>
                    </div>
                    <span className="font-extrabold text-[#171A23] tabular-nums">{formatMoney(ov.duePaise)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#c24136]">
                      {ov.daysOverdue === 0 ? "Due Today" : `${ov.daysOverdue} day(s) overdue`} ({ov.endDate})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#171A23] px-3 py-1.5 font-bold text-white"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                    </a>
                    <a
                      href={`tel:${ov.studentMobile}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#365CFF] px-3 py-1.5 font-bold text-white"
                    >
                      <PhoneCall className="h-3.5 w-3.5" /> Call
                    </a>
                    {canVacateOverdue && (
                      <button
                        type="button"
                        disabled={vacatingStudentId === ov.studentId}
                        onClick={() => handleVacateOverdueStudent(ov.studentId, ov.studentName)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#F18B82]/22 border border-[#F18B82]/50 px-3 py-1.5 font-bold text-[#171A23] disabled:opacity-50"
                      >
                        <UserMinus className="h-3.5 w-3.5 text-[#c24136]" />
                        {vacatingStudentId === ov.studentId ? "Vacating..." : "Vacate Seat"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-[#E5E5E2] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F5] text-[11px] uppercase tracking-wider text-[#646A75]">
                <tr>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Plan &amp; Expired Date</th>
                  <th className="px-4 py-3">Overdue / Due</th>
                  <th className="px-4 py-3">Due Amount</th>
                  <th className="px-4 py-3">WhatsApp Reminder Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E2]">
                {overdueFollowups.map((ov) => {
                  const waHref = buildDueWhatsappLink({
                    studentName: ov.studentName,
                    studentMobile: ov.studentMobile,
                    libraryName: orgCtx?.organization.name,
                    branchName: ov.branchName,
                    planName: ov.planName,
                    endDate: ov.endDate,
                    duePaise: ov.duePaise,
                  });
                  return (
                    <tr key={ov.membershipId} className="hover:bg-[#F7F7F5] transition">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#171A23]">{ov.studentName}</div>
                        <div className="text-[#646A75]">{ov.studentMobile}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#171A23]">{ov.planName}</div>
                        <div className="text-[#8A9099]">Due: {ov.endDate}</div>
                      </td>
                      <td className="px-4 py-3 font-bold text-[#c24136]">
                        {ov.daysOverdue === 0 ? "Due Today" : `${ov.daysOverdue} day(s)`}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#171A23] tabular-nums">
                        {formatMoney(ov.duePaise)}
                      </td>
                      <td className="px-4 py-3">
                        {ov.whatsappSent ? (
                          <span className="rounded-full bg-[#C9EA45]/30 border border-[#C9EA45]/70 px-2.5 py-0.5 font-bold text-[#171A23]">
                            Auto WA Sent ({ov.whatsappTemplate}) • {ov.whatsappStatus}
                          </span>
                        ) : (
                          <span className="text-[#646A75]">Ready for 1-Click WA</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-[#171A23] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#365CFF] transition"
                          >
                            <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                          </a>
                          <a
                            href={`tel:${ov.studentMobile}`}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#365CFF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2a4de0] transition"
                          >
                            <PhoneCall className="h-3.5 w-3.5" /> Call
                          </a>
                          {canVacateOverdue && (
                            <button
                              type="button"
                              disabled={vacatingStudentId === ov.studentId}
                              onClick={() => handleVacateOverdueStudent(ov.studentId, ov.studentName)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#F18B82]/18 border border-[#F18B82]/45 px-3 py-1.5 text-xs font-bold text-[#171A23] hover:bg-[#F18B82]/30 disabled:opacity-50 transition"
                              title="Vacate seat while preserving student data & payment records"
                            >
                              <UserMinus className="h-3.5 w-3.5 text-[#c24136]" />
                              {vacatingStudentId === ov.studentId ? "Vacating..." : "Vacate Seat"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );

  const renderSeatMapSection = () => (
    <section id="sec-seats" className="scroll-mt-24 lw-data-panel p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171A23] flex items-center gap-2">
            <Armchair className="h-5 w-5 text-[#365CFF]" />
            Live Floor Seat Map
          </h2>
          <p className="mt-0.5 text-xs text-[#646A75]">
            Tap any seat to inspect occupant details, release a seat, or toggle maintenance.
          </p>
        </div>
        {seatMapData && (
          <div className="flex flex-wrap gap-1.5 text-xs font-bold">
            <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-[#171A23]">
              Total: {seatMapData.summary.total}
            </span>
            <span className="rounded-full border border-[#C9EA45]/70 bg-[#C9EA45]/25 px-3 py-1 text-[#171A23]">
              Available: {seatMapData.summary.available}
            </span>
            <span className="rounded-full border border-[#F18B82]/45 bg-[#F18B82]/15 px-3 py-1 text-[#171A23]">
              Occupied: {seatMapData.summary.occupied}
            </span>
          </div>
        )}
      </div>

      {!seatMapData || seatMapData.seats.length === 0 ? (
        <div className="rounded-xl border border-[#F39A43]/40 bg-[#F39A43]/12 p-4 text-xs font-medium text-[#9a520a]">
          No seats found for this branch.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-4 text-[11px] font-bold text-[#646A75]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-[#C9EA45] border border-[#171A23]/15" /> Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-[#F18B82]" /> Occupied
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-[#C8C9CE]" /> Maintenance
            </span>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-2">
            {seatMapData.seats.map((seat) => {
              const selected = selectedDashboardSeatId === seat.id;
              const colorClass =
                seat.status === "AVAILABLE"
                  ? "border-[#C9EA45]/80 bg-[#F4FBE3] text-[#171A23] hover:border-[#365CFF]"
                  : seat.status === "OCCUPIED"
                    ? "border-[#F18B82]/60 bg-[#FDF0EF] text-[#171A23] hover:border-[#F18B82]"
                    : "border-[#E5E5E2] bg-[#E8E8E6] text-[#646A75]";
              return (
                <button
                  key={seat.id}
                  type="button"
                  onClick={() =>
                    setSelectedDashboardSeatId((prev) => (prev === seat.id ? null : seat.id))
                  }
                  className={`rounded-xl border p-2.5 text-center transition ${colorClass} ${
                    selected ? "ring-2 ring-[#365CFF] shadow-sm" : ""
                  }`}
                >
                  <div className="text-xs font-extrabold">{seat.seatNumber}</div>
                  <div className="mt-0.5 truncate text-[10px] font-medium text-[#646A75]">
                    {seat.status === "OCCUPIED"
                      ? seat.occupantName || "Occupied"
                      : seat.status === "AVAILABLE"
                        ? "Empty"
                        : seat.status}
                  </div>
                </button>
              );
            })}
          </div>

          {(() => {
            const activeSeat = seatMapData.seats.find((s) => s.id === selectedDashboardSeatId);
            if (!activeSeat) return null;
            return (
              <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-extrabold text-[#171A23]">
                    Seat {activeSeat.seatNumber} — {activeSeat.status}
                  </div>
                  {activeSeat.occupantName && (
                    <div className="mt-0.5 text-[#646A75]">
                      Occupied by <strong className="text-[#171A23]">{activeSeat.occupantName}</strong> (
                      {activeSeat.occupantCode})
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeSeat.status === "OCCUPIED" && activeSeat.occupantStudentId && (
                    <button
                      type="button"
                      disabled={seatActionLoading}
                      onClick={() => handleReleaseDashboardSeat(activeSeat.id)}
                      className="rounded-full bg-[#c24136] px-3.5 py-1.5 font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      Release Seat
                    </button>
                  )}
                  {activeSeat.status === "AVAILABLE" && (
                    <button
                      type="button"
                      disabled={seatActionLoading}
                      onClick={() => handleToggleDashboardSeatStatus(activeSeat.id, "MAINTENANCE")}
                      className="rounded-full bg-[#171A23] px-3.5 py-1.5 font-bold text-white hover:bg-[#365CFF] disabled:opacity-50"
                    >
                      Mark Maintenance
                    </button>
                  )}
                  {(activeSeat.status === "MAINTENANCE" || activeSeat.status === "BLOCKED") && (
                    <button
                      type="button"
                      disabled={seatActionLoading}
                      onClick={() => handleToggleDashboardSeatStatus(activeSeat.id, "AVAILABLE")}
                      className="rounded-full bg-[#365CFF] px-3.5 py-1.5 font-bold text-white hover:bg-[#2a4de0] disabled:opacity-50"
                    >
                      Mark Available
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </>
      )}
    </section>
  );

  const renderStudentsAndPlansSection = () => (
    <section id="sec-students" className="scroll-mt-24 space-y-5">
      {pendingEnquiryForAdmission && (
        <div className="rounded-2xl border border-[#365CFF]/35 bg-[#EEF2FF] px-4 py-3.5 text-xs font-semibold text-[#171A23] flex flex-wrap items-center justify-between gap-3">
          <span>
            Enquiry Admission Mode: Registering <strong>{pendingEnquiryForAdmission.fullName}</strong> (
            {pendingEnquiryForAdmission.mobileE164}).
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {orgCtx?.organization.slug && (
              <a
                href={`/libraries/${orgCtx.organization.slug}/join?name=${encodeURIComponent(
                  pendingEnquiryForAdmission.fullName
                )}&mobile=${encodeURIComponent(
                  pendingEnquiryForAdmission.mobileE164.replace(/^\+91/, "")
                )}&branchId=${encodeURIComponent(
                  pendingEnquiryForAdmission.branchId
                )}&shift=${encodeURIComponent(
                  pendingEnquiryForAdmission.preferredShift || "FULL_TIME"
                )}&seatType=${encodeURIComponent(
                  pendingEnquiryForAdmission.seatPreference === "RESERVED" ? "RESERVED" : "NON_RESERVED"
                )}&enquiryId=${encodeURIComponent(pendingEnquiryForAdmission.id)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#365CFF] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Student Register Page
              </a>
            )}
            <button
              type="button"
              onClick={() => setPendingEnquiryForAdmission(null)}
              className="text-[#c24136] underline px-2"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="lw-data-panel p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171A23] flex items-center gap-2">
              <Users className="h-5 w-5 text-[#365CFF]" />
              Students, Admissions &amp; Branch Plans
            </h2>
            <p className="text-xs text-[#646A75]">
              Admit a new student, call/view details, or manage branch fee plans &amp; renewals.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {orgCtx?.organization.slug && (
              <button
                type="button"
                onClick={() => {
                  const q = new URLSearchParams();
                  if (selectedBranchId) q.set("branchId", selectedBranchId);
                  q.set("staffMode", "1");
                  q.set("returnTo", "/app?tab=students");
                  if (pendingEnquiryForAdmission) {
                    q.set("name", pendingEnquiryForAdmission.fullName);
                    q.set("mobile", pendingEnquiryForAdmission.mobileE164.replace(/^\+91/, ""));
                    q.set("shift", pendingEnquiryForAdmission.preferredShift || "FULL_TIME");
                    q.set("enquiryId", pendingEnquiryForAdmission.id);
                  }
                  router.push(`/libraries/${orgCtx.organization.slug}/join?${q.toString()}`);
                }}
                className="lw-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Join {orgCtx.organization.name} →
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFeePlanControls((v) => !v)}
              className="lw-btn-secondary px-3.5 py-2 text-xs font-bold"
            >
              {showFeePlanControls ? "Hide Fee Plans" : "Manage Fee Plans & Assign"}
            </button>
          </div>
        </div>

        {/* Collapsible Fee Plans & Quick Plan Assignment (replaces separate cluttered Memberships tab) */}
        {showFeePlanControls && (
          <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-4 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <form onSubmit={handleCreateMembershipPlan} className="rounded-xl border border-[#E5E5E2] bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171A23]">
                  Create Custom Fee Plan
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    required
                    value={newPlanName}
                    onChange={(e) => setNewPlanName(e.target.value)}
                    placeholder="Plan Name (e.g. Monthly Reserved)"
                    className="flex-1 min-w-[140px] rounded-lg border border-[#E5E5E2] px-3 py-1.5 text-xs"
                  />
                  <input
                    required
                    type="number"
                    min={0}
                    value={newPlanFeeRupees}
                    onChange={(e) => setNewPlanFeeRupees(e.target.value)}
                    placeholder="Fee ₹"
                    className="w-24 rounded-lg border border-[#E5E5E2] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-[#365CFF] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    Create
                  </button>
                </div>
              </form>

              <form onSubmit={handleAssignMembership} className="rounded-xl border border-[#E5E5E2] bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171A23]">
                  Assign / Renew Plan for Student
                </h3>
                <div className="flex flex-wrap gap-2">
                  <select
                    required
                    value={assignMemStudentId}
                    onChange={(e) => setAssignMemStudentId(e.target.value)}
                    className="flex-1 min-w-[130px] rounded-lg border border-[#E5E5E2] px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Select student...</option>
                    {studentsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.studentCode})
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={assignMemPlanId}
                    onChange={(e) => setAssignMemPlanId(e.target.value)}
                    className="flex-1 min-w-[130px] rounded-lg border border-[#E5E5E2] px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Select plan...</option>
                    {membershipPlansList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (₹{p.feePaise / 100})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="rounded-full bg-[#171A23] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    Assign
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Search & Export Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 w-full max-w-md rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-3.5 py-2 focus-within:border-[#365CFF] focus-within:bg-white transition">
            <Search className="h-4 w-4 text-[#8A9099] shrink-0" />
            <input
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
              placeholder="Search Name, Student ID, Mobile, or Seat..."
              className="w-full text-xs sm:text-sm outline-none bg-transparent"
            />
            {studentQuery && (
              <button
                type="button"
                onClick={() => setStudentQuery("")}
                className="text-[#8A9099] hover:text-[#171A23]"
                aria-label="Clear student search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 font-bold text-[#171A23]">
              {studentsList.length} student{studentsList.length === 1 ? "" : "s"}
            </span>
            {isOwner && (
              <a
                href={`/api/students/export?format=csv&branchId=${selectedBranchId}`}
                className="font-bold text-[#365CFF] hover:underline"
              >
                {tCommon("exportCsv")}
              </a>
            )}
          </div>
        </div>

        {/* Mobile Phone Student Cards */}
        <div className="md:hidden space-y-2.5">
          {studentsList.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-6 text-center text-xs text-[#646A75]">
              No students found matching this search.
            </div>
          ) : (
            studentsList.slice(0, tab === "overview" ? 8 : 100).map((s) => (
              <div key={s.id} className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#171A23] text-sm truncate">{s.fullName}</div>
                    <div className="text-[11px] text-[#646A75]">
                      {s.studentCode} • {s.assignedSeatNumber ? `Seat ${s.assignedSeatNumber}` : "Open Seat"}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      s.status === "ACTIVE" ? "bg-[#C9EA45]/35 text-[#171A23]" : "bg-[#E8E8E6] text-[#646A75]"
                    }`}
                  >
                    {s.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <a
                    href={`tel:${s.mobileE164}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#365CFF] px-3 py-1 font-bold text-white"
                  >
                    <PhoneCall className="h-3 w-3" /> {s.mobileE164}
                  </a>
                  <button
                    type="button"
                    onClick={() => setSelectedStudentProfile(s)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-white px-3 py-1 font-bold text-[#171A23]"
                  >
                    <Eye className="h-3 w-3 text-[#365CFF]" /> Profile &amp; Docs
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block rounded-2xl border border-[#E5E5E2] bg-white overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#F7F7F5] text-[11px] uppercase text-[#646A75] font-bold">
              <tr>
                <th className="px-4 py-3">Student &amp; Photo</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Seat / Joined</th>
                <th className="px-4 py-3">KYC / Docs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E2]">
              {studentsList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#646A75]">
                    No students found matching this search.
                  </td>
                </tr>
              ) : (
                studentsList.map((s) => {
                  const initials = s.fullName
                    .split(" ")
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();
                  return (
                    <tr key={s.id} className="hover:bg-[#F7F7F5] transition">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 rounded-full border border-[#E5E5E2] bg-[#365CFF] text-white overflow-hidden flex items-center justify-center font-heading text-xs font-extrabold">
                            {s.hasPhoto ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={`/api/students/${s.id}/documents?type=photo`}
                                alt={s.fullName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{initials}</span>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-[#171A23]">{s.fullName}</div>
                            <div className="font-mono text-[11px] text-[#8A9099]">{s.studentCode}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex items-center gap-2 font-mono text-[#171A23]">
                          <span>{s.mobileE164}</span>
                          <a
                            href={`tel:${s.mobileE164}`}
                            className="inline-flex items-center gap-1 rounded-full bg-[#365CFF]/10 px-2 py-0.5 font-sans text-[10px] font-bold text-[#365CFF]"
                          >
                            <PhoneCall className="h-2.5 w-2.5" /> Call
                          </a>
                        </div>
                        {s.email && <div className="text-[11px] text-[#646A75] mt-0.5">{s.email}</div>}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-semibold text-[#171A23]">
                          {s.assignedSeatNumber ? `Seat ${s.assignedSeatNumber}` : "Open / Unassigned"}
                        </div>
                        {s.joiningDate && (
                          <div className="text-[11px] text-[#646A75]">Joined: {s.joiningDate}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs space-x-2">
                        {s.hasPhoto && (
                          <a
                            href={`/api/students/${s.id}/documents?type=photo`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#365CFF] font-bold hover:underline"
                          >
                            Photo
                          </a>
                        )}
                        {s.hasAadhaarDoc && (
                          <a
                            href={`/api/students/${s.id}/documents?type=aadhaar`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#171A23] font-bold hover:underline"
                          >
                            Aadhaar
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ${
                            s.status === "ACTIVE"
                              ? "bg-[#C9EA45]/30 text-[#171A23]"
                              : "bg-[#E8E8E6] text-[#646A75]"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() => setSelectedStudentProfile(s)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E5E2] bg-white px-3 py-1 text-[11px] font-bold text-[#171A23] hover:border-[#365CFF]"
                        >
                          <Eye className="h-3 w-3 text-[#365CFF]" /> Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Occasional Bulk CSV/XLSX Import collapsed cleanly under Students */}
        <details className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-3 text-xs">
          <summary className="cursor-pointer font-bold text-[#171A23]">
            One-Time Bulk Import Existing Students (CSV/XLSX)
          </summary>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] ?? null);
                setImportPreview(null);
              }}
              className="text-xs"
            />
            <button
              type="button"
              disabled={!importFile}
              onClick={() => handleBulkImport("preview")}
              className="rounded-full border border-[#E5E5E2] bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
            >
              Preview
            </button>
            {importPreview && importPreview.validCount > 0 && (
              <button
                type="button"
                onClick={() => handleBulkImport("commit")}
                className="rounded-full bg-[#365CFF] px-3 py-1.5 font-semibold text-white"
              >
                Import {importPreview.validCount} Valid
              </button>
            )}
            {importPreview && (
              <span className="text-[#646A75]">
                Valid: <strong>{importPreview.validCount}</strong> • Errors:{" "}
                <strong>{importPreview.invalidCount}</strong>
              </span>
            )}
          </div>
        </details>
      </div>

      {selectedStudentProfile && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center overflow-y-auto bg-[#171A23]/30 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl border border-[#E5E5E2] bg-white p-5 sm:p-7 shadow-2xl space-y-5 relative text-[#171A23]">
            <button
              type="button"
              onClick={() => setSelectedStudentProfile(null)}
              aria-label="Close student details"
              className="absolute top-4 right-4 rounded-full border border-[#E5E5E2] bg-[#F7F7F5] p-1.5 text-[#646A75] hover:text-[#171A23]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col items-center text-center border-b border-[#E5E5E2] pb-5">
              <div className="h-24 w-24 rounded-full border-4 border-[#365CFF] bg-[#F7F7F5] text-[#365CFF] overflow-hidden flex items-center justify-center font-heading text-2xl font-extrabold shadow-sm">
                {selectedStudentProfile.hasPhoto ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={`/api/students/${selectedStudentProfile.id}/documents?type=photo`}
                    alt={selectedStudentProfile.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>
                    {selectedStudentProfile.fullName
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                )}
              </div>
              <h3 className="mt-3 font-heading text-xl font-extrabold text-[#171A23]">
                {selectedStudentProfile.fullName}
              </h3>
              <div className="mt-1 flex items-center gap-2 text-xs">
                <span className="font-mono font-bold text-[#365CFF]">
                  {selectedStudentProfile.studentCode}
                </span>
                <span className="rounded-full bg-[#C9EA45]/35 px-2.5 py-0.5 font-bold text-[#171A23]">
                  {selectedStudentProfile.status}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl bg-[#F7F7F5] p-3">
                <div className="text-[#646A75]">Mobile Number</div>
                <div className="mt-0.5 font-mono font-bold text-[#171A23]">
                  {selectedStudentProfile.mobileE164}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F7F7F5] p-3">
                <div className="text-[#646A75]">Seat Allocation</div>
                <div className="mt-0.5 font-bold text-[#171A23]">
                  {selectedStudentProfile.assignedSeatNumber
                    ? `Seat ${selectedStudentProfile.assignedSeatNumber}`
                    : "Open / Non-Reserved"}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F7F7F5] p-3">
                <div className="text-[#646A75]">Email</div>
                <div className="mt-0.5 font-semibold text-[#171A23] truncate">
                  {selectedStudentProfile.email || "—"}
                </div>
              </div>
              <div className="rounded-2xl bg-[#F7F7F5] p-3">
                <div className="text-[#646A75]">Joining Date</div>
                <div className="mt-0.5 font-semibold text-[#171A23]">
                  {selectedStudentProfile.joiningDate || "—"}
                </div>
              </div>
            </div>

            {selectedStudentProfile.notes && (
              <div className="rounded-2xl bg-[#F7F7F5] p-3 text-xs text-[#646A75]">
                <strong className="text-[#171A23]">Plan &amp; Notes:</strong> {selectedStudentProfile.notes}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E5E5E2]">
              <div className="flex gap-2">
                {selectedStudentProfile.hasAadhaarDoc && (
                  <a
                    href={`/api/students/${selectedStudentProfile.id}/documents?type=aadhaar`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-[#E5E5E2] px-3.5 py-1.5 text-xs font-bold text-[#171A23] hover:border-[#365CFF]"
                  >
                    View Aadhaar Doc ↗
                  </a>
                )}
                <a
                  href={`tel:${selectedStudentProfile.mobileE164}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#365CFF] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <PhoneCall className="h-3.5 w-3.5" /> Call Student
                </a>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssignMemStudentId(selectedStudentProfile.id);
                  setShowFeePlanControls(true);
                  setSelectedStudentProfile(null);
                  setTab("students");
                }}
                className="rounded-full bg-[#171A23] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#365CFF]"
              >
                Assign / Renew Plan →
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );

  const renderExtensionRequestsSection = () => (
    <section id="sec-requests" className="scroll-mt-24 lw-data-panel p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-extrabold text-[#171A23]">
            Student Extension &amp; Renewal Grace Requests
          </h2>
          <p className="text-xs text-[#646A75]">
            Review requests submitted from the Student Portal in one tap.
          </p>
        </div>
        <span className="rounded-full border border-[#E5E5E2] bg-[#F7F7F5] px-3 py-1 text-xs font-bold text-[#171A23]">
          {extRequests.length} total
        </span>
      </div>
      {extRequests.length === 0 ? (
        <p className="text-xs text-[#646A75]">No student extension requests for this branch yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E5E5E2] bg-white">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#F7F7F5] text-[11px] uppercase text-[#646A75]">
              <tr>
                <th className="px-3.5 py-2.5">Student</th>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">Requested</th>
                <th className="px-3.5 py-2.5">Reason</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E2]">
              {extRequests.map((item) => (
                <tr key={item.request.id}>
                  <td className="px-3.5 py-2.5 font-medium">
                    {item.studentName} ({item.studentCode})
                    <div className="text-[11px] text-[#646A75]">
                      {item.planName} • Ends {item.currentEndDate}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-xs font-semibold">
                    {item.request.requestType === "MEMBERSHIP_EXTEND"
                      ? "Membership Date"
                      : "Renewal Due Date"}
                  </td>
                  <td className="px-3.5 py-2.5 text-xs">
                    {item.request.requestedDays ? `${item.request.requestedDays} days` : ""}{" "}
                    {item.request.requestedUntilDate ? `→ ${item.request.requestedUntilDate}` : ""}
                  </td>
                  <td className="px-3.5 py-2.5 text-xs max-w-xs">{item.request.reason}</td>
                  <td className="px-3.5 py-2.5 text-xs font-bold">{item.request.status}</td>
                  <td className="px-3.5 py-2.5 space-x-2">
                    {item.request.status === "PENDING" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReviewRequest(item.request.id, "APPROVE")}
                          className="rounded-full bg-[#365CFF] px-3 py-1 text-xs font-bold text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewRequest(item.request.id, "DENY")}
                          className="rounded-full bg-[#c24136] px-3 py-1 text-xs font-bold text-white"
                        >
                          Deny
                        </button>
                      </>
                    ) : (
                      <span className="text-xs text-[#8A9099]">Reviewed</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="living-workspace min-h-dvh relative flex flex-col lg:flex-row overflow-x-clip">
        <LivingLibrary3DBackground />

        {/* Desktop & Tablet Collapsible Sculptural White Sidebar */}
        <aside
          aria-label="Owner Workspace Navigation"
          className={`hidden lg:flex flex-col justify-between shrink-0 sticky top-0 h-dvh z-30 border-r border-[#E5E5E2] bg-white/82 backdrop-blur-xl shadow-[4px_0_28px_-16px_rgba(23,26,35,0.08)] transition-all duration-200 ${
            sidebarCollapsed ? "w-20 px-2.5 py-4" : "w-72 p-4"
          }`}
        >
          <div className="flex flex-col min-h-0">
            <div className={`border-b border-[#E5E5E2] pb-4 ${sidebarCollapsed ? "px-1 flex flex-col items-center" : "px-2"}`}>
              <div className="flex items-center justify-between gap-2 w-full">
                <div className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? "mx-auto" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/chapteratoz/icon-only.svg"
                    alt="ChapterAtoZ logo"
                    width={36}
                    height={36}
                    className="h-9 w-9 shrink-0 rounded-xl shadow-[0_8px_20px_-6px_rgba(54,92,255,0.25)] bg-white p-0.5 border border-[#E5E5E2]"
                  />
                  {!sidebarCollapsed && (
                    <div className="min-w-0">
                      <div className="font-heading text-sm font-extrabold tracking-tight text-[#202B50] truncate">
                        Chapter<span className="text-[#365CFF]">AtoZ</span>
                      </div>
                      <div className="text-[11px] font-medium text-[#646A75] truncate max-w-[165px]">
                        {orgCtx?.organization.name || "Loading workspace..."}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {!sidebarCollapsed && orgCtx && (
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#F7F7F5] border border-[#E5E5E2] px-2.5 py-0.5 text-[11px] font-semibold text-[#171A23]">
                  <span className="h-2 w-2 rounded-full bg-[#C9EA45]" />
                  {orgCtx.subscription.entitlements.planDisplayName} •{" "}
                  {isOwner ? orgCtx.subscription.entitlements.subscriptionStatus : "Staff Access"}
                </span>
              )}
            </div>

            <nav className="mt-4 space-y-2.5 overflow-y-auto pr-1">
              {navGroups.map((grp) => {
                const isGroupCollapsed = Boolean(collapsedGroups[grp.group]);
                const hasMultiple = grp.items.length > 1;
                return (
                  <div key={grp.group}>
                    {!sidebarCollapsed ? (
                      hasMultiple ? (
                        <button
                          type="button"
                          onClick={() => toggleNavGroup(grp.group)}
                          aria-expanded={!isGroupCollapsed}
                          className="w-full flex items-center justify-between px-3 py-1 mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8A9099] hover:text-[#171A23] transition"
                        >
                          <span>{grp.group}</span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform ${
                              isGroupCollapsed ? "-rotate-90" : ""
                            }`}
                          />
                        </button>
                      ) : (
                        <div className="px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8A9099]">
                          {grp.group}
                        </div>
                      )
                    ) : (
                      <div className="mx-3 mb-2 border-t border-[#E5E5E2]" aria-hidden="true" />
                    )}

                    {(!isGroupCollapsed || sidebarCollapsed) && (
                      <div className="space-y-0.5">
                        {grp.items.map((item) => {
                          const active = tab === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              title={item.label}
                              aria-label={item.label}
                              aria-current={active ? "page" : undefined}
                              onClick={() => handleTabChange(item.id)}
                              className={`group relative flex w-full items-center rounded-xl text-xs font-semibold transition-all duration-150 ${
                                sidebarCollapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2"
                              } ${
                                active
                                  ? "bg-[#365CFF] text-white shadow-[0_8px_20px_-8px_rgba(54,92,255,0.48)]"
                                  : "text-[#646A75] hover:bg-[#F7F7F5] hover:text-[#171A23]"
                              }`}
                            >
                              <item.icon
                                className={`h-4 w-4 shrink-0 ${
                                  active ? "text-white" : "text-[#8A9099] group-hover:text-[#365CFF]"
                                }`}
                              />
                              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                              {sidebarCollapsed && (
                                <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-lg border border-[#E5E5E2] bg-white px-2.5 py-1 text-xs font-semibold text-[#171A23] opacity-0 shadow-lg transition-opacity group-hover:opacity-100 z-50">
                                  {item.label}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            title={tNav("logout")}
            aria-label={tNav("logout")}
            onClick={handleLogout}
            className={`mt-4 flex items-center rounded-full border border-[#F18B82]/40 bg-[#F18B82]/10 py-2 text-xs font-bold text-[#171A23] hover:bg-[#F18B82]/20 transition ${
              sidebarCollapsed ? "justify-center px-2" : "gap-2 px-3.5"
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0 text-[#F18B82]" />
            {!sidebarCollapsed && <span>{tNav("logout")}</span>}
          </button>
        </aside>

        {/* Mobile Accessible Slide-Over Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <div
              className="fixed inset-0 z-50 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Workspace navigation"
            >
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="fixed inset-0 bg-[#171A23]/25 backdrop-blur-xs"
                onClick={() => setMobileNavOpen(false)}
                aria-hidden="true"
              />
              <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="fixed left-0 top-0 bottom-0 w-72 max-w-[85vw] bg-white/95 backdrop-blur-xl border-r border-[#E5E5E2] p-4 flex flex-col justify-between overflow-y-auto overscroll-contain shadow-2xl"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-[#E5E5E2] pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/brand/chapteratoz/icon-only.svg"
                        alt="ChapterAtoZ logo"
                        width={36}
                        height={36}
                        className="h-9 w-9 shrink-0 rounded-xl bg-white p-0.5 border border-[#E5E5E2]"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[#202B50] truncate">
                          Chapter<span className="text-[#365CFF]">AtoZ</span>
                        </div>
                        <div className="text-[11px] text-[#646A75] truncate">
                          {orgCtx?.organization.name || "Workspace"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileNavOpen(false)}
                      aria-label="Close navigation menu"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] text-[#171A23]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <nav className="mt-4 space-y-4">
                    {navGroups.map((grp) => (
                      <div key={grp.group}>
                        <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8A9099]">
                          {grp.group}
                        </div>
                        <div className="space-y-1">
                          {grp.items.map((item) => {
                            const active = tab === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleTabChange(item.id)}
                                className={`flex w-full min-h-[42px] items-center gap-2.5 rounded-xl px-3 text-xs font-semibold transition ${
                                  active
                                    ? "bg-[#365CFF] text-white"
                                    : "text-[#646A75] hover:bg-[#F7F7F5] hover:text-[#171A23]"
                                }`}
                              >
                                <item.icon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </nav>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-6 flex min-h-[44px] items-center gap-2 rounded-full border border-[#F18B82]/40 bg-[#F18B82]/10 px-4 text-xs font-bold text-[#171A23]"
                >
                  <LogOut className="h-4 w-4 text-[#F18B82]" />
                  {tNav("logout")}
                </button>
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        <main className="living-workspace-content relative z-10 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8 min-w-0">
          {/* Top Frosted Header + Contextual Group Sub-Navigation */}
          <header className="lw-glass-panel px-4 sm:px-5 py-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E5E2] bg-white text-[#171A23] hover:border-[#365CFF] transition"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed((c) => !c)}
                  aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  className="hidden lg:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E5E2] bg-white text-[#646A75] hover:text-[#365CFF] hover:border-[#365CFF]/40 transition"
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>

                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#365CFF] flex items-center gap-1.5">
                    <ActiveHeaderIcon className="h-3 w-3 shrink-0 text-[#7551E8]" />
                    <span className="truncate">
                      ChapterAtoZ Libraries · {activeNavMeta.group}
                    </span>
                  </div>
                  <h1 className="font-heading text-base sm:text-lg font-extrabold tracking-tight text-[#171A23] truncate">
                    {activeNavMeta.label}
                  </h1>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="workspace-branch-selector"
                    className="hidden sm:inline text-[11px] font-bold uppercase tracking-wider text-[#646A75]"
                  >
                    Branch:
                  </label>
                  <select
                    id="workspace-branch-selector"
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="rounded-full border border-[#E5E5E2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#171A23] max-w-[190px] sm:max-w-xs focus:border-[#365CFF] outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <LanguageSwitcher variant="pearl" />
                {orgCtx && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-white px-3 py-1 text-xs font-semibold text-[#171A23]">
                    {orgCtx.currentUser.fullName}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  title={tNav("logout")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#F18B82]/40 bg-[#F18B82]/10 px-3 py-1.5 text-xs font-bold text-[#171A23] hover:bg-[#F18B82]/20 transition"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#F18B82]" />
                  <span className="hidden sm:inline">{tNav("logout")}</span>
                </button>
              </div>
            </div>

            {activeNavMeta.siblings.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E5E5E2]/80 pt-2.5">
                {activeNavMeta.siblings.map((sib) => {
                  const active = tab === sib.id;
                  const SibIcon = sib.icon;
                  return (
                    <button
                      key={sib.id}
                      type="button"
                      onClick={() => handleTabChange(sib.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? "border-[#171A23] bg-[#171A23] text-white"
                          : "border-[#E5E5E2] bg-white/90 text-[#646A75] hover:border-[#365CFF] hover:text-[#171A23]"
                      }`}
                    >
                      <SibIcon className="h-3 w-3" />
                      <span>{sib.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </header>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-[#D75A68]/35 bg-[#D75A68]/12 px-4 py-3 text-sm text-[#D75A68] flex items-center justify-between gap-3 backdrop-blur-md">
              <span className="font-medium">{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                aria-label="Dismiss error"
                className="text-[#D75A68] hover:opacity-75"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-xl border border-[#258B69]/30 bg-[#258B69]/12 px-4 py-3 text-sm text-[#258B69] flex items-center justify-between gap-3 backdrop-blur-md">
              <span className="font-medium">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notice"
                className="text-[#258B69] hover:opacity-75"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {!orgCtx && (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
              {[0, 1, 2, 3].map((sk) => (
                <div key={sk} className="lw-glass-panel p-5 space-y-3">
                  <div className="h-3 w-1/2 rounded bg-[#34445D]/10" />
                  <div className="h-8 w-2/3 rounded bg-[#34445D]/15" />
                  <div className="h-2.5 w-full rounded bg-[#34445D]/10" />
                </div>
              ))}
            </div>
          )}

          {tab === "overview" && branchReport && (() => {
            const seatTotal = Math.max(1, branchReport.seats.total);
            const occupiedPct = Math.min(100, Math.max(0, branchReport.seats.occupancyPct));
            const reservedSeatsCount = branchReport.seats.reservedTotal ?? 0;
            const nonReservedSeatsCount = branchReport.seats.nonReservedTotal ?? 0;
            const dayVsMonthPct =
              branchReport.finance.monthlyRevenuePaise > 0
                ? Math.min(
                    100,
                    Math.round(
                      (branchReport.finance.dailyCollectionPaise /
                        branchReport.finance.monthlyRevenuePaise) *
                        100
                    )
                  )
                : 0;
            const methodRows = branchReport.finance.methodBreakdown ?? [];
            const methodTotalPaise = methodRows.reduce((sum, r) => sum + r.totalPaise, 0);

            return (
              <motion.div
                key="overview-deck"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="mt-5 space-y-6"
              >
                {/* 1. Welcome Card + Daily Snapshot KPIs (Priority #1 on Mobile Scroll) */}
                <section id="sec-summary" className="scroll-mt-24 lw-glass-panel p-5 sm:p-7 grid gap-5 lg:grid-cols-12 items-center">
                  <div className="lg:col-span-9 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E2] bg-white px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#365CFF]">
                        <span className="h-2 w-2 rounded-full bg-[#C9EA45]" />
                        {activeBranchObj ? `${activeBranchObj.name} (${activeBranchObj.code})` : orgCtx?.organization.name}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C9EA45]/70 bg-[#C9EA45]/22 px-3 py-1 text-[11px] font-bold text-[#171A23]">
                        Phone Scroll Command Flow
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#171A23]">
                      Your Library, All in One Place.
                    </h2>
                    <p className="text-xs sm:text-sm text-[#646A75] max-w-2xl leading-relaxed">
                      Scroll naturally to inspect Morning, Evening &amp; Night slots, urgent calls, cash approvals, student enquiries, seat map, and admissions without switching screens.
                    </p>
                  </div>
                  <div className="hidden lg:block lg:col-span-3">
                    <SculpturalMini3DWidget variant="overview" className="h-24 w-full" />
                  </div>
                </section>

                {/* Revenue & Seat Capacity KPIs */}
                <section className="grid gap-4 grid-cols-2 lg:grid-cols-4 tabular-nums">
                  <div className="lw-kpi-card p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
                          Today&apos;s Collection
                        </div>
                        <div className="mt-1.5 text-xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                          {formatMoney(branchReport.finance.dailyCollectionPaise)}
                        </div>
                      </div>
                      <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#365CFF]/10 text-[#365CFF]">
                        <IndianRupee className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5 border-t border-[#E5E5E2] pt-2 text-[11px]">
                      <div className="flex items-center justify-between text-[#646A75]">
                        <span>{tDash("dailyCollection")}</span>
                        <span className="font-bold text-[#365CFF]">IST</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8E8E6]">
                        <div className="h-full rounded-full bg-[#365CFF]" style={{ width: `${dayVsMonthPct}%` }} />
                      </div>
                    </div>
                  </div>

                  <div className="lw-kpi-card p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#7551E8]">
                          Monthly Revenue
                        </div>
                        <div className="mt-1.5 text-xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                          {formatMoney(branchReport.finance.monthlyRevenuePaise)}
                        </div>
                      </div>
                      <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#7551E8]/10 text-[#7551E8]">
                        <TrendingUp className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#E5E5E2] pt-2 text-[11px]">
                      <span className="text-[#646A75]">Dues</span>
                      <span className="rounded-full bg-[#F18B82]/18 px-2 py-0.5 font-bold text-[#171A23]">
                        {formatMoney(branchReport.memberships.pendingDuesPaise)}
                      </span>
                    </div>
                  </div>

                  <div className="lw-kpi-card p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                          Empty Seats
                        </div>
                        <div className="mt-1.5 text-xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                          {branchReport.seats.available}
                        </div>
                      </div>
                      <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#C9EA45]/35 text-[#171A23]">
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#E5E5E2] pt-2 text-[11px] text-[#646A75]">
                      <span>Available now</span>
                      <span className="font-bold text-[#171A23]">
                        {reservedSeatsCount} Res / {nonReservedSeatsCount || Math.max(0, seatTotal - reservedSeatsCount)} Open
                      </span>
                    </div>
                  </div>

                  <div className="lw-kpi-card p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#646A75]">
                          Occupied ({occupiedPct}%)
                        </div>
                        <div className="mt-1.5 text-xl sm:text-3xl font-extrabold tracking-tight text-[#171A23]">
                          {branchReport.seats.occupied} / {branchReport.seats.total}
                        </div>
                      </div>
                      <div className="hidden sm:flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#365CFF]/10 text-[#365CFF]">
                        <Armchair className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="mt-3 space-y-1.5 border-t border-[#E5E5E2] pt-2 text-[11px]">
                      <div className="flex items-center justify-between text-[#646A75]">
                        <span>Students: {branchReport.students.active}</span>
                        <span className="font-bold text-[#c24136]">Due 7d: {branchReport.memberships.upcomingRenewals7d}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8E8E6]">
                        <div className="h-full rounded-full bg-[#365CFF]" style={{ width: `${occupiedPct}%` }} />
                      </div>
                    </div>
                  </div>
                </section>

                {/* 2. Live Slot Breakdown (Morning / Evening / Night / Full Time) */}
                {renderSlotsSection()}

                {/* 3. Urgent Daily Actions: Overdue Calls & Pending Cash Approvals */}
                {renderOverdueSection()}

                <div className="scroll-mt-24">
                  <CashCollectionPanel
                    branches={branches}
                    selectedBranchId={selectedBranchId}
                    formatMoney={formatMoney}
                    onNotice={(msg) => setNotice(msg || null)}
                    onError={(msg) => setErrorMsg(msg || null)}
                    onRefreshParent={() => loadBranchData(selectedBranchId)}
                  />
                </div>

                {/* 4. New Enquiries & Visitor Follow-Ups */}
                <div id="sec-enquiries" className="scroll-mt-24">
                  <EnquiriesPanel
                    branches={branches}
                    librarySlug={orgCtx?.organization.slug}
                    libraryName={orgCtx?.organization.name}
                    onProceedToAdmission={handleProceedEnquiryToRegister}
                    onOpenExistingStudentMembership={(studentId, enq) => {
                      setErrorMsg(null);
                      setNotice(null);
                      setPendingEnquiryForAdmission(enq);
                      setSelectedBranchId(enq.branchId);
                      setAssignMemStudentId(studentId);
                      setShowFeePlanControls(true);
                      setTab("students");
                    }}
                    onNotice={(msg) => setNotice(msg || null)}
                    onError={(msg) => setErrorMsg(msg || null)}
                  />
                </div>

                {/* 5. Interactive Floor Seat Map */}
                {renderSeatMapSection()}

                {/* 6. Students, Admissions & Fee Plans */}
                {renderStudentsAndPlansSection()}

                {/* 7. Pending Extension Requests */}
                {renderExtensionRequestsSection()}

                {/* 8. Payment Method Breakdown & Occasional Admin Tools (Bottom Priority) */}
                <section id="sec-more" className="scroll-mt-24 space-y-5">
                  <div className="lw-data-panel p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-heading text-sm font-bold text-[#171A23]">
                          Monthly Verified Collection by Method
                        </h3>
                        <p className="text-xs text-[#646A75]">Settled ledger breakdown</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTabChange("payments")}
                        className="lw-btn-secondary px-3 py-1 text-xs font-bold"
                      >
                        Full Finance →
                      </button>
                    </div>
                    {methodRows.length === 0 ? (
                      <div className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] px-4 py-4 text-center text-xs text-[#646A75]">
                        No settled payments recorded yet for the selected branch this month.
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 tabular-nums">
                        {methodRows.slice(0, 4).map((row) => {
                          const sharePct =
                            methodTotalPaise > 0
                              ? Math.max(6, Math.round((row.totalPaise / methodTotalPaise) * 100))
                              : 0;
                          return (
                            <div
                              key={`${row.paymentMethod}-${row.verificationSource}`}
                              className="rounded-xl border border-[#E5E5E2] bg-[#F7F7F5] p-3 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-[#171A23]">
                                  {row.paymentMethod} ({row.count})
                                </span>
                                <span className="font-bold text-[#365CFF]">{formatMoney(row.totalPaise)}</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8E8E6]">
                                <div className="h-full rounded-full bg-[#365CFF]" style={{ width: `${sharePct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="lw-data-panel p-5 sm:p-6 space-y-3">
                    <div>
                      <h3 className="font-heading text-sm font-extrabold text-[#171A23]">
                        Occasional Setup, Marketing &amp; Admin Tools
                      </h3>
                      <p className="text-xs text-[#646A75]">
                        Secondary tools kept neatly at the bottom so your daily phone view stays clutter-free.
                      </p>
                    </div>
                    <div className="grid gap-2.5 grid-cols-2 sm:grid-cols-4">
                      {[
                        { id: "qr" as TabId, label: "Library QR & Link", icon: QrCode },
                        { id: "offers" as TabId, label: "Offers & Bulk Send", icon: Tag },
                        { id: "whatsapp" as TabId, label: "WhatsApp Rules", icon: MessageSquare },
                        { id: "reports" as TabId, label: "Export Reports", icon: FileSpreadsheet },
                        { id: "branches" as TabId, label: "Branches", icon: Building2 },
                        { id: "staff" as TabId, label: "Staff & Roles", icon: Shield },
                        { id: "billing" as TabId, label: "Subscription Plan", icon: CreditCard },
                        { id: "privacy" as TabId, label: "T&C & DPDP Privacy", icon: Lock },
                      ].map((tool) => (
                        <button
                          key={tool.id}
                          type="button"
                          onClick={() => handleTabChange(tool.id)}
                          className="rounded-2xl border border-[#E5E5E2] bg-[#F7F7F5]/80 p-3 text-left text-xs font-bold text-[#171A23] hover:border-[#365CFF] hover:bg-white transition flex items-center gap-2"
                        >
                          <tool.icon className="h-4 w-4 shrink-0 text-[#365CFF]" />
                          <span className="truncate">{tool.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {orgCtx?.currentUser.isOrgOwner && (
                  <VerifiedReviewCard role="OWNER" contextLabel={orgCtx.organization.name} theme="sculptural" />
                )}
              </motion.div>
            );
          })()}

        {tab === "enquiries" && (
          <EnquiriesPanel
            branches={branches}
            librarySlug={orgCtx?.organization.slug}
            libraryName={orgCtx?.organization.name}
            onProceedToAdmission={handleProceedEnquiryToRegister}
            onOpenExistingStudentMembership={(studentId, enq) => {
              setErrorMsg(null);
              setNotice(null);
              setPendingEnquiryForAdmission(enq);
              setSelectedBranchId(enq.branchId);
              setAssignMemStudentId(studentId);
              setShowFeePlanControls(true);
              setTab("students");
            }}
            onNotice={(msg) => setNotice(msg || null)}
            onError={(msg) => setErrorMsg(msg || null)}
          />
        )}

        {tab === "cash" && (
          <CashCollectionPanel
            branches={branches}
            selectedBranchId={selectedBranchId}
            formatMoney={formatMoney}
            onNotice={(msg) => setNotice(msg || null)}
            onError={(msg) => setErrorMsg(msg || null)}
            onRefreshParent={() => loadBranchData(selectedBranchId)}
          />
        )}

        {tab === "branches" && (
          <div className="mt-6 space-y-6">
            {(() => {
              const branchesUsed = orgCtx?.subscription.usage.branches ?? branches.length;
              const maxBranches = orgCtx?.subscription.entitlements.limits.max_branches ?? null;
              const branchLimitReached = maxBranches !== null && branchesUsed >= maxBranches;

              return (
                <div className="card-3d border border-slate-200 bg-gradient-to-r from-white via-white to-teal-50/50 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-lg font-extrabold text-[#142B49]">
                          Create &amp; Register a New Library Branch
                        </h2>
                        {orgCtx && (
                          <span
                            className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${
                              branchLimitReached
                                ? "bg-amber-100 text-amber-900 border border-amber-200"
                                : "bg-teal-50 text-teal-800 border border-teal-200"
                            }`}
                          >
                            {orgCtx.subscription.entitlements.planDisplayName}: {branchesUsed} /{" "}
                            {maxBranches === null ? "Unlimited" : maxBranches} Branch
                            {maxBranches === 1 ? "" : "es"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {branchLimitReached
                          ? "You have reached the branch creation limit for your current subscription plan. Upgrade your plan to add more branches."
                          : "Fill all branch details, opening hours, shift fees & photos on the Register Your Library Branch page and complete payment to activate the branch."}
                      </p>
                    </div>
                    {!isOwner ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-bold text-slate-600">
                        <Lock className="h-3.5 w-3.5" /> View-Only (Owner Creates Branches)
                      </span>
                    ) : branchLimitReached ? (
                      <button
                        type="button"
                        onClick={() => handleTabChange("billing")}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#D7AE78] px-5 py-2.5 text-sm font-bold text-[#34445D] shadow-sm hover:brightness-105 transition"
                      >
                        <Sparkles className="h-4 w-4" />
                        Upgrade Your Plan →
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => router.push("/app/branches/new")}
                        className="lw-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold"
                      >
                        <Building2 className="h-4 w-4" />
                        Register New Library Branch →
                      </button>
                    )}
                  </div>

                  {isOwner && branchLimitReached && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
                      <span>
                        <strong>Upgrade Your Plan:</strong> ₹999/month covers <strong>1 Branch &amp; 80 Students</strong>; upgrade to <strong>₹1,899/month</strong> for <strong>2 Branches &amp; 180 Students</strong>.
                      </span>
                      <button
                        type="button"
                        onClick={() => setTab("billing")}
                        className="rounded-lg bg-[#142B49] px-3.5 py-1.5 font-bold text-white hover:bg-[#1c3b63]"
                      >
                        View Plans &amp; Upgrade
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {tab === "seats" && (
          <div className="mt-6">{renderSeatMapSection()}</div>
        )}

        {(tab === "students" || tab === "memberships") && (
          <div className="mt-6">{renderStudentsAndPlansSection()}</div>
        )}

        {tab === "payments" && (
          <div className="mt-6 space-y-6">
            <FinanceDashboardPanel
              branches={branches}
              libraryName={orgCtx?.organization.name}
              canVacateOverdue={canVacateOverdue}
              formatMoney={formatMoney}
              onNotice={(msg) => setNotice(msg || null)}
              onError={(msg) => setErrorMsg(msg || null)}
              onRefreshParent={() => selectedBranchId && loadBranchData(selectedBranchId)}
            />

            <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paymentsList.map((p) => (
                    <tr key={p.payment.id}>
                      <td className="px-4 py-3 font-mono text-xs">{p.receiptNumber || "—"}</td>
                      <td className="px-4 py-3 font-medium">{p.studentName}</td>
                      <td className="px-4 py-3">{formatMoney(p.payment.amountPaise)}</td>
                      <td className="px-4 py-3">{p.payment.paymentMethod}</td>
                      <td className="px-4 py-3 text-xs">{p.payment.verificationSource}</td>
                      <td className="px-4 py-3 space-x-2">
                        <a
                          href={`/api/payments/${p.payment.id}/receipt?format=pdf&lang=en`}
                          target="_blank"
                          className="text-blue-700 hover:underline text-xs font-semibold"
                        >
                          EN PDF
                        </a>
                        <a
                          href={`/api/payments/${p.payment.id}/receipt?format=pdf&lang=hi`}
                          target="_blank"
                          className="text-blue-700 hover:underline text-xs font-semibold"
                        >
                          HI PDF
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {tab === "whatsapp" && (
          <div className="mt-6 space-y-6">
            <div className="card-3d rounded-2xl border border-emerald-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-extrabold text-[#142B49] flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#25D366]" />
                    Payment Due / Last Date Students — 1-Click WhatsApp Reminder
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Students whose payment date / membership last date has arrived or passed. Click{" "}
                    <strong>Send WhatsApp</strong> to open WhatsApp with a pre-written fee reminder and direct payment link.
                  </p>
                </div>
                <span className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-bold text-rose-800">
                  {overdueFollowups.length} Due / Overdue
                </span>
              </div>

              {overdueFollowups.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No students with pending due date or overdue payment for this branch right now.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Student</th>
                        <th className="px-4 py-2.5">Plan &amp; Last Date</th>
                        <th className="px-4 py-2.5">Due Amount</th>
                        <th className="px-4 py-2.5 text-right">1-Click WhatsApp &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {overdueFollowups.map((ov) => {
                        const waHref = buildDueWhatsappLink({
                          studentName: ov.studentName,
                          studentMobile: ov.studentMobile,
                          libraryName: orgCtx?.organization.name,
                          branchName: ov.branchName,
                          planName: ov.planName,
                          endDate: ov.endDate,
                          duePaise: ov.duePaise,
                        });
                        return (
                          <tr key={ov.membershipId} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5">
                              <div className="font-bold text-slate-900">{ov.studentName}</div>
                              <div className="text-slate-500">
                                {ov.studentCode} • {ov.studentMobile}
                              </div>
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-slate-800">{ov.planName}</div>
                              <div className="text-rose-700 font-semibold">
                                Last Date: {ov.endDate} (
                                {ov.daysOverdue === 0 ? "Due Today" : `${ov.daysOverdue}d overdue`})
                              </div>
                            </td>
                            <td className="px-4 py-2.5 font-extrabold text-[#142B49]">
                              {formatMoney(ov.duePaise)}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <a
                                  href={waHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#1fb857] transition"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  Send WhatsApp (With Payment Link)
                                </a>
                                {canVacateOverdue && (
                                  <button
                                    type="button"
                                    disabled={vacatingStudentId === ov.studentId}
                                    onClick={() => handleVacateOverdueStudent(ov.studentId, ov.studentName)}
                                    className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                                  >
                                    <UserMinus className="h-3.5 w-3.5" />
                                    {vacatingStudentId === ov.studentId ? "Vacating..." : "Vacate Seat"}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <TenantWhatsappBillingPanel
              branches={branches}
              onNotice={(msg) => setNotice(msg || null)}
              onError={(msg) => setErrorMsg(msg || null)}
            />
            <form
              onSubmit={handleSaveReminderRules}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <div>
                <h2 className="text-base font-semibold">
                  Configurable Monthly Renewal Reminder Schedule &amp; Grace Period
                </h2>
                <p className="text-xs text-slate-500">
                  Manual monthly billing (no automatic deduction). Default: 3 days before due date, due
                  date (0), and overdue reminders at 1, 3, 7 days overdue.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Before/On Due Date Offsets (days)
                  </label>
                  <input
                    value={preDueOffsetsStr}
                    onChange={(e) => setPreDueOffsetsStr(e.target.value)}
                    placeholder="3, 0"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Overdue Reminder Schedule (days past due)
                  </label>
                  <input
                    value={postDueOffsetsStr}
                    onChange={(e) => setPostDueOffsetsStr(e.target.value)}
                    placeholder="1, 3, 7"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">
                    Configurable Grace Period (days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={gracePeriodDaysInput}
                    onChange={(e) => setGracePeriodDaysInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Save Reminder &amp; Grace Rules
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold">WhatsApp Automation History</h2>
            <p className="mt-1 text-xs text-slate-500">
              Delivery confirmation requires Meta WhatsApp Cloud API webhook verification.
            </p>
            <table className="mt-4 w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2">Student</th>
                  <th className="px-4 py-2">Phone</th>
                  <th className="px-4 py-2">Template</th>
                  <th className="px-4 py-2">Delivery Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {waMessages.map((m) => (
                  <tr key={m.message.id}>
                    <td className="px-4 py-2">{m.studentName}</td>
                    <td className="px-4 py-2">{m.message.recipientE164}</td>
                    <td className="px-4 py-2">{m.message.templateKey}</td>
                    <td className="px-4 py-2 font-semibold">{m.message.deliveryStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        )}

        {tab === "reports" && (
          <div className="mt-6 lw-data-panel p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base font-extrabold text-[#34445D]">
                  Financial &amp; Operational Reports
                </h2>
                <p className="text-xs text-[#69778A]">
                  Live branch occupancy, revenue ledger totals &amp; owner export controls
                </p>
              </div>
              {!isOwner && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C98732]/12 border border-[#C98732]/30 px-3 py-1 text-xs font-bold text-[#C98732]">
                  <Lock className="h-3.5 w-3.5" /> View-Only (Only Owner Can Download Reports)
                </span>
              )}
            </div>
            {branchReport && (
              <>
                <div className="grid gap-3 sm:grid-cols-4 text-xs tabular-nums">
                  <div className="rounded-xl border border-[#34445D]/10 bg-[#EEECE5]/75 p-3.5">
                    <div className="text-[#69778A]">Active Students</div>
                    <div className="mt-1 text-lg font-extrabold text-[#34445D]">
                      {branchReport.students.active}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#34445D]/10 bg-[#EEECE5]/75 p-3.5">
                    <div className="text-[#69778A]">Seat Occupancy</div>
                    <div className="mt-1 text-lg font-extrabold text-[#315CDB]">
                      {branchReport.seats.occupied} / {branchReport.seats.total}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#34445D]/10 bg-[#EEECE5]/75 p-3.5">
                    <div className="text-[#69778A]">Today&apos;s Collection</div>
                    <div className="mt-1 text-lg font-extrabold text-[#258B69]">
                      {formatMoney(branchReport.finance.dailyCollectionPaise)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#34445D]/10 bg-[#EEECE5]/75 p-3.5">
                    <div className="text-[#69778A]">Monthly Revenue</div>
                    <div className="mt-1 text-lg font-extrabold text-[#34445D]">
                      {formatMoney(branchReport.finance.monthlyRevenuePaise)}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#34445D]/10 bg-[#EEECE5]/65 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#34445D]">
                      Seat Capacity Utilization ({branchReport.seats.occupancyPct}%)
                    </span>
                    <span className="text-[#69778A] tabular-nums">
                      Available: {branchReport.seats.available} • Occupied:{" "}
                      {branchReport.seats.occupied}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#315CDB] to-[#78B7DE]"
                      style={{ width: `${Math.min(100, branchReport.seats.occupancyPct)}%` }}
                    />
                  </div>
                </div>
              </>
            )}
            {isOwner ? (
              <div className="flex flex-wrap gap-3">
                <a
                  href={`/api/reports/export?format=csv&branchId=${selectedBranchId}`}
                  className="lw-btn-primary inline-flex items-center px-4 py-2 text-sm"
                >
                  {tCommon("exportCsv")}
                </a>
                <a
                  href={`/api/reports/export?format=xlsx&branchId=${selectedBranchId}`}
                  className="lw-btn-secondary inline-flex items-center px-4 py-2 text-sm font-semibold text-[#258B69]"
                >
                  {tCommon("exportXlsx")}
                </a>
                <a
                  href={`/api/reports/export?format=pdf&branchId=${selectedBranchId}`}
                  className="lw-btn-secondary inline-flex items-center px-4 py-2 text-sm font-semibold text-[#315CDB]"
                >
                  {tCommon("exportPdf")}
                </a>
              </div>
            ) : (
              <p className="text-xs text-[#69778A]">
                Report file downloads (CSV, Excel, PDF) are restricted to the Library Owner.
              </p>
            )}
          </div>
        )}

        {tab === "staff" && (
          <div className="mt-6 space-y-6">
            {/* Role Permissions Guide */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  role: "Branch Manager",
                  code: "BRANCH_MANAGER",
                  desc: "Full operational control for assigned library: students, seats, fees, reports & WhatsApp.",
                  badge: "bg-indigo-100 text-indigo-800",
                },
                {
                  role: "Receptionist",
                  code: "RECEPTIONIST",
                  desc: "Admissions, seat allocation, attendance check-in, renewals & fee recording.",
                  badge: "bg-teal-100 text-teal-800",
                },
                {
                  role: "Accountant",
                  code: "ACCOUNTANT",
                  desc: "Fee collections, cash verification, refunds & branch financial reports.",
                  badge: "bg-amber-100 text-amber-800",
                },
                {
                  role: "Floor Staff",
                  code: "STAFF",
                  desc: "Student lookup, seat map view & daily attendance check-in/out.",
                  badge: "bg-slate-200 text-slate-800",
                },
              ].map((item) => (
                <div
                  key={item.code}
                  className="card-3d border border-slate-200/90 bg-white p-4 space-y-1.5"
                >
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${item.badge}`}>
                    {item.role}
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>

            {/* Add Staff Form (Owner Only) */}
            {isOwner ? (
            <form
              onSubmit={handleCreateStaff}
              className="card-3d border border-slate-200/90 bg-white p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="icon-3d flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#142B49] to-[#16A6A1] text-white">
                    <UserPlus className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-heading text-base font-extrabold text-[#142B49]">
                      Add Staff &amp; Assign Library Role
                    </h2>
                    <p className="text-xs text-slate-500">
                      Staff added to a library can only view and manage that specific library after login.
                    </p>
                  </div>
                </div>
                {orgCtx && (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                    Used: {orgCtx.subscription.usage.staff_accounts ?? staffList.length} /{" "}
                    {orgCtx.subscription.entitlements.limits.max_staff_accounts ?? "Unlimited"}
                  </span>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Staff Full Name *
                  </label>
                  <input
                    required
                    minLength={2}
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="e.g. Rahul Verma"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#16A6A1] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Mobile Number (+91) *
                  </label>
                  <input
                    required
                    value={newStaffMobile}
                    onChange={(e) => setNewStaffMobile(e.target.value)}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#16A6A1] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Staff uses this mobile number to sign in.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Assign Library / Branch *
                  </label>
                  <select
                    required
                    value={newStaffBranchId || selectedBranchId}
                    onChange={(e) => setNewStaffBranchId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#142B49] focus:border-[#16A6A1] focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Staff Role *
                  </label>
                  <select
                    value={newStaffRole}
                    onChange={(e) =>
                      setNewStaffRole(
                        e.target.value as "BRANCH_MANAGER" | "ACCOUNTANT" | "RECEPTIONIST" | "STAFF"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#142B49] focus:border-[#16A6A1] focus:outline-none"
                  >
                    <option value="BRANCH_MANAGER">Branch Manager</option>
                    <option value="RECEPTIONIST">Receptionist</option>
                    <option value="ACCOUNTANT">Accountant</option>
                    <option value="STAFF">Floor Staff</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Login Password (Optional)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    value={newStaffPassword}
                    onChange={(e) => setNewStaffPassword(e.target.value)}
                    placeholder="Min 8 chars (or use Mobile OTP)"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#16A6A1] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    placeholder="Auto-generated if left blank"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#16A6A1] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  disabled={staffSubmitting}
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#142B49] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#1c3b63] disabled:opacity-60 transition"
                >
                  <UserPlus className="h-4 w-4" />
                  {staffSubmitting ? "Adding Staff..." : "Add Staff Member"}
                </button>
              </div>
            </form>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-semibold text-amber-900 flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0" />
                View-Only: Only the Library Owner can add, edit, or delete staff accounts.
              </div>
            )}

            {/* Staff Accounts & Roles Table */}
            <div className="card-3d border border-slate-200/90 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-extrabold text-[#142B49]">
                    Staff Accounts &amp; Roles
                  </h2>
                  <p className="text-xs text-slate-500">
                    Change a staff member&apos;s role or assigned library, or delete their account anytime.
                  </p>
                </div>
              </div>
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Mobile (Login)</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Assigned Library</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {staffList.map((st) => {
                      const primaryRoleCode = st.roles[0]?.roleCode || "STAFF";
                      const primaryBranchId = st.branchIds?.[0] || "";
                      const isAutoEmail = st.email.endsWith("@staff.libraryos.local");
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">{st.fullName}</td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                            {st.mobileE164}
                          </td>
                          <td className="px-4 py-3">
                            {st.isOwner ? (
                              <span className="rounded-full bg-[#142B49] px-2.5 py-1 text-xs font-bold text-white">
                                Organization Owner
                              </span>
                            ) : !isOwner ? (
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                                {st.roles[0]?.roleName || primaryRoleCode}
                              </span>
                            ) : (
                              <select
                                value={primaryRoleCode}
                                onChange={(e) =>
                                  handleUpdateStaff(st.id, {
                                    roleCode: e.target.value as
                                      | "BRANCH_MANAGER"
                                      | "ACCOUNTANT"
                                      | "RECEPTIONIST"
                                      | "STAFF",
                                  })
                                }
                                aria-label={`Role for ${st.fullName}`}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                              >
                                <option value="BRANCH_MANAGER">Branch Manager</option>
                                <option value="RECEPTIONIST">Receptionist</option>
                                <option value="ACCOUNTANT">Accountant</option>
                                <option value="STAFF">Floor Staff</option>
                              </select>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {st.isOwner ? (
                              <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                                All Libraries
                              </span>
                            ) : !isOwner ? (
                              <span className="text-xs font-medium text-slate-700">
                                {st.branches?.map((b) => b.name).join(", ") || "Assigned Library"}
                              </span>
                            ) : (
                              <select
                                value={primaryBranchId}
                                onChange={(e) =>
                                  handleUpdateStaff(st.id, { branchIds: [e.target.value] })
                                }
                                aria-label={`Assigned library for ${st.fullName}`}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                              >
                                {!primaryBranchId && <option value="">Unassigned</option>}
                                {branches.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name} ({b.code})
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {isAutoEmail ? "Auto (Mobile Login)" : st.email}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {st.isOwner ? (
                              <span className="text-xs text-slate-400">Owner</span>
                            ) : !isOwner ? (
                              <span className="text-xs text-slate-400">View Only</span>
                            ) : (
                              <button
                                type="button"
                                disabled={deletingStaffId === st.id}
                                onClick={() => handleDeleteStaff(st.id, st.fullName)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {deletingStaffId === st.id ? "Removing..." : "Delete"}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "billing" && orgCtx && (
          <div className="mt-6 space-y-6">
            <div className="card-3d border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-lg font-extrabold text-[#142B49]">
                    Subscription &amp; Entitlement Usage
                  </h2>
                  <div className="mt-1 text-sm text-slate-600">
                    Current Plan:{" "}
                    <strong>{orgCtx.subscription.entitlements.planDisplayName}</strong> (
                    {orgCtx.subscription.entitlements.subscriptionStatus})
                  </div>
                </div>
                {orgCtx.subscription.entitlements.limits.max_branches !== null &&
                  orgCtx.subscription.usage.branches >=
                    orgCtx.subscription.entitlements.limits.max_branches && (
                    <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                      Branch limit reached ({orgCtx.subscription.usage.branches} /{" "}
                      {orgCtx.subscription.entitlements.limits.max_branches}) — Upgrade below
                    </span>
                  )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: "Branches",
                    used: orgCtx.subscription.usage.branches,
                    max: orgCtx.subscription.entitlements.limits.max_branches,
                  },
                  {
                    label: "Seats",
                    used: orgCtx.subscription.usage.seats,
                    max: orgCtx.subscription.entitlements.limits.max_seats,
                  },
                  {
                    label: "Active Students",
                    used: orgCtx.subscription.usage.active_students,
                    max: orgCtx.subscription.entitlements.limits.max_active_students,
                  },
                  {
                    label: "Staff Accounts",
                    used: orgCtx.subscription.usage.staff_accounts,
                    max: orgCtx.subscription.entitlements.limits.max_staff_accounts,
                  },
                ].map((q) => {
                  const pct =
                    q.max && q.max > 0 ? Math.min(100, Math.round((q.used / q.max) * 100)) : null;
                  return (
                    <div key={q.label} className="rounded-xl border border-[#34445D]/10 bg-[#EEECE5]/75 p-4 space-y-2">
                      <div className="text-xs font-medium text-[#69778A]">{q.label}</div>
                      <div className="text-lg font-bold text-[#34445D] tabular-nums">
                        {q.used} / {q.max === null ? "Unlimited" : q.max}
                      </div>
                      {pct !== null && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 95 ? "bg-[#C98732]" : "bg-[#315CDB]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card-3d border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-heading text-base font-extrabold text-[#142B49]">
                    Upgrade Your Subscription Plan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Choose the plan that fits your library branches and active student capacity.
                  </p>
                </div>
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setBillingCycleInput("MONTHLY")}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      billingCycleInput === "MONTHLY"
                        ? "bg-white text-[#142B49] shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycleInput("ANNUAL")}
                    className={`rounded-lg px-3 py-1.5 transition ${
                      billingCycleInput === "ANNUAL"
                        ? "bg-white text-[#142B49] shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    Annual
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {availablePlans
                  .filter(
                    (p) => p.code === "STARTER" || p.code === "PROFESSIONAL" || p.code === "BUSINESS"
                  )
                  .sort((a, b) => a.monthlyPricePaise - b.monthlyPricePaise)
                  .map((plan) => {
                    const maxB =
                      plan.features.find((f) => f.featureKey === "max_branches")?.intValue ?? 0;
                    const maxStu =
                      plan.features.find((f) => f.featureKey === "max_active_students")?.intValue ??
                      0;
                    const maxStaff =
                      plan.features.find((f) => f.featureKey === "max_staff_accounts")?.intValue ??
                      0;
                    const pricePaise =
                      billingCycleInput === "ANNUAL" ? plan.annualPricePaise : plan.monthlyPricePaise;
                    const isCurrent =
                      orgCtx.subscription.entitlements.planCode === plan.code &&
                      orgCtx.subscription.entitlements.subscriptionStatus === "ACTIVE";
                    const isRecommended = plan.code === "PROFESSIONAL";

                    return (
                      <div
                        key={plan.id}
                        className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                          isRecommended
                            ? "border-[#315CDB] bg-[#E6EFF9]/55 ring-1 ring-[#315CDB]/25"
                            : "border-[#34445D]/10 bg-[#EEECE5]/65"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-heading text-base font-extrabold text-[#34445D]">
                              {plan.displayName}
                            </span>
                            {isCurrent ? (
                              <span className="rounded-full bg-[#258B69]/12 border border-[#258B69]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#258B69]">
                                Active Plan
                              </span>
                            ) : isRecommended ? (
                              <span className="rounded-full bg-[#D7AE78]/28 border border-[#D7AE78]/50 px-2.5 py-0.5 text-[11px] font-bold text-[#34445D]">
                                Upgrade Pick
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-2 flex items-baseline gap-1">
                            <span className="text-2xl font-extrabold text-[#142B49]">
                              ₹{Math.round(pricePaise / 100).toLocaleString("en-IN")}
                            </span>
                            <span className="text-xs text-slate-500">
                              /{billingCycleInput === "ANNUAL" ? "year" : "month"} (+18% GST)
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-600">{plan.description}</p>
                          <ul className="mt-3 space-y-1.5 text-xs text-slate-700 font-medium">
                            <li>
                              • Up to <strong>{maxB}</strong>{" "}
                              {maxB === 1 ? "Library Branch" : "Library Branches"}
                            </li>
                            <li>
                              • Up to <strong>{maxStu}</strong> Active Students
                            </li>
                            <li>
                              • Up to <strong>{maxStaff}</strong> Staff Accounts
                            </li>
                          </ul>
                        </div>

                        <button
                          type="button"
                          disabled={!isOwner || isCurrent || upgradingPlanCode !== null}
                          onClick={() =>
                            handleUpgradePlan(plan.code as "STARTER" | "PROFESSIONAL" | "BUSINESS")
                          }
                          className={`w-full rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                            isCurrent || !isOwner
                              ? "bg-[#EEECE5] text-[#929BA8] cursor-not-allowed"
                              : isRecommended
                                ? "lw-btn-primary"
                                : "lw-btn-secondary font-semibold"
                          } disabled:opacity-60`}
                        >
                          {!isOwner
                            ? "Owner Only"
                            : isCurrent
                              ? "Current Active Plan"
                              : upgradingPlanCode === plan.code
                                ? "Processing Upgrade..."
                                : `Upgrade to ${plan.displayName}`}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {tab === "offers" && (
          <div className="mt-6 space-y-6">
            {isOwner ? (
            <form onSubmit={handleCreateOffer} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold">Create Promotional Offer</h2>
                <p className="text-xs text-slate-500">
                  Offers for New Students or All automatically appear in the public library search directory
                  (/libraries) and detail page.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  placeholder="Offer Title (e.g. New Batch 20% OFF)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  value={offerPromo}
                  onChange={(e) => setOfferPromo(e.target.value.toUpperCase())}
                  placeholder="Promo Code (e.g. STUDY20)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase font-mono"
                />
                <select
                  value={offerDiscountType}
                  onChange={(e) => setOfferDiscountType(e.target.value as "PERCENTAGE" | "FLAT_PAISE")}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="PERCENTAGE">Percentage (% OFF)</option>
                  <option value="FLAT_PAISE">Flat Discount (₹ OFF)</option>
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  value={offerDiscountVal}
                  onChange={(e) => setOfferDiscountVal(e.target.value)}
                  placeholder={offerDiscountType === "PERCENTAGE" ? "20" : "200"}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={offerAudience}
                  onChange={(e) => setOfferAudience(e.target.value as "NEW_STUDENTS" | "EXISTING_STUDENTS" | "ALL")}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="ALL">New &amp; Existing Students</option>
                  <option value="NEW_STUDENTS">New Students Only</option>
                  <option value="EXISTING_STUDENTS">Existing Students Only</option>
                </select>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-500">Valid till:</label>
                  <input
                    required
                    type="date"
                    value={offerValidUntil}
                    onChange={(e) => setOfferValidUntil(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Publish Offer
                </button>
              </div>
            </form>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs font-semibold text-amber-900 flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0" />
                View-Only: Only the Library Owner can create or broadcast promotional offers.
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Active Offers &amp; Bulk Broadcast</h2>
                {isOwner && (
                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={broadcastSendWa}
                      onChange={(e) => setBroadcastSendWa(e.target.checked)}
                    />
                    Also send via WhatsApp (Pro/Business plan + opted-in students)
                  </label>
                )}
              </div>
              {offersList.length === 0 ? (
                <p className="text-sm text-slate-500">No offers created yet.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {offersList.map((off) => (
                    <div key={off.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <div className="font-semibold text-sm">
                          {off.title}{" "}
                          <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                            {off.discountType === "PERCENTAGE"
                              ? `${off.discountValue}% OFF`
                              : `₹${Math.round(off.discountValue / 100)} OFF`}
                          </span>
                          {off.promoCode && (
                            <span className="ml-2 font-mono text-xs text-blue-700">{off.promoCode}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          Audience: {off.audience} • Valid till {off.validUntil}
                        </div>
                      </div>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleBulkBroadcastOffer(off.id)}
                          className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Send to All Students (Bulk)
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "qr" && (
          <div className="mt-6 space-y-6">
            {orgCtx?.organization.slug ? (
              <LibraryQrCard
                slug={orgCtx.organization.slug}
                libraryName={orgCtx.organization.name}
                branchName={branches.find((b) => b.id === selectedBranchId)?.name}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                Loading library QR &amp; direct registration links...
              </div>
            )}
          </div>
        )}

        {tab === "requests" && (
          <div className="mt-6">{renderExtensionRequestsSection()}</div>
        )}

        {tab === "privacy" && (
          <div className="mt-6 space-y-6">
            <form onSubmit={handleSaveTerms} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">Public Student Directory &amp; Terms &amp; Conditions</h2>
                {orgCtx?.organization.slug && (
                  <a
                    href={`/libraries/${orgCtx.organization.slug}`}
                    target="_blank"
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Open Public Page (/libraries/{orgCtx.organization.slug})
                  </a>
                )}
              </div>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publicListedInput}
                  onChange={(e) => setPublicListedInput(e.target.checked)}
                />
                Show my library in public student discovery directory (/libraries)
              </label>
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Terms &amp; Conditions (Students must accept these before self-registering)
                </label>
                <textarea
                  rows={5}
                  value={termsInput}
                  onChange={(e) => setTermsInput(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Save Public Settings &amp; T&amp;C
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold">DPDP Data Protection Controls</h2>
              <p className="mt-2 text-sm text-slate-600">
                Manage student access exports, correction requests, and PII anonymization workflows via{" "}
                <code>POST /api/privacy/requests</code> while preserving statutory financial ledgers.
              </p>
            </div>
          </div>
        )}
        </main>

        {/* Mobile Sticky Bottom Quick-Jump Dock (lg:hidden) */}
        <nav
          aria-label="Mobile quick sections"
          className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-[#E5E5E2] bg-white/95 backdrop-blur-xl px-2 py-1.5 flex items-center justify-around shadow-[0_-8px_24px_-12px_rgba(23,26,35,0.12)]"
        >
          {[
            { id: "sec-summary", label: "Home", icon: BarChart3 },
            { id: "sec-slots", label: "Slots", icon: Sun },
            { id: "sec-enquiries", label: "Enquiries", icon: UserCheck },
            { id: "sec-seats", label: "Seats", icon: Armchair },
            { id: "sec-students", label: "Students", icon: Users },
          ].map((navItem) => (
            <button
              key={navItem.id}
              type="button"
              onClick={() => scrollToOverviewSection(navItem.id)}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-bold text-[#646A75] hover:text-[#365CFF] active:scale-95 transition"
            >
              <navItem.icon className="h-4 w-4 text-[#365CFF]" />
              <span>{navItem.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </MotionConfig>
  );
}

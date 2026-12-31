"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import {
  onAuthStateChanged,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocs,
  updateDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import {
  FEATURE_MODULES,
  normalizeEnabledFeatures,
} from "../lib/constants";

const AdminContext = createContext(null);

function parseFirestoreDate(val) {
  if (!val) return null;
  if (typeof val?.toDate === "function") return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "number") return new Date(val).toISOString();
  return String(val);
}

// Helper to normalize and format Firestore partner documents
function formatPartnerDoc(id, data) {
  const normalizeStatus = (val) => {
    if (!val) return "Draft";
    const s = String(val).toLowerCase().replace(/-/g, "_").replace(/ /g, "_");
    if (s === "approved" || s === "verified") return "Approved";
    if (s === "rejected") return "Rejected";
    if (s === "underreview" || s === "under_review") return "Under Review";
    if (s === "needsinfo" || s === "needs_info") return "Action Required";
    if (s === "submitted" || s === "pending") return "Pending";
    if (s === "notsubmitted" || s === "not_submitted") return "Draft";
    return val;
  };

  const normalizeDocStatus = (val) => {
    if (!val) return "Submitted";
    const s = String(val).toLowerCase();
    if (s === "approved" || s === "verified") return "Approved";
    if (s === "rejected") return "Rejected";
    if (s === "underreview" || s === "under_review") return "Under Review";
    if (s === "resubmission_requested" || s === "needs_info") {
      return "Resubmission Requested";
    }
    return "Submitted";
  };

  const formatBytes = (bytes) => {
    if (!bytes || isNaN(bytes)) return null;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const docs = Array.isArray(data.documents)
    ? data.documents.map((d, index) => ({
        id: d.id || `doc-${index}`,
        type: d.documentType || d.type || "Document Proof",
        documentType: d.documentType || d.type || "Document Proof",
        name: d.fileName || d.name || "document.pdf",
        fileName: d.fileName || d.name || "document.pdf",
        documentNumber: d.documentNumber || "",
        fileUrl: d.fileUrl || d.url || null,
        url: d.fileUrl || d.url || null,
        fileSize: d.fileSize || null,
        size: d.fileSize ? formatBytes(d.fileSize) : d.size || "Uploaded",
        uploadDate:
          parseFirestoreDate(d.uploadDate) ||
          parseFirestoreDate(data.submittedAt) ||
          parseFirestoreDate(data.createdAt),
        submittedDate:
          parseFirestoreDate(d.uploadDate) ||
          parseFirestoreDate(data.submittedAt) ||
          parseFirestoreDate(data.createdAt),
        status: normalizeDocStatus(d.status),
        reviewNotes: d.reviewNotes || null,
      }))
    : [];

  const rawStatus = data.verificationStatus || "not_submitted";
  const displayStatus = normalizeStatus(rawStatus);

  let normalizedAccountStatus = data.accountStatus;
  if (normalizedAccountStatus) {
    const lowerAcc = String(normalizedAccountStatus).trim().toLowerCase();
    if (lowerAcc === "suspended") normalizedAccountStatus = "Suspended";
    else if (lowerAcc === "active") normalizedAccountStatus = "Active";
    else if (lowerAcc === "rejected") normalizedAccountStatus = "Rejected";
    else if (lowerAcc === "under review" || lowerAcc === "under_review") {
      normalizedAccountStatus = "Under Review";
    }
  } else {
    if (displayStatus === "Approved") normalizedAccountStatus = "Active";
    else if (displayStatus === "Rejected") normalizedAccountStatus = "Rejected";
    else normalizedAccountStatus = "Under Review";
  }

  return {
    id,
    uid: id,
    name: data.fullName || data.name || data.legalName || "Salon Partner",
    fullName: data.fullName || data.name || "",
    legalName: data.legalName || data.fullName || "",
    businessName: data.businessName || "Registered Salon",
    email: data.email || "",
    phone: data.phoneNumber || data.phone || "",
    phoneNumber: data.phoneNumber || data.phone || "",
    businessType: data.businessType || "Proprietorship",
    regNumber: data.regNumber || "",
    businessAddress: data.businessAddress || "",
    city:
      data.city ||
      data.businessAddress?.split(",")?.slice(-2)?.[0]?.trim() ||
      "Unassigned",
    businessModel: data.businessModel || "both",
    activeBusinessModel: data.activeBusinessModel || data.businessModel || "both",
    verificationStatus: displayStatus,
    rawVerificationStatus: rawStatus,
    accountStatus: normalizedAccountStatus,
    suspensionReason: data.suspensionReason || null,
    suspendedAt: parseFirestoreDate(data.suspendedAt),
    suspendedBy: data.suspendedBy || null,
    rejectionReason: data.rejectionReason || null,
    submittedAt:
      parseFirestoreDate(data.submittedAt) || parseFirestoreDate(data.createdAt),
    registrationDate:
      parseFirestoreDate(data.createdAt) || parseFirestoreDate(data.submittedAt),
    reviewedAt: parseFirestoreDate(data.reviewedAt),
    reviewedBy: data.reviewedBy || null,
    reviewerEmail: data.reviewerEmail || null,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
    documents: docs,
    enabledFeatures: normalizeEnabledFeatures(data.enabledFeatures),
  };
}

function normalizeBookingStatus(raw) {
  const s = String(raw || "pending").trim().toLowerCase();
  if (s === "confirmed") return "Confirmed";
  if (s === "completed") return "Completed";
  if (s === "cancelled" || s === "canceled") return "Cancelled";
  if (s === "rescheduled") return "Rescheduled";
  return "Pending";
}

export function AdminProvider({ children }) {
  // Authentication & Role State
  const [currentUser, setCurrentUser] = useState(null);
  const [currentAdmin, setCurrentAdmin] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isSetupComplete, setIsSetupComplete] = useState(null);

  // Live Firestore States (100% Real-time, zero static data)
  const [rawPartners, setRawPartners] = useState([]);
  const [partnersLoading, setPartnersLoading] = useState(true);
  const [partnersError, setPartnersError] = useState(null);

  const [rawSalons, setRawSalons] = useState([]);
  const [rawManagers, setRawManagers] = useState([]);
  const [rawBookings, setRawBookings] = useState([]);
  const [rawTransactions, setRawTransactions] = useState([]);
  const [rawCustomers, setRawCustomers] = useState([]);
  const [blogs, setBlogs] = useState([]);
  const [bannerRequests, setBannerRequests] = useState([]);
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(true);

  const [toasts, setToasts] = useState([]);
  const [readNotifIds, setReadNotifIds] = useState([]);

  const [platformSettings, setPlatformSettings] = useState({
    platformName: "The Salon Times",
    supportEmail: "admin-desk@thesalontimes.com",
    commissionRate: 12,
    autoApproveDocs: false,
    enableHomeServicePlatformWide: true,
    maintenanceMode: false,
    minAdvanceBookingHours: 2,
  });

  // Toasts
  const addToast = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Check if one-time super admin registration has already been completed
  const checkSetupStatus = useCallback(async () => {
    try {
      const setupRef = doc(db, "system", "admin_setup");
      const snap = await getDoc(setupRef);
      const exists = snap.exists();
      setIsSetupComplete(exists);
      return exists;
    } catch (err) {
      console.warn("Setup status check notice:", err.message);
      return false;
    }
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    let active = true;
    getDoc(doc(db, "system", "admin_setup"))
      .then((snap) => {
        if (active) setIsSetupComplete(snap.exists());
      })
      .catch(() => {});

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const adminRef = doc(db, "admins", user.uid);
          const adminSnap = await getDoc(adminRef);

          if (adminSnap.exists() && adminSnap.data().role === "super_admin") {
            const adminData = adminSnap.data();
            setCurrentAdmin({
              uid: user.uid,
              name: adminData.name || user.displayName || "Super Administrator",
              email: user.email,
              role: "Super Administrator",
              actualRole: adminData.role,
              department:
                adminData.department || "Executive Platform Administration",
              status: adminData.status || "active",
              createdAt: adminData.createdAt,
            });
          } else {
            setCurrentAdmin(null);
          }
        } catch (err) {
          console.error("Error fetching Super Admin profile:", err);
          setCurrentAdmin(null);
        }
      } else {
        setCurrentUser(null);
        setCurrentAdmin(null);
      }
      setAuthLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Subscribe to ALL real-time Cloud Firestore collections for authorized Super Admin
  useEffect(() => {
    if (!currentUser || !currentAdmin) {
      return;
    }

    // 1. Partners
    const unsubPartners = onSnapshot(
      collection(db, "partners"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push(formatPartnerDoc(docSnap.id, docSnap.data()));
        });
        list.sort((a, b) => {
          const ta = new Date(a.createdAt || a.submittedAt || 0).getTime();
          const tb = new Date(b.createdAt || b.submittedAt || 0).getTime();
          return tb - ta;
        });
        setRawPartners(list);
        setPartnersLoading(false);
      },
      (err) => {
        console.error("Firestore partners onSnapshot error:", err);
        setPartnersError(
          err.message ||
            "Failed to load partner applications from Cloud Firestore"
        );
        setPartnersLoading(false);
      }
    );

    // 2. Salons
    const unsubSalons = onSnapshot(
      collection(db, "salons"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (
            docSnap.id === "featured_services_data" ||
            d.isSystemDoc === true ||
            d.isSalon === false
          ) {
            return;
          }
          list.push({ id: docSnap.id, ...d });
        });
        setRawSalons(list);
      },
      (err) => {
        console.warn("Firestore salons notice:", err.message);
      }
    );

    // 3. Branch Managers
    const unsubManagers = onSnapshot(
      collection(db, "branch_managers"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        setRawManagers(list);
      },
      (err) => {
        console.warn("Firestore branch_managers notice:", err.message);
      }
    );

    // 4. Bookings
    const unsubBookings = onSnapshot(
      collection(db, "bookings"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        setRawBookings(list);
      },
      (err) => {
        console.warn("Firestore bookings notice:", err.message);
      }
    );

    // 5. Customers
    const unsubCustomers = onSnapshot(
      collection(db, "customers"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        setRawCustomers(list);
      },
      (err) => {
        console.warn("Firestore customers notice:", err.message);
      }
    );

    // 6. Real-time Activity Logs (`activity_logs`)
    const logsQuery = query(
      collection(db, "activity_logs"),
      orderBy("timestamp", "desc"),
      limit(300)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            timestamp:
              parseFirestoreDate(d.timestamp) || new Date().toISOString(),
            actor: d.actor || "System",
            actorUid: d.actorUid || null,
            actorRole: d.actorRole || "super_admin",
            action: d.action || "EVENT",
            target: d.target || "Platform",
            targetId: d.targetId || null,
            targetType: d.targetType || "System",
            details: d.details || "",
            result: d.result || "Success",
            metadata: d.metadata || null,
          };
        });
        setLogs(list);
        setLogsLoading(false);
      },
      (err) => {
        console.warn("Firestore activity_logs notice:", err.message);
        setLogsLoading(false);
      }
    );

    // 7. Platform Settings
    const unsubSettings = onSnapshot(
      doc(db, "system", "platform_settings"),
      (docSnap) => {
        if (docSnap.exists()) {
          setPlatformSettings((prev) => ({ ...prev, ...docSnap.data() }));
        }
      },
      (err) => {
        console.warn("Firestore platform_settings notice:", err.message);
      }
    );

    // 8. Real-time Blogs (`blogs`)
    const unsubBlogs = onSnapshot(
      query(collection(db, "blogs"), orderBy("createdAt", "desc")),
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        setBlogs(list);
      },
      (err) => {
        console.warn("Firestore blogs notice:", err.message);
      }
    );

    // 9. Real-time Partner Banner Promotion Requests (`banner_promotion_requests`)
    const unsubBannerRequests = onSnapshot(
      query(
        collection(db, "banner_promotion_requests"),
        orderBy("createdAt", "desc")
      ),
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }));
        setBannerRequests(list);
      },
      (err) => {
        console.warn("Firestore banner_promotion_requests notice:", err.message);
      }
    );

    // 10. Real-time Billing & Earnings Transactions (`earnings_transactions`)
    const unsubTransactions = onSnapshot(
      collection(db, "earnings_transactions"),
      (snapshot) => {
        const list = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        setRawTransactions(list);
      },
      (err) => {
        console.warn("Firestore earnings_transactions notice:", err.message);
      }
    );

    return () => {
      unsubPartners();
      unsubSalons();
      unsubManagers();
      unsubBookings();
      unsubCustomers();
      unsubLogs();
      unsubSettings();
      unsubBlogs();
      unsubBannerRequests();
      unsubTransactions();
    };
  }, [currentUser, currentAdmin]);

  // Derived normalized live collections
  const bookings = useMemo(() => {
    const mapped = rawBookings.map((b) => {
      const bookingDate =
        parseFirestoreDate(b.appointmentDateTime) ||
        parseFirestoreDate(b.bookingDate) ||
        parseFirestoreDate(b.date) ||
        parseFirestoreDate(b.createdAt) ||
        new Date().toISOString();

      const rawMode = String(
        b.serviceMode || b.bookingType || "salonVisit"
      ).toLowerCase();
      const serviceMode =
        rawMode.includes("home") || rawMode === "homeservice"
          ? "Home Service"
          : "Salon Visit";

      return {
        id: b.id,
        bookingRef: b.bookingRef || b.id,
        partnerId: b.partnerId || "",
        salonId: b.salonId || b.branchId || "",
        salonName: b.salonName || b.branchName || "Salon Outlet",
        branchName: b.branchName || b.salonName || "Main Branch",
        customerId: b.customerId || b.userId || "",
        customerName: b.customerName || "Customer",
        customerPhone: b.customerPhone || b.phoneNumber || "",
        serviceName: b.serviceName || "Salon Service",
        amount: Number(b.amount ?? b.price ?? b.totalAmount ?? 0),
        serviceMode,
        status: normalizeBookingStatus(b.status),
        bookingDate,
        slotTime:
          b.slotTime ||
          b.timeSlot ||
          new Date(bookingDate).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        paymentMode: b.paymentMode || b.paymentMethod || "Pay at Salon",
        stylistName: b.stylistName || "Assigned Stylist",
        address: b.address || b.customerAddress || "Salon Location",
        notes: b.notes || b.rescheduledNote || "",
      };
    });

    mapped.sort(
      (a, b) =>
        new Date(b.bookingDate).getTime() - new Date(a.bookingDate).getTime()
    );
    return mapped;
  }, [rawBookings]);

  const transactions = useMemo(() => {
    const mapped = rawTransactions.map((tx) => {
      const txDate =
        parseFirestoreDate(tx.createdAt) ||
        parseFirestoreDate(tx.date) ||
        new Date().toISOString();
      const amount = Number(tx.amount ?? tx.finalAmount ?? 0);
      const grossAmount = Number(tx.grossAmount ?? amount);
      const discountAmount = Number(tx.discountAmount ?? 0);
      const commissionRate = Number(
        tx.commissionRate ?? platformSettings.commissionRate ?? 12
      );
      const commissionAmount =
        tx.commissionAmount !== undefined
          ? Number(tx.commissionAmount)
          : Math.round(amount * (commissionRate / 100));
      const partnerNetAmount =
        tx.partnerNetAmount !== undefined
          ? Number(tx.partnerNetAmount)
          : Math.max(0, amount - commissionAmount);

      return {
        id: tx.id,
        bookingId: tx.bookingId || "",
        bookingRef: tx.bookingRef || tx.bookingId || tx.id,
        salonId: tx.salonId || tx.branchId || "",
        salonName: tx.salonName || "Salon",
        partnerId: tx.partnerId || "",
        customerId: tx.customerId || "",
        customerName: tx.customerName || "Customer",
        customerPhone: tx.customerPhone || "",
        serviceName: tx.serviceName || "Salon Service",
        amount,
        grossAmount,
        discountAmount,
        commissionRate,
        commissionAmount,
        partnerNetAmount,
        paymentType: tx.paymentType || tx.paymentMethod || "Online (Razorpay)",
        paymentStatus: tx.paymentStatus || String(tx.status || "Paid").toLowerCase(),
        status: tx.status || "Paid",
        razorpayPaymentId: tx.razorpayPaymentId || "",
        razorpayOrderId: tx.razorpayOrderId || "",
        createdAt: txDate,
      };
    });

    mapped.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return mapped;
  }, [rawTransactions, platformSettings.commissionRate]);

  const partnerMap = useMemo(() => {
    const m = {};
    for (const p of rawPartners) {
      m[p.id] = p;
    }
    return m;
  }, [rawPartners]);

  const salons = useMemo(() => {
    return rawSalons.map((s) => {
      const p = partnerMap[s.partnerId] || null;
      const isSuspended =
        s.isPartnerSuspended === true ||
        String(s.accountStatus || "").toLowerCase() === "suspended" ||
        p?.accountStatus === "Suspended";

      const isActiveFlag = s.isActive !== false && s.salonStatus !== false;
      const status = isSuspended
        ? "Suspended"
        : isActiveFlag
        ? "Active"
        : "Inactive";

      const serviceModes = [];
      if (s.isHomeServiceEnabled) {
        serviceModes.push("Salon Visit", "Home Service");
      } else {
        serviceModes.push("Salon Visit");
      }

      const createdIso = parseFirestoreDate(s.createdAt);
      const establishedYear = createdIso
        ? new Date(createdIso).getFullYear()
        : new Date().getFullYear();

      return {
        id: s.id,
        salonId: s.salonId || s.id,
        partnerId: s.partnerId || "",
        partnerName:
          s.partnerName || p?.name || p?.businessName || "Salon Partner",
        name: s.name || s.salonName || "Salon",
        category: s.category || "Unisex Salon",
        city: s.city || "Kanpur",
        address: s.address || "",
        contactNumber: s.phone || s.contactNumber || p?.phone || "",
        rating: Number(s.rating || 0) || 4.8,
        reviewCount: Number(s.reviewCount || 0),
        branchesCount: Array.isArray(s.branches) && s.branches.length > 0 ? s.branches.length : 1,
        serviceModes,
        isHomeServiceEnabled: Boolean(s.isHomeServiceEnabled),
        isPartnerSuspended: isSuspended,
        establishedYear,
        status,
        raw: s,
      };
    });
  }, [rawSalons, partnerMap]);

  const branches = useMemo(() => {
    const managerById = {};
    const managerBySalon = {};
    for (const mgr of rawManagers) {
      managerById[mgr.id] = mgr;
      if (mgr.assignedSalonId) managerBySalon[mgr.assignedSalonId] = mgr;
      if (mgr.assignedBranchId) managerBySalon[mgr.assignedBranchId] = mgr;
    }

    return rawSalons.map((s) => {
      const p = partnerMap[s.partnerId] || null;
      const mgr =
        managerById[s.assignedManagerUid] ||
        managerById[s.managerId] ||
        managerBySalon[s.id] ||
        null;

      const isSuspended =
        s.isPartnerSuspended === true || p?.accountStatus === "Suspended";
      const isActiveFlag = s.isActive !== false && s.salonStatus !== false;
      const status = isSuspended
        ? "Suspended"
        : isActiveFlag
        ? "Active"
        : "Inactive";

      const area =
        s.area ||
        (s.address ? s.address.split(",")[0]?.trim() : "") ||
        s.city ||
        "Main Area";

      return {
        id: s.id,
        salonId: s.id,
        name: s.name || s.salonName || "Salon Location",
        salonName: p?.businessName || s.name || "Salon",
        partnerId: s.partnerId || "",
        partnerName: p?.name || "Partner",
        managerName:
          s.managerName || mgr?.fullName || mgr?.name || "Unassigned",
        managerPhone: mgr?.phone || mgr?.phoneNumber || s.phone || "—",
        area,
        city: s.city || "Kanpur",
        address: s.address || "",
        staffCount: Number(s.staffCount || (mgr ? 1 : 0)),
        openedDate: parseFirestoreDate(s.createdAt)
          ? new Date(parseFirestoreDate(s.createdAt)).toLocaleDateString()
          : "Live",
        status,
      };
    });
  }, [rawSalons, rawManagers, partnerMap]);

  const services = useMemo(() => {
    const list = [];
    for (const s of rawSalons) {
      const p = partnerMap[s.partnerId] || null;
      const salonName = s.name || s.salonName || "Salon";
      const partnerName = p?.name || "Partner";
      const rawSrvs = Array.isArray(s.services) ? s.services : [];

      rawSrvs.forEach((srv, idx) => {
        if (!srv || typeof srv !== "object") return;
        const srvId = srv.id || srv.serviceId || `${s.id}_srv_${idx}`;
        const atSalon = srv.availableAtSalon !== false;
        const atHome = Boolean(srv.availableAtHome);
        const serviceMode =
          atSalon && atHome
            ? "Both"
            : atHome
            ? "Home Service"
            : "Salon Visit";

        list.push({
          rowKey: `${s.id}__${srvId}__${idx}`,
          id: srvId,
          salonId: s.id,
          name: srv.name || srv.serviceName || "Salon Service",
          category: srv.category || "Hair",
          salonName,
          partnerId: s.partnerId || "",
          partnerName,
          price: Number(srv.price ?? 0),
          offerPrice: srv.offerPrice != null ? Number(srv.offerPrice) : null,
          duration: `${srv.durationMinutes || 30} min`,
          serviceMode,
          popularity: srv.popularity || 0,
          status: srv.isActive === false ? "Inactive" : "Active",
        });
      });
    }
    return list;
  }, [rawSalons, partnerMap]);

  const customers = useMemo(() => {
    return rawCustomers.map((c) => {
      const customerBookings = bookings.filter(
        (b) =>
          (b.customerId && b.customerId === c.id) ||
          (c.phoneNumber &&
            b.customerPhone &&
            b.customerPhone.replace(/\D/g, "").slice(-10) ===
              String(c.phoneNumber).replace(/\D/g, "").slice(-10))
      );

      const totalSpent = customerBookings
        .filter((b) => b.status !== "Cancelled")
        .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

      const rawGender = String(c.gender || "").toLowerCase();
      const preference =
        rawGender === "male" || rawGender === "man"
          ? "Male Grooming"
          : rawGender === "female" || rawGender === "woman"
          ? "Female Beauty"
          : c.gender || "Not Set";

      const isBlocked =
        c.isBlocked === true ||
        String(c.status || "").toLowerCase() === "blocked";

      return {
        id: c.id,
        name: c.displayName || c.name || "Customer",
        email: c.email || "Phone Auth User",
        phone: c.phoneNumber || c.phone || "—",
        city: c.city || "Kanpur",
        preference,
        registrationDate: parseFirestoreDate(c.createdAt),
        bookingCount: customerBookings.length,
        totalSpent,
        status: isBlocked ? "Blocked" : "Active",
      };
    });
  }, [rawCustomers, bookings]);

  // Enrich partners with real salon/booking stats
  const partners = useMemo(() => {
    return rawPartners.map((p) => {
      const partnerSalons = rawSalons.filter((s) => s.partnerId === p.id);
      const partnerSalonIds = new Set(partnerSalons.map((s) => s.id));
      const partnerBookings = bookings.filter(
        (b) => b.partnerId === p.id || partnerSalonIds.has(b.salonId)
      );

      const ratedSalons = partnerSalons.filter((s) => Number(s.rating) > 0);
      const avgRating =
        ratedSalons.length > 0
          ? (
              ratedSalons.reduce((sum, s) => sum + Number(s.rating), 0) /
              ratedSalons.length
            ).toFixed(1)
          : null;

      return {
        ...p,
        branchCount: partnerSalons.length,
        totalBookings: partnerBookings.length,
        rating: avgRating,
      };
    });
  }, [rawPartners, rawSalons, bookings]);

  // Dynamic live notifications derived from Firestore state
  const notifications = useMemo(() => {
    const items = [];
    partners
      .filter(
        (p) =>
          p.verificationStatus === "Pending" ||
          p.verificationStatus === "Under Review"
      )
      .slice(0, 5)
      .forEach((p) => {
        const id = `pending-partner-${p.id}`;
        items.push({
          id,
          title: `Verification pending: ${p.businessName} (${p.name})`,
          time: p.submittedAt
            ? new Date(p.submittedAt).toLocaleDateString()
            : "Pending",
          read: readNotifIds.includes(id),
        });
      });

    logs.slice(0, 5).forEach((l) => {
      const id = `log-${l.id}`;
      items.push({
        id,
        title: `${l.action}: ${l.target}`,
        time: new Date(l.timestamp).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        read: readNotifIds.includes(id),
      });
    });

    return items;
  }, [partners, logs, readNotifIds]);

  // Secure Logout
  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      setCurrentUser(null);
      setCurrentAdmin(null);
      addToast("Signed out of Admin Console.", "info");
    } catch (err) {
      console.error("Logout error:", err);
      addToast("Failed to sign out properly.", "error");
    }
  }, [addToast]);

  // Real Firestore Activity Log Writer (Append-Only)
  const addLog = useCallback(
    async (
      action,
      target,
      targetType,
      details,
      result = "Success",
      extra = {}
    ) => {
      const actorName = currentAdmin?.name || currentUser?.displayName || "Super Admin";
      const logPayload = {
        action,
        actor: `Admin (${actorName})`,
        actorUid: currentUser?.uid || null,
        actorRole: currentAdmin?.actualRole || "super_admin",
        target: String(target || "Platform"),
        targetId: extra.targetId || null,
        targetType: String(targetType || "System"),
        details: String(details || ""),
        result,
        metadata: extra.metadata || null,
        timestamp: serverTimestamp(),
      };

      try {
        await addDoc(collection(db, "activity_logs"), logPayload);
      } catch (err) {
        console.warn("Could not write audit log to Firestore:", err.message);
        // Fallback so UI still shows event in current session if rules lag
        setLogs((prev) => [
          {
            id: `LOG-${Date.now().toString().slice(-5)}`,
            ...logPayload,
            timestamp: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
    },
    [currentAdmin, currentUser]
  );

  // Update admin profile in Firestore & Firebase Auth
  const updateAdminProfile = useCallback(
    async (updatedFields) => {
      if (!currentUser) return;
      try {
        if (
          updatedFields.name &&
          updatedFields.name !== currentUser.displayName
        ) {
          await updateProfile(currentUser, {
            displayName: updatedFields.name.trim(),
          });
        }
        const adminRef = doc(db, "admins", currentUser.uid);
        await updateDoc(adminRef, {
          name: updatedFields.name?.trim(),
          department:
            updatedFields.department?.trim() ||
            "Executive Platform Administration",
          updatedAt: serverTimestamp(),
        });
        setCurrentAdmin((prev) => ({
          ...prev,
          name: updatedFields.name?.trim() || prev?.name,
          department: updatedFields.department?.trim() || prev?.department,
        }));
        await addLog(
          "ADMIN_PROFILE_UPDATED",
          updatedFields.name?.trim() || currentUser.email,
          "Admin",
          "Updated Super Administrator profile details.",
          "Success",
          { targetId: currentUser.uid }
        );
        addToast("Super Admin profile updated successfully.", "success");
      } catch (err) {
        console.error("Error updating admin profile in Firestore:", err);
        addToast("Failed to update profile in database.", "error");
        throw err;
      }
    },
    [currentUser, addLog, addToast]
  );

  // --------------------------------------------------------------------------
  // Real Firestore Partner Verification & Lifecycle Actions
  // --------------------------------------------------------------------------

  // Helper to sync partner suspension flag across their salons & home service profile
  const syncPartnerSuspensionToSalons = useCallback(
    async (partnerId, suspended) => {
      try {
        const batch = writeBatch(db);
        let writeCount = 0;

        // 1. Salons linked by partnerId field
        const qSalons = query(
          collection(db, "salons"),
          where("partnerId", "==", partnerId)
        );
        const snap = await getDocs(qSalons);
        snap.forEach((docSnap) => {
          batch.update(docSnap.ref, {
            isPartnerSuspended: suspended,
            accountStatus: suspended ? "Suspended" : "Active",
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        });

        // 2. Also check direct salon doc keyed by partnerId if not already included
        const directSalonRef = doc(db, "salons", partnerId);
        const directSnap = await getDoc(directSalonRef);
        if (directSnap.exists()) {
          batch.update(directSalonRef, {
            isPartnerSuspended: suspended,
            accountStatus: suspended ? "Suspended" : "Active",
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        }

        // 3. Home service profile
        const homeRef = doc(db, "home_service_profiles", partnerId);
        const homeSnap = await getDoc(homeRef);
        if (homeSnap.exists()) {
          batch.update(homeRef, {
            isPartnerSuspended: suspended,
            accountStatus: suspended ? "Suspended" : "Active",
            updatedAt: serverTimestamp(),
          });
          writeCount++;
        }

        if (writeCount > 0) {
          await batch.commit();
        }
      } catch (err) {
        console.warn("Notice syncing suspension to partner salons:", err.message);
      }
    },
    []
  );

  // 1. APPROVE Partner Application
  const approvePartner = useCallback(
    async (partnerId) => {
      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      const partnerName =
        targetPartner?.businessName || targetPartner?.name || partnerId;

      try {
        const partnerRef = doc(db, "partners", partnerId);
        const currentDocs = targetPartner?.documents || [];
        const updatedDocs = currentDocs.map((d) => ({
          id: d.id,
          documentType: d.documentType || d.type,
          fileName: d.fileName || d.name,
          documentNumber: d.documentNumber || "",
          fileUrl: d.fileUrl || d.url || "",
          fileSize: d.fileSize || null,
          uploadDate: d.uploadDate ? new Date(d.uploadDate) : new Date(),
          status: "approved",
          reviewNotes:
            d.reviewNotes || "Verified and approved by Super Administrator.",
        }));

        await updateDoc(partnerRef, {
          verificationStatus: "approved",
          accountStatus: "Active",
          suspensionReason: null,
          reviewedAt: serverTimestamp(),
          reviewedBy: currentUser?.uid || "super_admin",
          reviewerEmail: currentUser?.email || "admin@thesalontimes.com",
          rejectionReason: null,
          documents: updatedDocs,
          updatedAt: serverTimestamp(),
        });

        await syncPartnerSuspensionToSalons(partnerId, false);

        await addLog(
          "PARTNER_APPROVED",
          partnerName,
          "Partner",
          `Partner ${partnerName} verified and approved by Super Admin.`,
          "Success",
          { targetId: partnerId }
        );
        addToast(
          `Partner ${partnerName} approved successfully. Verified status is now live.`,
          "success"
        );
      } catch (err) {
        console.error("Error approving partner in Firestore:", err);
        addToast(`Approval failed: ${err.message}`, "error");
        throw err;
      }
    },
    [rawPartners, currentUser, syncPartnerSuspensionToSalons, addLog, addToast]
  );

  // 2. REJECT Partner Application (Requires Reason)
  const rejectPartner = useCallback(
    async (partnerId, reason = "Documents criteria not met") => {
      if (!reason || !reason.trim()) {
        addToast("A rejection reason is strictly required.", "warning");
        return;
      }

      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      const partnerName =
        targetPartner?.businessName || targetPartner?.name || partnerId;

      try {
        const partnerRef = doc(db, "partners", partnerId);

        await updateDoc(partnerRef, {
          verificationStatus: "rejected",
          accountStatus: "Suspended",
          suspensionReason: reason.trim(),
          rejectionReason: reason.trim(),
          reviewedAt: serverTimestamp(),
          reviewedBy: currentUser?.uid || "super_admin",
          reviewerEmail: currentUser?.email || "admin@thesalontimes.com",
          updatedAt: serverTimestamp(),
        });

        await syncPartnerSuspensionToSalons(partnerId, true);

        await addLog(
          "PARTNER_REJECTED",
          partnerName,
          "Partner",
          `Application rejected: ${reason.trim()}`,
          "Warning",
          { targetId: partnerId }
        );
        addToast(
          `Partner ${partnerName} rejected. Rejection reason saved to database.`,
          "warning"
        );
      } catch (err) {
        console.error("Error rejecting partner in Firestore:", err);
        addToast(`Rejection failed: ${err.message}`, "error");
        throw err;
      }
    },
    [rawPartners, currentUser, syncPartnerSuspensionToSalons, addLog, addToast]
  );

  // 3. Mark Partner Application Under Review
  const setPendingReview = useCallback(
    async (partnerId) => {
      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      const partnerName =
        targetPartner?.businessName || targetPartner?.name || partnerId;

      try {
        const partnerRef = doc(db, "partners", partnerId);

        await updateDoc(partnerRef, {
          verificationStatus: "under_review",
          accountStatus: "Under Review",
          reviewedAt: serverTimestamp(),
          reviewedBy: currentUser?.uid || "super_admin",
          reviewerEmail: currentUser?.email || "admin@thesalontimes.com",
          updatedAt: serverTimestamp(),
        });

        await addLog(
          "PARTNER_UNDER_REVIEW",
          partnerName,
          "Partner",
          "Application status set to Under Review.",
          "Success",
          { targetId: partnerId }
        );
        addToast(`Application for ${partnerName} marked as Under Review.`, "info");
      } catch (err) {
        console.error("Error updating status to under_review:", err);
        addToast(`Failed: ${err.message}`, "error");
        throw err;
      }
    },
    [rawPartners, currentUser, addLog, addToast]
  );

  // 4. Suspend Partner Account (Immediate real-time lock in Firestore & Partner App)
  const suspendPartner = useCallback(
    async (partnerId, reason = "Administrative review") => {
      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      const partnerName =
        targetPartner?.businessName || targetPartner?.name || partnerId;
      const cleanReason =
        reason && String(reason).trim()
          ? String(reason).trim()
          : "Suspended by Platform Administrator";

      try {
        const partnerRef = doc(db, "partners", partnerId);
        await updateDoc(partnerRef, {
          accountStatus: "Suspended",
          suspensionReason: cleanReason,
          suspendedAt: serverTimestamp(),
          suspendedBy: currentUser?.uid || "super_admin",
          updatedAt: serverTimestamp(),
        });

        await syncPartnerSuspensionToSalons(partnerId, true);

        await addLog(
          "PARTNER_SUSPENDED",
          partnerName,
          "Partner",
          `Account suspended: ${cleanReason}`,
          "Warning",
          { targetId: partnerId, metadata: { reason: cleanReason } }
        );
        addToast(
          `Account for ${partnerName} suspended immediately across app & customer discovery.`,
          "warning"
        );
      } catch (err) {
        console.error("Error suspending partner:", err);
        addToast(`Suspension failed: ${err.message}`, "error");
        throw err;
      }
    },
    [rawPartners, currentUser, syncPartnerSuspensionToSalons, addLog, addToast]
  );

  // 5. Reactivate Partner Account
  const reactivatePartner = useCallback(
    async (partnerId) => {
      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      const partnerName =
        targetPartner?.businessName || targetPartner?.name || partnerId;

      const restoredAccountStatus =
        targetPartner?.verificationStatus === "Approved"
          ? "Active"
          : targetPartner?.verificationStatus === "Rejected"
          ? "Active"
          : "Under Review";

      try {
        const partnerRef = doc(db, "partners", partnerId);
        await updateDoc(partnerRef, {
          accountStatus: restoredAccountStatus,
          suspensionReason: null,
          suspendedAt: null,
          suspendedBy: null,
          reactivatedAt: serverTimestamp(),
          reactivatedBy: currentUser?.uid || "super_admin",
          updatedAt: serverTimestamp(),
        });

        await syncPartnerSuspensionToSalons(partnerId, false);

        await addLog(
          "PARTNER_REACTIVATED",
          partnerName,
          "Partner",
          `Account reactivated to ${restoredAccountStatus} state.`,
          "Success",
          { targetId: partnerId }
        );
        addToast(`Account for ${partnerName} reactivated successfully.`, "success");
      } catch (err) {
        console.error("Error reactivating partner:", err);
        addToast(`Reactivation failed: ${err.message}`, "error");
        throw err;
      }
    },
    [rawPartners, currentUser, syncPartnerSuspensionToSalons, addLog, addToast]
  );

  // 6. Update single document status (Approve / Reject / Resubmit Request)
  const updateDocumentStatus = useCallback(
    async (partnerId, docId, status, reviewNotes) => {
      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      if (!targetPartner) return;

      try {
        const partnerRef = doc(db, "partners", partnerId);
        const currentDocs = targetPartner.documents || [];
        const updatedDocs = currentDocs.map((d) => {
          if (d.id === docId) {
            return {
              id: d.id,
              documentType: d.documentType || d.type,
              fileName: d.fileName || d.name,
              documentNumber: d.documentNumber || "",
              fileUrl: d.fileUrl || d.url || "",
              fileSize: d.fileSize || null,
              uploadDate: d.uploadDate ? new Date(d.uploadDate) : new Date(),
              status: status.toLowerCase(),
              reviewNotes: reviewNotes || d.reviewNotes || "",
            };
          }
          return {
            id: d.id,
            documentType: d.documentType || d.type,
            fileName: d.fileName || d.name,
            documentNumber: d.documentNumber || "",
            fileUrl: d.fileUrl || d.url || "",
            fileSize: d.fileSize || null,
            uploadDate: d.uploadDate ? new Date(d.uploadDate) : new Date(),
            status: d.status.toLowerCase(),
            reviewNotes: d.reviewNotes || "",
          };
        });

        await updateDoc(partnerRef, {
          documents: updatedDocs,
          updatedAt: serverTimestamp(),
        });

        await addLog(
          `DOC_${status.toUpperCase().replace(/\s+/g, "_")}`,
          `${targetPartner.businessName || partnerId} (${docId})`,
          "Document",
          `Document status updated to ${status}. Notes: ${reviewNotes || "None"}`,
          status === "Rejected" ? "Warning" : "Success",
          { targetId: partnerId }
        );
        addToast(
          `Document marked as ${status}.`,
          status === "Rejected" ? "warning" : "success"
        );
      } catch (err) {
        console.error("Error updating document status in Firestore:", err);
        addToast(`Failed: ${err.message}`, "error");
      }
    },
    [rawPartners, addLog, addToast]
  );

  const requestResubmission = useCallback(
    (partnerId, docId, note) => {
      updateDocumentStatus(partnerId, docId, "Resubmission Requested", note);
    },
    [updateDocumentStatus]
  );

  // 7. Feature Permissions actions (Real-time sync to Firestore `partners/{partnerId}.enabledFeatures`)
  const togglePartnerPermission = useCallback((partnerId, featureKey) => {
    setRawPartners((prev) =>
      prev.map((p) => {
        if (p.id === partnerId) {
          const currentVal = !!p.enabledFeatures?.[featureKey];
          return {
            ...p,
            enabledFeatures: {
              ...p.enabledFeatures,
              [featureKey]: !currentVal,
            },
          };
        }
        return p;
      })
    );
  }, []);

  const savePartnerPermissions = useCallback(
    async (partnerId, updatedFeatures) => {
      const targetPartner = rawPartners.find((p) => p.id === partnerId);
      const partnerName =
        targetPartner?.businessName || targetPartner?.name || partnerId;

      const normalized = normalizeEnabledFeatures(updatedFeatures);
      const prevFeatures = normalizeEnabledFeatures(
        targetPartner?.enabledFeatures
      );

      const newlyEnabled = [];
      const newlyDisabled = [];
      for (const mod of FEATURE_MODULES) {
        if (normalized[mod.key] && !prevFeatures[mod.key]) {
          newlyEnabled.push(mod.name);
        } else if (!normalized[mod.key] && prevFeatures[mod.key]) {
          newlyDisabled.push(mod.name);
        }
      }

      const activeTotal = Object.values(normalized).filter(Boolean).length;
      const diffParts = [];
      if (newlyEnabled.length > 0) {
        diffParts.push(`Enabled: ${newlyEnabled.join(", ")}`);
      }
      if (newlyDisabled.length > 0) {
        diffParts.push(`Disabled: ${newlyDisabled.join(", ")}`);
      }
      const diffSummary =
        diffParts.length > 0
          ? diffParts.join(" | ")
          : `${activeTotal}/${FEATURE_MODULES.length} modules active`;

      try {
        const partnerRef = doc(db, "partners", partnerId);
        await updateDoc(partnerRef, {
          enabledFeatures: normalized,
          permissionsUpdatedAt: serverTimestamp(),
          permissionsUpdatedBy: currentUser?.uid || "super_admin",
          updatedAt: serverTimestamp(),
        });

        await addLog(
          "PERMISSIONS_UPDATED",
          partnerName,
          "Feature Permissions",
          `Updated permissions (${activeTotal}/${FEATURE_MODULES.length} active). ${diffSummary}`,
          newlyDisabled.length > 0 ? "Warning" : "Success",
          {
            targetId: partnerId,
            metadata: {
              enabledFeatures: normalized,
              newlyEnabled,
              newlyDisabled,
            },
          }
        );
        addToast(
          `Permissions saved for ${partnerName} (${activeTotal}/${FEATURE_MODULES.length} active).`,
          "success"
        );
        return normalized;
      } catch (err) {
        console.error("Error updating permissions:", err);
        addToast(`Failed to save permissions: ${err.message}`, "error");
        throw err;
      }
    },
    [rawPartners, currentUser, addLog, addToast]
  );

  // 8. Create Sample Partner Application in Firestore (For Testing when database is empty)
  const createSamplePartnerApplication = useCallback(async () => {
    try {
      const sampleId = `sample-partner-${Date.now().toString().slice(-6)}`;
      const partnerRef = doc(db, "partners", sampleId);
      const sampleData = {
        uid: sampleId,
        fullName: "Vikramaditya Rathore",
        phoneNumber: "+91 98390 12345",
        email: "vikram.salon@gmail.com",
        businessName: "Luxe Heritage Unisex Salon",
        role: "partner",
        legalName: "Rathore Grooming & Wellness LLP",
        businessType: "Limited Liability Partnership (LLP)",
        regNumber: "GSTIN-09AAACH7409R1ZZ",
        businessAddress:
          "Shop 14, Ground Floor, Z Square Mall, MG Road, Kanpur, UP 208001",
        verificationStatus: "submitted",
        submittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        documents: [
          {
            id: `doc-${Date.now()}-1`,
            documentType: "Business Registration / Trade License",
            fileName: "trade_license_kanpur_corp.pdf",
            documentNumber: "LIC-KN-2026-9041",
            fileUrl:
              "https://images.unsplash.com/photo-1585776245991-cf89dd7fc73a?w=1200&auto=format&fit=crop&q=80",
            fileSize: 1450000,
            uploadDate: new Date(),
            status: "submitted",
          },
          {
            id: `doc-${Date.now()}-2`,
            documentType: "GST Registration Certificate",
            fileName: "gst_certificate_form_reg06.pdf",
            documentNumber: "09AAACH7409R1ZZ",
            fileUrl:
              "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=1200&auto=format&fit=crop&q=80",
            fileSize: 820000,
            uploadDate: new Date(),
            status: "submitted",
          },
          {
            id: `doc-${Date.now()}-3`,
            documentType: "Government Identity Proof (Aadhaar/PAN)",
            fileName: "vikram_aadhaar_card.pdf",
            documentNumber: "XXXX-XXXX-8921",
            fileUrl:
              "https://images.unsplash.com/photo-1606857521015-7f9fcf423740?w=1200&auto=format&fit=crop&q=80",
            fileSize: 630000,
            uploadDate: new Date(),
            status: "submitted",
          },
        ],
      };
      await setDoc(partnerRef, sampleData);
      await addLog(
        "SAMPLE_PARTNER_CREATED",
        "Luxe Heritage Unisex Salon",
        "Partner",
        "Created test partner application in Cloud Firestore.",
        "Success",
        { targetId: sampleId }
      );
      addToast(
        "Created sample partner application in Cloud Firestore.",
        "success"
      );
    } catch (err) {
      console.error("Error creating sample partner:", err);
      addToast("Failed to create sample application: " + err.message, "error");
    }
  }, [addLog, addToast]);

  // Salon actions (Real Firestore update)
  const toggleSalonStatus = useCallback(
    async (salonId) => {
      const target = salons.find((s) => s.id === salonId);
      if (!target) return;
      const nextBool = target.status !== "Active";
      const newStatusLabel = nextBool ? "Active" : "Inactive";

      try {
        await updateDoc(doc(db, "salons", salonId), {
          isActive: nextBool,
          salonStatus: nextBool,
          updatedAt: serverTimestamp(),
        });
        await addLog(
          "SALON_STATUS_CHANGED",
          target.name || salonId,
          "Salon",
          `Salon "${target.name}" status changed to ${newStatusLabel}.`,
          nextBool ? "Success" : "Warning",
          { targetId: salonId }
        );
        addToast(
          `Salon ${target.name || salonId} is now ${newStatusLabel}.`,
          "info"
        );
      } catch (err) {
        console.error("Error toggling salon status:", err);
        addToast(`Failed to update salon: ${err.message}`, "error");
      }
    },
    [salons, addLog, addToast]
  );

  // Service actions (Real Firestore update inside salon document & subcollection)
  const toggleServiceStatus = useCallback(
    async (serviceId, salonIdHint = null) => {
      const target = services.find(
        (s) => s.id === serviceId && (!salonIdHint || s.salonId === salonIdHint)
      );
      if (!target) return;

      const salonDoc = rawSalons.find((s) => s.id === target.salonId);
      if (!salonDoc) return;

      const nextActive = target.status !== "Active";
      const newStatusLabel = nextActive ? "Active" : "Inactive";

      try {
        const updatedArray = (salonDoc.services || []).map((srv) => {
          if (srv && (srv.id === serviceId || srv.serviceId === serviceId)) {
            return { ...srv, isActive: nextActive };
          }
          return srv;
        });

        await updateDoc(doc(db, "salons", target.salonId), {
          services: updatedArray,
          updatedAt: serverTimestamp(),
        });

        try {
          await setDoc(
            doc(db, "salons", target.salonId, "services", serviceId),
            { isActive: nextActive, updatedAt: serverTimestamp() },
            { merge: true }
          );
        } catch {
          // Subcollection doc may not exist for legacy services
        }

        await addLog(
          "SERVICE_STATUS_CHANGED",
          target.name,
          "Service",
          `Service "${target.name}" (${target.salonName}) set to ${newStatusLabel}.`,
          "Success",
          { targetId: target.salonId }
        );
        addToast(
          `Service "${target.name}" status updated to ${newStatusLabel}.`,
          "info"
        );
      } catch (err) {
        console.error("Error toggling service status:", err);
        addToast(`Failed to update service: ${err.message}`, "error");
      }
    },
    [services, rawSalons, addLog, addToast]
  );

  // Booking actions (Real Firestore update)
  const updateBookingStatus = useCallback(
    async (bookingId, newStatus) => {
      try {
        const firestoreStatus =
          newStatus === "Cancelled"
            ? "cancelled"
            : String(newStatus).toLowerCase();

        await updateDoc(doc(db, "bookings", bookingId), {
          status: firestoreStatus,
          updatedAt: serverTimestamp(),
        });

        await addLog(
          "BOOKING_STATUS_CHANGED",
          bookingId,
          "Booking",
          `Status set to ${newStatus}`,
          newStatus === "Cancelled" ? "Warning" : "Success",
          { targetId: bookingId }
        );
        addToast(`Booking ${bookingId} marked as ${newStatus}.`, "success");
      } catch (err) {
        console.error("Error updating booking status:", err);
        addToast(`Failed to update booking: ${err.message}`, "error");
      }
    },
    [addToast, addLog]
  );

  // Customer actions (Real Firestore update)
  const toggleCustomerStatus = useCallback(
    async (customerId) => {
      const cust = customers.find((c) => c.id === customerId);
      if (!cust) return;
      const nextBlocked = cust.status === "Active";
      const newStatus = nextBlocked ? "Blocked" : "Active";

      try {
        await updateDoc(doc(db, "customers", customerId), {
          status: newStatus,
          isBlocked: nextBlocked,
          updatedAt: serverTimestamp(),
        });
        await addLog(
          nextBlocked ? "CUSTOMER_BLOCKED" : "CUSTOMER_UNBLOCKED",
          cust.name || customerId,
          "Customer",
          `Customer account status updated to ${newStatus}.`,
          nextBlocked ? "Warning" : "Success",
          { targetId: customerId }
        );
        addToast(`Customer ${cust.name} account is now ${newStatus}.`, "info");
      } catch (err) {
        console.error("Error updating customer status:", err);
        addToast(`Failed to update customer: ${err.message}`, "error");
      }
    },
    [customers, addLog, addToast]
  );

  // Notifications
  const markAllNotificationsRead = useCallback(() => {
    setReadNotifIds(notifications.map((n) => n.id));
    addToast("All notifications marked as read.", "info");
  }, [notifications, addToast]);

  // Settings (Persisted in Firestore `system/platform_settings`)
  const updateSettings = useCallback(
    async (newSettings) => {
      try {
        await setDoc(
          doc(db, "system", "platform_settings"),
          {
            ...newSettings,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser?.uid || "super_admin",
          },
          { merge: true }
        );
        setPlatformSettings((prev) => ({ ...prev, ...newSettings }));
        await addLog(
          "SETTINGS_UPDATED",
          "Platform Settings",
          "Configuration",
          "Updated platform configuration in Cloud Firestore.",
          "Success"
        );
        addToast("Platform settings saved successfully.", "success");
      } catch (err) {
        console.error("Error saving settings:", err);
        addToast(`Failed to save settings: ${err.message}`, "error");
      }
    },
    [currentUser, addToast, addLog]
  );

  const isSuperAdmin = Boolean(
    currentUser &&
      currentAdmin &&
      (currentAdmin.role === "Super Administrator" ||
        currentAdmin.actualRole === "super_admin")
  );

  const effectivePartnersLoading =
    Boolean(currentUser && currentAdmin) && partnersLoading;
  const effectiveLogsLoading =
    Boolean(currentUser && currentAdmin) && logsLoading;

  const value = {
    // Auth & Role
    currentUser,
    currentAdmin,
    authLoading,
    isSuperAdmin,
    isSetupComplete,
    checkSetupStatus,
    logout,
    updateAdminProfile,
    setCurrentAdmin,

    // Real Firestore Partners
    partners,
    partnersLoading: effectivePartnersLoading,
    partnersError,
    approvePartner,
    rejectPartner,
    setPendingReview,
    suspendPartner,
    reactivatePartner,
    updateDocumentStatus,
    requestResubmission,
    togglePartnerPermission,
    savePartnerPermissions,
    createSamplePartnerApplication,

    // Real-time Platform Collections & Handlers
    salons,
    branches,
    bookings,
    transactions,
    services,
    customers,
    blogs,
    bannerRequests,
    logs,
    logsLoading: effectiveLogsLoading,
    addLog,
    toasts,
    notifications,
    platformSettings,
    addToast,
    removeToast,
    toggleSalonStatus,
    toggleServiceStatus,
    updateBookingStatus,
    toggleCustomerStatus,
    markAllNotificationsRead,
    updateSettings,
  };

  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

const DEFAULT_ADMIN_CONTEXT = {
  currentUser: null,
  currentAdmin: {
    uid: "admin-default",
    name: "Super Administrator",
    email: "admin@thesalontimes.com",
    role: "Super Administrator",
    department: "Executive Platform Administration",
    status: "active",
  },
  authLoading: false,
  isSuperAdmin: true,
  isSetupComplete: true,
  checkSetupStatus: async () => true,
  logout: async () => {},
  updateAdminProfile: async () => {},
  setCurrentAdmin: () => {},
  partners: [],
  partnersLoading: false,
  partnersError: null,
  approvePartner: async () => {},
  rejectPartner: async () => {},
  setPendingReview: async () => {},
  suspendPartner: async () => {},
  reactivatePartner: async () => {},
  updateDocumentStatus: async () => {},
  requestResubmission: async () => {},
  togglePartnerPermission: () => {},
  savePartnerPermissions: async () => {},
  createSamplePartnerApplication: async () => {},
  salons: [],
  branches: [],
  bookings: [],
  transactions: [],
  services: [],
  customers: [],
  blogs: [],
  bannerRequests: [],
  logs: [],
  logsLoading: false,
  addLog: async () => {},
  toasts: [],
  notifications: [],
  platformSettings: {
    platformName: "The Salon Times",
    supportEmail: "admin-desk@thesalontimes.com",
    commissionRate: 12,
  },
  addToast: () => {},
  removeToast: () => {},
  toggleSalonStatus: async () => {},
  toggleServiceStatus: async () => {},
  updateBookingStatus: async () => {},
  toggleCustomerStatus: async () => {},
  markAllNotificationsRead: () => {},
  updateSettings: async () => {},
};

export function useAdmin() {
  const context = useContext(AdminContext);
  return context || DEFAULT_ADMIN_CONTEXT;
}

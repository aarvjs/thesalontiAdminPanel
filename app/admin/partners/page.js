"use client";

import React, { useState, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Users,
  Eye,
  FileCheck,
  ShieldCheck,
  Ban,
  CheckCircle,
  Download,
  RefreshCw,
} from "lucide-react";
import PageHeader from "../../../components/layout/PageHeader";
import SearchInput from "../../../components/ui/SearchInput";
import FilterDropdown from "../../../components/ui/FilterDropdown";
import StatusBadge from "../../../components/ui/StatusBadge";
import Pagination from "../../../components/ui/Pagination";
import ConfirmationModal from "../../../components/ui/ConfirmationModal";
import EmptyState from "../../../components/ui/EmptyState";
import { useAdmin } from "../../../context/AdminContext";
import { formatDate } from "../../../lib/utils";
import { FEATURE_MODULES, normalizeEnabledFeatures } from "../../../lib/constants";

function PartnersContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams?.get("search") || "";

  const {
    partners,
    partnersLoading,
    suspendPartner,
    reactivatePartner,
    addToast,
  } = useAdmin();

  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Confirmation modal state
  const [modalState, setModalState] = useState({
    isOpen: false,
    partnerId: null,
    partnerName: null,
    action: null, // "suspend" | "reactivate"
  });

  // Filtered partners
  const filteredPartners = useMemo(() => {
    return partners.filter((p) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.businessName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q);

      const matchStatus =
        statusFilter === "ALL" ||
        p.verificationStatus === statusFilter ||
        (statusFilter === "Pending Verification" &&
          (p.verificationStatus === "Pending" ||
            p.verificationStatus === "Pending Verification" ||
            p.verificationStatus === "Draft"));

      const matchAccount =
        accountFilter === "ALL" || p.accountStatus === accountFilter;

      return matchSearch && matchStatus && matchAccount;
    });
  }, [partners, search, statusFilter, accountFilter]);

  const totalPages = Math.ceil(filteredPartners.length / pageSize) || 1;
  const paginatedPartners = filteredPartners.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleOpenSuspendModal = (partner) => {
    setModalState({
      isOpen: true,
      partnerId: partner.id,
      partnerName: partner.businessName || partner.name,
      action: "suspend",
    });
  };

  const handleOpenReactivateModal = (partner) => {
    setModalState({
      isOpen: true,
      partnerId: partner.id,
      partnerName: partner.businessName || partner.name,
      action: "reactivate",
    });
  };

  const handleConfirmModal = async (reason) => {
    try {
      if (modalState.action === "suspend") {
        await suspendPartner(
          modalState.partnerId,
          reason || "Suspended by Platform Administrator"
        );
      } else if (modalState.action === "reactivate") {
        await reactivatePartner(modalState.partnerId);
      }
    } catch {
      // Toast shown in AdminContext
    }
  };

  const handleExportCsv = () => {
    if (filteredPartners.length === 0) {
      addToast("No partner records to export.", "warning");
      return;
    }
    const headers = [
      "UID",
      "Owner Name",
      "Business Name",
      "Email",
      "Phone",
      "City",
      "Verification Status",
      "Account Status",
      "Salons",
      "Total Bookings",
    ];
    const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = filteredPartners.map((p) =>
      [
        p.id,
        p.name,
        p.businessName,
        p.email,
        p.phone,
        p.city,
        p.verificationStatus,
        p.accountStatus,
        p.branchCount ?? 0,
        p.totalBookings ?? 0,
      ]
        .map(escape)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `salon-times-partners-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast(`Exported ${filteredPartners.length} partner records to CSV.`, "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Partners"
        subtitle="Review registrations, verification status, feature modules, and live account suspension controls."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#292824] bg-white border border-[#E9E4DB] rounded-xl hover:bg-[#F8F6F1] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <Link
              href="/admin/verification"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B96F45] hover:bg-[#9F5935] rounded-xl shadow-sm transition-all"
            >
              <FileCheck className="w-4 h-4" />
              <span>Verification Queue</span>
            </Link>
          </div>
        }
      />

      {/* Filters & Search Toolbar */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setCurrentPage(1);
              }}
              placeholder="Search by partner name, email, phone, business or city..."
            />
          </div>

          <FilterDropdown
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Verification Statuses" },
              { value: "Approved", label: "Approved" },
              { value: "Pending Verification", label: "Pending Verification" },
              { value: "Under Review", label: "Under Review" },
              { value: "Rejected", label: "Rejected" },
            ]}
          />

          <FilterDropdown
            value={accountFilter}
            onChange={(val) => {
              setAccountFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Account Statuses" },
              { value: "Active", label: "Active" },
              { value: "Under Review", label: "Under Review" },
              { value: "Suspended", label: "Suspended" },
            ]}
          />
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs overflow-hidden">
        {partnersLoading ? (
          <div className="p-10 text-center text-xs text-[#77746E] flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#B96F45]" />
            <span>Loading partners from Cloud Firestore...</span>
          </div>
        ) : paginatedPartners.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              partners.length === 0
                ? "No Registered Partners Yet"
                : "No partners match criteria"
            }
            description={
              partners.length === 0
                ? "Partners who register in the Flutter Partner App will appear here in real time."
                : "Try resetting your search query or status filters to view the full partner list."
            }
            actionLabel={partners.length === 0 ? undefined : "Reset Filters"}
            onAction={() => {
              setSearch("");
              setStatusFilter("ALL");
              setAccountFilter("ALL");
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F5] text-[#77746E] font-semibold border-b border-[#E9E4DB]">
                <tr>
                  <th className="px-5 py-3.5">Partner</th>
                  <th className="px-4 py-3.5">Business Entity</th>
                  <th className="px-4 py-3.5">Registration Date</th>
                  <th className="px-4 py-3.5">Verification</th>
                  <th className="px-4 py-3.5">Enabled Features</th>
                  <th className="px-4 py-3.5">Account Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EFE8]">
                {paginatedPartners.map((partner) => {
                  const normalizedFeatures = normalizeEnabledFeatures(
                    partner.enabledFeatures
                  );
                  const enabledCount = FEATURE_MODULES.filter(
                    (m) => normalizedFeatures[m.key]
                  ).length;
                  const isSuspended = partner.accountStatus === "Suspended";
                  const salonCount = partner.branchCount ?? 0;

                  return (
                    <tr
                      key={partner.id}
                      className="hover:bg-[#FAF9F5] transition-colors"
                    >
                      {/* Partner Column */}
                      <td className="px-5 py-4">
                        <div className="font-bold text-[#292824]">
                          {partner.name}
                        </div>
                        <div className="text-[11px] text-[#77746E]">
                          {partner.phone || partner.email}
                        </div>
                        <div className="text-[10px] text-[#A09D96] font-mono mt-0.5">
                          {partner.id} • {partner.city}
                        </div>
                      </td>

                      {/* Business Entity */}
                      <td className="px-4 py-4">
                        <div className="font-semibold text-[#292824]">
                          {partner.businessName}
                        </div>
                        <div className="text-[11px] text-[#77746E]">
                          {salonCount} {salonCount === 1 ? "Salon" : "Salons"} •{" "}
                          {partner.totalBookings ?? 0} Bookings
                          {partner.rating ? ` • ⭐ ${partner.rating}` : ""}
                        </div>
                      </td>

                      {/* Registration Date */}
                      <td className="px-4 py-4 text-[#54514B]">
                        {formatDate(
                          partner.registrationDate ||
                            partner.createdAt ||
                            partner.submittedAt
                        )}
                      </td>

                      {/* Verification Status */}
                      <td className="px-4 py-4">
                        <StatusBadge
                          status={partner.verificationStatus}
                          size="sm"
                        />
                      </td>

                      {/* Enabled Features */}
                      <td className="px-4 py-4">
                        <Link
                          href={`/admin/permissions?partner=${partner.id}`}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8F6F1] border border-[#E9E4DB] text-[#292824] hover:border-[#B96F45] transition-colors"
                          title="Click to manage live app permissions"
                        >
                          <ShieldCheck className="w-3 h-3 text-[#B96F45]" />
                          <span>
                            {enabledCount}/{FEATURE_MODULES.length} active
                          </span>
                        </Link>
                      </td>

                      {/* Account Status */}
                      <td className="px-4 py-4">
                        <StatusBadge status={partner.accountStatus} size="sm" />
                        {isSuspended && partner.suspensionReason && (
                          <div
                            className="mt-1 text-[10px] text-[#B3392E] truncate max-w-[140px]"
                            title={partner.suspensionReason}
                          >
                            {partner.suspensionReason}
                          </div>
                        )}
                      </td>

                      {/* Row Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/partners/${partner.id}`}
                            className="p-1.5 rounded-lg text-[#77746E] hover:text-[#B96F45] hover:bg-[#F6ECE5] transition-colors"
                            title="View Full Profile"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>

                          <Link
                            href={`/admin/permissions?partner=${partner.id}`}
                            className="p-1.5 rounded-lg text-[#77746E] hover:text-[#B96F45] hover:bg-[#F6ECE5] transition-colors"
                            title="Manage Feature Permissions"
                          >
                            <ShieldCheck className="w-4 h-4" />
                          </Link>

                          <Link
                            href="/admin/verification"
                            className="p-1.5 rounded-lg text-[#77746E] hover:text-[#2D6A4F] hover:bg-[#EBF5EE] transition-colors"
                            title="Review Documents"
                          >
                            <FileCheck className="w-4 h-4" />
                          </Link>

                          {!isSuspended ? (
                            <button
                              type="button"
                              onClick={() => handleOpenSuspendModal(partner)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#B3392E] bg-[#FDECEB] border border-[#F7C2BE] hover:bg-[#FADBD8] transition-colors cursor-pointer"
                              title="Suspend Account Immediately"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Suspend</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenReactivateModal(partner)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#2D6A4F] bg-[#EBF5EE] border border-[#C6E2D0] hover:bg-[#DCEDE2] transition-colors cursor-pointer"
                              title="Reactivate Account"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Reactivate</span>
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

        {/* Local Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          totalItems={filteredPartners.length}
          pageSize={pageSize}
        />
      </div>

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={modalState.isOpen}
        onClose={() =>
          setModalState({
            isOpen: false,
            partnerId: null,
            partnerName: null,
            action: null,
          })
        }
        onConfirm={handleConfirmModal}
        type={modalState.action === "suspend" ? "danger" : "success"}
        title={
          modalState.action === "suspend"
            ? `Suspend ${modalState.partnerName}?`
            : `Reactivate ${modalState.partnerName}?`
        }
        message={
          modalState.action === "suspend"
            ? "Suspending this partner will immediately lock their Partner App session, pause all salon listings in customer search, and halt incoming bookings until reactivated."
            : "Reactivating this partner will immediately restore their Partner App access, salon listings, and customer bookings."
        }
        confirmText={
          modalState.action === "suspend"
            ? "Suspend Account"
            : "Reactivate Account"
        }
        requiresReason={modalState.action === "suspend"}
        reasonPlaceholder="Specify reason for suspension (shown to partner inside their app)..."
      />
    </div>
  );
}

export default function PartnersPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[#77746E]">
          Loading partners directory...
        </div>
      }
    >
      <PartnersContent />
    </Suspense>
  );
}

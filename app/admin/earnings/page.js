"use client";

import React, { useMemo, useState } from "react";
import {
  IndianRupee,
  CreditCard,
  Banknote,
  Percent,
  Wallet,
  Search,
  Download,
  Eye,
  X,
  CheckCircle2,
  Clock,
  Receipt,
  Building2,
  Calendar,
} from "lucide-react";
import { useAdmin } from "../../../context/AdminContext";
import { formatDate } from "../../../lib/utils";

function formatINR(value) {
  const num = Number(value || 0);
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function EarningsPage() {
  const { transactions = [], bookings = [], salons = [], platformSettings } = useAdmin();

  const [searchTerm, setSearchTerm] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [salonFilter, setSalonFilter] = useState("all");
  const [selectedTx, setSelectedTx] = useState(null);

  const salonNameById = useMemo(() => {
    const map = {};
    for (const s of salons) {
      map[s.id] = s.name;
    }
    return map;
  }, [salons]);

  // Combine real Razorpay/online ledger docs with unpaid cash bookings so admin sees full revenue & pending collections
  const combinedEntries = useMemo(() => {
    const linkedBookingIds = new Set();
    const list = transactions.map((tx) => {
      if (tx.bookingId) linkedBookingIds.add(tx.bookingId);
      if (tx.bookingRef) linkedBookingIds.add(tx.bookingRef);
      return {
        ...tx,
        salonName:
          tx.salonName && tx.salonName !== "Salon"
            ? tx.salonName
            : salonNameById[tx.salonId] || "Salon",
        source: "ledger",
      };
    });

    const defaultRate = Number(platformSettings?.commissionRate ?? 12);

    for (const b of bookings) {
      if (linkedBookingIds.has(b.id) || linkedBookingIds.has(b.bookingRef)) {
        continue;
      }
      const amt = Number(b.totalAmount ?? b.price ?? 0);
      const comm = Math.round(amt * (defaultRate / 100));
      const mode = String(b.paymentMode || "Cash at Salon");
      const isOnline =
        mode.toLowerCase().includes("razorpay") ||
        mode.toLowerCase().includes("online") ||
        mode.toLowerCase().includes("upi");
      const isCompleted = String(b.status || "").toLowerCase() === "completed";
      const isCancelled = String(b.status || "").toLowerCase() === "cancelled";

      list.push({
        id: `bk_${b.id}`,
        bookingId: b.id,
        bookingRef: b.bookingRef || b.id,
        salonId: b.salonId || "",
        salonName: salonNameById[b.salonId] || b.salonName || "Salon",
        partnerId: b.partnerId || "",
        customerId: b.customerId || "",
        customerName: b.customerName || "Customer",
        customerPhone: b.customerPhone || "",
        serviceName: b.serviceName || "Salon Service",
        amount: amt,
        grossAmount: amt,
        discountAmount: 0,
        commissionRate: defaultRate,
        commissionAmount: comm,
        partnerNetAmount: Math.max(0, amt - comm),
        paymentType: mode,
        paymentStatus: isCancelled
          ? "cancelled"
          : isCompleted || isOnline
          ? "paid"
          : "unpaid",
        status: isCancelled
          ? "Cancelled"
          : isCompleted
          ? "Paid (Counter)"
          : isOnline
          ? "Paid"
          : "Pending Cash",
        razorpayPaymentId: b.razorpayPaymentId || "",
        razorpayOrderId: b.razorpayOrderId || "",
        createdAt: b.bookingDate || new Date().toISOString(),
        source: "booking",
      });
    }

    list.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return list;
  }, [transactions, bookings, salonNameById, platformSettings?.commissionRate]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return combinedEntries.filter((tx) => {
      if (salonFilter !== "all" && tx.salonId !== salonFilter) return false;

      if (paymentFilter !== "all") {
        const mode = String(tx.paymentType || "").toLowerCase();
        const isOnline =
          mode.includes("razorpay") ||
          mode.includes("online") ||
          mode.includes("upi");
        if (paymentFilter === "online" && !isOnline) return false;
        if (paymentFilter === "cash" && isOnline) return false;
      }

      if (statusFilter !== "all") {
        const st = String(tx.paymentStatus || "").toLowerCase();
        if (statusFilter === "paid" && st !== "paid") return false;
        if (statusFilter === "unpaid" && st !== "unpaid") return false;
        if (statusFilter === "cancelled" && st !== "cancelled") return false;
      }

      if (!q) return true;
      return (
        String(tx.bookingRef || "").toLowerCase().includes(q) ||
        String(tx.razorpayPaymentId || "").toLowerCase().includes(q) ||
        String(tx.customerName || "").toLowerCase().includes(q) ||
        String(tx.customerPhone || "").toLowerCase().includes(q) ||
        String(tx.salonName || "").toLowerCase().includes(q) ||
        String(tx.serviceName || "").toLowerCase().includes(q)
      );
    });
  }, [combinedEntries, searchTerm, paymentFilter, statusFilter, salonFilter]);

  const stats = useMemo(() => {
    let grossPaid = 0;
    let onlineTotal = 0;
    let cashTotal = 0;
    let commissionTotal = 0;
    let partnerNetTotal = 0;
    let pendingCashTotal = 0;

    for (const tx of combinedEntries) {
      const mode = String(tx.paymentType || "").toLowerCase();
      const isOnline =
        mode.includes("razorpay") ||
        mode.includes("online") ||
        mode.includes("upi");
      const st = String(tx.paymentStatus || "").toLowerCase();
      const amt = Number(tx.amount || 0);

      if (st === "paid") {
        grossPaid += amt;
        commissionTotal += Number(tx.commissionAmount || 0);
        partnerNetTotal += Number(tx.partnerNetAmount || 0);
        if (isOnline) onlineTotal += amt;
        else cashTotal += amt;
      } else if (st === "unpaid") {
        pendingCashTotal += amt;
      }
    }

    return {
      grossPaid,
      onlineTotal,
      cashTotal,
      commissionTotal,
      partnerNetTotal,
      pendingCashTotal,
      paidCount: combinedEntries.filter(
        (t) => String(t.paymentStatus).toLowerCase() === "paid"
      ).length,
    };
  }, [combinedEntries]);

  const salonOptions = useMemo(() => {
    const map = new Map();
    for (const s of salons) {
      map.set(s.id, s.name);
    }
    for (const tx of combinedEntries) {
      if (tx.salonId && !map.has(tx.salonId)) {
        map.set(tx.salonId, tx.salonName || tx.salonId);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [salons, combinedEntries]);

  const handleExportCsv = () => {
    const headers = [
      "Booking Ref",
      "Date",
      "Salon",
      "Customer",
      "Phone",
      "Service",
      "Payment Method",
      "Razorpay Payment ID",
      "Gross Amount",
      "Discount",
      "Final Amount",
      "Commission Rate %",
      "Platform Commission",
      "Partner Net Payout",
      "Status",
    ];
    const escape = (val) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;

    const rows = filtered.map((tx) =>
      [
        tx.bookingRef,
        tx.createdAt,
        tx.salonName,
        tx.customerName,
        tx.customerPhone,
        tx.serviceName,
        tx.paymentType,
        tx.razorpayPaymentId,
        tx.grossAmount,
        tx.discountAmount,
        tx.amount,
        tx.commissionRate,
        tx.commissionAmount,
        tx.partnerNetAmount,
        tx.status,
      ]
        .map(escape)
        .join(",")
    );

    const csv = [headers.map(escape).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `salon-times-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#292824]">
            Earnings & Transaction Ledger
          </h2>
          <p className="text-sm text-[#77746E]">
            Live Razorpay online payments, counter collections, platform commission & salon payouts synced from Cloud Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#292824] text-white text-sm font-semibold hover:bg-[#3f3d37] transition-colors self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E9E4DB] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#77746E] uppercase tracking-wider">
              Total Paid Revenue
            </span>
            <IndianRupee className="w-4 h-4 text-[#B96F45]" />
          </div>
          <p className="text-2xl font-bold text-[#292824]">
            {formatINR(stats.grossPaid)}
          </p>
          <p className="text-xs text-[#77746E] mt-1">
            {stats.paidCount} paid transaction{stats.paidCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-white border border-[#E9E4DB] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#77746E] uppercase tracking-wider">
              Online (Razorpay)
            </span>
            <CreditCard className="w-4 h-4 text-[#2D6A4F]" />
          </div>
          <p className="text-2xl font-bold text-[#2D6A4F]">
            {formatINR(stats.onlineTotal)}
          </p>
          <p className="text-xs text-[#77746E] mt-1">Instant gateway billing</p>
        </div>

        <div className="bg-white border border-[#E9E4DB] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#77746E] uppercase tracking-wider">
              Cash / Counter
            </span>
            <Banknote className="w-4 h-4 text-[#9A6700]" />
          </div>
          <p className="text-2xl font-bold text-[#292824]">
            {formatINR(stats.cashTotal)}
          </p>
          <p className="text-xs text-[#9A6700] mt-1">
            Pending: {formatINR(stats.pendingCashTotal)}
          </p>
        </div>

        <div className="bg-white border border-[#E9E4DB] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#77746E] uppercase tracking-wider">
              Platform Fee
            </span>
            <Percent className="w-4 h-4 text-[#B96F45]" />
          </div>
          <p className="text-2xl font-bold text-[#B96F45]">
            {formatINR(stats.commissionTotal)}
          </p>
          <p className="text-xs text-[#77746E] mt-1">
            Default rate: {platformSettings?.commissionRate ?? 12}%
          </p>
        </div>

        <div className="bg-white border border-[#E9E4DB] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#77746E] uppercase tracking-wider">
              Partner Net Payout
            </span>
            <Wallet className="w-4 h-4 text-[#2D6A4F]" />
          </div>
          <p className="text-2xl font-bold text-[#292824]">
            {formatINR(stats.partnerNetTotal)}
          </p>
          <p className="text-xs text-[#77746E] mt-1">After commission split</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E9E4DB] rounded-2xl p-4 flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#77746E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Razorpay Payment ID, Booking Ref, Customer, Salon or Service..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#E9E4DB] bg-[#F8F6F1] focus:outline-none focus:ring-2 focus:ring-[#B96F45]/30 focus:bg-white"
          />
        </div>

        <select
          value={salonFilter}
          onChange={(e) => setSalonFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-[#E9E4DB] bg-[#F8F6F1] focus:outline-none"
        >
          <option value="all">All Salons</option>
          {salonOptions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-[#E9E4DB] bg-[#F8F6F1] focus:outline-none"
        >
          <option value="all">All Payment Modes</option>
          <option value="online">Online (Razorpay)</option>
          <option value="cash">Cash at Salon</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-[#E9E4DB] bg-[#F8F6F1] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Pending Cash</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Transactions Table */}
      <div className="bg-white border border-[#E9E4DB] rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-[#E9E4DB] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#292824]">
            Transactions ({filtered.length})
          </h3>
          <span className="text-xs text-[#77746E]">
            Live Firestore collection: <code>earnings_transactions</code>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F6F1] text-[11px] uppercase tracking-wider text-[#77746E] border-b border-[#E9E4DB]">
                <th className="py-3 px-4 font-semibold">Ref / Date</th>
                <th className="py-3 px-4 font-semibold">Salon</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Service</th>
                <th className="py-3 px-4 font-semibold">Payment</th>
                <th className="py-3 px-4 font-semibold text-right">Amount</th>
                <th className="py-3 px-4 font-semibold text-right">Fee</th>
                <th className="py-3 px-4 font-semibold text-right">Partner Net</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-center">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0ECE4] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#77746E]">
                    No transactions match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const st = String(tx.paymentStatus || "").toLowerCase();
                  const isPaid = st === "paid";
                  const isCancelled = st === "cancelled";
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-[#FBF9F6] transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-[#292824] text-xs">
                          {tx.bookingRef}
                        </p>
                        <p className="text-[11px] text-[#77746E]">
                          {formatDate(tx.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#292824] text-xs max-w-[160px] truncate">
                          {tx.salonName}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#292824] text-xs">
                          {tx.customerName}
                        </p>
                        {tx.customerPhone && (
                          <p className="text-[11px] text-[#77746E]">
                            {tx.customerPhone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-xs text-[#292824] max-w-[180px] truncate">
                          {tx.serviceName}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="text-xs font-medium text-[#292824]">
                          {tx.paymentType}
                        </span>
                        {tx.razorpayPaymentId && (
                          <p className="text-[10px] font-mono text-[#2D6A4F] mt-0.5">
                            {tx.razorpayPaymentId}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-[#292824]">
                        {formatINR(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-xs text-[#B96F45] font-semibold">
                        {formatINR(tx.commissionAmount)}
                        <span className="text-[10px] text-[#77746E] block">
                          {tx.commissionRate}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-xs text-[#2D6A4F] font-bold">
                        {formatINR(tx.partnerNetAmount)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isPaid
                              ? "bg-[#EBF5EE] text-[#2D6A4F]"
                              : isCancelled
                              ? "bg-[#FDECEB] text-[#B3392E]"
                              : "bg-[#FEF6E9] text-[#9A6700]"
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className="p-1.5 rounded-lg border border-[#E9E4DB] hover:bg-[#F8F6F1] text-[#292824]"
                          title="View receipt details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receipt Detail Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E9E4DB] max-w-lg w-full shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E9E4DB] flex items-center justify-between bg-[#FBF9F6]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#F6ECE5] text-[#B96F45]">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#292824]">
                    Payment Receipt
                  </h3>
                  <p className="text-xs text-[#77746E]">
                    Ref: {selectedTx.bookingRef}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="p-1.5 rounded-lg hover:bg-[#E9E4DB]/60 text-[#77746E]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#F8F6F1] border border-[#E9E4DB]">
                  <span className="text-[#77746E] flex items-center gap-1 mb-1">
                    <Building2 className="w-3.5 h-3.5" /> Salon
                  </span>
                  <p className="font-bold text-[#292824]">
                    {selectedTx.salonName}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F8F6F1] border border-[#E9E4DB]">
                  <span className="text-[#77746E] flex items-center gap-1 mb-1">
                    <Calendar className="w-3.5 h-3.5" /> Date
                  </span>
                  <p className="font-bold text-[#292824]">
                    {formatDate(selectedTx.createdAt)}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-t border-b border-[#F0ECE4] py-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#77746E]">Customer</span>
                  <span className="font-semibold text-[#292824]">
                    {selectedTx.customerName}
                    {selectedTx.customerPhone ? ` (${selectedTx.customerPhone})` : ""}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#77746E]">Service</span>
                  <span className="font-semibold text-[#292824] text-right">
                    {selectedTx.serviceName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#77746E]">Payment Mode</span>
                  <span className="font-semibold text-[#292824]">
                    {selectedTx.paymentType}
                  </span>
                </div>
                {selectedTx.razorpayPaymentId && (
                  <div className="flex justify-between">
                    <span className="text-[#77746E]">Razorpay Payment ID</span>
                    <span className="font-mono font-bold text-[#2D6A4F]">
                      {selectedTx.razorpayPaymentId}
                    </span>
                  </div>
                )}
                {selectedTx.razorpayOrderId && (
                  <div className="flex justify-between">
                    <span className="text-[#77746E]">Razorpay Order ID</span>
                    <span className="font-mono text-[#292824]">
                      {selectedTx.razorpayOrderId}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#77746E]">Gross Service Value</span>
                  <span className="font-medium">
                    {formatINR(selectedTx.grossAmount)}
                  </span>
                </div>
                {Number(selectedTx.discountAmount) > 0 && (
                  <div className="flex justify-between text-[#2D6A4F]">
                    <span>Offer Discount</span>
                    <span>-{formatINR(selectedTx.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-[#292824] pt-2 border-t border-[#E9E4DB]">
                  <span>Total Payable</span>
                  <span>{formatINR(selectedTx.amount)}</span>
                </div>
                <div className="flex justify-between text-[#B96F45]">
                  <span>Platform Commission ({selectedTx.commissionRate}%)</span>
                  <span>-{formatINR(selectedTx.commissionAmount)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#2D6A4F] pt-1">
                  <span>Partner Net Payout</span>
                  <span>{formatINR(selectedTx.partnerNetAmount)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

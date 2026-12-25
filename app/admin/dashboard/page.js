"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Users,
  FileCheck,
  Store,
  CalendarCheck,
  ArrowUpRight,
  Clock,
  ShieldCheck,
  ChevronRight,
  Home,
  IndianRupee,
  BarChart3,
  BookOpen,
  Megaphone,
  Sparkles,
  GalleryHorizontal,
  Scissors,
  TrendingUp,
} from "lucide-react";
import PageHeader from "../../../components/layout/PageHeader";
import StatCard from "../../../components/ui/StatCard";
import StatusBadge from "../../../components/ui/StatusBadge";
import { useAdmin } from "../../../context/AdminContext";
import { formatDate, formatDateTime, formatCurrency } from "../../../lib/utils";

function formatShortDay(d) {
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function formatShortMonth(d) {
  return d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

function toLocalDayKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toMonthKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export default function AdminDashboardPage() {
  const {
    partners,
    salons,
    bookings,
    blogs,
    bannerRequests,
    logs,
    platformSettings,
  } = useAdmin();

  const [chartMode, setChartMode] = useState("daily"); // 'daily' | 'monthly'
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const commissionRate = Number(platformSettings?.commissionRate ?? 12);

  // Core KPIs
  const totalPartners = partners.length;
  const pendingPartners = partners.filter(
    (p) =>
      p.verificationStatus === "Pending" ||
      p.verificationStatus === "Pending Verification" ||
      p.verificationStatus === "Under Review" ||
      p.verificationStatus === "Action Required"
  );
  const pendingBanners = bannerRequests.filter(
    (r) => String(r.status || "pending").toLowerCase() === "pending"
  );
  const approvedSalons = salons.filter((s) => s.status === "Active").length;
  const activeBookings = bookings.filter(
    (b) => b.status === "Confirmed" || b.status === "Pending"
  ).length;
  const homeServiceBookings = bookings.filter(
    (b) => b.serviceMode === "Home Service"
  ).length;
  const salonVisitBookings = bookings.filter(
    (b) => b.serviceMode === "Salon Visit"
  ).length;

  // Real Revenue Analytics (ignoring cancelled bookings)
  const revenueBookings = useMemo(
    () =>
      bookings.filter(
        (b) => String(b.status || "").toLowerCase() !== "cancelled"
      ),
    [bookings]
  );

  const { totalRevenue, monthRevenue, todayRevenue, estimatedCommission } =
    useMemo(() => {
      const now = new Date();
      const todayKey = toLocalDayKey(now);
      const thisMonthKey = toMonthKey(now);

      let total = 0;
      let month = 0;
      let today = 0;

      for (const b of revenueBookings) {
        const amt = Number(b.amount || 0);
        total += amt;
        const d = new Date(b.bookingDate);
        if (!Number.isNaN(d.getTime())) {
          if (toLocalDayKey(d) === todayKey) today += amt;
          if (toMonthKey(d) === thisMonthKey) month += amt;
        }
      }

      return {
        totalRevenue: total,
        monthRevenue: month,
        todayRevenue: today,
        estimatedCommission: Math.round((total * commissionRate) / 100),
      };
    }, [revenueBookings, commissionRate]);

  // Date-wise (Last 14 Days) & Month-wise (Last 6 Months) Chart Series
  const chartData = useMemo(() => {
    const now = new Date();

    if (chartMode === "daily") {
      const days = [];
      const dayMap = new Map();

      for (let i = 13; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const key = toLocalDayKey(d);
        const item = {
          key,
          label: formatShortDay(d),
          revenue: 0,
          count: 0,
        };
        days.push(item);
        dayMap.set(key, item);
      }

      for (const b of revenueBookings) {
        const d = new Date(b.bookingDate);
        if (Number.isNaN(d.getTime())) continue;
        const bucket = dayMap.get(toLocalDayKey(d));
        if (bucket) {
          bucket.revenue += Number(b.amount || 0);
          bucket.count += 1;
        }
      }
      return days;
    }

    // Monthly (Last 6 Months)
    const months = [];
    const monthMap = new Map();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = toMonthKey(d);
      const item = {
        key,
        label: formatShortMonth(d),
        revenue: 0,
        count: 0,
      };
      months.push(item);
      monthMap.set(key, item);
    }

    for (const b of revenueBookings) {
      const d = new Date(b.bookingDate);
      if (Number.isNaN(d.getTime())) continue;
      const bucket = monthMap.get(toMonthKey(d));
      if (bucket) {
        bucket.revenue += Number(b.amount || 0);
        bucket.count += 1;
      }
    }
    return months;
  }, [revenueBookings, chartMode]);

  const maxChartRevenue = useMemo(() => {
    const m = Math.max(...chartData.map((d) => d.revenue), 0);
    return m > 0 ? m : 1;
  }, [chartData]);

  // Top Earning Salons breakdown from live bookings
  const topSalonsEarnings = useMemo(() => {
    const bySalon = new Map();
    for (const s of salons) {
      bySalon.set(s.id, {
        id: s.id,
        name: s.name || "Salon Outlet",
        city: s.city || "",
        revenue: 0,
        bookingsCount: 0,
      });
    }

    for (const b of revenueBookings) {
      const sId = b.salonId || b.salonName || "unknown";
      const current = bySalon.get(sId) || {
        id: sId,
        name: b.salonName || "Salon Outlet",
        city: "",
        revenue: 0,
        bookingsCount: 0,
      };
      current.revenue += Number(b.amount || 0);
      current.bookingsCount += 1;
      bySalon.set(sId, current);
    }

    return Array.from(bySalon.values())
      .sort((a, b) => b.revenue - a.revenue || b.bookingsCount - a.bookingsCount)
      .slice(0, 5);
  }, [salons, revenueBookings]);

  const maxSalonRev = useMemo(() => {
    const m = Math.max(...topSalonsEarnings.map((s) => s.revenue), 0);
    return m > 0 ? m : 1;
  }, [topSalonsEarnings]);

  const quickActions = [
    {
      label: "Verify Partners",
      sub: `${pendingPartners.length} pending`,
      href: "/admin/verification",
      icon: FileCheck,
      accent: "bg-[#FEF6E9] text-[#9A6700] border-[#F7E1B5]",
    },
    {
      label: "Banner Requests",
      sub: `${pendingBanners.length} waiting`,
      href: "/admin/banner-requests",
      icon: Megaphone,
      accent: "bg-[#F6ECE5] text-[#B96F45] border-[#EBD4C6]",
    },
    {
      label: "Manage Blogs",
      sub: `${blogs.length} articles`,
      href: "/admin/blogs",
      icon: BookOpen,
      accent: "bg-[#EBF5EE] text-[#2D6A4F] border-[#C6E2D0]",
    },
    {
      label: "Salons Directory",
      sub: `${approvedSalons} active`,
      href: "/admin/salons",
      icon: Store,
      accent: "bg-[#FAF8F5] text-[#292824] border-[#E9E4DB]",
    },
    {
      label: "Featured Services",
      sub: "Home categories",
      href: "/admin/featured-services",
      icon: Sparkles,
      accent: "bg-[#FAF8F5] text-[#B96F45] border-[#E9E4DB]",
    },
    {
      label: "Home Sliders",
      sub: "Hero promotions",
      href: "/admin/sliders",
      icon: GalleryHorizontal,
      accent: "bg-[#FAF8F5] text-[#292824] border-[#E9E4DB]",
    },
    {
      label: "Bookings & Cash",
      sub: `${bookings.length} total`,
      href: "/admin/bookings",
      icon: Scissors,
      accent: "bg-[#FAF8F5] text-[#2D6A4F] border-[#E9E4DB]",
    },
    {
      label: "Permissions",
      sub: "Partner controls",
      href: "/admin/permissions",
      icon: ShieldCheck,
      accent: "bg-[#FAF8F5] text-[#9A6700] border-[#E9E4DB]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Administrative Overview"
        subtitle="Live platform metrics, revenue trends, quick actions, and partner verification queues."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/admin/banner-requests"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#B96F45] bg-[#F6ECE5] hover:bg-[#EBD4C6] rounded-xl transition-all"
            >
              <Megaphone className="w-4 h-4" />
              <span>Banner Requests ({pendingBanners.length})</span>
            </Link>
            <Link
              href="/admin/verification"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B96F45] hover:bg-[#9F5935] rounded-xl shadow-sm transition-all"
            >
              <FileCheck className="w-4 h-4" />
              <span>Verification Queue ({pendingPartners.length})</span>
            </Link>
          </div>
        }
      />

      {/* Quick Actions Strip */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#77746E]">
            Quick Actions
          </h2>
          <span className="text-[11px] text-[#A09D96]">
            Direct access to common admin tasks
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.href}
                href={act.href}
                className="group p-3 rounded-xl border border-[#E9E4DB] bg-[#FAF9F6] hover:bg-white hover:border-[#B96F45]/50 hover:shadow-xs transition-all flex flex-col justify-between"
              >
                <div
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2 ${act.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#292824] group-hover:text-[#B96F45] line-clamp-1">
                    {act.label}
                  </div>
                  <div className="text-[10px] text-[#77746E] mt-0.5 line-clamp-1">
                    {act.sub}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* 4 Summary Stat Cards (Revenue, Partners, Salons, Bookings) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Gross Salon Revenue"
          value={formatCurrency(totalRevenue)}
          description={`Month: ${formatCurrency(monthRevenue)} • Today: ${formatCurrency(todayRevenue)}`}
          icon={IndianRupee}
          trend={`${commissionRate}% fee ≈ ${formatCurrency(estimatedCommission)}`}
          trendType="positive"
        />

        <StatCard
          title="Total Partners"
          value={totalPartners}
          description="Registered salon owners in Cloud Firestore"
          icon={Users}
          trend={`${partners.filter((p) => p.accountStatus === "Active").length} active`}
          trendType="positive"
        />

        <StatCard
          title="Approved Salons"
          value={approvedSalons}
          description="Active salons & outlets operating"
          icon={Store}
          trend={`${salons.length} total listed`}
          trendType="positive"
        />

        <StatCard
          title="Active Bookings"
          value={activeBookings}
          description={`${revenueBookings.length} non-cancelled total`}
          icon={CalendarCheck}
          trend={`${homeServiceBookings} Doorstep • ${pendingPartners.length} KYC queue`}
          trendType={pendingPartners.length > 0 ? "negative" : "positive"}
        />
      </div>

      {/* Date-Wise & Month-Wise Revenue Chart + Top Earning Salons */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Revenue & Bookings Bar Graph */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E9E4DB] shadow-xs p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F3EFE8]">
            <div>
              <h3 className="text-sm font-bold text-[#292824] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#B96F45]" />
                Revenue & Bookings Analytics
              </h3>
              <p className="text-xs text-[#77746E] mt-0.5">
                {chartMode === "daily"
                  ? "Date-wise booking revenue over the last 14 days (from Firestore)"
                  : "Month-wise booking revenue over the last 6 months (from Firestore)"}
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-[#FAF8F5] p-1 border border-[#E9E4DB] self-start">
              <button
                type="button"
                onClick={() => {
                  setChartMode("daily");
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  chartMode === "daily"
                    ? "bg-[#B96F45] text-white shadow-xs"
                    : "text-[#54514B] hover:text-[#292824]"
                }`}
              >
                Date-Wise (14D)
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartMode("monthly");
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  chartMode === "monthly"
                    ? "bg-[#B96F45] text-white shadow-xs"
                    : "text-[#54514B] hover:text-[#292824]"
                }`}
              >
                Month-Wise (6M)
              </button>
            </div>
          </div>

          {/* Chart Bars */}
          <div className="pt-6 pb-2">
            <div className="h-56 flex items-end gap-2 sm:gap-3 border-b border-[#E9E4DB] pb-2 px-1">
              {chartData.map((point, idx) => {
                const heightPct =
                  point.revenue > 0
                    ? Math.max(8, Math.round((point.revenue / maxChartRevenue) * 100))
                    : 4;
                const isHovered = hoveredIdx === idx;
                return (
                  <div
                    key={point.key}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="flex-1 h-full flex flex-col justify-end items-center relative group cursor-pointer"
                  >
                    {/* Hover Tooltip */}
                    {isHovered && (
                      <div className="absolute -top-12 z-20 px-2.5 py-1.5 rounded-lg bg-[#292824] text-white text-[10px] whitespace-nowrap shadow-lg pointer-events-none">
                        <div className="font-bold">{point.label}</div>
                        <div>
                          {formatCurrency(point.revenue)} • {point.count} booking
                          {point.count === 1 ? "" : "s"}
                        </div>
                      </div>
                    )}

                    <span className="text-[9px] font-bold text-[#77746E] mb-1 hidden sm:block">
                      {point.revenue > 0
                        ? point.revenue >= 1000
                          ? `₹${(point.revenue / 1000).toFixed(1)}k`
                          : `₹${point.revenue}`
                        : ""}
                    </span>

                    <div
                      className={`w-full max-w-[34px] rounded-t-lg transition-all duration-300 ${
                        point.revenue > 0
                          ? isHovered
                            ? "bg-[#9F5935]"
                            : "bg-gradient-to-t from-[#B96F45] to-[#D89A74]"
                          : "bg-[#EFECE6]"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>

            {/* X-axis Labels */}
            <div className="flex items-center gap-2 sm:gap-3 pt-2 px-1">
              {chartData.map((point) => (
                <div
                  key={`${point.key}-lbl`}
                  className="flex-1 text-center text-[9.5px] font-semibold text-[#77746E] truncate"
                >
                  {chartMode === "daily" ? point.label.split(" ")[0] : point.label}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-[#F3EFE8] flex items-center justify-between text-xs text-[#77746E]">
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#2D6A4F]" />
              Showing live revenue across {revenueBookings.length} bookings
            </span>
            <Link
              href="/admin/bookings"
              className="font-semibold text-[#B96F45] hover:underline"
            >
              Inspect all bookings →
            </Link>
          </div>
        </div>

        {/* Top Earning Salons Breakdown */}
        <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#F3EFE8]">
              <div>
                <h3 className="text-sm font-bold text-[#292824]">
                  Top Salons by Earnings
                </h3>
                <p className="text-xs text-[#77746E] mt-0.5">
                  Salon-wise revenue from Firestore bookings
                </p>
              </div>
              <Link
                href="/admin/salons"
                className="text-[11px] font-semibold text-[#B96F45] hover:underline"
              >
                All salons
              </Link>
            </div>

            <div className="mt-4 space-y-3.5">
              {topSalonsEarnings.length === 0 ? (
                <p className="text-xs text-[#77746E] py-6 text-center">
                  No salons or bookings recorded yet.
                </p>
              ) : (
                topSalonsEarnings.map((salon, i) => {
                  const pct =
                    salon.revenue > 0
                      ? Math.max(6, Math.round((salon.revenue / maxSalonRev) * 100))
                      : 0;
                  return (
                    <div key={salon.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-[#292824] truncate">
                          {i + 1}. {salon.name}
                        </span>
                        <span className="font-bold text-[#B96F45] shrink-0">
                          {formatCurrency(salon.revenue)}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#F2EFE9] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#B96F45]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[#77746E] flex items-center justify-between">
                        <span>{salon.city || "Salon Outlet"}</span>
                        <span>
                          {salon.bookingsCount} booking
                          {salon.bookingsCount === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-5 pt-3 border-t border-[#F3EFE8] flex items-center justify-between text-xs">
            <span className="text-[#77746E]">
              Estimated Admin Fee ({commissionRate}%)
            </span>
            <span className="font-bold text-[#2D6A4F]">
              {formatCurrency(estimatedCommission)}
            </span>
          </div>
        </div>
      </div>

      {/* Verification Queue Focus Banner */}
      {pendingPartners.length > 0 && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E9E4DB] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#FEF6E9] border border-[#F7E1B5] text-[#9A6700] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#292824]">
                {pendingPartners.length} Partner Application
                {pendingPartners.length > 1 ? "s" : ""} Awaiting Review
              </h3>
              <p className="text-xs text-[#77746E] mt-0.5">
                Live partner registrations in Cloud Firestore await identity and business verification.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/admin/verification"
              className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-[#B96F45] hover:bg-[#9F5935] rounded-xl shadow-xs transition-colors"
            >
              <span>Inspect Documents</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* 2-Column Section: Recent Registrations & Operations Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Recent Registrations Table */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E9E4DB] shadow-xs overflow-hidden">
          <div className="p-5 border-b border-[#E9E4DB] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#292824]">
                Recent Partner Registrations
              </h3>
              <p className="text-xs text-[#77746E] mt-0.5">
                Latest partner submissions and document readiness
              </p>
            </div>
            <Link
              href="/admin/partners"
              className="text-xs font-semibold text-[#B96F45] hover:underline flex items-center gap-1"
            >
              <span>View all partners</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F5] text-[#77746E] font-semibold border-b border-[#E9E4DB]">
                <tr>
                  <th className="px-5 py-3">Partner Name</th>
                  <th className="px-4 py-3">Business Entity</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EFE8]">
                {partners.slice(0, 5).map((partner) => (
                  <tr
                    key={partner.id}
                    className="hover:bg-[#FAF9F5] transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-[#292824]">
                        {partner.name}
                      </div>
                      <div className="text-[11px] text-[#77746E] font-mono">
                        {partner.id}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#54514B]">
                      {partner.businessName}
                    </td>
                    <td className="px-4 py-3.5 text-[#54514B]">
                      {partner.city}
                    </td>
                    <td className="px-4 py-3.5 text-[#77746E]">
                      {formatDate(partner.registrationDate)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        status={partner.verificationStatus}
                        size="sm"
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/admin/partners/${partner.id}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#B96F45] bg-[#F6ECE5] hover:bg-[#EBD4C6] rounded-lg transition-colors"
                      >
                        Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 1 Col: Operational Mode & Service Breakdown */}
        <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#292824]">
              Operational Overview
            </h3>
            <p className="text-xs text-[#77746E] mt-0.5">
              Service mode distribution & marketplace health
            </p>

            <div className="mt-5 space-y-4">
              {/* Salon Visits */}
              <div className="p-3.5 rounded-xl bg-[#F8F6F1] border border-[#E9E4DB]">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#292824] flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-[#B96F45]" />
                    In-Salon Visits
                  </span>
                  <span className="font-bold text-[#292824]">
                    {salonVisitBookings} Bookings
                  </span>
                </div>
                <div className="w-full bg-[#E9E4DB] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#B96F45] h-full rounded-full"
                    style={{
                      width: `${(salonVisitBookings / (bookings.length || 1)) * 100}%`,
                    }}
                  />
                </div>
              </div>

              {/* Home Services */}
              <div className="p-3.5 rounded-xl bg-[#F8F6F1] border border-[#E9E4DB]">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[#292824] flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-[#885B28]" />
                    At-Home Doorstep Services
                  </span>
                  <span className="font-bold text-[#292824]">
                    {homeServiceBookings} Bookings
                  </span>
                </div>
                <div className="w-full bg-[#E9E4DB] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#D9BD83] h-full rounded-full"
                    style={{
                      width: `${(homeServiceBookings / (bookings.length || 1)) * 100}%`,
                    }}
                  />
                </div>
              </div>

              {/* Compliance Rating */}
              <div className="p-3.5 rounded-xl bg-[#EBF5EE] border border-[#C6E2D0] text-xs">
                <div className="flex items-center justify-between font-bold text-[#2D6A4F] mb-1">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4" />
                    KYC Compliance Rate
                  </span>
                  <span>
                    {Math.round(
                      (partners.filter(
                        (p) => p.verificationStatus === "Approved"
                      ).length /
                        (totalPartners || 1)) *
                        100
                    )}
                    %
                  </span>
                </div>
                <p className="text-[11px] text-[#2D6A4F]/80">
                  Government IDs and GST certificates validated against central registry.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#F3EFE8] mt-6">
            <Link
              href="/admin/permissions"
              className="text-xs font-semibold text-[#B96F45] hover:underline flex items-center justify-between"
            >
              <span>Manage partner feature permissions</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Activity Log Feed */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs p-5">
        <div className="flex items-center justify-between pb-4 border-b border-[#E9E4DB]">
          <div>
            <h3 className="text-sm font-bold text-[#292824]">
              Recent Administrative Activity
            </h3>
            <p className="text-xs text-[#77746E] mt-0.5">
              Live audit trail of administrative decisions, verifications, and permission updates
            </p>
          </div>
          <Link
            href="/admin/activity-logs"
            className="text-xs font-semibold text-[#B96F45] hover:underline flex items-center gap-1"
          >
            <span>Full audit log</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-[#F3EFE8] mt-2">
          {logs.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#77746E]">
              No activity logs recorded in Cloud Firestore yet. Actions performed here will appear in real time.
            </div>
          ) : (
            logs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="w-2 h-2 rounded-full bg-[#B96F45] mt-1.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-[#292824]">
                      {log.actor}
                    </span>
                    <span className="text-[#77746E]"> — {log.details}</span>
                    <div className="text-[11px] text-[#A09D96] mt-0.5 font-mono">
                      Target: {log.target}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 text-[11px] text-[#77746E]">
                  {formatDateTime(log.timestamp)}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

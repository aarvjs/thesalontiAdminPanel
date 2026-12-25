"use client";

import React, { useState, useMemo, useRef } from "react";
import {
  Megaphone,
  Search,
  CheckCircle2,
  XCircle,
  Upload,
  Loader2,
  Phone,
  Store,
  Clock,
  Send,
  MessageSquare,
  Image as ImageIcon,
} from "lucide-react";
import {
  doc,
  setDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
} from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { db, storage } from "../../../lib/firebase";
import PageHeader from "../../../components/layout/PageHeader";
import StatCard from "../../../components/ui/StatCard";
import { useAdmin } from "../../../context/AdminContext";

function formatTimestamp(val) {
  if (!val) return "Just now";
  const d = typeof val?.toDate === "function" ? val.toDate() : new Date(val);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const STATUS_BADGE = {
  pending: "bg-[#FEF6E9] text-[#9A6700] border-[#F7E1B5]",
  approved: "bg-[#EBF5EE] text-[#2D6A4F] border-[#C6E2D0]",
  rejected: "bg-[#FDECEB] text-[#B3392E] border-[#F7C2BE]",
};

export default function BannerRequestsPage() {
  const { bannerRequests, salons, addToast, addLog, currentAdmin } = useAdmin();

  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeRequest, setActiveRequest] = useState(null);

  // Accept + Upload Banner modal state
  const [approveModalRequest, setApproveModalRequest] = useState(null);
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  const [bannerImageUrl, setBannerImageUrl] = useState("");
  const [selectedBannerFile, setSelectedBannerFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [adminAcceptNote, setAdminAcceptNote] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  // Reject modal state
  const [rejectModalRequest, setRejectModalRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  // Live messaging state
  const [replyText, setReplyText] = useState("");
  const [isSendingReply, setIsSendingReply] = useState(false);

  const bannerFileRef = useRef(null);

  const liveSelectedRequest = useMemo(() => {
    if (!activeRequest) return null;
    return (
      bannerRequests.find((r) => r.id === activeRequest.id) || activeRequest
    );
  }, [bannerRequests, activeRequest]);

  const filteredRequests = useMemo(() => {
    return bannerRequests.filter((req) => {
      const s = String(req.status || "pending").toLowerCase();
      if (statusFilter !== "all" && s !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        String(req.title || "").toLowerCase().includes(q) ||
        String(req.partnerName || "").toLowerCase().includes(q) ||
        String(req.salonName || "").toLowerCase().includes(q) ||
        String(req.contactNumber || "").toLowerCase().includes(q)
      );
    });
  }, [bannerRequests, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = bannerRequests.length;
    const pending = bannerRequests.filter(
      (r) => String(r.status || "pending").toLowerCase() === "pending"
    ).length;
    const approved = bannerRequests.filter(
      (r) => String(r.status || "").toLowerCase() === "approved"
    ).length;
    const rejected = bannerRequests.filter(
      (r) => String(r.status || "").toLowerCase() === "rejected"
    ).length;
    return { total, pending, approved, rejected };
  }, [bannerRequests]);

  const openApproveModal = (reqItem) => {
    setApproveModalRequest(reqItem);
    setBannerTitle(reqItem.title || `${reqItem.salonName || "Salon"} Offer`);
    setBannerSubtitle(reqItem.description || "Special promotional offer");
    setBannerImageUrl(reqItem.referenceImageUrl || reqItem.bannerImageUrl || "");
    setSelectedBannerFile(null);
    setBannerPreview(reqItem.referenceImageUrl || reqItem.bannerImageUrl || "");
    setAdminAcceptNote("Your promotional banner has been approved and published live on the Customer home slider!");
  };

  const handleBannerFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      addToast("Please choose an image file for the promotional banner.", "error");
      return;
    }
    setSelectedBannerFile(file);
    const reader = new FileReader();
    reader.onload = () => setBannerPreview(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handleApproveAndPublish = async (e) => {
    e.preventDefault();
    if (!approveModalRequest) return;

    setIsProcessing(true);
    try {
      const reqItem = approveModalRequest;
      let finalBannerUrl = bannerImageUrl.trim();

      if (selectedBannerFile) {
        const storageRef = ref(
          storage,
          `home_sliders/${reqItem.id}/${Date.now()}_${selectedBannerFile.name.replace(/\s+/g, "_")}`
        );
        const snap = await uploadBytesResumable(storageRef, selectedBannerFile);
        finalBannerUrl = await getDownloadURL(snap.ref);
      }

      if (!finalBannerUrl) {
        addToast("Please upload a promotional banner image or provide its URL.", "error");
        setIsProcessing(false);
        return;
      }

      // Match salon location coordinates if linked
      const matchedSalon = salons.find((s) => s.id === reqItem.salonId);
      const sliderId = reqItem.publishedSliderId || `slider_promo_${reqItem.id}`;

      // 1. Create/Update live home slider in `homeSliders`
      await setDoc(
        doc(db, "homeSliders", sliderId),
        {
          id: sliderId,
          title: bannerTitle.trim() || reqItem.title,
          subtitle: bannerSubtitle.trim() || reqItem.description || "",
          buttonText: "Explore Salon",
          imageUrl: finalBannerUrl,
          salonId: reqItem.salonId || "",
          salonName: reqItem.salonName || matchedSalon?.name || "Featured Salon",
          salonAddress: reqItem.salonAddress || matchedSalon?.address || "",
          city: matchedSalon?.city || "",
          partnerId: reqItem.partnerId || "",
          targetLatitude: Number(matchedSalon?.latitude ?? 26.4719),
          targetLongitude: Number(matchedSalon?.longitude ?? 80.3524),
          visibilityRadiusKm: Number(matchedSalon?.serviceRadiusKm ?? 15.0),
          isGlobal: !matchedSalon,
          isActive: true,
          displayOrder: 0,
          clickCount: 0,
          sourceRequestId: reqItem.id,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );

      // 2. Update request document & append realtime admin message
      const msgObj = {
        id: `msg_${Date.now()}`,
        senderRole: "admin",
        senderName: currentAdmin?.name || "Super Admin",
        text:
          adminAcceptNote.trim() ||
          "Approved! Your promotional banner is now live on the Customer app home slider.",
        bannerImageUrl: finalBannerUrl,
        sentAt: new Date().toISOString(),
      };

      await updateDoc(doc(db, "banner_promotion_requests", reqItem.id), {
        status: "approved",
        bannerImageUrl: finalBannerUrl,
        publishedSliderId: sliderId,
        latestAdminMessage: msgObj.text,
        reviewedBy: currentAdmin?.uid || "super_admin",
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        messages: arrayUnion(msgObj),
      });

      await addLog(
        "BANNER_REQUEST_APPROVED",
        reqItem.salonName || reqItem.title || reqItem.id,
        "BannerPromotion",
        `Approved banner promotion for ${reqItem.partnerName || "Partner"} and published slider ${sliderId}.`,
        "Success",
        reqItem.id
      );

      addToast("Banner request approved and live slider published!");
      setApproveModalRequest(null);
    } catch (err) {
      console.error("Error approving banner request:", err);
      addToast(err?.message || "Failed to approve banner request", "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectRequest = async (e) => {
    e.preventDefault();
    if (!rejectModalRequest) return;
    if (!rejectReason.trim()) {
      addToast("Please enter a clear rejection reason for the partner.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      const msgObj = {
        id: `msg_${Date.now()}`,
        senderRole: "admin",
        senderName: currentAdmin?.name || "Super Admin",
        text: `Request Rejected: ${rejectReason.trim()}`,
        sentAt: new Date().toISOString(),
      };

      await updateDoc(
        doc(db, "banner_promotion_requests", rejectModalRequest.id),
        {
          status: "rejected",
          rejectionReason: rejectReason.trim(),
          latestAdminMessage: msgObj.text,
          reviewedBy: currentAdmin?.uid || "super_admin",
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          messages: arrayUnion(msgObj),
        }
      );

      await addLog(
        "BANNER_REQUEST_REJECTED",
        rejectModalRequest.salonName || rejectModalRequest.id,
        "BannerPromotion",
        `Rejected banner promotion request: ${rejectReason.trim()}`,
        "Success",
        rejectModalRequest.id
      );

      addToast("Banner request rejected and partner notified.", "warning");
      setRejectModalRequest(null);
      setRejectReason("");
    } catch (err) {
      addToast(err?.message || "Failed to reject request", "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSendAdminMessage = async (e) => {
    e.preventDefault();
    if (!liveSelectedRequest || !replyText.trim()) return;
    setIsSendingReply(true);

    try {
      const trimmed = replyText.trim();
      const msgObj = {
        id: `msg_${Date.now()}`,
        senderRole: "admin",
        senderName: currentAdmin?.name || "Super Admin",
        text: trimmed,
        sentAt: new Date().toISOString(),
      };

      await updateDoc(
        doc(db, "banner_promotion_requests", liveSelectedRequest.id),
        {
          latestAdminMessage: trimmed,
          updatedAt: serverTimestamp(),
          messages: arrayUnion(msgObj),
        }
      );

      setReplyText("");
      addToast("Message sent to partner in real time.");
    } catch (err) {
      addToast(err?.message || "Could not send reply", "error");
    } finally {
      setIsSendingReply(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Partner Banner Promotion Requests"
        subtitle="Review partner promotional banner requests, upload approved home slider banners, and chat in real time"
      />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Requests" value={stats.total} icon={Megaphone} />
        <StatCard label="Pending Review" value={stats.pending} icon={Clock} />
        <StatCard
          label="Approved & Live"
          value={stats.approved}
          icon={CheckCircle2}
        />
        <StatCard label="Rejected" value={stats.rejected} icon={XCircle} />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#77746E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by partner, salon, title, or phone..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {["all", "pending", "approved", "rejected"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                statusFilter === st
                  ? "bg-[#B96F45] text-white"
                  : "bg-[#FAF8F5] text-[#54514B] border border-[#E9E4DB]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Split Workspace: Request List + Live Detail/Chat Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-3">
          {filteredRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E9E4DB] p-10 text-center">
              <Megaphone className="w-9 h-9 text-[#B96F45] mx-auto mb-2 opacity-75" />
              <p className="text-sm font-bold text-[#292824]">
                No banner promotion requests found
              </p>
              <p className="text-xs text-[#77746E] mt-1">
                When partners submit promotional banner requests from the app, they appear here in real time.
              </p>
            </div>
          ) : (
            filteredRequests.map((reqItem) => {
              const status = String(reqItem.status || "pending").toLowerCase();
              const isSelected = liveSelectedRequest?.id === reqItem.id;
              return (
                <div
                  key={reqItem.id}
                  onClick={() => setActiveRequest(reqItem)}
                  className={`bg-white rounded-2xl border p-4 cursor-pointer transition-all ${
                    isSelected
                      ? "border-[#B96F45] ring-2 ring-[#B96F45]/15"
                      : "border-[#E9E4DB] hover:border-[#D5C9BA]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-[#292824]">
                          {reqItem.title || "Banner Promotion Request"}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${
                            STATUS_BADGE[status] || STATUS_BADGE.pending
                          }`}
                        >
                          {status}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-[#6B6760] mt-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Store className="w-3.5 h-3.5 text-[#B96F45]" />
                          {reqItem.salonName || "Salon"} ({reqItem.partnerName || "Partner"})
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#292824]">
                          <Phone className="w-3.5 h-3.5 text-[#B96F45]" />
                          {reqItem.contactNumber || "N/A"}
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] text-[#9A958E] shrink-0">
                      {formatTimestamp(reqItem.createdAt)}
                    </span>
                  </div>

                  {reqItem.description && (
                    <p className="text-xs text-[#54514B] mt-2 line-clamp-2">
                      {reqItem.description}
                    </p>
                  )}

                  {(reqItem.bannerImageUrl || reqItem.referenceImageUrl) && (
                    <img
                      src={reqItem.bannerImageUrl || reqItem.referenceImageUrl}
                      alt="Banner"
                      className="mt-3 h-28 w-full object-cover rounded-xl border border-[#E9E4DB]"
                    />
                  )}

                  <div className="mt-3 pt-3 border-t border-[#F3EFE8] flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#77746E]">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {Array.isArray(reqItem.messages)
                        ? reqItem.messages.length
                        : 0}{" "}
                      messages
                    </span>

                    <div
                      className="flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openApproveModal(reqItem)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2D6A4F] hover:bg-[#23543E] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {status === "approved"
                          ? "Update Banner"
                          : "Accept & Upload Banner"}
                      </button>

                      {status !== "rejected" && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectModalRequest(reqItem);
                            setRejectReason(reqItem.rejectionReason || "");
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FDECEB] text-[#B3392E] border border-[#F7C2BE] text-[11px] font-bold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Live Details & Messaging Panel */}
        <div className="lg:col-span-5">
          {!liveSelectedRequest ? (
            <div className="bg-white rounded-2xl border border-[#E9E4DB] p-8 text-center sticky top-24">
              <MessageSquare className="w-8 h-8 text-[#B96F45] mx-auto mb-2 opacity-75" />
              <p className="text-xs font-bold text-[#292824]">
                Select a request to view details & message partner
              </p>
              <p className="text-[11px] text-[#77746E] mt-1">
                Messages sync instantly to the Partner Portal in real time.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E9E4DB] p-5 sticky top-24 flex flex-col max-h-[80vh]">
              <div className="pb-3 border-b border-[#F3EFE8]">
                <h3 className="text-sm font-bold text-[#292824]">
                  {liveSelectedRequest.title}
                </h3>
                <p className="text-[11px] text-[#77746E] mt-0.5">
                  {liveSelectedRequest.salonName} • Contact:{" "}
                  <strong className="text-[#292824]">
                    {liveSelectedRequest.contactNumber}
                  </strong>
                </p>
                {liveSelectedRequest.durationNote && (
                  <p className="text-[11px] text-[#B96F45] font-semibold mt-1">
                    Requested Duration: {liveSelectedRequest.durationNote}
                  </p>
                )}
              </div>

              <div className="flex-1 overflow-y-auto py-3 space-y-2.5 min-h-[200px]">
                {(!Array.isArray(liveSelectedRequest.messages) ||
                  liveSelectedRequest.messages.length === 0) && (
                  <div className="p-3 rounded-xl bg-[#FAF8F5] text-xs text-[#77746E]">
                    Partner submitted: &ldquo;{liveSelectedRequest.description}&rdquo;
                  </div>
                )}

                {Array.isArray(liveSelectedRequest.messages) &&
                  liveSelectedRequest.messages.map((msg, i) => {
                    const isAdmin = msg.senderRole === "admin";
                    return (
                      <div
                        key={msg.id || i}
                        className={`p-3 rounded-xl text-xs ${
                          isAdmin
                            ? "bg-[#F6ECE5] border border-[#EBD4C6] ml-6"
                            : "bg-[#FAF8F5] border border-[#E9E4DB] mr-6"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                          <span
                            className={
                              isAdmin ? "text-[#B96F45]" : "text-[#292824]"
                            }
                          >
                            {msg.senderName || (isAdmin ? "Super Admin" : "Partner")}
                          </span>
                          <span className="text-[#9A958E] font-normal">
                            {formatTimestamp(msg.sentAt)}
                          </span>
                        </div>
                        <p className="text-[#292824] whitespace-pre-wrap">
                          {msg.text}
                        </p>
                        {msg.bannerImageUrl && (
                          <img
                            src={msg.bannerImageUrl}
                            alt="Published banner"
                            className="mt-2 h-24 w-full object-cover rounded-lg"
                          />
                        )}
                      </div>
                    );
                  })}
              </div>

              <form
                onSubmit={handleSendAdminMessage}
                className="pt-3 border-t border-[#F3EFE8] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a real-time update to Partner..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
                />
                <button
                  type="submit"
                  disabled={isSendingReply || !replyText.trim()}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#B96F45] hover:bg-[#9F5935] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSendingReply ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Send
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Accept & Upload Banner Modal */}
      {approveModalRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E9E4DB] max-w-lg w-full p-6 shadow-2xl">
            <h2 className="text-base font-bold text-[#292824]">
              Accept & Publish Promotional Banner
            </h2>
            <p className="text-xs text-[#77746E] mt-1">
              Uploading a banner publishes it live to the Customer Home Slider for{" "}
              <strong>{approveModalRequest.salonName}</strong>.
            </p>

            <form onSubmit={handleApproveAndPublish} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Slider Headline *
                </label>
                <input
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Slider Subtitle
                </label>
                <input
                  type="text"
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Promotional Banner Image *
                </label>
                <div className="flex gap-2 items-center">
                  <input
                    ref={bannerFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBannerFilePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bannerFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E9E4DB] bg-[#FAF8F5] text-xs font-semibold cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#B96F45]" />
                    Choose Banner
                  </button>
                  <input
                    type="url"
                    value={bannerImageUrl}
                    onChange={(e) => {
                      setBannerImageUrl(e.target.value);
                      if (!selectedBannerFile) setBannerPreview(e.target.value);
                    }}
                    placeholder="Or paste banner image URL..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs"
                  />
                </div>
                {bannerPreview && (
                  <img
                    src={bannerPreview}
                    alt="Banner preview"
                    className="mt-2 h-28 w-full object-cover rounded-xl border border-[#E9E4DB]"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Real-time Message to Partner
                </label>
                <textarea
                  rows={2}
                  value={adminAcceptNote}
                  onChange={(e) => setAdminAcceptNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveModalRequest(null)}
                  className="px-4 py-2 rounded-xl border border-[#E9E4DB] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#23543E] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {isProcessing && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Approve & Publish Live
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModalRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl border border-[#E9E4DB] max-w-md w-full p-6 shadow-2xl">
            <h2 className="text-base font-bold text-[#292824]">
              Reject Banner Promotion Request
            </h2>
            <p className="text-xs text-[#77746E] mt-1">
              Provide a clear reason. The partner will see this message immediately.
            </p>
            <form onSubmit={handleRejectRequest} className="space-y-4 mt-4">
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting this banner request..."
                className="w-full px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModalRequest(null)}
                  className="px-4 py-2 rounded-xl border border-[#E9E4DB] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B3392E] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {isProcessing && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Reject Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

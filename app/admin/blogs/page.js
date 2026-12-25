"use client";

import React, { useState, useMemo, useRef } from "react";
import {
  BookOpen,
  Plus,
  Search,
  Edit2,
  Trash2,
  Upload,
  CheckCircle2,
  XCircle,
  Loader2,
  Users,
  Eye,
  Clock,
  Tag,
} from "lucide-react";
import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import { db, storage } from "../../../lib/firebase";
import PageHeader from "../../../components/layout/PageHeader";
import StatCard from "../../../components/ui/StatCard";
import ConfirmationModal from "../../../components/ui/ConfirmationModal";
import { useAdmin } from "../../../context/AdminContext";

const AUDIENCE_OPTIONS = [
  { value: "all", label: "Everyone (Customers & Partners)" },
  { value: "customers", label: "Customers Only" },
  { value: "partners", label: "Partners Only" },
];

const CATEGORIES = [
  "Hair Care",
  "Skin & Facial",
  "Bridal & Makeup",
  "Beard & Grooming",
  "Salon Growth",
  "Platform News",
];

function formatDate(val) {
  if (!val) return "Just now";
  const d =
    typeof val?.toDate === "function" ? val.toDate() : new Date(val);
  if (Number.isNaN(d.getTime())) return "Recently";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function BlogsManagementPage() {
  const { blogs, addToast, addLog, currentAdmin } = useAdmin();

  const [searchQuery, setSearchQuery] = useState("");
  const [audienceFilter, setAudienceFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBlog, setEditingBlog] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form fields
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Hair Care");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [targetAudience, setTargetAudience] = useState("all");
  const [readTimeMinutes, setReadTimeMinutes] = useState("3");
  const [isPublished, setIsPublished] = useState(true);
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [formError, setFormError] = useState("");

  const fileInputRef = useRef(null);

  const filteredBlogs = useMemo(() => {
    return blogs.filter((b) => {
      if (audienceFilter !== "all" && (b.targetAudience || "all") !== audienceFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        String(b.title || "").toLowerCase().includes(q) ||
        String(b.category || "").toLowerCase().includes(q) ||
        String(b.summary || "").toLowerCase().includes(q)
      );
    });
  }, [blogs, audienceFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = blogs.length;
    const published = blogs.filter((b) => b.isPublished !== false).length;
    const customerTargeted = blogs.filter(
      (b) => !b.targetAudience || b.targetAudience === "all" || b.targetAudience === "customers"
    ).length;
    const partnerTargeted = blogs.filter(
      (b) => !b.targetAudience || b.targetAudience === "all" || b.targetAudience === "partners"
    ).length;
    return { total, published, customerTargeted, partnerTargeted };
  }, [blogs]);

  const openCreateModal = () => {
    setEditingBlog(null);
    setTitle("");
    setCategory("Hair Care");
    setSummary("");
    setContent("");
    setTargetAudience("all");
    setReadTimeMinutes("3");
    setIsPublished(true);
    setCoverImageUrl("");
    setSelectedFile(null);
    setImagePreview("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (blog) => {
    setEditingBlog(blog);
    setTitle(blog.title || "");
    setCategory(blog.category || "Hair Care");
    setSummary(blog.summary || "");
    setContent(blog.content || "");
    setTargetAudience(blog.targetAudience || "all");
    setReadTimeMinutes(String(blog.readTimeMinutes || 3));
    setIsPublished(blog.isPublished !== false);
    setCoverImageUrl(blog.coverImageUrl || "");
    setSelectedFile(null);
    setImagePreview(blog.coverImageUrl || "");
    setFormError("");
    setModalOpen(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFormError("Please select a valid image file (PNG, JPG, WebP).");
      return;
    }
    setSelectedFile(file);
    setFormError("");
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result || ""));
    reader.readAsDataURL(file);
  };

  const handleSaveBlog = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError("Blog title is required.");
      return;
    }
    if (!content.trim()) {
      setFormError("Article content cannot be empty.");
      return;
    }

    setIsSaving(true);
    setFormError("");

    try {
      const blogId = editingBlog?.id || `blog_${Date.now()}`;
      let finalImageUrl = coverImageUrl.trim();

      if (selectedFile) {
        const storageRef = ref(
          storage,
          `blog_images/${blogId}/${Date.now()}_${selectedFile.name.replace(/\s+/g, "_")}`
        );
        const snap = await uploadBytesResumable(storageRef, selectedFile);
        finalImageUrl = await getDownloadURL(snap.ref);
      }

      const cleanSummary =
        summary.trim() ||
        content.trim().slice(0, 140) + (content.trim().length > 140 ? "..." : "");

      const payload = {
        id: blogId,
        title: title.trim(),
        category: category.trim() || "Hair Care",
        summary: cleanSummary,
        content: content.trim(),
        coverImageUrl: finalImageUrl,
        targetAudience,
        readTimeMinutes: Math.max(1, parseInt(readTimeMinutes, 10) || 3),
        isPublished,
        authorName: currentAdmin?.name || "The Salon Times Editorial",
        updatedAt: serverTimestamp(),
      };

      if (!editingBlog) {
        payload.createdAt = serverTimestamp();
        await setDoc(doc(db, "blogs", blogId), payload);
        await addLog(
          "BLOG_PUBLISHED",
          title.trim(),
          "Blog",
          `Created blog "${title.trim()}" for audience "${targetAudience}".`,
          "Success",
          blogId
        );
        addToast(`Blog "${title.trim()}" published to Firestore.`);
      } else {
        await updateDoc(doc(db, "blogs", blogId), payload);
        await addLog(
          "BLOG_UPDATED",
          title.trim(),
          "Blog",
          `Updated blog "${title.trim()}".`,
          "Success",
          blogId
        );
        addToast(`Blog "${title.trim()}" updated.`);
      }

      setModalOpen(false);
    } catch (err) {
      console.error("Save blog error:", err);
      setFormError(err?.message || "Failed to save blog post.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePublished = async (blog) => {
    const nextState = blog.isPublished === false;
    try {
      await updateDoc(doc(db, "blogs", blog.id), {
        isPublished: nextState,
        updatedAt: serverTimestamp(),
      });
      await addLog(
        "BLOG_VISIBILITY_CHANGED",
        blog.title || blog.id,
        "Blog",
        `Changed blog visibility to ${nextState ? "Published" : "Draft"}.`,
        "Success",
        blog.id
      );
      addToast(`"${blog.title}" marked as ${nextState ? "Published" : "Draft"}.`);
    } catch (err) {
      addToast(err?.message || "Failed to toggle blog status", "error");
    }
  };

  const handleDeleteBlog = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteDoc(doc(db, "blogs", deleteTarget.id));
      await addLog(
        "BLOG_DELETED",
        deleteTarget.title || deleteTarget.id,
        "Blog",
        `Deleted blog "${deleteTarget.title}".`,
        "Success",
        deleteTarget.id
      );
      addToast(`Deleted blog "${deleteTarget.title}".`, "warning");
      setDeleteTarget(null);
    } catch (err) {
      addToast(err?.message || "Failed to delete blog", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Blogs & Articles"
        subtitle="Publish beauty tips, salon guides, and platform announcements directly to Customer and Partner app profiles"
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B96F45] hover:bg-[#9F5935] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Blog Post
          </button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Articles"
          value={stats.total}
          icon={BookOpen}
          trend="In Firestore `blogs`"
        />
        <StatCard
          label="Published Live"
          value={stats.published}
          icon={CheckCircle2}
          trend="Visible in mobile app"
        />
        <StatCard
          label="Customer Reads"
          value={stats.customerTargeted}
          icon={Users}
          trend="Shown in Customer Profile"
        />
        <StatCard
          label="Partner Guides"
          value={stats.partnerTargeted}
          icon={Tag}
          trend="Shown in Partner Profile"
        />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#77746E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search blogs by title, category, or summary..."
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#E9E4DB] text-xs text-[#292824] focus:outline-none focus:ring-2 focus:ring-[#B96F45]/30"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#77746E]">Audience:</span>
          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E9E4DB] bg-[#FAF8F5] text-xs font-semibold text-[#292824]"
          >
            <option value="all">All Posts</option>
            <option value="customers">Customers Only</option>
            <option value="partners">Partners Only</option>
          </select>
        </div>
      </div>

      {/* Blog Cards Grid */}
      {filteredBlogs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E9E4DB] p-12 text-center">
          <BookOpen className="w-10 h-10 text-[#B96F45] mx-auto mb-3 opacity-80" />
          <h3 className="text-sm font-bold text-[#292824]">No blog articles yet</h3>
          <p className="text-xs text-[#77746E] mt-1 max-w-md mx-auto">
            Create your first article to share grooming guides, seasonal offers, or partner tips directly in the Flutter app.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBlogs.map((blog) => {
            const published = blog.isPublished !== false;
            return (
              <div
                key={blog.id}
                className="bg-white rounded-2xl border border-[#E9E4DB] overflow-hidden flex flex-col shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="h-44 bg-[#F3EFE8] relative overflow-hidden">
                  {blog.coverImageUrl ? (
                    <img
                      src={blog.coverImageUrl}
                      alt={blog.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#B96F45]/60">
                      <BookOpen className="w-10 h-10" />
                    </div>
                  )}

                  <span
                    className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      published
                        ? "bg-[#EBF5EE] text-[#2D6A4F]"
                        : "bg-[#F2EFE9] text-[#77746E]"
                    }`}
                  >
                    {published ? "Published" : "Draft"}
                  </span>

                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/65 text-white capitalize">
                    {blog.targetAudience || "all"}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#77746E] mb-1.5">
                    <span className="font-bold text-[#B96F45] uppercase tracking-wider">
                      {blog.category || "Article"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {blog.readTimeMinutes || 3} min read
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-[#292824] line-clamp-2 mb-1.5">
                    {blog.title}
                  </h3>

                  <p className="text-xs text-[#6B6760] line-clamp-3 flex-1">
                    {blog.summary || blog.content}
                  </p>

                  <div className="pt-3 mt-4 border-t border-[#F3EFE8] flex items-center justify-between">
                    <span className="text-[10px] text-[#9A958E]">
                      {formatDate(blog.createdAt)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePublished(blog)}
                        title={published ? "Unpublish" : "Publish"}
                        className="p-1.5 rounded-lg border border-[#E9E4DB] text-[#54514B] hover:bg-[#F8F6F1] cursor-pointer"
                      >
                        {published ? (
                          <XCircle className="w-3.5 h-3.5 text-[#9A6700]" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 text-[#2D6A4F]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(blog)}
                        title="Edit Blog"
                        className="p-1.5 rounded-lg border border-[#E9E4DB] text-[#54514B] hover:bg-[#F8F6F1] cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(blog)}
                        title="Delete Blog"
                        className="p-1.5 rounded-lg border border-[#F7C2BE] text-[#B3392E] hover:bg-[#FDECEB] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E9E4DB] max-w-2xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#F3EFE8]">
              <h2 className="text-base font-bold text-[#292824]">
                {editingBlog ? "Edit Blog Post" : "Create New Blog Post"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-xs font-semibold text-[#77746E] hover:text-[#292824]"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveBlog} className="space-y-4 mt-4">
              {formError && (
                <div className="p-3 rounded-xl bg-[#FDECEB] border border-[#F7C2BE] text-xs text-[#B3392E] font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Article Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 5 Monsoon Hair Care Tips from Top Stylists"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#292824] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E9E4DB] text-xs text-[#292824] bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#292824] mb-1">
                    Target Audience
                  </label>
                  <select
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E9E4DB] text-xs text-[#292824] bg-white"
                  >
                    {AUDIENCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#292824] mb-1">
                    Read Time (Mins)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={readTimeMinutes}
                    onChange={(e) => setReadTimeMinutes(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Short Summary
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Optional concise summary shown in list cards..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Full Article Content *
                </label>
                <textarea
                  rows={6}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write the full article body here..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#292824] mb-1">
                  Cover Image (Upload or Image URL)
                </label>
                <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E9E4DB] bg-[#FAF8F5] hover:bg-[#F2EFE9] text-xs font-semibold text-[#292824] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#B96F45]" />
                    Upload Image
                  </button>
                  <input
                    type="url"
                    value={coverImageUrl}
                    onChange={(e) => {
                      setCoverImageUrl(e.target.value);
                      if (!selectedFile) setImagePreview(e.target.value);
                    }}
                    placeholder="Or paste HTTPS image URL..."
                    className="flex-1 w-full px-3 py-2 rounded-xl border border-[#E9E4DB] text-xs text-[#292824]"
                  />
                </div>
                {imagePreview && (
                  <img
                    src={imagePreview}
                    alt="Cover Preview"
                    className="mt-2 h-28 w-full object-cover rounded-xl border border-[#E9E4DB]"
                  />
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#292824] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="rounded border-[#E9E4DB] text-[#B96F45]"
                />
                Publish immediately to mobile apps
              </label>

              <div className="pt-3 border-t border-[#F3EFE8] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E9E4DB] text-xs font-semibold text-[#54514B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#B96F45] hover:bg-[#9F5935] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingBlog ? "Save Changes" : "Publish Article"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteBlog}
        title="Delete Blog Article"
        message={`Are you sure you want to permanently delete "${deleteTarget?.title}"?`}
        confirmText="Delete Article"
        isLoading={isDeleting}
        type="danger"
      />
    </div>
  );
}

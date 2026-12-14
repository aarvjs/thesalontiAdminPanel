"use client";

import React, { useState, useMemo } from "react";
import { ClipboardList, Download, Info, RefreshCw } from "lucide-react";
import PageHeader from "../../../components/layout/PageHeader";
import SearchInput from "../../../components/ui/SearchInput";
import FilterDropdown from "../../../components/ui/FilterDropdown";
import Pagination from "../../../components/ui/Pagination";
import EmptyState from "../../../components/ui/EmptyState";
import { useAdmin } from "../../../context/AdminContext";
import { formatDateTime } from "../../../lib/utils";

export default function ActivityLogsPage() {
  const { logs, logsLoading, addToast } = useAdmin();

  const [search, setSearch] = useState("");
  const [resultFilter, setResultFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  const targetTypes = useMemo(() => {
    const types = Array.from(
      new Set(logs.map((l) => l.targetType).filter(Boolean))
    );
    return types;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const matchSearch =
        !q ||
        (l.action || "").toLowerCase().includes(q) ||
        (l.target || "").toLowerCase().includes(q) ||
        (l.actor || "").toLowerCase().includes(q) ||
        (l.details || "").toLowerCase().includes(q) ||
        (l.targetId || "").toLowerCase().includes(q);

      const matchResult = resultFilter === "ALL" || l.result === resultFilter;
      const matchCategory =
        categoryFilter === "ALL" || l.targetType === categoryFilter;

      return matchSearch && matchResult && matchCategory;
    });
  }, [logs, search, resultFilter, categoryFilter]);

  const totalPages = Math.ceil(filteredLogs.length / pageSize) || 1;
  const paginatedLogs = filteredLogs.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      addToast("No audit logs available to export.", "warning");
      return;
    }

    const headers = [
      "Log ID",
      "Timestamp",
      "Actor",
      "Action",
      "Target Entity",
      "Target Type",
      "Details",
      "Result",
    ];
    const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredLogs.map((l) =>
      [
        l.id,
        l.timestamp,
        l.actor,
        l.action,
        l.target,
        l.targetType,
        l.details,
        l.result,
      ]
        .map(escape)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `thesalontimes-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    addToast(
      `Exported ${filteredLogs.length} real audit log entries to CSV.`,
      "success"
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administrative Activity Logs"
        subtitle="Real-time immutable Cloud Firestore audit trail of verification decisions, feature permission changes, suspensions, and platform events."
        badge={
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F6ECE5] text-[#B96F45] border border-[#EBD4C6]">
            {logs.length} Recorded Events
          </span>
        }
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#292824] bg-white border border-[#E9E4DB] rounded-xl hover:bg-[#F8F6F1] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Audit CSV</span>
          </button>
        }
      />

      {/* Production Audit Notice */}
      <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E9E4DB] text-xs text-[#77746E] flex items-start gap-3">
        <Info className="w-5 h-5 text-[#B96F45] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold text-[#292824] block mb-0.5">
            Append-Only Firebase Audit Trail
          </span>
          All logs shown below are streamed live from the Cloud Firestore{" "}
          <code className="px-1.5 py-0.5 rounded bg-[#F0ECE4] text-[#292824] font-mono text-[11px]">
            activity_logs
          </code>{" "}
          collection. Firestore security rules enforce write-once append-only
          semantics so administrative and partner audit records cannot be edited
          or deleted.
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setCurrentPage(1);
              }}
              placeholder="Search by action, target entity, actor or description..."
            />
          </div>

          <FilterDropdown
            value={categoryFilter}
            onChange={(val) => {
              setCategoryFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Entity Types" },
              ...targetTypes.map((t) => ({ value: t, label: t })),
            ]}
          />

          <FilterDropdown
            value={resultFilter}
            onChange={(val) => {
              setResultFilter(val);
              setCurrentPage(1);
            }}
            options={[
              { value: "ALL", label: "All Audit Results" },
              { value: "Success", label: "Success" },
              { value: "Warning", label: "Warning" },
              { value: "Failed", label: "Failed" },
            ]}
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs overflow-hidden">
        {logsLoading ? (
          <div className="p-10 text-center text-xs text-[#77746E] flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#B96F45]" />
            <span>Streaming real-time activity logs from Cloud Firestore...</span>
          </div>
        ) : paginatedLogs.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={
              logs.length === 0
                ? "No Activity Logs Recorded Yet"
                : "No logs match filters"
            }
            description={
              logs.length === 0
                ? "Administrative actions such as partner verification, feature permission updates, suspensions, and partner app events will appear here automatically."
                : "Adjust your search criteria or filters to view recorded audit events."
            }
            actionLabel={logs.length === 0 ? undefined : "Reset Filters"}
            onAction={() => {
              setSearch("");
              setResultFilter("ALL");
              setCategoryFilter("ALL");
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF9F5] text-[#77746E] font-semibold border-b border-[#E9E4DB]">
                <tr>
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-4 py-3.5">Actor</th>
                  <th className="px-4 py-3.5">Action Event</th>
                  <th className="px-4 py-3.5">Target Entity</th>
                  <th className="px-4 py-3.5">Details & Notes</th>
                  <th className="px-5 py-3.5 text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EFE8]">
                {paginatedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF9F5] transition-colors">
                    <td className="px-5 py-4 whitespace-nowrap text-[#54514B]">
                      <div className="font-mono text-[#292824]">
                        {formatDateTime(log.timestamp)}
                      </div>
                      <div className="text-[10px] text-[#A09D96] font-mono mt-0.5 truncate max-w-[140px]">
                        {log.id}
                      </div>
                    </td>

                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="font-semibold text-[#292824]">
                        {log.actor}
                      </span>
                    </td>

                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F8F6F1] border border-[#E9E4DB] text-[#292824]">
                        {log.action}
                      </span>
                    </td>

                    <td className="px-4 py-4">
                      <span className="font-semibold text-[#292824] block">
                        {log.target}
                      </span>
                      <span className="text-[10px] text-[#77746E]">
                        {log.targetType}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-[#54514B] max-w-sm">
                      {log.details}
                    </td>

                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          log.result === "Success"
                            ? "bg-[#EBF5EE] text-[#2D6A4F] border border-[#C6E2D0]"
                            : log.result === "Warning"
                            ? "bg-[#FEF6E9] text-[#9A6700] border border-[#F7E1B5]"
                            : "bg-[#FDECEB] text-[#B3392E] border border-[#F7C2BE]"
                        }`}
                      >
                        {log.result === "Success"
                          ? "● Success"
                          : log.result === "Warning"
                          ? "▲ Warning"
                          : "✕ Failed"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          totalItems={filteredLogs.length}
          pageSize={pageSize}
        />
      </div>
    </div>
  );
}

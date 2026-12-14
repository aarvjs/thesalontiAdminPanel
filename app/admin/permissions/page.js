"use client";

import React, { useState, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Info, CheckCheck, ShieldOff, RefreshCw, ShieldCheck } from "lucide-react";
import PageHeader from "../../../components/layout/PageHeader";
import ToggleSwitch from "../../../components/ui/ToggleSwitch";
import StatusBadge from "../../../components/ui/StatusBadge";
import SearchInput from "../../../components/ui/SearchInput";
import EmptyState from "../../../components/ui/EmptyState";
import ConfirmationModal from "../../../components/ui/ConfirmationModal";
import {
  FEATURE_MODULES,
  normalizeEnabledFeatures,
} from "../../../lib/constants";
import { useAdmin } from "../../../context/AdminContext";

function PartnerPermissionsEditor({ currentPartner, onSave, addToast }) {
  const savedPermissions = useMemo(
    () => normalizeEnabledFeatures(currentPartner.enabledFeatures),
    [currentPartner.enabledFeatures]
  );

  // null means no local edits — mirror live Firestore permissions directly
  const [draftOverrides, setDraftOverrides] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const draftPermissions = draftOverrides || savedPermissions;

  const hasUnsavedChanges = useMemo(() => {
    if (!draftOverrides) return false;
    return FEATURE_MODULES.some(
      (mod) => Boolean(draftOverrides[mod.key]) !== Boolean(savedPermissions[mod.key])
    );
  }, [draftOverrides, savedPermissions]);

  const [modalState, setModalState] = useState({
    isOpen: false,
    featureKey: null,
    featureName: null,
  });

  const handleToggle = (key, featureName) => {
    const isCurrentlyEnabled = Boolean(draftPermissions[key]);

    if (
      isCurrentlyEnabled &&
      (key === "branchManagement" ||
        key === "homeService" ||
        key === "bookingManagement")
    ) {
      setModalState({
        isOpen: true,
        featureKey: key,
        featureName,
      });
      return;
    }

    setDraftOverrides({
      ...draftPermissions,
      [key]: !isCurrentlyEnabled,
    });
  };

  const handleConfirmDisable = () => {
    if (modalState.featureKey) {
      setDraftOverrides({
        ...draftPermissions,
        [modalState.featureKey]: false,
      });
    }
  };

  const handleEnableAll = () => {
    const allOn = {};
    for (const mod of FEATURE_MODULES) {
      allOn[mod.key] = true;
    }
    setDraftOverrides(allOn);
  };

  const handleDisableAll = () => {
    const allOff = {};
    for (const mod of FEATURE_MODULES) {
      allOff[mod.key] = false;
    }
    setDraftOverrides(allOff);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSave(currentPartner.id, draftPermissions);
      setDraftOverrides(null);
    } catch {
      // Toast error handled by AdminContext
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setDraftOverrides(null);
    addToast("Reverted unsaved permission changes.", "info");
  };

  const enabledCount = FEATURE_MODULES.filter(
    (m) => Boolean(draftPermissions[m.key])
  ).length;

  return (
    <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs p-6 space-y-6">
      {/* Partner Metadata Strip */}
      <div className="pb-5 border-b border-[#E9E4DB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#B96F45]">
            Configuring Live App Access For
          </span>
          <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
            <h2 className="text-lg font-serif font-bold text-[#292824]">
              {currentPartner.businessName}
            </h2>
            <StatusBadge status={currentPartner.accountStatus} size="sm" />
          </div>
          <p className="text-xs text-[#77746E] mt-1">
            Owner: <strong className="text-[#292824]">{currentPartner.name}</strong> •{" "}
            {enabledCount}/{FEATURE_MODULES.length} features active
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
          {hasUnsavedChanges && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FEF6E9] text-[#9A6700] border border-[#F7E1B5]">
              ● Unsaved Changes
            </span>
          )}
          <button
            type="button"
            onClick={handleEnableAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#2D6A4F] bg-[#EBF5EE] border border-[#C6E2D0] rounded-lg hover:bg-[#DCEDE2] transition-colors cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Enable All</span>
          </button>
          <button
            type="button"
            onClick={handleDisableAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#B3392E] bg-[#FDECEB] border border-[#F7C2BE] rounded-lg hover:bg-[#FADBD8] transition-colors cursor-pointer"
          >
            <ShieldOff className="w-3.5 h-3.5" />
            <span>Disable All</span>
          </button>
        </div>
      </div>

      {currentPartner.accountStatus === "Suspended" && (
        <div className="p-3.5 rounded-xl bg-[#FDECEB] border border-[#F7C2BE] text-xs text-[#B3392E]">
          <strong>Account Suspended:</strong> This partner&apos;s app is currently locked due to account suspension
          {currentPartner.suspensionReason ? ` (${currentPartner.suspensionReason})` : ""}. You can still adjust module permissions for when they are reactivated.
        </div>
      )}

      {/* Module Toggles List */}
      <div className="divide-y divide-[#F3EFE8]">
        {FEATURE_MODULES.map((module) => {
          const isEnabled = Boolean(draftPermissions[module.key]);

          return (
            <div
              key={module.key}
              className="py-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="max-w-md">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-[#292824]">
                    {module.name}
                  </h4>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F8F6F1] border border-[#E9E4DB] text-[#77746E]">
                    {module.category}
                  </span>
                </div>
                <p className="text-xs text-[#77746E] mt-1 leading-relaxed">
                  {module.description}
                </p>
              </div>

              <div className="shrink-0 flex items-center gap-3">
                <span
                  className={`text-xs font-bold ${
                    isEnabled ? "text-[#2D6A4F]" : "text-[#B3392E]"
                  }`}
                >
                  {isEnabled ? "Enabled" : "Disabled"}
                </span>
                <ToggleSwitch
                  id={`perm-${module.key}`}
                  enabled={isEnabled}
                  onChange={() => handleToggle(module.key, module.name)}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Save Button */}
      <div className="pt-4 border-t border-[#F3EFE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs text-[#77746E]">
          {hasUnsavedChanges
            ? "Click 'Save Changes' to push these permission updates to Cloud Firestore and the Partner App immediately."
            : "All partner permissions are synced live with Cloud Firestore."}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!hasUnsavedChanges || isSaving}
            onClick={handleReset}
            className="px-3 py-2 text-xs font-medium text-[#292824] bg-white border border-[#E9E4DB] rounded-lg hover:bg-[#F8F6F1] transition-colors disabled:opacity-40 cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            disabled={!hasUnsavedChanges || isSaving}
            onClick={handleSave}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#B96F45] hover:bg-[#9F5935] rounded-lg shadow-sm transition-colors disabled:opacity-40 cursor-pointer inline-flex items-center gap-1.5"
          >
            {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            <span>{isSaving ? "Saving to Firebase..." : "Save Changes"}</span>
          </button>
        </div>
      </div>

      {/* Disabling Major Module Confirmation Dialog */}
      <ConfirmationModal
        isOpen={modalState.isOpen}
        onClose={() =>
          setModalState({ isOpen: false, featureKey: null, featureName: null })
        }
        onConfirm={handleConfirmDisable}
        type="warning"
        title={`Disable ${modalState.featureName}?`}
        message={`Disabling this core module will immediately hide and lock it in ${currentPartner?.name}'s Partner App after saving. No existing branch or booking data will be deleted.`}
        confirmText="Yes, Disable Feature"
        cancelText="Keep Enabled"
      />
    </div>
  );
}

function PermissionsContent() {
  const searchParams = useSearchParams();
  const preselectedPartnerId = searchParams?.get("partner");

  const { partners, partnersLoading, savePartnerPermissions, addToast } =
    useAdmin();

  const [partnerSearch, setPartnerSearch] = useState("");
  const [manualPartnerId, setManualPartnerId] = useState(null);

  const selectedPartnerId =
    manualPartnerId || preselectedPartnerId || partners[0]?.id || "";

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.businessName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
    );
  }, [partners, partnerSearch]);

  const currentPartner =
    partners.find((p) => p.id === selectedPartnerId) ||
    filteredPartners[0] ||
    partners[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Partner Feature Permissions"
        subtitle="Enable or disable live app modules for any partner directly through Cloud Firestore."
      />

      {/* Security & Real-Time Sync Notice */}
      <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E9E4DB] text-xs text-[#77746E] flex items-start gap-3">
        <Info className="w-5 h-5 text-[#B96F45] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-bold text-[#292824] block mb-0.5">
            Real-Time Firebase Feature Control
          </span>
          Changes saved here update the partner&apos;s Cloud Firestore profile in
          real time and immediately lock or unlock those modules inside The
          Salon Times Partner App without needing an app restart. Disabling a
          module preserves all underlying salons, services, and booking history.
        </div>
      </div>

      {partnersLoading ? (
        <div className="bg-white rounded-2xl border border-[#E9E4DB] p-12 text-center text-xs text-[#77746E] flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-[#B96F45]" />
          <span>Loading partner accounts from Cloud Firestore...</span>
        </div>
      ) : partners.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E9E4DB] shadow-xs">
          <EmptyState
            icon={ShieldCheck}
            title="No Partners Found in Firebase"
            description="Registered partners from the Flutter app will appear here automatically so you can manage their feature permissions."
          />
        </div>
      ) : (
        /* 2-Column Workspace: Left Partner Picker, Right Permissions Grid */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Partner Selector List */}
          <div className="bg-white rounded-2xl border border-[#E9E4DB] p-4 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#77746E] px-1">
              Select Salon Partner ({filteredPartners.length}/{partners.length})
            </h3>

            <SearchInput
              value={partnerSearch}
              onChange={setPartnerSearch}
              placeholder="Search partner or salon..."
            />

            <div className="space-y-1.5 max-h-[560px] overflow-y-auto">
              {filteredPartners.map((partner) => {
                const isSelected = partner.id === currentPartner?.id;
                const normalized = normalizeEnabledFeatures(
                  partner.enabledFeatures
                );
                const activeCount = FEATURE_MODULES.filter(
                  (m) => normalized[m.key]
                ).length;

                return (
                  <button
                    key={partner.id}
                    type="button"
                    onClick={() => setManualPartnerId(partner.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#F6ECE5] border-[#EBD4C6] shadow-xs"
                        : "bg-white border-transparent hover:bg-[#FAF9F5] hover:border-[#E9E4DB]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-[#292824] truncate">
                        {partner.name}
                      </span>
                      <StatusBadge
                        status={
                          partner.accountStatus === "Suspended"
                            ? "Suspended"
                            : partner.verificationStatus
                        }
                        size="sm"
                        showDot={false}
                      />
                    </div>
                    <p className="text-[11px] text-[#77746E] truncate mt-0.5">
                      {partner.businessName}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-[#77746E]">
                      <span className="font-mono truncate max-w-[140px]">
                        {partner.city} • {partner.phone || partner.id}
                      </span>
                      <span className="font-semibold text-[#B96F45] shrink-0">
                        {activeCount}/{FEATURE_MODULES.length} modules
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Keyed Editor */}
          <div className="lg:col-span-2">
            {currentPartner ? (
              <PartnerPermissionsEditor
                key={currentPartner.id}
                currentPartner={currentPartner}
                onSave={savePartnerPermissions}
                addToast={addToast}
              />
            ) : (
              <div className="p-8 text-center text-xs text-[#77746E] bg-white rounded-2xl border border-[#E9E4DB]">
                No partner selected.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FeaturePermissionsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-[#77746E]">
          Loading feature permissions console...
        </div>
      }
    >
      <PermissionsContent />
    </Suspense>
  );
}

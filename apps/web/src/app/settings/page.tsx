"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  User,
  Shield,
  Building2,
  CheckCircle2,
  AlertCircle,
  Lock,
  Check,
  Loader2,
  ArrowRight,
  LogOut,
} from "lucide-react";
import { AppShell } from "../../components/layout/AppShell";
import { Button } from "../../components/ui/button";
import { useAuth } from "../../hooks/useAuth";
import { updateProfile, changePassword, switchUniversity } from "../../lib/dashboard/client";
import { cn } from "../../lib/utils";

type SettingsTab = "profile" | "memberships" | "security";

export default function SettingsPage() {
  const { user, principal, memberships, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  // Profile Form State
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [bio, setBio] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Password Form State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // University Switching State
  const [switchingUniversityId, setSwitchingUniversityId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || "");
      setPhone(user.phone || "");
    }
  }, [user]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMessage(null);
    setProfileSaving(true);

    try {
      await updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        bio: bio.trim() || null,
      });
      setProfileMessage({ type: "success", text: "Profile updated successfully." });
    } catch (err: any) {
      setProfileMessage({ type: "error", text: err.message || "Failed to update profile." });
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMessage(null);

    if (newPassword.length < 8) {
      setPasswordMessage({ type: "error", text: "New password must be at least 8 characters long." });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: "error", text: "New password confirmation does not match." });
      return;
    }

    setPasswordSaving(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setPasswordMessage({ type: "success", text: "Password changed successfully." });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setPasswordMessage({ type: "error", text: err.message || "Failed to change password." });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSwitchUniversity = async (universityId: string) => {
    if (universityId === principal?.activeUniversityId) return;

    try {
      setSwitchingUniversityId(universityId);
      await switchUniversity(universityId);
      window.location.reload();
    } catch (err) {
      console.error("Failed to switch university:", err);
      setSwitchingUniversityId(null);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      window.location.href = "/login";
    } catch {
      window.location.href = "/login";
    }
  };

  const activeMembership =
    memberships.find((m) => m.universityId === principal?.activeUniversityId) || memberships[0];

  return (
    <AppShell title="Account Settings">
      <div className="space-y-8">
        {/* Page Header */}
        <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,42,53,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-ef-sage text-ef-teal flex items-center justify-center font-display font-bold text-2xl border-2 border-ef-border shrink-0 shadow-xs">
              {user?.fullName?.[0]?.toUpperCase() ?? "U"}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-xl sm:text-2xl text-ef-text tracking-tight">
                  {user?.fullName || "My Account"}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-ef-sage text-ef-sageFg border border-ef-border/50">
                  {principal?.roles?.[0] || "Student"}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-ef-textMuted">
                {user?.email} • {activeMembership?.university?.name || "Campus Member"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleLogout} className="text-ef-danger hover:bg-ef-dangerBg">
              <LogOut className="w-4 h-4 mr-1.5" />
              Sign Out
            </Button>
          </div>
        </div>

        {(principal?.roles?.includes("SUPERADMIN") || principal?.roles?.includes("UNIVERSITY_ADMIN")) && (
          <Link
            href="/institution"
            className="flex items-center justify-between gap-3 rounded-[16px] border border-ef-border bg-ef-surface p-4 text-ef-text hover:bg-ef-surfaceSecondary focus-visible:outline-2 focus-visible:outline-ef-focus"
          >
            <span>
              <strong className="block text-sm">Institution Setup</strong>
              <span className="block text-xs text-ef-textMuted">Manage campuses, departments and member invitations.</span>
            </span>
            <ArrowRight className="h-4 w-4 text-ef-teal" />
          </Link>
        )}

        {/* Tab Navigation & Content Container */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Settings Sidebar Tabs */}
          <div className="lg:col-span-1 space-y-1 bg-ef-surface border border-ef-border p-2 rounded-[16px] shadow-[0_2px_8px_rgba(32,42,53,0.04)] h-fit">
            <button
              onClick={() => setActiveTab("profile")}
              className={cn(
                "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[12px] text-xs font-semibold transition-all text-left",
                activeTab === "profile"
                  ? "bg-ef-sidebarActive text-ef-sidebarActiveText shadow-xs"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary",
              )}
            >
              <User className="w-4 h-4" />
              <span>Personal Profile</span>
            </button>

            <button
              onClick={() => setActiveTab("memberships")}
              className={cn(
                "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[12px] text-xs font-semibold transition-all text-left",
                activeTab === "memberships"
                  ? "bg-ef-sidebarActive text-ef-sidebarActiveText shadow-xs"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary",
              )}
            >
              <Building2 className="w-4 h-4" />
              <div className="flex items-center justify-between w-full">
                <span>Memberships</span>
                {memberships.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-ef-surfaceSecondary text-ef-textMuted border border-ef-border">
                    {memberships.length}
                  </span>
                )}
              </div>
            </button>

            <button
              onClick={() => setActiveTab("security")}
              className={cn(
                "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[12px] text-xs font-semibold transition-all text-left",
                activeTab === "security"
                  ? "bg-ef-sidebarActive text-ef-sidebarActiveText shadow-xs"
                  : "text-ef-textMuted hover:text-ef-text hover:bg-ef-surfaceSecondary",
              )}
            >
              <Shield className="w-4 h-4" />
              <span>Security & Password</span>
            </button>
          </div>

          {/* Main Settings Panel Content */}
          <div className="lg:col-span-3">
            {/* 1. PERSONAL PROFILE TAB */}
            {activeTab === "profile" && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,42,53,0.04)] space-y-6">
                <div>
                  <h3 className="font-display font-bold text-lg text-ef-text">
                    Personal Information
                  </h3>
                  <p className="text-xs text-ef-textMuted mt-1">
                    Manage your self-editable profile details and university identity.
                  </p>
                </div>

                {profileMessage && (
                  <div
                    className={cn(
                      "p-3.5 rounded-[12px] text-xs flex items-center gap-2",
                      profileMessage.type === "success"
                        ? "bg-ef-sage text-ef-sageFg border border-ef-sageFg/20"
                        : "bg-ef-dangerBg text-ef-danger border border-ef-danger/20",
                    )}
                  >
                    {profileMessage.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{profileMessage.text}</span>
                  </div>
                )}

                <form onSubmit={handleProfileSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Full Name (Editable) */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-ef-text">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                        className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surface border border-ef-controlBorder text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                      />
                    </div>

                    {/* Phone Number (Editable) */}
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-ef-text">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91..."
                        className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surface border border-ef-controlBorder text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                      />
                    </div>
                  </div>

                  {/* University Email (Institution Controlled) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-ef-text">
                        University Email Address
                      </label>
                      <span className="text-[11px] font-medium text-ef-teal flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        Institution Verified
                      </span>
                    </div>
                    <input
                      type="email"
                      value={user?.email || ""}
                      disabled
                      className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surfaceSecondary border border-ef-border text-sm text-ef-textMuted cursor-not-allowed"
                    />
                    <p className="text-[11px] text-ef-textMuted">
                      Institution email is bound to your university registrar account and cannot be modified self-service.
                    </p>
                  </div>

                  {/* Bio (Editable) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-ef-text">
                      Biography / Research Interests
                    </label>
                    <textarea
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      rows={3}
                      placeholder="Share a brief introduction about your campus activities or academic interests..."
                      className="w-full p-3 rounded-[10px] bg-ef-surface border border-ef-controlBorder text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                    />
                  </div>

                  {/* Institutional Affiliations Read-only */}
                  <div className="p-4 rounded-[12px] bg-ef-surfaceSecondary border border-ef-border space-y-2">
                    <div className="text-xs font-bold text-ef-text uppercase tracking-wider">
                      University Affiliations & Roles
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-full bg-ef-sage text-ef-sageFg font-semibold">
                        Campus: {activeMembership?.campus?.name || "Main Campus"}
                      </span>
                      {activeMembership?.department && (
                        <span className="px-2.5 py-1 rounded-full bg-ef-blue text-ef-blueFg font-semibold">
                          Dept: {activeMembership.department.name}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-full bg-ef-lavender text-ef-lavenderFg font-semibold">
                        Role: {principal?.roles?.[0] || "Student"}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Button type="submit" variant="primary" isLoading={profileSaving}>
                      Save Changes
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {/* 2. UNIVERSITY MEMBERSHIPS TAB */}
            {activeTab === "memberships" && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,42,53,0.04)] space-y-6">
                <div>
                  <h3 className="font-display font-bold text-lg text-ef-text">
                    University Memberships
                  </h3>
                  <p className="text-xs text-ef-textMuted mt-1">
                    View verified campus affiliations and seamlessly switch your active university workspace.
                  </p>
                </div>

                <div className="space-y-4 pt-2">
                  {memberships.map((m) => {
                    const isCurrent = m.universityId === principal?.activeUniversityId;
                    const isSwitching = switchingUniversityId === m.universityId;

                    return (
                      <div
                        key={m.id}
                        className={cn(
                          "p-5 rounded-[16px] border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all",
                          isCurrent
                            ? "border-ef-teal bg-ef-sage/20 shadow-xs"
                            : "border-ef-border bg-ef-surface hover:border-ef-controlBorder",
                        )}
                      >
                        <div className="flex items-start gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-ef-surfaceSecondary border border-ef-border flex items-center justify-center text-ef-teal shrink-0 mt-0.5">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-display font-bold text-sm text-ef-text">
                                {m.university?.name}
                              </span>
                              {isCurrent && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-ef-teal text-white">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-ef-textMuted">
                              Campus: {m.campus?.name || "Main Campus"} • Department: {m.department?.name || "General"}
                            </div>
                            <div className="text-[11px] text-ef-textMuted flex items-center gap-2 pt-0.5">
                              <span>Status: <strong className="text-ef-sageFg">{m.membershipStatus}</strong></span>
                              <span>•</span>
                              <span>Role: <strong>{m.roles?.[0]?.role?.name || "Member"}</strong></span>
                            </div>
                          </div>
                        </div>

                        <div>
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ef-teal px-3 py-1.5 rounded-[10px] bg-ef-sage">
                              <Check className="w-3.5 h-3.5" />
                              Current Workspace
                            </span>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              isLoading={isSwitching}
                              onClick={() => handleSwitchUniversity(m.universityId)}
                            >
                              Switch to this Campus
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. SECURITY & PASSWORD TAB */}
            {activeTab === "security" && (
              <div className="bg-ef-surface border border-ef-border rounded-[18px] p-6 sm:p-8 shadow-[0_2px_8px_rgba(32,42,53,0.04)] space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-ef-border">
                  <div>
                    <h3 className="font-display font-bold text-lg text-ef-text">
                      Account Security &amp; Connected Sign-In
                    </h3>
                    <p className="text-xs text-ef-textMuted mt-1">
                      Manage Google OAuth sign-in linking, password configuration, and session security.
                    </p>
                  </div>
                  <Link href="/settings/security">
                    <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="w-3.5 h-3.5" />}>
                      Manage Google &amp; Sign-In Methods
                    </Button>
                  </Link>
                </div>

                {passwordMessage && (
                  <div
                    className={cn(
                      "p-3.5 rounded-[12px] text-xs flex items-center gap-2",
                      passwordMessage.type === "success"
                        ? "bg-ef-sage text-ef-sageFg border border-ef-sageFg/20"
                        : "bg-ef-dangerBg text-ef-danger border border-ef-danger/20",
                    )}
                  >
                    {passwordMessage.type === "success" ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{passwordMessage.text}</span>
                  </div>
                )}

                <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-ef-text">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      placeholder="Enter existing password"
                      className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surface border border-ef-controlBorder text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-ef-text">
                      New Password (minimum 8 characters)
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      placeholder="Enter new strong password"
                      className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surface border border-ef-controlBorder text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-ef-text">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      placeholder="Repeat new password"
                      className="w-full h-11 px-3.5 rounded-[10px] bg-ef-surface border border-ef-controlBorder text-sm text-ef-text focus:outline-none focus:border-ef-teal"
                    />
                  </div>

                  <div className="pt-2">
                    <Button type="submit" variant="primary" isLoading={passwordSaving}>
                      <Lock className="w-4 h-4 mr-1.5" />
                      Update Password
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthBrandPanel } from "../../../components/auth/AuthBrandPanel";
import { OtpFlow } from "../../../components/auth/OtpFlow";
import { ToastProvider } from "../../../components/ui/toast";
import { TooltipProvider } from "../../../components/ui/tooltip";

export default function ManagementForgotPasswordPage() {
  const router = useRouter();

  return (
    <TooltipProvider>
      <ToastProvider>
        <div className="min-h-screen w-full bg-white text-[#181818] flex flex-col justify-between">
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-full">
            <div className="lg:col-span-7 hidden lg:block">
              <AuthBrandPanel />
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-16 bg-white">
              <div className="flex items-center justify-between pb-6">
                <Link
                  href="/management/login"
                  className="text-xs font-medium text-[#555555] hover:text-black"
                >
                  ← Back to Institutional Sign In
                </Link>
                <Link href="/" className="text-xs font-medium text-[#555555] hover:text-black">
                  Product Website
                </Link>
              </div>

              <div className="mx-auto w-full max-w-sm sm:max-w-md space-y-6 my-auto py-6">
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                    Account Recovery
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-normal tracking-[-0.03em] text-black">
                    Recover access with Email OTP
                  </h1>
                  <p className="text-xs sm:text-sm text-[#555555] leading-relaxed">
                    Verify your email with a one-time passcode to sign in cleanly, then update your
                    password inside{" "}
                    <Link href="/settings/security" className="text-black underline">
                      Account Security
                    </Link>
                    .
                  </p>
                </div>

                <OtpFlow
                  onBackToPassword={() => router.push("/management/login")}
                  onSuccess={() => router.push("/management/select-workspace")}
                />
              </div>

              <div className="pt-6 border-t border-[#E5E5E5] text-center text-xs text-[#555555]">
                Secure EventFlow identity recovery
              </div>
            </div>
          </div>
        </div>
      </ToastProvider>
    </TooltipProvider>
  );
}

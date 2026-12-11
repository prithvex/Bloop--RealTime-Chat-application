"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import {
  Mail,
  KeyRound,
  ArrowRight,
  Sparkles,
  MessageCircle,
  RefreshCw,
  CheckCircle2,
  Sun,
  Moon,
  ShieldCheck,
  Zap,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, user, requestLoginCode, submitOtpCode, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [statusMsg, setStatusMsg] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [countdown, setCountdown] = useState(0);

  // Rate limit countdown effect
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // If already authenticated, redirect to chat
  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      router.push("/chat");
    }
  }, [isAuthenticated, isLoading, router]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes("@")) {
      setStatusMsg({ type: "error", text: "Please enter a valid email address." });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    try {
      const message = await requestLoginCode(email.trim().toLowerCase());
      setStatusMsg({ type: "success", text: message || "6-digit OTP code sent to your email!" });
      setStep("otp");
      setCountdown(60);
    } catch (err: unknown) {
      const error = err as Error;
      setStatusMsg({
        type: "error",
        text: error.message || "Failed to send code. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 6) {
      setStatusMsg({ type: "error", text: "Please enter the 6-digit OTP code." });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    try {
      await submitOtpCode(email.trim().toLowerCase(), otp.trim());
      router.push("/chat");
    } catch (err: unknown) {
      const error = err as Error;
      setStatusMsg({
        type: "error",
        text: error.message || "Invalid or expired code. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[var(--bg-primary)] text-[var(--text-main)] flex flex-col justify-between selection:bg-[#8B5CF6] selection:text-white relative overflow-hidden transition-colors duration-200">
      {/* Background Ambience Glow */}
      <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[650px] h-[350px] bg-gradient-to-b from-[#8B5CF6]/15 to-transparent blur-3xl pointer-events-none rounded-full" />
      <div className="absolute bottom-[-10%] right-[-5%] w-[400px] h-[400px] bg-[#A7F3D0]/10 blur-[130px] pointer-events-none rounded-full" />

      {/* Header */}
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#8B5CF6] to-[#A7F3D0] text-black flex items-center justify-center font-black tracking-tight text-xl shadow-[0_0_20px_rgba(139,92,246,0.35)]">
            b
          </div>
          <span className="text-xl font-bold tracking-tight text-[var(--text-main)] flex items-center gap-1.5">
            bloop
            <span className="w-2 h-2 rounded-full bg-[#A7F3D0] animate-pulse"></span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
            className="p-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-[#8B5CF6] text-[var(--text-secondary)] hover:text-[#8B5CF6] transition-colors cursor-pointer"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <span className="text-xs uppercase font-semibold tracking-wider text-[var(--accent-mint-text)] px-3 py-1 rounded-full border border-[#A7F3D0]/30 bg-[#A7F3D0]/10 hidden sm:inline-block">
            Microservices Online
          </span>
        </div>
      </header>

      {/* Main Hero & Auth Card */}
      <div className="w-full max-w-md mx-auto px-6 py-8 flex-1 flex flex-col justify-center z-10">
        {/* Card Frame */}
        <div className="bg-[var(--bg-secondary)] border border-[var(--border-subtle)] rounded-3xl p-8 shadow-2xl relative">
          {/* Top Violet Accent Line */}
          <div className="absolute top-0 left-8 right-8 h-[2px] bg-gradient-to-r from-transparent via-[#8B5CF6] to-transparent opacity-90" />

          {/* Heading */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 text-[#8B5CF6] text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Passwordless Access</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-[var(--text-main)] mb-2">
              {step === "email" ? "Sign in to Bloop" : "Enter Verification Code"}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {step === "email"
                ? "Enter your email to receive an instant 6-digit authentication code."
                : `We dispatched a 6-digit login code to ${email}`}
            </p>
          </div>

          {/* Status Alert Banner */}
          {statusMsg && (
            <div
              className={`mb-6 p-3.5 rounded-2xl text-xs flex items-center gap-2.5 transition-all ${
                statusMsg.type === "error"
                  ? "bg-red-500/10 border border-[#F87171]/40 text-[#F87171]"
                  : "bg-emerald-500/10 border border-[#A7F3D0]/40 text-[#A7F3D0]"
              }`}
            >
              {statusMsg.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#A7F3D0] shrink-0" />
              ) : null}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Form */}
          {step === "email" ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full pl-11 pr-4 py-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#8B5CF6] transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-4 bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-semibold rounded-2xl text-sm flex items-center justify-center gap-2 transition-all duration-200 violet-glow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Dispatching Code...</span>
                  </>
                ) : (
                  <>
                    <span>Continue with Email</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  6-Digit Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    autoFocus
                    className="w-full pl-11 pr-4 py-3 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl text-base tracking-widest text-center font-mono text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#8B5CF6] transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] hover:from-[#7C3AED] hover:to-[#6D28D9] text-white font-bold rounded-2xl text-sm flex items-center justify-center gap-2 transition-all duration-200 violet-glow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Bloop</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setStatusMsg(null);
                  }}
                  className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  ← Change Email
                </button>

                <button
                  type="button"
                  disabled={countdown > 0 || submitting}
                  onClick={handleSendOtp}
                  className="text-xs text-[#8B5CF6] hover:text-[#7C3AED] disabled:text-[var(--text-muted)] transition-colors cursor-pointer disabled:cursor-not-allowed font-medium"
                >
                  {countdown > 0 ? `Resend in ${countdown}s` : "Resend code"}
                </button>
              </div>
            </form>
          )}

          {/* Quick Active Session Shortcut */}
          {isAuthenticated && user && (
            <div className="mt-6 pt-6 border-t border-[var(--border-subtle)] text-center">
              <button
                onClick={() => router.push("/chat")}
                className="text-xs text-[#8B5CF6] hover:underline flex items-center justify-center gap-1.5 mx-auto font-medium"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#8B5CF6]" />
                <span>Continue as {user.name} ({user.email})</span>
              </button>
            </div>
          )}
        </div>

        {/* Feature Badges */}
        <div className="grid grid-cols-3 gap-3 mt-8 text-center">
          <div className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
            <div className="w-2 h-2 rounded-full bg-[#8B5CF6] mx-auto mb-1.5" />
            <span className="text-[11px] font-semibold text-[var(--text-main)] block">Midnight Navy</span>
            <span className="text-[10px] text-[var(--text-secondary)]">Electric violet</span>
          </div>

          <div className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
            <div className="w-2 h-2 rounded-full bg-[#A7F3D0] mx-auto mb-1.5" />
            <span className="text-[11px] font-semibold text-[var(--text-main)] block">Real-Time Sync</span>
            <span className="text-[10px] text-[var(--text-secondary)]">Microservice API</span>
          </div>

          <div className="p-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
            <div className="w-2 h-2 rounded-full bg-[#6EE7B7] mx-auto mb-1.5" />
            <span className="text-[11px] font-semibold text-[var(--text-main)] block">Media Sharing</span>
            <span className="text-[10px] text-[var(--text-secondary)]">Cloudinary CDN</span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto px-6 py-6 text-center text-xs text-[var(--text-secondary)] z-10 flex items-center justify-between border-t border-[var(--border-subtle)]">
        <span>© 2026 Bloop — Modern Real-Time Chat</span>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#A7F3D0]"></span>
          <span>Encrypted Session</span>
        </div>
      </footer>
    </main>
  );
}

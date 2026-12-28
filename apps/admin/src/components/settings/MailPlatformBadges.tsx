"use client";

import React from "react";
import Image from "next/image";
import { getInitials } from "@/lib/analytics";

export type DetectedPlatform =
  "gmail" | "outlook" | "yahoo" | "icloud" | "svce" | "buildx" | "custom";

export function detectEmailPlatform(email?: string | null): DetectedPlatform {
  const domain = (email ?? "").trim().toLowerCase().split("@")[1] ?? "";
  if (domain === "gmail.com" || domain === "googlemail.com") return "gmail";
  if (domain === "outlook.com" || domain === "hotmail.com" || domain === "live.com")
    return "outlook";
  if (domain.includes("yahoo.")) return "yahoo";
  if (domain === "icloud.com" || domain === "me.com") return "icloud";
  if (domain === "svce.edu.in" || domain === "svce.ac.in") return "svce";
  if (domain.endsWith("buildxsvce.me")) return "buildx";
  return "custom";
}

export function BuildXBrandMark({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src="/assets/brand_buildx_x_mark.png"
      alt="Build-X"
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
    />
  );
}

export function MailPlatformIcon({
  platform,
  className = "h-4 w-4",
}: {
  platform: DetectedPlatform | string;
  className?: string;
}) {
  switch (platform) {
    case "buildx":
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-md bg-white p-[1.5px] ring-1 ring-blue-100 ${className}`}
          title="Build-X Mail"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/brand_buildx_x_mark.png"
            alt="Build-X"
            className="h-full w-full object-contain"
          />
        </span>
      );
    case "gmail":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-label="Gmail">
          <rect width="24" height="24" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.2" />
          <path d="M4.5 8.2V16.6C4.5 17.37 5.13 18 5.9 18H7.8V11.3L4.5 8.8V8.2Z" fill="#4285F4" />
          <path
            d="M19.5 8.2V16.6C19.5 17.37 18.87 18 18.1 18H16.2V11.3L19.5 8.8V8.2Z"
            fill="#34A853"
          />
          <path
            d="M16.2 6.5V11.3L19.5 8.8V7.5C19.5 6.3 18.13 5.62 17.17 6.34L16.2 6.5Z"
            fill="#FBBC04"
          />
          <path d="M7.8 11.3V6.5L12 9.65L16.2 6.5V11.3L12 14.45L7.8 11.3Z" fill="#EA4335" />
          <path d="M4.5 7.5V8.8L7.8 11.3V6.5L6.83 6.34C5.87 5.62 4.5 6.3 4.5 7.5Z" fill="#C5221F" />
        </svg>
      );
    case "outlook":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-label="Microsoft Outlook">
          <rect width="24" height="24" rx="6" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1" />
          <rect x="8.5" y="6" width="11" height="12" rx="1.8" fill="#28A8EA" />
          <path
            d="M8.5 9.2L14 12.8L19.5 9.2V16.2C19.5 17.2 18.7 18 17.7 18H10.3C9.3 18 8.5 17.2 8.5 16.2V9.2Z"
            fill="#0078D4"
          />
          <rect x="4.2" y="8" width="7.6" height="8" rx="1.5" fill="#0364B8" />
          <circle cx="8" cy="12" r="2.1" stroke="#FFFFFF" strokeWidth="1.4" fill="none" />
        </svg>
      );
    case "yahoo":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-label="Yahoo Mail">
          <rect width="24" height="24" rx="6" fill="#6001D2" />
          <path
            d="M6.8 7.5L10.3 13.4V17H12.2V13.4L15.7 7.5H13.6L11.25 11.7L8.9 7.5H6.8Z"
            fill="#FFFFFF"
          />
          <circle cx="17.1" cy="15.8" r="1.15" fill="#FFFFFF" />
          <path d="M16.5 7.7H17.9L17.6 13.5H16.6L16.5 7.7Z" fill="#FFFFFF" />
        </svg>
      );
    case "icloud":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-label="Apple iCloud Mail">
          <defs>
            <linearGradient id="bx-icloud-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill="url(#bx-icloud-grad)" />
          <path
            d="M8.3 16.4H16.4C17.9 16.4 19 15.3 19 13.9C19 12.6 18 11.5 16.7 11.4C16.3 9.4 14.6 8 12.5 8C10.5 8 8.9 9.3 8.5 11.2C7 11.4 5.8 12.6 5.8 14C5.8 15.3 6.9 16.4 8.3 16.4Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case "svce":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-label="SVCE Institutional Mail">
          <rect width="24" height="24" rx="6" fill="#EEF2FF" stroke="#C7D2FE" strokeWidth="1" />
          <path d="M12 5.6L4.2 9.4L12 13.2L19.8 9.4L12 5.6Z" fill="#4338CA" />
          <path
            d="M7.3 11.5V15.1C7.3 16.4 9.4 17.5 12 17.5C14.6 17.5 16.7 16.4 16.7 15.1V11.5"
            stroke="#4338CA"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M18.8 9.8V14.2" stroke="#F59E0B" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-label="External Mail">
          <rect width="24" height="24" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.1" />
          <rect
            x="5"
            y="7.5"
            width="14"
            height="9"
            rx="1.8"
            stroke="#475569"
            strokeWidth="1.5"
            fill="none"
          />
          <path d="M5.5 8.5L12 13L18.5 8.5" stroke="#475569" strokeWidth="1.5" fill="none" />
        </svg>
      );
  }
}

const PLATFORM_LABEL: Record<string, string> = {
  gmail: "Gmail",
  outlook: "Outlook",
  yahoo: "Yahoo",
  icloud: "iCloud",
  svce: "SVCE Campus",
  buildx: "Build-X Mail",
  custom: "External Mail",
};

export function MailPlatformBadge({
  email,
  platform,
}: {
  email?: string | null;
  platform?: string;
}) {
  const resolved = platform || detectEmailPlatform(email);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700 shadow-2xs">
      <MailPlatformIcon platform={resolved} className="h-3.5 w-3.5" />
      {PLATFORM_LABEL[resolved] ?? "Mail"}
    </span>
  );
}

const AVATAR_GRADIENTS = [
  "from-blue-600 to-indigo-600",
  "from-emerald-600 to-teal-600",
  "from-violet-600 to-purple-600",
  "from-amber-500 to-orange-600",
  "from-rose-500 to-pink-600",
  "from-sky-600 to-cyan-600",
];

function pickGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function SenderAvatar({
  name,
  email,
  avatarUrl,
  size = "md",
}: {
  name: string;
  email: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}) {
  const sizeClass =
    size === "xs"
      ? "h-6 w-6 text-[10px]"
      : size === "sm"
        ? "h-8 w-8 text-[11px]"
        : size === "lg"
          ? "h-11 w-11 text-sm"
          : size === "xl"
            ? "h-16 w-16 text-lg"
            : "h-9 w-9 text-xs";

  const resolvedDomain = (email ?? "").trim().toLowerCase();
  const isOfficialBuildXNoPhoto = !avatarUrl && resolvedDomain.endsWith("@buildxsvce.me");

  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 object-cover shadow-2xs`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${
        isOfficialBuildXNoPhoto ? "from-[#1a73e8] to-[#1e40af]" : pickGradient(email || name)
      } font-semibold text-white shadow-2xs`}
      aria-hidden="true"
    >
      {getInitials(name || email)}
    </span>
  );
}

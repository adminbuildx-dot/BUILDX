"use client";

import { createContext, useContext, useState } from "react";
import { DEFAULT_BRANDING, type Branding } from "@/lib/branding";
import { cn } from "@/lib/utils";

const BrandingContext = createContext<Branding>(DEFAULT_BRANDING);

export function BrandingProvider({
  value,
  children,
}: {
  value: Branding;
  children: React.ReactNode;
}) {
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export const useBranding = () => useContext(BrandingContext);

/** A logo that falls back to the copy shipped with the site if the stored image cannot load. */
export function LogoImage({
  src,
  fallback,
  alt,
  className,
}: {
  src: string;
  fallback?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState("");
  const shown = failed === src && fallback ? fallback : src;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- staff can change these files at any time
    <img
      src={shown}
      alt={alt}
      decoding="async"
      onError={() => setFailed(src)}
      className={className}
    />
  );
}

/** The X on its own, for small square spaces. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <LogoImage
      src={useBranding().mark}
      fallback={DEFAULT_BRANDING.mark}
      alt=""
      className={cn("size-8 shrink-0 object-contain", className)}
    />
  );
}

/** The full BuildX logo. */
export function Brand({ className }: { className?: string }) {
  return (
    <LogoImage
      src={useBranding().wordmark}
      fallback={DEFAULT_BRANDING.wordmark}
      alt="BuildX"
      className={cn("h-7 w-auto shrink-0", className)}
    />
  );
}

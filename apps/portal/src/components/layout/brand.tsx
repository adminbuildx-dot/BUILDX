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

/** Organizations behind BuildX, on one line. Staff choose them in the admin console. */
export function PartnerLogos() {
  const partners = useBranding().partners.filter((partner) => partner.visible && partner.image);
  if (partners.length === 0) return null;
  return (
    <ul className="flex flex-col gap-x-8 gap-y-3 text-xs lg:flex-row lg:items-center">
      {partners.map((partner) => {
        const row = (
          <>
            {partner.label ? (
              <span className="text-muted-foreground whitespace-nowrap">{partner.label}</span>
            ) : null}
            <LogoImage
              src={partner.image}
              fallback={DEFAULT_BRANDING.partners.find((item) => item.id === partner.id)?.image}
              alt={partner.showName ? "" : partner.name}
              className="h-7 w-auto max-w-[120px] shrink-0 object-contain"
            />
            {partner.showName ? <span className="font-medium">{partner.name}</span> : null}
          </>
        );
        return (
          <li key={partner.id}>
            {partner.link ? (
              <a
                href={partner.link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:underline hover:underline-offset-4"
              >
                {row}
              </a>
            ) : (
              <span className="flex items-center gap-2">{row}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

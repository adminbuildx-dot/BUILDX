import React, { useState } from "react";
import { DEFAULT_BRANDING, useBranding } from "../lib/branding";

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
    <img
      src={shown}
      alt={alt}
      decoding="async"
      onError={() => setFailed(src)}
      className={className}
    />
  );
}

interface BuildXLogoProps {
  /** "dark" is for dark backgrounds. */
  variant?: "light" | "dark";
  onClick?: () => void;
}

export const BuildXLogo: React.FC<BuildXLogoProps> = ({ variant = "light", onClick }) => {
  const branding = useBranding();
  const key = variant === "dark" ? "wordmarkLight" : "wordmark";
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 cursor-pointer items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0055F5]"
      aria-label="BuildX home"
    >
      <LogoImage
        src={branding[key]}
        fallback={DEFAULT_BRANDING[key]}
        alt=""
        className="h-8 w-auto max-[359px]:h-6 sm:h-9"
      />
    </button>
  );
};

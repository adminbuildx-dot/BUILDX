import React from "react";
import { DEFAULT_BRANDING, useBranding, type Partner } from "../lib/branding";
import { LogoImage } from "./BuildXLogo";

const Row: React.FC<{ partner: Partner }> = ({ partner }) => (
  <>
    {partner.label ? (
      <span className="whitespace-nowrap text-slate-400">{partner.label}</span>
    ) : null}
    <LogoImage
      src={partner.image}
      fallback={DEFAULT_BRANDING.partners.find((item) => item.id === partner.id)?.image}
      alt={partner.showName ? "" : partner.name}
      className="h-8 w-auto max-w-[140px] shrink-0 object-contain"
    />
    {partner.showName ? <span className="font-medium text-white">{partner.name}</span> : null}
  </>
);

/** Organizations behind BuildX, on one line in the footer. Staff choose them in the admin console. */
export const PartnerLine: React.FC = () => {
  const partners = useBranding().partners.filter((partner) => partner.visible && partner.image);
  if (partners.length === 0) return null;
  return (
    <ul className="flex flex-col gap-x-10 gap-y-4 text-sm lg:flex-row lg:items-center">
      {partners.map((partner) => (
        <li key={partner.id}>
          {partner.link ? (
            <a
              href={partner.link}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 hover:underline hover:underline-offset-4"
            >
              <Row partner={partner} />
            </a>
          ) : (
            <span className="flex items-center gap-2.5">
              <Row partner={partner} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

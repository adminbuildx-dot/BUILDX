import React from "react";
import { DEFAULT_BRANDING, useBranding } from "../lib/branding";
import { LogoImage } from "./BuildXLogo";

/** Organizations behind BuildX. Staff choose them in the admin console. */
export const PartnerStrip: React.FC = () => {
  const partners = useBranding().partners.filter((partner) => partner.visible && partner.image);
  if (partners.length === 0) return null;

  return (
    <section aria-label="Supporting organizations" className="border-b border-slate-100 bg-white">
      <ul className="mx-auto flex max-w-[1280px] flex-col items-center justify-center gap-x-20 gap-y-8 px-4 py-8 sm:flex-row sm:flex-wrap sm:px-6 lg:px-8">
        {partners.map((partner) => {
          const logo = (
            <>
              <span className="text-sm font-medium whitespace-nowrap text-[#475569]">
                {partner.label}
              </span>
              <LogoImage
                src={partner.image}
                fallback={DEFAULT_BRANDING.partners.find((item) => item.id === partner.id)?.image}
                alt={partner.name}
                className="h-20 w-auto max-w-[270px] object-contain"
              />
            </>
          );
          return (
            <li key={partner.id}>
              {partner.link ? (
                <a
                  href={partner.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5"
                >
                  {logo}
                </a>
              ) : (
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-5">{logo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

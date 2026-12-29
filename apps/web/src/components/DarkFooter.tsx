import React from "react";
import { useContent } from "../lib/content-store";
import { AppRoute } from "../types";
import { BuildXLogo } from "./BuildXLogo";
import { PartnerLine } from "./PartnerLine";

const link = "cursor-pointer text-left underline-offset-4 hover:text-white hover:underline";

export const DarkFooter: React.FC<{
  onNavigate: (route: AppRoute, options?: { scrollToSection?: string }) => void;
}> = ({ onNavigate }) => {
  const { footer } = useContent();
  // The menu at the top already links to the sections of the home page.
  const links: { label: string; go: () => void }[] = [
    { label: "All projects", go: () => onNavigate("projects") },
    { label: "Privacy", go: () => onNavigate("privacy") },
  ];

  return (
    <footer data-section="footer" className="bg-[#0B162C] text-[15px] text-slate-300">
      <div className="mx-auto max-w-[1280px] px-4 pt-14 pb-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="space-y-4">
            <BuildXLogo variant="dark" onClick={() => onNavigate("landing")} />
            {footer.tagline ? (
              <p className="max-w-xs leading-relaxed text-slate-400">{footer.tagline}</p>
            ) : null}
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-col gap-x-8 gap-y-3 md:flex-row md:flex-wrap md:justify-end md:pt-2">
              {links.map((item) => (
                <li key={item.label}>
                  <button type="button" onClick={item.go} className={link}>
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="mt-12 flex flex-col gap-6 border-t border-slate-700/70 pt-6 lg:flex-row lg:items-center lg:justify-between lg:pr-20">
          <PartnerLine />
          <p className="text-sm text-slate-400">
            © {new Date().getFullYear()} {footer.copyright}
          </p>
        </div>
      </div>
    </footer>
  );
};

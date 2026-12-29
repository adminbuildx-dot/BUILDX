import React from "react";
import { ArrowRight } from "lucide-react";
import { Highlighted, useContent } from "../../lib/content-store";
import { useOpenRoles } from "../../lib/open-roles";
import { useSiteAccess } from "../../lib/site-access";

/** Shows the roles staff have opened. Disappears when applications are closed. */
export const JoinTeam: React.FC = () => {
  const { applicationsOpen } = useSiteAccess();
  const roles = useOpenRoles();
  const { team } = useContent();
  if (!team.visible || !applicationsOpen || roles.length === 0) return null;

  return (
    <section id="team" data-section="team" className="scroll-mt-20 bg-white py-16 lg:py-24">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:px-8">
        <div>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
            <Highlighted text={team.title} />
          </h2>
          <p className="mt-3 max-w-md text-base leading-relaxed text-[#475569]">{team.text}</p>
        </div>
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {roles.map((role) => (
            <li key={role.code}>
              <a
                href={`/join/${encodeURIComponent(role.code)}?from=home-page`}
                className="group flex items-center justify-between gap-6 py-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055F5]"
              >
                <span className="min-w-0">
                  <span className="font-display block text-lg font-bold text-[#0C1836] group-hover:text-[#0055F5]">
                    {role.title}
                  </span>
                  {role.summary ? (
                    <span className="mt-1 line-clamp-2 block text-[15px] leading-relaxed text-[#475569]">
                      {role.summary}
                    </span>
                  ) : null}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-[#0055F5]">
                  Apply <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

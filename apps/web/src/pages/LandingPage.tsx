import React from "react";
import { Box, Compass, Lightbulb, Users, Zap } from "lucide-react";
import { HowItWorks } from "../components/landing/HowItWorks";
import { JoinTeam } from "../components/landing/JoinTeam";
import { ProjectShowcase } from "../components/landing/ProjectShowcase";
import { Questions } from "../components/landing/Questions";
import { SafeImage } from "../components/SafeImage";
import { Highlighted, useContent } from "../lib/content-store";
import { useSiteAccess } from "../lib/site-access";
import type { AppRoute, NavigateOptions, Project } from "../types";

const POINT_ICONS = [Box, Users, Zap];
const primaryButton =
  "cursor-pointer rounded-xl border border-[#0055F5] bg-[#0055F5] px-6 py-3 text-[15px] font-bold text-white transition-colors hover:border-[#0043B3] hover:bg-[#0043B3]";

interface LandingPageProps {
  projects: Project[];
  projectsLoading: boolean;
  projectsError: string | null;
  onRetryProjects: () => void;
  onNavigate: (route: AppRoute, options?: NavigateOptions) => void;
  onOpenProject: (id: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  projects,
  projectsLoading,
  projectsError,
  onRetryProjects,
  onNavigate,
  onOpenProject,
}) => {
  const { portalOpen, applicationsOpen } = useSiteAccess();
  const { hero, order, projects: projectsSection } = useContent();
  const sections = {
    steps: <HowItWorks />,
    projects: (
      <ProjectShowcase
        projects={projects}
        loading={projectsLoading}
        error={projectsError}
        onRetry={onRetryProjects}
        onOpen={onOpenProject}
        onSeeAll={() => onNavigate("projects")}
      />
    ),
    team: <JoinTeam />,
    questions: <Questions />,
  };

  return (
    <div className="bg-white text-[#0B1026]">
      <section
        data-section="hero"
        className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-[#EDF5FE] via-[#F4F8FF] to-white"
      >
        {/* Soft campus architectural wash on right half */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full opacity-30 lg:w-[60%] lg:opacity-45">
          <SafeImage
            src="/assets/aistudio/campus_building_landscape_30d37c21.png"
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#EDF5FE] via-[#EDF5FE]/55 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent" />
        </div>

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 pt-10 pb-12 sm:px-6 lg:px-8 lg:pt-14 lg:pb-14">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-6">
            {/* Left Copy */}
            <div className="space-y-6 lg:col-span-6">
              <h1 className="font-display text-[clamp(21px,6.8vw,28px)] leading-[1.15] font-extrabold tracking-tight text-balance text-[#0C1836] sm:text-[38px] lg:text-[36px] xl:text-[42px]">
                <Highlighted text={hero.title} />
              </h1>

              <p className="max-w-[520px] text-[15px] leading-relaxed text-[#475569] sm:text-[17px]">
                {hero.text}
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                {portalOpen && hero.signupLabel ? (
                  <button
                    type="button"
                    onClick={() => onNavigate("signup")}
                    className={primaryButton}
                  >
                    {hero.signupLabel}
                  </button>
                ) : applicationsOpen && hero.joinLabel ? (
                  <a href="/join?from=home-page" className={primaryButton}>
                    {hero.joinLabel}
                  </a>
                ) : null}
                {hero.projectsLabel ? (
                  <button
                    type="button"
                    onClick={() =>
                      projectsSection.visible
                        ? onNavigate("landing", { scrollToSection: "projects" })
                        : onNavigate("projects")
                    }
                    className="cursor-pointer rounded-xl border border-[#0055F5]/50 bg-white px-6 py-3 text-[15px] font-bold text-[#0055F5] transition-colors hover:bg-[#F0F6FF]"
                  >
                    {hero.projectsLabel}
                  </button>
                ) : null}
              </div>

              <ul className="flex flex-wrap items-center gap-x-7 gap-y-4 pt-4 empty:hidden">
                {hero.points.map((point, index) => {
                  const Icon = POINT_ICONS[index]!;
                  return point.trim() ? (
                    <li key={index} className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0055F5]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-display max-w-24 text-sm leading-tight font-bold text-[#0C1836]">
                        {point}
                      </span>
                    </li>
                  ) : null;
                })}
              </ul>
            </div>

            {/* Right Hero Illustration: Three Students + Directional Signpost */}
            <div className="relative flex items-end justify-center sm:min-h-[350px] lg:col-span-6 lg:justify-end">
              <div className="relative flex w-full max-w-[590px] items-end justify-center lg:justify-start">
                {/* Three Students Illustration */}
                <SafeImage
                  src={hero.image}
                  alt=""
                  className="relative z-10 -mb-6 max-h-[340px] w-[62%] object-contain drop-shadow-[0_14px_24px_rgba(12,24,54,0.16)] sm:w-[76%] lg:-mb-10"
                />

                {/* Angled Directional Signpost on Right */}
                <div className="relative z-20 mb-2 -ml-5 flex shrink-0 flex-col items-center sm:mb-6 sm:-ml-8">
                  {/* Post pole */}
                  <div className="relative flex flex-col gap-2 sm:gap-2.5">
                    <div className="pointer-events-none absolute top-2 -bottom-10 left-1/2 w-2.5 -translate-x-1/2 rounded-full bg-gradient-to-b from-[#6B9DFC] to-[#2B5BB8] shadow-inner" />

                    {[
                      {
                        label: hero.signs[0] ?? "",
                        icon: Box,
                        tilt: "-rotate-3",
                        onClick: () =>
                          projectsSection.visible
                            ? onNavigate("landing", { scrollToSection: "projects" })
                            : onNavigate("projects"),
                      },
                      {
                        label: hero.signs[1] ?? "",
                        icon: Users,
                        tilt: "rotate-1",
                        onClick: () => onNavigate("landing", { scrollToSection: "about" }),
                      },
                      {
                        label: hero.signs[2] ?? "",
                        icon: Compass,
                        tilt: "-rotate-2",
                        onClick: () => onNavigate("landing", { scrollToSection: "contact" }),
                      },
                      {
                        label: hero.signs[3] ?? "",
                        icon: Lightbulb,
                        tilt: "rotate-2",
                        onClick: () => onNavigate("projects"),
                      },
                    ].map((sign) => {
                      const Icon = sign.icon;
                      if (!sign.label.trim()) return null;
                      return (
                        <button
                          key={sign.tilt}
                          type="button"
                          onClick={sign.onClick}
                          className={`relative z-10 ${sign.tilt} flex cursor-pointer items-center gap-2 rounded-xl border border-[#CFE0FC] bg-white/95 py-1.5 pr-4 pl-2 text-left shadow-[0_6px_16px_rgba(11,22,44,0.1)] backdrop-blur-xs transition-transform hover:scale-105 sm:py-2 sm:pr-5 sm:pl-3`}
                          style={{
                            clipPath: "polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%)",
                          }}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#0055F5]">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="font-display pr-1 text-xs font-bold whitespace-nowrap text-[#0C1836] sm:pr-2 sm:text-[13px]">
                            {sign.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {order.map((id) => (
        <React.Fragment key={id}>{sections[id]}</React.Fragment>
      ))}
    </div>
  );
};

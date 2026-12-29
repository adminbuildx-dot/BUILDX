import React from "react";
import { Box, Compass, Lightbulb, Users, Zap } from "lucide-react";
import { DESIGN_IMAGES } from "../assets/designImages";
import { HowItWorks } from "../components/landing/HowItWorks";
import { JoinTeam } from "../components/landing/JoinTeam";
import { ProjectShowcase } from "../components/landing/ProjectShowcase";
import { Questions } from "../components/landing/Questions";
import { SafeImage } from "../components/SafeImage";
import { useSiteAccess } from "../lib/site-access";
import { AppRoute, Project } from "../types";

const primaryButton =
  "cursor-pointer rounded-xl bg-[#0055F5] px-6 py-3 text-[15px] font-bold text-white transition-colors hover:bg-[#0043B3]";

interface LandingPageProps {
  projects: Project[];
  projectsLoading: boolean;
  projectsError: string | null;
  onRetryProjects: () => void;
  onNavigate: (route: AppRoute, options?: { projectId?: string; scrollToSection?: string }) => void;
  onOpenProject: (project: Project) => void;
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

  return (
    <div className="bg-white text-[#0B1026]">
      <section className="relative overflow-hidden border-b border-slate-100 bg-gradient-to-b from-[#EDF5FE] via-[#F4F8FF] to-white">
        {/* Soft campus architectural wash on right half */}
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full opacity-30 lg:w-[60%] lg:opacity-45">
          <SafeImage
            src={DESIGN_IMAGES.heroCampusBuilding}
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
              <h1 className="font-display text-[28px] leading-[1.15] font-extrabold tracking-tight text-[#0C1836] sm:text-[38px] lg:text-[34px] xl:text-[42px]">
                <span className="whitespace-nowrap">Showcase • Collaborate</span>
                <span className="hidden sm:inline"> •</span>
                <br className="sm:hidden" /> Build
                <br className="hidden sm:block" /> with{" "}
                <span className="text-[#0055F5]">BuildX</span>
              </h1>

              <p className="max-w-[520px] text-[15px] leading-relaxed text-[#475569] sm:text-[17px]">
                A college project hub to showcase student innovations, discover exciting projects,
                collaborate with peers and get guidance from staff, all in one place.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                {portalOpen ? (
                  <button
                    type="button"
                    onClick={() => onNavigate("signup")}
                    className={primaryButton}
                  >
                    Create your account
                  </button>
                ) : applicationsOpen ? (
                  <a href="/join?from=home-page" className={primaryButton}>
                    Join the team
                  </a>
                ) : null}
                <button
                  type="button"
                  onClick={() => onNavigate("landing", { scrollToSection: "projects" })}
                  className="cursor-pointer rounded-xl border border-[#0055F5]/50 bg-white px-6 py-3 text-[15px] font-bold text-[#0055F5] transition-colors hover:bg-[#F0F6FF]"
                >
                  See projects
                </button>
              </div>

              {/* Three Horizontal Pillars */}
              <div className="flex flex-wrap items-center gap-5 pt-4 sm:gap-7">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0055F5]">
                    <Box className="h-5 w-5" />
                  </div>
                  <span className="font-display text-[13.5px] leading-tight font-bold text-[#0C1836]">
                    Verified
                    <br />
                    Projects
                  </span>
                </div>

                <div className="hidden h-8 w-px bg-slate-200/90 sm:block" />

                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0055F5]">
                    <Users className="h-5 w-5" />
                  </div>
                  <span className="font-display text-[13.5px] leading-tight font-bold text-[#0C1836]">
                    Student
                    <br />
                    Innovations
                  </span>
                </div>

                <div className="hidden h-8 w-px bg-slate-200/90 sm:block" />

                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0055F5]">
                    <Zap className="h-5 w-5" />
                  </div>
                  <span className="font-display text-[13.5px] leading-tight font-bold text-[#0C1836]">
                    Guidance &amp;
                    <br />
                    Support
                  </span>
                </div>
              </div>
            </div>

            {/* Right Hero Illustration: Three Students + Directional Signpost */}
            <div className="relative flex min-h-[300px] items-end justify-center sm:min-h-[350px] lg:col-span-6 lg:justify-end">
              <div className="relative flex w-full max-w-[590px] items-end justify-center lg:justify-start">
                {/* Three Students Illustration */}
                <SafeImage
                  src="/assets/students-hero.png"
                  alt="BuildX Student Innovators"
                  className="relative z-10 -mb-6 max-h-[340px] w-[80%] object-contain drop-shadow-[0_14px_24px_rgba(12,24,54,0.16)] sm:w-[76%] lg:-mb-10"
                />

                {/* Angled Directional Signpost on Right */}
                <div className="relative z-20 mb-4 -ml-6 flex shrink-0 flex-col items-center sm:mb-6 sm:-ml-8">
                  {/* Post pole */}
                  <div className="relative flex flex-col gap-2.5">
                    <div className="pointer-events-none absolute top-2 -bottom-10 left-1/2 w-2.5 -translate-x-1/2 rounded-full bg-gradient-to-b from-[#6B9DFC] to-[#2B5BB8] shadow-inner" />

                    {[
                      {
                        label: "Projects",
                        icon: Box,
                        tilt: "-rotate-3",
                        onClick: () => onNavigate("landing", { scrollToSection: "projects" }),
                      },
                      {
                        label: "Collaboration",
                        icon: Users,
                        tilt: "rotate-1",
                        onClick: () => onNavigate("landing", { scrollToSection: "about" }),
                      },
                      {
                        label: "Guidance",
                        icon: Compass,
                        tilt: "-rotate-2",
                        onClick: () => onNavigate("landing", { scrollToSection: "contact" }),
                      },
                      {
                        label: "Innovation",
                        icon: Lightbulb,
                        tilt: "rotate-2",
                        onClick: () => onNavigate("explore"),
                      },
                    ].map((sign) => {
                      const Icon = sign.icon;
                      return (
                        <button
                          key={sign.label}
                          type="button"
                          onClick={sign.onClick}
                          className={`relative z-10 ${sign.tilt} flex cursor-pointer items-center gap-2 rounded-xl border border-[#CFE0FC] bg-white/95 py-2 pr-5 pl-3 text-left shadow-[0_6px_16px_rgba(11,22,44,0.1)] backdrop-blur-xs transition-transform hover:scale-105`}
                          style={{
                            clipPath: "polygon(0 0, 88% 0, 100% 50%, 88% 100%, 0 100%)",
                          }}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#0055F5]">
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="font-display pr-2 text-xs font-bold whitespace-nowrap text-[#0C1836] sm:text-[13px]">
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

      <HowItWorks />
      <ProjectShowcase
        projects={projects}
        loading={projectsLoading}
        error={projectsError}
        onRetry={onRetryProjects}
        onOpen={onOpenProject}
        onSeeAll={() => onNavigate("explore")}
      />
      <JoinTeam />
      <Questions />
    </div>
  );
};

import React from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import type { Project } from "../../types";
import { ProjectResultsState } from "../ProjectResultsState";

const COVERS: [RegExp, string][] = [
  [/health|medic|care/i, "health"],
  [/ai|ml|data|intelligence/i, "ai"],
  [/secur|cyber/i, "security"],
  [/iot|robot|drone|sustain|agri/i, "drone"],
];

function coverFor(project: Project): string {
  const text = String(project.category ?? "");
  const name = COVERS.find(([pattern]) => pattern.test(text))?.[1] ?? "code";
  return `/covers/${name}.svg`;
}

export const ProjectShowcase: React.FC<{
  projects: Project[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (project: Project) => void;
  onSeeAll: () => void;
}> = ({ projects, loading, error, onRetry, onOpen, onSeeAll }) => {
  // A home page needs a taste, not the full list.
  const shown = projects.filter((project) => project.verified).slice(0, 6);

  return (
    <section
      id="projects"
      className="scroll-mt-20 border-y border-slate-200/70 bg-[#F3F7FC] py-16 lg:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
              Built by SVCE students
            </h2>
            <p className="mt-2 text-[15px] text-[#475569] sm:text-base">
              Every project here has been checked by staff.
            </p>
          </div>
          {shown.length > 0 ? (
            <button
              type="button"
              onClick={onSeeAll}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[15px] font-semibold text-[#0055F5] underline-offset-4 hover:underline"
            >
              See all projects <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="mt-10">
          {loading || error || shown.length === 0 ? (
            <ProjectResultsState
              loading={loading}
              error={error}
              onRetry={onRetry}
              emptyTitle="The first verified projects will appear here soon"
              emptyDescription="Staff check every project before it is shown."
            />
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(project)}
                    className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-colors hover:border-[#0055F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055F5]"
                  >
                    <img
                      src={project.images[0] || coverFor(project)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/9] w-full object-cover"
                    />
                    <span className="flex flex-1 flex-col gap-2 p-5">
                      <span className="font-display text-lg font-bold text-[#0C1836] group-hover:text-[#0055F5]">
                        {project.title}
                      </span>
                      <span className="line-clamp-2 text-[15px] leading-relaxed text-[#475569]">
                        {project.shortDesc}
                      </span>
                      <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 text-sm text-[#475569]">
                        <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified
                        </span>
                        {project.category ? <span>{project.category}</span> : null}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

import React from "react";
import { ArrowRight } from "lucide-react";
import type { Project } from "../../types";
import { Highlighted, useContent } from "../../lib/content-store";
import { ProjectCard } from "../ProjectCard";
import { ProjectResultsState } from "../ProjectResultsState";

export const ProjectShowcase: React.FC<{
  projects: Project[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (id: string) => void;
  onSeeAll: () => void;
}> = ({ projects, loading, error, onRetry, onOpen, onSeeAll }) => {
  const { projects: words } = useContent();
  if (!words.visible) return null;
  // A home page needs a taste, not the full list.
  const shown = projects.filter((project) => project.verified).slice(0, 6);

  return (
    <section
      id="projects"
      data-section="projects"
      className="scroll-mt-20 border-y border-slate-200/70 bg-[#F3F7FC] py-16 lg:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
              <Highlighted text={words.title} />
            </h2>
            <p className="mt-2 text-[15px] text-[#475569] sm:text-base">{words.text}</p>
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
              emptyTitle={words.emptyTitle}
              emptyDescription={words.emptyText}
            />
          ) : (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((project) => (
                <li key={project.id}>
                  <ProjectCard project={project} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

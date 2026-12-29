import React from "react";
import { CheckCircle2 } from "lucide-react";
import type { Project } from "../types";

const COVERS: [RegExp, string][] = [
  [/health|medic|care/i, "health"],
  [/\bai\b|\bml\b|data|intelligence/i, "ai"],
  [/secur|cyber/i, "security"],
  [/iot|robot|drone|sustain|agri/i, "drone"],
];

/** The project's own picture, or one that suits its category. */
export function projectCover(project: Project): string {
  if (project.images[0]) return project.images[0];
  const name = COVERS.find(([pattern]) => pattern.test(project.category ?? ""))?.[1] ?? "code";
  return `/covers/${name}.svg`;
}

export const projectPath = (id: string) => `/projects/${encodeURIComponent(id)}`;

/** A real link, so it can be opened in a new tab or copied. */
export const ProjectCard: React.FC<{ project: Project; onOpen: (id: string) => void }> = ({
  project,
  onOpen,
}) => (
  <a
    href={projectPath(project.id)}
    onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      onOpen(project.id);
    }}
    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-colors hover:border-[#0055F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0055F5]"
  >
    <img
      src={projectCover(project)}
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
  </a>
);

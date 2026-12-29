import React from "react";
import { ArrowLeft, CheckCircle2, ExternalLink, Github } from "lucide-react";
import { projectCover } from "../components/ProjectCard";
import { ProjectResultsState } from "../components/ProjectResultsState";
import type { Project } from "../types";

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(
    new Date(value),
  );

export const ProjectDetailsPage: React.FC<{
  project: Project | undefined;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
}> = ({ project, loading, error, onRetry, onBack }) => {
  const back = (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex cursor-pointer items-center gap-2 text-[15px] font-semibold text-[#0055F5] underline-offset-4 hover:underline"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All projects
    </button>
  );

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-14 sm:px-6">
        {loading || error ? (
          <ProjectResultsState loading={loading} error={error} onRetry={onRetry} />
        ) : (
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836]">
              This project is not here
            </h1>
            <p className="mt-2 text-base text-[#475569]">
              It may have been removed, or it is not public yet.
            </p>
          </div>
        )}
        {back}
      </div>
    );
  }

  const code = safeHttpUrl(project.githubUrl);
  const demo = safeHttpUrl(project.deployedUrl);
  const facts = [
    { label: "Category", value: project.category },
    {
      label: "Made by",
      value:
        project.teamType === "Team"
          ? "A team"
          : project.teamType === "Individual"
            ? "One student"
            : "",
    },
    { label: "Published", value: project.uploadedAt ? formatDate(project.uploadedAt) : "" },
  ].filter((fact) => fact.value);

  return (
    <article className="bg-white">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
        {back}
        <h1 className="font-display mt-6 text-3xl font-extrabold tracking-tight text-balance text-[#0C1836] sm:text-4xl">
          {project.title}
        </h1>
        <p className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-medium text-[#15803D]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Verified by staff
        </p>
        <img
          src={projectCover(project)}
          alt=""
          className="mt-8 aspect-[16/9] max-h-[440px] w-full rounded-2xl border border-slate-200 object-cover"
        />
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_260px] lg:gap-14">
          <div className="min-w-0 space-y-8">
            <p className="text-base leading-relaxed break-words whitespace-pre-line text-[#334155] sm:text-lg">
              {project.description || project.shortDesc}
            </p>
            {project.tags.length > 0 ? (
              <div>
                <h2 className="font-display text-lg font-bold text-[#0C1836]">Built with</h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {project.tags.map((tag) => (
                    <li
                      key={tag}
                      className="rounded-full bg-[#EBF3FF] px-3.5 py-1.5 text-sm font-medium text-[#0043B3]"
                    >
                      {tag}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <aside className="space-y-6">
            {code || demo ? (
              <div className="flex flex-col gap-3">
                {demo ? (
                  <a
                    href={demo}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055F5] px-5 py-3 text-[15px] font-bold text-white hover:bg-[#0043B3]"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open the demo
                  </a>
                ) : null}
                {code ? (
                  <a
                    href={code}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0055F5]/50 px-5 py-3 text-[15px] font-bold text-[#0055F5] hover:bg-[#F0F6FF]"
                  >
                    <Github className="h-4 w-4" aria-hidden="true" /> See the code
                  </a>
                ) : null}
              </div>
            ) : null}
            <dl className="divide-y divide-slate-200 border-y border-slate-200 text-[15px]">
              {facts.map((fact) => (
                <div key={fact.label} className="flex justify-between gap-4 py-3">
                  <dt className="text-[#475569]">{fact.label}</dt>
                  <dd className="text-right font-medium text-[#0C1836]">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>
      </div>
    </article>
  );
};

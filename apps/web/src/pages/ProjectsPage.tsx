import React, { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { ProjectCard } from "../components/ProjectCard";
import { ProjectResultsState } from "../components/ProjectResultsState";
import type { Project } from "../types";

const PAGE_SIZE = 12;

const chip = (active: boolean) =>
  `cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
    active
      ? "border-[#0055F5] bg-[#0055F5] text-white"
      : "border-slate-300 bg-white text-[#334155] hover:border-[#0055F5] hover:text-[#0055F5]"
  }`;

export const ProjectsPage: React.FC<{
  projects: Project[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (id: string) => void;
}> = ({ projects, loading, error, onRetry, onOpen }) => {
  const [query, setQuery] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [category, setCategory] = useState(
    () => new URLSearchParams(window.location.search).get("category") ?? "",
  );
  const [visible, setVisible] = useState(PAGE_SIZE);

  // Only categories that have a project, so no choice leads to an empty page.
  const categories = useMemo(
    () => [...new Set(projects.map((item) => item.category).filter(Boolean))].sort() as string[],
    [projects],
  );
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = projects.filter((project) => {
    if (category && project.category !== category) return false;
    const text = [project.title, project.shortDesc, project.category, ...project.tags]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const filtered = Boolean(words.length || category);

  // Keeps the search in the address, so it can be shared or refreshed.
  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    const search = params.toString();
    window.history.replaceState(null, "", `/projects${search ? `?${search}` : ""}`);
  }, [query, category]);

  const clear = () => {
    setQuery("");
    setCategory("");
  };

  return (
    <div className="bg-[#F3F7FC]">
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0C1836] sm:text-4xl">
          Student projects
        </h1>
        <p className="mt-2 text-base text-[#475569]">
          Built by SVCE students and checked by staff.
        </p>

        {projects.length > 0 ? (
          <div className="mt-8 space-y-4">
            <div className="relative max-w-xl">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#475569]"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="search"
                enterKeyHint="search"
                aria-label="Search projects"
                placeholder="Search by name, topic or technology"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisible(PAGE_SIZE);
                }}
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-12 pl-12 text-base text-[#0C1836] placeholder:text-[#64748B] focus:border-[#0055F5] focus:ring-2 focus:ring-[#0055F5]/20 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            {categories.length > 1 ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
                {["", ...categories].map((item) => (
                  <button
                    key={item || "all"}
                    type="button"
                    aria-pressed={category === item}
                    onClick={() => {
                      setCategory(item);
                      setVisible(PAGE_SIZE);
                    }}
                    className={chip(category === item)}
                  >
                    {item || "All"}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <p role="status" className="mt-8 min-h-5 text-sm text-[#475569]">
          {filtered && !loading
            ? `${results.length} ${results.length === 1 ? "project matches" : "projects match"}`
            : ""}
        </p>

        <div className="mt-3">
          {loading || error || projects.length === 0 ? (
            <ProjectResultsState
              loading={loading}
              error={error}
              onRetry={onRetry}
              emptyTitle="The first verified projects will appear here soon"
              emptyDescription="Staff check every project before it is shown."
            />
          ) : results.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="font-display text-lg font-bold text-[#0C1836]">Nothing matches that</p>
              <p className="mt-1 text-[15px] text-[#475569]">Try a shorter or different word.</p>
              <button
                type="button"
                onClick={clear}
                className="mt-5 cursor-pointer rounded-xl border border-[#0055F5]/50 px-5 py-2.5 text-[15px] font-bold text-[#0055F5] hover:bg-[#F0F6FF]"
              >
                Show all projects
              </button>
            </div>
          ) : (
            <>
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {results.slice(0, visible).map((project) => (
                  <li key={project.id}>
                    <ProjectCard project={project} onOpen={onOpen} />
                  </li>
                ))}
              </ul>
              {results.length > visible ? (
                <button
                  type="button"
                  onClick={() => setVisible((count) => count + PAGE_SIZE)}
                  className="mx-auto mt-10 block cursor-pointer rounded-xl border border-[#0055F5]/50 bg-white px-6 py-3 text-[15px] font-bold text-[#0055F5] hover:bg-[#F0F6FF]"
                >
                  Show more
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Eye,
  FolderGit2,
  MessageSquareMore,
  Plus,
  Search,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import { DESIGN_IMAGES } from "../assets/designImages";
import { SafeImage } from "../components/SafeImage";
import { CATEGORIES, DEPARTMENTS } from "../data/mockData";
import { AppRoute, DepartmentCode, Project, ProjectCategory, UserProfile } from "../types";

interface DashboardHomePageProps {
  user: UserProfile;
  projects: Project[];
  onNavigate: (route: AppRoute, options?: { projectId?: string }) => void;
  onToggleBookmark: (projectId: string) => void;
}

export const DashboardHomePage: React.FC<DashboardHomePageProps> = ({
  user,
  projects,
  onNavigate,
  onToggleBookmark,
}) => {
  const [selectedDept, setSelectedDept] = useState<"ALL" | DepartmentCode>("ALL");
  const [selectedCategory, setSelectedCategory] = useState<"ALL" | ProjectCategory>("ALL");
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredProjects = useMemo(() => {
    return projects
      .filter((p) => (verifiedOnly ? p.verified : true))
      .filter((p) => (selectedDept === "ALL" ? true : p.department === selectedDept))
      .filter((p) => (selectedCategory === "ALL" ? true : p.category === selectedCategory))
      .filter((p) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.shortDesc.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          p.uploadedBy.toLowerCase().includes(q)
        );
      });
  }, [projects, verifiedOnly, selectedDept, selectedCategory, searchQuery]);

  const draftProject = projects.find((p) => p.status === "In-Progress") ?? projects[0];
  const myProjectsCount = projects.filter(
    (p) => p.uploadedBy === user.name || p.teamMembers.some((m) => m.name === user.name),
  ).length;

  return (
    <div className="min-h-screen bg-[#F3F7FC] pb-16">
      <div className="mx-auto max-w-[1380px] space-y-7 px-4 pt-6 sm:px-6 lg:px-8">
        {/* Welcome Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B162C] via-[#003194] to-[#0055F5] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8 lg:p-10">
          <div className="pointer-events-none absolute inset-0 opacity-20">
            <SafeImage
              src={DESIGN_IMAGES.dashboardCampusBg}
              alt="Campus Panorama"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-blue-100 backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{user.department} Student Hub · Academic Year 2024–25</span>
              </div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
                Welcome back, {user.name}!
              </h1>
              <p className="text-sm leading-relaxed text-blue-100/90 sm:text-base">
                Browse admin-verified student builds across campus, resume your in-progress drafts,
                or submit a new project for Admin Verification.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("upload")}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-[#0055F5] shadow-md transition-colors hover:bg-blue-50 sm:text-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>Upload Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("guidance-request")}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-white/15 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/25 sm:text-sm"
                >
                  <MessageSquareMore className="h-4 w-4" />
                  <span>Request Guidance</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("my-projects")}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-transparent px-4 py-2.5 text-xs font-semibold text-blue-100 transition-colors hover:bg-white/10 sm:text-sm"
                >
                  <FolderGit2 className="h-4 w-4" />
                  <span>My Projects ({myProjectsCount})</span>
                </button>
              </div>
            </div>

            {/* Right Quick Stat Stack */}
            <div className="grid shrink-0 grid-cols-3 gap-3 lg:w-64 lg:grid-cols-1">
              <div className="rounded-2xl border border-white/20 bg-white/12 px-4 py-3 backdrop-blur-md">
                <p className="text-[11px] font-semibold text-blue-100">Readiness Score</p>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {user.verificationScore}%
                </p>
              </div>
              <div className="rounded-2xl border border-white/20 bg-white/12 px-4 py-3 backdrop-blur-md">
                <p className="text-[11px] font-semibold text-blue-100">Verified Builds</p>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {projects.filter((p) => p.verified).length}
                </p>
              </div>
              <div className="rounded-2xl border border-white/20 bg-white/12 px-4 py-3 backdrop-blur-md">
                <p className="text-[11px] font-semibold text-blue-100">Campus Network</p>
                <p className="font-display text-2xl font-extrabold tabular-nums">
                  {user.followingCount} Peers
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Filter Bar */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_4px_18px_rgba(11,16,38,0.03)]">
          <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search project title, tag, or creator..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pr-3.5 pl-10 text-sm focus:border-[#0055F5] focus:ring-2 focus:ring-[#0055F5]/20 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value as "ALL" | DepartmentCode)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0055F5] focus:ring-2 focus:ring-[#0055F5]/20 focus:outline-none"
              >
                <option value="ALL">All Departments (9)</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as "ALL" | ProjectCategory)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0055F5] focus:ring-2 focus:ring-[#0055F5]/20 focus:outline-none"
              >
                <option value="ALL">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 md:col-span-2 md:justify-end">
              <button
                type="button"
                onClick={() => setVerifiedOnly((v) => !v)}
                className={`inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-colors md:w-auto ${
                  verifiedOnly
                    ? "border-[#DCE1FF] bg-[#EBF3FF] text-[#0055F5]"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Verified Only</span>
              </button>
            </div>
          </div>
        </section>

        {/* Verified Projects Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#0B1026]">
                {verifiedOnly ? "Verified Projects" : "All Campus Projects"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Showing {Math.min(5, filteredProjects.length)} of {filteredProjects.length} projects
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("projects")}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[#0055F5] hover:underline"
            >
              <span>View All Projects</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="font-display text-base font-bold text-[#0B1026]">
                No projects match these filters
              </p>
              <p className="text-xs text-slate-500">
                Try clearing your department filter or disabling Verified Only.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedDept("ALL");
                  setSelectedCategory("ALL");
                  setSearchQuery("");
                  setVerifiedOnly(false);
                }}
                className="cursor-pointer rounded-xl bg-[#0055F5] px-4 py-2 text-xs font-bold text-white"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
              {filteredProjects.slice(0, 5).map((project) => (
                <div
                  key={project.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-all hover:border-[#0055F5]/40 hover:shadow-xl hover:shadow-blue-900/5"
                >
                  <div
                    onClick={() => onNavigate("project-details", { projectId: project.id })}
                    className="relative h-36 cursor-pointer overflow-hidden bg-slate-100"
                  >
                    <SafeImage
                      src={project.images[0]}
                      alt={project.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    {project.verified ? (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified
                      </span>
                    ) : (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                        <Clock className="h-3 w-3" />
                        {project.status}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBookmark(project.id);
                      }}
                      className={`absolute top-2.5 right-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg backdrop-blur-md transition-colors ${
                        project.isBookmarked
                          ? "bg-[#0055F5] text-white"
                          : "bg-white/90 text-slate-600 hover:text-[#0055F5]"
                      }`}
                      aria-label="Bookmark project"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="rounded-md bg-[#EBF3FF] px-2 py-0.5 text-[11px] font-bold text-[#0055F5]">
                        {project.department}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                        <Eye className="h-3 w-3" />
                        {project.views}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate("project-details", { projectId: project.id })}
                      className="font-display cursor-pointer text-left text-sm font-bold text-[#0B1026] transition-colors group-hover:text-[#0055F5]"
                    >
                      {project.title}
                    </button>

                    <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-500">
                      {project.shortDesc}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <span className="truncate text-[11px] font-semibold text-slate-600">
                        {project.uploadedBy}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate("project-details", { projectId: project.id })}
                        className="cursor-pointer text-[11px] font-bold text-[#0055F5] hover:underline"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Continue Your Work + Showcase Your Innovation */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Continue Your Work */}
          <div className="flex flex-col items-center gap-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_4px_20px_rgba(11,16,38,0.03)] sm:flex-row lg:col-span-7">
            <div className="h-36 w-full shrink-0 overflow-hidden rounded-2xl border border-blue-100 bg-[#F0F6FF] sm:w-44">
              <SafeImage
                src={DESIGN_IMAGES.codingDraftThumb}
                alt={draftProject.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex-1 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                  <Clock className="h-3.5 w-3.5" />
                  Continue Your Work · Draft
                </span>
                <span className="text-xs font-semibold text-slate-400">
                  {draftProject.lastUpdated ?? "Saved recently"}
                </span>
              </div>
              <h3 className="font-display text-lg font-extrabold text-[#0B1026]">
                {draftProject.title}
              </h3>
              <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                {draftProject.shortDesc}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("upload", { projectId: draftProject.id })}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0055F5] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0043B3]"
                >
                  <span>Resume Draft</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("my-projects")}
                  className="cursor-pointer text-xs font-bold text-slate-600 hover:text-[#0055F5]"
                >
                  View All My Projects
                </button>
              </div>
            </div>
          </div>

          {/* Showcase Your Innovation */}
          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#DCE1FF] bg-gradient-to-br from-[#EBF3FF] via-[#F5F9FF] to-white p-6 lg:col-span-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#0055F5] uppercase">
                  <UploadCloud className="h-3.5 w-3.5" />
                  Showcase Your Innovation
                </span>
                <h3 className="font-display text-xl font-extrabold text-[#0B1026]">
                  Built Something New in the Lab?
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  Submit a completed project for Admin Verification or request Project Guidance on
                  an active prototype.
                </p>
              </div>
              <SafeImage
                src={DESIGN_IMAGES.step2Upload}
                alt="Upload Innovation"
                className="h-16 w-16 shrink-0 rounded-2xl border border-blue-100 bg-white object-contain p-1.5"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate("upload")}
                className="flex-1 cursor-pointer rounded-xl bg-[#0055F5] px-4 py-2.5 text-center text-xs font-bold text-white transition-colors hover:bg-[#0043B3]"
              >
                Upload Complete Project
              </button>
              <button
                type="button"
                onClick={() => onNavigate("projects")}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#0B1026] transition-colors hover:bg-slate-50"
              >
                Browse Projects
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

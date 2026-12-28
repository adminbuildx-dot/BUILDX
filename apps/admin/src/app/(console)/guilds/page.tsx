"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input-primitives";
import {
  AvatarMonogram,
  EmptyState,
  PageHeroBanner,
  StatusTag,
} from "@/components/common/UiPrimitives";
import { useBuildX } from "@/context/BuildXContext";

interface GuildDomainOption {
  slug: string;
  name: string;
}

const DEFAULT_GUILD_DOMAINS: GuildDomainOption[] = [
  { slug: "ai-ml", name: "AI & Machine Learning" },
  { slug: "web-cloud", name: "Web & Cloud Engineering" },
  { slug: "iot-robotics", name: "IoT & Robotics" },
  { slug: "cybersecurity", name: "Cybersecurity & Systems" },
  { slug: "mobile-app", name: "Mobile & Cross-Platform" },
  { slug: "data-science", name: "Data Science & Analytics" },
  { slug: "blockchain-web3", name: "Blockchain & Web3" },
  { slug: "design-product", name: "UI/UX & Product Engineering" },
];

interface GuildPostRecord {
  id: string;
  domain_slug: string;
  domain_name: string;
  author_id: string;
  author_name: string;
  author_roll_number: string;
  author_email: string;
  department_code: string;
  team_id: string | null;
  team_name: string;
  contact_phone: string;
  project_title: string;
  subject: string;
  abstract: string;
  problem_statement?: string;
  repo_url?: string | null;
  invited_members?: Array<{ name?: string; email?: string }>;
  status: "pending_verification" | "verified" | "rejected" | "closed";
  admin_note?: string | null;
  verified_at?: string | null;
  created_at: string;
}

const STATUS_TABS = [
  { key: "pending_verification", label: "Pending Verification" },
  { key: "verified", label: "Verified Teams" },
  { key: "rejected", label: "Rejected" },
  { key: "closed", label: "Closed" },
  { key: "all", label: "All Guilds & Teams" },
] as const;

function mapGuildStatusLabel(status: GuildPostRecord["status"]): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "rejected":
      return "Rejected";
    case "closed":
      return "Closed";
    default:
      return "Pending Review";
  }
}

export default function GuildsModerationPage() {
  const { state, showToast } = useBuildX();
  const [posts, setPosts] = useState<GuildPostRecord[]>([]);
  const [domains, setDomains] = useState<GuildDomainOption[]>(DEFAULT_GUILD_DOMAINS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<(typeof STATUS_TABS)[number]["key"]>("all");
  const [actingId, setActingId] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  // Create / Edit Guild Dialog State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<GuildPostRecord | null>(null);
  const [submittingForm, setSubmittingForm] = useState(false);
  const [formState, setFormState] = useState({
    domainSlug: "ai-ml",
    departmentCode: "CSE",
    teamName: "",
    projectTitle: "",
    subject: "",
    problemStatement: "",
    abstract: "",
    leadEmail: "",
    contactPhone: "",
    repoUrl: "",
    autoVerify: true,
  });

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/guilds", { cache: "no-store" });
      const data = (await res.json()) as {
        posts?: GuildPostRecord[];
        domains?: GuildDomainOption[];
        error?: string;
      };
      if (data.error) {
        setError(data.error);
      }
      if (Array.isArray(data.domains) && data.domains.length > 0) {
        setDomains(data.domains);
      }
      setPosts(data.posts ?? []);
    } catch {
      setError("Unable to load guild submissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const openCreateDialog = () => {
    setEditingPost(null);
    setFormState({
      domainSlug: domains[0]?.slug ?? "ai-ml",
      departmentCode: state.departments[0]?.code ?? "CSE",
      teamName: "",
      projectTitle: "",
      subject: "",
      problemStatement: "",
      abstract: "",
      leadEmail: "",
      contactPhone: state.currentUser?.phone ?? "",
      repoUrl: "",
      autoVerify: true,
    });
    setDialogOpen(true);
  };

  const openEditDialog = (post: GuildPostRecord) => {
    setEditingPost(post);
    setFormState({
      domainSlug: post.domain_slug || "ai-ml",
      departmentCode: post.department_code || "CSE",
      teamName: post.team_name,
      projectTitle: post.project_title,
      subject: post.subject,
      problemStatement: post.problem_statement ?? "",
      abstract: post.abstract,
      leadEmail: post.author_email ?? "",
      contactPhone: post.contact_phone ?? "",
      repoUrl: post.repo_url ?? "",
      autoVerify: post.status === "verified",
    });
    setDialogOpen(true);
  };

  const handleSaveGuild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !formState.teamName.trim() ||
      !formState.projectTitle.trim() ||
      formState.abstract.trim().length < 10
    ) {
      showToast(
        "Enter team name, project title, and an abstract of at least 10 characters.",
        "error",
      );
      return;
    }

    setSubmittingForm(true);
    try {
      const res = await fetch("/api/guilds", {
        method: editingPost ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingPost
            ? {
                id: editingPost.id,
                domainSlug: formState.domainSlug,
                departmentCode: formState.departmentCode,
                teamName: formState.teamName.trim(),
                projectTitle: formState.projectTitle.trim(),
                subject: formState.subject.trim() || undefined,
                problemStatement: formState.problemStatement.trim(),
                abstract: formState.abstract.trim(),
                repoUrl: formState.repoUrl.trim() || null,
              }
            : {
                domainSlug: formState.domainSlug,
                departmentCode: formState.departmentCode,
                teamName: formState.teamName.trim(),
                projectTitle: formState.projectTitle.trim(),
                subject: formState.subject.trim() || undefined,
                problemStatement: formState.problemStatement.trim(),
                abstract: formState.abstract.trim(),
                leadEmail: formState.leadEmail.trim() || undefined,
                contactPhone: formState.contactPhone.trim() || undefined,
                repoUrl: formState.repoUrl.trim() || undefined,
                autoVerify: formState.autoVerify,
              },
        ),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Failed to save guild record.", "error");
        return;
      }
      showToast(
        editingPost
          ? `Updated guild team "${formState.teamName.trim()}".`
          : `Created guild team "${formState.teamName.trim()}".`,
      );
      setDialogOpen(false);
      await loadPosts();
    } finally {
      setSubmittingForm(false);
    }
  };

  const handleDecision = async (
    id: string,
    status: "verified" | "rejected" | "closed" | "pending_verification",
  ) => {
    setActingId(id);
    setError(null);
    try {
      const res = await fetch("/api/guilds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status,
          ...(notesById[id] !== undefined ? { adminNote: notesById[id] } : {}),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to update guild submission.");
        showToast(data.error ?? "Failed to update guild submission.", "error");
        return;
      }
      showToast(
        status === "verified"
          ? "Guild team verified and student notified."
          : status === "rejected"
            ? "Guild submission rejected with feedback."
            : status === "closed"
              ? "Guild team marked closed."
              : "Guild team reopened for verification.",
      );
      await loadPosts();
    } catch {
      setError("Network error while updating guild submission.");
    } finally {
      setActingId(null);
    }
  };

  const handleDeleteGuild = async (post: GuildPostRecord) => {
    if (
      !window.confirm(`Delete guild submission "${post.project_title}" (Team ${post.team_name})?`)
    ) {
      return;
    }
    setActingId(post.id);
    try {
      const res = await fetch(`/api/guilds?id=${encodeURIComponent(post.id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "Failed to delete guild record.", "error");
        return;
      }
      showToast(`Deleted guild record "${post.project_title}".`);
      await loadPosts();
    } finally {
      setActingId(null);
    }
  };

  const filtered = activeTab === "all" ? posts : posts.filter((p) => p.status === activeTab);

  const pendingCount = posts.filter((p) => p.status === "pending_verification").length;
  const verifiedCount = posts.filter((p) => p.status === "verified").length;

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Guilds & Team Management"
        description="Create, verify, moderate, and manage student Guild collaborations across engineering domains. Verified Guild teams automatically appear in Student Portal Guilds & Teams."
        icon={Users}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadPosts()}
              disabled={loading}
              className="bg-white/90 text-xs"
            >
              <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openCreateDialog}
              className="gap-1.5 text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Guild Team
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-slate-200/80 shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
              <Clock className="h-4 w-4" />
              Pending Verification
            </div>
            <p className="font-display mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {pendingCount}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Verified Active Teams
            </div>
            <p className="font-display mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {verifiedCount}
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-200/80 shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <Users className="h-4 w-4" />
              Total Guild Submissions
            </div>
            <p className="font-display mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              {posts.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {STATUS_TABS.map((tab) => (
          <Button
            key={tab.key}
            type="button"
            size="sm"
            variant={activeTab === tab.key ? "default" : "outline"}
            onClick={() => setActiveTab(tab.key)}
            className="text-xs"
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <Card className="border-slate-200/80 shadow-xs">
          <CardContent className="p-10 text-center text-xs text-slate-500">
            Loading guild teams &amp; submissions…
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="border-slate-200/80 shadow-xs">
          <EmptyState
            title="No guild teams found"
            description="Create a new Guild team or review student Guild requests submitted from the Student Portal."
            actionLabel="Create Guild Team"
            onAction={openCreateDialog}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map((post) => (
            <Card key={post.id} className="border-slate-200/80 shadow-xs">
              <CardContent className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <AvatarMonogram name={post.author_name} size="md" tone="accent" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#e6f0ff] px-2 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">
                          {post.domain_name}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {post.department_code}
                        </span>
                        <StatusTag status={mapGuildStatusLabel(post.status)} />
                      </div>
                      <h2 className="font-display mt-1.5 text-base font-semibold text-slate-900">
                        {post.project_title}{" "}
                        <span className="font-sans text-xs font-normal text-slate-500">
                          · Team {post.team_name}
                        </span>
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Lead: <strong className="text-slate-700">{post.author_name}</strong>
                        {post.author_roll_number ? ` (${post.author_roll_number})` : ""} ·{" "}
                        {post.author_email || post.contact_phone} · {post.created_at.slice(0, 10)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {post.repo_url && (
                      <a
                        href={post.repo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Repository
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openEditDialog(post)}
                      className="h-8 gap-1 text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actingId === post.id}
                      onClick={() => void handleDeleteGuild(post)}
                      className="h-8 border-rose-200 px-2.5 text-xs text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-100 bg-[#f8faff] p-3.5 text-xs text-slate-700">
                  <p>
                    <strong className="text-slate-900">Subject:</strong> {post.subject}
                  </p>
                  {post.problem_statement && (
                    <p>
                      <strong className="text-slate-900">Problem Statement:</strong>{" "}
                      {post.problem_statement}
                    </p>
                  )}
                  <p className="leading-relaxed text-slate-600">{post.abstract}</p>
                </div>

                {Array.isArray(post.invited_members) && post.invited_members.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-medium text-slate-700">Pre-selected collaborators:</span>
                    {post.invited_members.map((m, i) => (
                      <span
                        key={`${post.id}-m-${i}`}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700"
                      >
                        {m.name || m.email}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3.5">
                  <Input
                    type="text"
                    value={notesById[post.id] ?? post.admin_note ?? ""}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder="Optional admin feedback / review note…"
                    className="min-w-[220px] flex-1 text-xs"
                  />

                  {post.status !== "verified" && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={actingId === post.id}
                      onClick={() => void handleDecision(post.id, "verified")}
                      className="bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      {post.status === "pending_verification"
                        ? "Approve & Verify Team"
                        : "Verify & Reopen"}
                    </Button>
                  )}

                  {post.status === "pending_verification" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actingId === post.id}
                      onClick={() => void handleDecision(post.id, "rejected")}
                      className="border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="mr-1.5 h-3.5 w-3.5" />
                      Reject
                    </Button>
                  )}

                  {post.status === "verified" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actingId === post.id}
                      onClick={() => void handleDecision(post.id, "closed")}
                      className="text-xs"
                    >
                      <Archive className="mr-1.5 h-3.5 w-3.5" />
                      Close Team
                    </Button>
                  )}

                  {(post.status === "rejected" || post.status === "closed") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={actingId === post.id}
                      onClick={() => void handleDecision(post.id, "pending_verification")}
                      className="text-xs"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Move to Pending
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Guild Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingPost ? `Edit Guild Team: ${editingPost.team_name}` : "Create Guild Team"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editingPost
                ? "Update the guild domain, project title, team name, or technical abstract."
                : "Launch an official or student-led Guild collaboration team across Build-X domains."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveGuild} className="space-y-3.5 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="guild-domain">Engineering Domain</Label>
                <select
                  id="guild-domain"
                  value={formState.domainSlug}
                  onChange={(e) => setFormState((f) => ({ ...f, domainSlug: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                >
                  {domains.map((dom) => (
                    <option key={dom.slug} value={dom.slug}>
                      {dom.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="guild-dept">Department</Label>
                <select
                  id="guild-dept"
                  value={formState.departmentCode}
                  onChange={(e) => setFormState((f) => ({ ...f, departmentCode: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                >
                  {(state.departments.length > 0
                    ? state.departments
                    : [{ id: "CSE", code: "CSE", name: "Computer Science" }]
                  ).map((d) => (
                    <option key={d.id} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="guild-team-name">Team Name *</Label>
                <Input
                  id="guild-team-name"
                  value={formState.teamName}
                  onChange={(e) => setFormState((f) => ({ ...f, teamName: e.target.value }))}
                  placeholder="e.g. Neural Builders SVCE"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="guild-project-title">Project / Initiative Title *</Label>
                <Input
                  id="guild-project-title"
                  value={formState.projectTitle}
                  onChange={(e) => setFormState((f) => ({ ...f, projectTitle: e.target.value }))}
                  placeholder="e.g. Campus Autonomous Rover"
                  required
                />
              </div>
            </div>

            {!editingPost && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="guild-lead-email">Student Lead Email (Optional)</Label>
                  <Input
                    id="guild-lead-email"
                    type="email"
                    value={formState.leadEmail}
                    onChange={(e) => setFormState((f) => ({ ...f, leadEmail: e.target.value }))}
                    placeholder="Defaults to current admin account"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="guild-phone">Contact Number</Label>
                  <Input
                    id="guild-phone"
                    value={formState.contactPhone}
                    onChange={(e) => setFormState((f) => ({ ...f, contactPhone: e.target.value }))}
                    placeholder="+91 9876543210"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="guild-subject">Collaboration Subject</Label>
              <Input
                id="guild-subject"
                value={formState.subject}
                onChange={(e) => setFormState((f) => ({ ...f, subject: e.target.value }))}
                placeholder="Short collaboration call headline"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="guild-problem">Problem Statement</Label>
              <Textarea
                id="guild-problem"
                rows={2}
                value={formState.problemStatement}
                onChange={(e) => setFormState((f) => ({ ...f, problemStatement: e.target.value }))}
                placeholder="What engineering challenge is this Guild team tackling?"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="guild-abstract">Technical Abstract &amp; Needed Roles *</Label>
              <Textarea
                id="guild-abstract"
                rows={3}
                value={formState.abstract}
                onChange={(e) => setFormState((f) => ({ ...f, abstract: e.target.value }))}
                placeholder="Describe architecture, stack, and open collaborator roles (min 10 chars)..."
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="guild-repo">Repository URL (Optional)</Label>
              <Input
                id="guild-repo"
                type="url"
                value={formState.repoUrl}
                onChange={(e) => setFormState((f) => ({ ...f, repoUrl: e.target.value }))}
                placeholder="https://github.com/..."
              />
            </div>

            {!editingPost && (
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-blue-100 bg-[#f8faff] px-3 py-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={formState.autoVerify}
                  onChange={(e) => setFormState((f) => ({ ...f, autoVerify: e.target.checked }))}
                />
                <span>Verify immediately and publish active team to Student Portal</span>
              </label>
            )}

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingForm}>
                {submittingForm ? "Saving…" : editingPost ? "Save Changes" : "Create Guild Team"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Copy, Download, Pencil, Plus, QrCode, RefreshCw } from "lucide-react";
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
import { EmptyState, PageHeroBanner, StatusTag } from "@/components/common/UiPrimitives";
import { useBuildX } from "@/context/BuildXContext";
import {
  APPLICATION_STAGES,
  joinLink,
  stageLabel,
  suggestRoleCode,
  type ApplicationStage,
  type JoinApplicationRecord,
  type JoinRoleRecord,
} from "@/lib/applications";
import { istDate, istTime, istToUtcIso } from "@/lib/ist";

const selectClass =
  "h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus-visible:outline-2 focus-visible:outline-[var(--bx-accent)]/40";
const SHOWN = 100;

type RoleForm = {
  id?: string;
  code: string;
  codeEdited: boolean;
  title: string;
  summary: string;
  closesOn: string;
  isOpen: boolean;
};

const emptyRole: RoleForm = {
  code: "",
  codeEdited: false,
  title: "",
  summary: "",
  closesOn: "",
  isOpen: true,
};

const roleIsOpen = (role: JoinRoleRecord) =>
  role.isOpen && (!role.closesAt || new Date(role.closesAt) > new Date());

export default function ApplicationsPage() {
  const { state, showToast } = useBuildX();
  const [roles, setRoles] = useState<JoinRoleRecord[]>([]);
  const [applications, setApplications] = useState<JoinApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"people" | "roles">("people");
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<ApplicationStage | "all">("all");
  const [roleId, setRoleId] = useState("all");
  const [source, setSource] = useState("all");
  const [selected, setSelected] = useState<JoinApplicationRecord | null>(null);
  const [roleForm, setRoleForm] = useState<RoleForm | null>(null);
  const [sharing, setSharing] = useState<JoinRoleRecord | null>(null);
  const [shareSource, setShareSource] = useState("");
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const isSuperAdmin = state.currentUser?.role === "super_admin";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/applications", { cache: "no-store" });
      const data = (await res.json()) as {
        roles?: JoinRoleRecord[];
        applications?: JoinApplicationRecord[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error);
      setRoles(data.roles ?? []);
      setApplications(data.applications ?? []);
    } catch (err) {
      setError((err as Error).message || "Applications could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const link = sharing ? joinLink(sharing.code, shareSource) : "";
  useEffect(() => {
    if (!link) return;
    let current = true;
    void QRCode.toDataURL(link, { width: 1024, margin: 2, errorCorrectionLevel: "M" }).then(
      (url) => {
        if (current) setQr(url);
      },
    );
    return () => {
      current = false;
    };
  }, [link]);

  const sources = useMemo(
    () => [...new Set(applications.map((item) => item.source).filter(Boolean))].sort(),
    [applications],
  );
  const scoped = useMemo(() => {
    const text = query.trim().toLowerCase();
    return applications.filter(
      (item) =>
        (roleId === "all" || item.roleId === roleId) &&
        (source === "all" || item.source === source) &&
        (!text ||
          [item.fullName, item.email, item.phone, item.rollNumber, item.reference, item.skills]
            .join(" ")
            .toLowerCase()
            .includes(text)),
    );
  }, [applications, query, roleId, source]);
  const visible = stage === "all" ? scoped : scoped.filter((item) => item.stage === stage);

  const request = async (method: string, body: object | null, url = "/api/applications") => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error ?? "The change could not be saved.", "error");
        return false;
      }
      await load();
      return true;
    } catch {
      showToast("The change could not be saved. Check your connection.", "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveRole = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!roleForm) return;
    const payload = {
      type: "role",
      id: roleForm.id,
      code: roleForm.code,
      title: roleForm.title,
      summary: roleForm.summary,
      isOpen: roleForm.isOpen,
      closesAt: roleForm.closesOn ? istToUtcIso(roleForm.closesOn, "23:59") : null,
    };
    if (await request(roleForm.id ? "PATCH" : "POST", payload)) {
      showToast(roleForm.id ? "Role saved." : `Role ${roleForm.code.toUpperCase()} created.`);
      setRoleForm(null);
    }
  };

  const toggleRole = async (role: JoinRoleRecord) => {
    const opening = !roleIsOpen(role);
    const saved = await request("PATCH", {
      ...role,
      type: "role",
      isOpen: opening,
      // Reopening a role whose closing date has passed clears that date.
      closesAt:
        opening && role.closesAt && new Date(role.closesAt) <= new Date() ? null : role.closesAt,
    });
    if (saved) showToast(opening ? `${role.code} is open.` : `${role.code} is closed.`);
  };

  const saveApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    const saved = await request("PATCH", {
      id: selected.id,
      stage: selected.stage,
      staffNotes: selected.staffNotes,
    });
    if (saved) {
      showToast(`${selected.fullName} saved.`);
      setSelected(null);
    }
  };

  const deleteApplication = async () => {
    if (
      !selected ||
      !window.confirm(`Permanently delete the application from ${selected.fullName}?`)
    ) {
      return;
    }
    if (await request("DELETE", null, `/api/applications?id=${selected.id}`)) {
      showToast("Application deleted.");
      setSelected(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeroBanner
        title="Team Applications"
        description="Create roles, share each one as a code, link or QR code, and follow applicants from first contact to selection. Applicants do not need an account."
        actions={
          <>
            <Button variant="outline" className="gap-1.5" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button
              variant="outline"
              className="gap-1.5"
              disabled={!applications.length}
              onClick={() => window.location.assign("/api/applications?format=csv")}
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button
              className="gap-1.5"
              onClick={() => {
                setTab("roles");
                setRoleForm(emptyRole);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> New role
            </Button>
          </>
        }
      />

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {(
          [
            ["people", `Applicants (${applications.length})`],
            ["roles", `Roles (${roles.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm font-semibold ${
              tab === key
                ? "border-[var(--bx-accent)] text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" className="text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {tab === "people" ? (
        <>
          <div className="flex flex-wrap gap-2">
            {[{ id: "all" as const, label: "All" }, ...APPLICATION_STAGES].map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={stage === item.id ? "default" : "outline"}
                aria-pressed={stage === item.id}
                onClick={() => setStage(item.id)}
              >
                {item.label}{" "}
                {item.id === "all"
                  ? scoped.length
                  : scoped.filter((entry) => entry.stage === item.id).length}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              aria-label="Search applicants"
              placeholder="Search name, email, phone, roll number"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="max-w-xs"
            />
            <select
              aria-label="Role"
              className={selectClass}
              value={roleId}
              onChange={(event) => setRoleId(event.target.value)}
            >
              <option value="all">All roles</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.code} · {role.title}
                </option>
              ))}
            </select>
            {sources.length ? (
              <select
                aria-label="Source"
                className={selectClass}
                value={source}
                onChange={(event) => setSource(event.target.value)}
              >
                <option value="all">All sources</option>
                {sources.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            ) : null}
          </div>
          <Card>
            <CardContent className="p-0">
              {loading && !applications.length ? (
                <p className="p-6 text-sm text-slate-500">Loading applicants</p>
              ) : visible.length === 0 ? (
                <EmptyState
                  title={applications.length ? "No applicants match" : "No applications yet"}
                  description={
                    applications.length
                      ? "Change the search or filters."
                      : "Open Roles and share a link or QR code to start receiving applications."
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        {["Applicant", "Role", "Department", "Source", "Applied", "Stage"].map(
                          (heading) => (
                            <th key={heading} className="px-4 py-3 font-medium">
                              {heading}
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visible.slice(0, SHOWN).map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelected(item)}
                              className="cursor-pointer text-left font-semibold text-slate-900 underline-offset-4 hover:underline"
                            >
                              {item.fullName}
                            </button>
                            <p className="text-slate-500">{item.email}</p>
                            {item.emailState === "Confirmed" ? null : (
                              <p className="text-amber-700">{item.emailState}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono">{item.roleCode}</td>
                          <td className="px-4 py-3">
                            {[item.departmentCode, item.studyYear ? `Year ${item.studyYear}` : ""]
                              .filter(Boolean)
                              .join(", ") || "Not given"}
                          </td>
                          <td className="px-4 py-3">{item.source || "Direct"}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {istDate(item.createdAt)} {istTime(item.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <StatusTag status={stageLabel(item.stage)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {visible.length > SHOWN ? (
                    <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
                      Showing the newest {SHOWN} of {visible.length}. Search or filter to narrow the
                      list, or export the CSV for all of them.
                    </p>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardContent className="divide-y divide-slate-100 p-0">
            {roles.length === 0 && !loading ? (
              <EmptyState
                title="No roles yet"
                description="Create a role to get a link and QR code."
              />
            ) : null}
            {roles.map((role) => {
              const open = roleIsOpen(role);
              const count = applications.filter((item) => item.roleId === role.id).length;
              return (
                <div
                  key={role.id}
                  className="flex flex-wrap items-start justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 flex-[1_1_18rem]">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{role.title}</p>
                      <span className="font-mono text-xs text-slate-500">{role.code}</span>
                      <StatusTag status={open ? "Active" : "Closed"} />
                    </div>
                    <p className="mt-1 max-w-2xl text-xs whitespace-pre-line text-slate-600">
                      {role.summary || "No description"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {count} {count === 1 ? "applicant" : "applicants"}
                      {role.closesAt ? `, closes ${istDate(role.closesAt)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        setShareSource("");
                        setSharing(role);
                      }}
                    >
                      <QrCode className="h-3.5 w-3.5" /> Share
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() =>
                        setRoleForm({
                          id: role.id,
                          code: role.code,
                          codeEdited: true,
                          title: role.title,
                          summary: role.summary,
                          closesOn: role.closesAt ? istDate(role.closesAt) : "",
                          isOpen: role.isOpen,
                        })
                      }
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void toggleRole(role)}
                    >
                      {open ? "Close" : "Open"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(roleForm)} onOpenChange={(open) => !open && setRoleForm(null)}>
        <DialogContent>
          {roleForm ? (
            <form onSubmit={saveRole} className="space-y-4">
              <DialogHeader>
                <DialogTitle>{roleForm.id ? `Edit ${roleForm.code}` : "New role"}</DialogTitle>
                <DialogDescription>
                  The code goes in the link and on slides. It cannot change after the role is
                  created, so printed QR codes keep working.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="role-title">Title</Label>
                <Input
                  id="role-title"
                  required
                  minLength={3}
                  maxLength={80}
                  placeholder="Web Developer"
                  value={roleForm.title}
                  onChange={(event) =>
                    setRoleForm({
                      ...roleForm,
                      title: event.target.value,
                      code: roleForm.codeEdited
                        ? roleForm.code
                        : suggestRoleCode(event.target.value),
                    })
                  }
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="role-code">Code</Label>
                  <Input
                    id="role-code"
                    required
                    disabled={Boolean(roleForm.id)}
                    placeholder="BX-WEB"
                    className="font-mono uppercase"
                    value={roleForm.code}
                    onChange={(event) =>
                      setRoleForm({
                        ...roleForm,
                        code: event.target.value.toUpperCase(),
                        codeEdited: true,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role-closes">Last day to apply (optional)</Label>
                  <Input
                    id="role-closes"
                    type="date"
                    value={roleForm.closesOn}
                    onChange={(event) => setRoleForm({ ...roleForm, closesOn: event.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="role-summary">Description</Label>
                <Textarea
                  id="role-summary"
                  rows={4}
                  maxLength={1200}
                  placeholder="What they will do, and what helps them do it well."
                  value={roleForm.summary}
                  onChange={(event) => setRoleForm({ ...roleForm, summary: event.target.value })}
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setRoleForm(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {roleForm.id ? "Save role" : "Create role"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(sharing)} onOpenChange={(open) => !open && setSharing(null)}>
        <DialogContent>
          {sharing ? (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>Share {sharing.title}</DialogTitle>
                <DialogDescription>
                  Name the presentation or poster to see later which one brought each applicant.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="share-source">Where will you share it? (optional)</Label>
                <Input
                  id="share-source"
                  maxLength={40}
                  placeholder="cse-seminar"
                  value={shareSource}
                  onChange={(event) => setShareSource(event.target.value)}
                />
              </div>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated in the browser
                <img
                  src={qr}
                  alt={`QR code for ${link}`}
                  className="mx-auto h-56 w-56 rounded-lg border border-slate-200"
                />
              ) : null}
              <p className="text-center font-mono text-xs break-all text-slate-700">{link}</p>
              <DialogFooter>
                <Button
                  variant="outline"
                  className="gap-1.5"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(link)
                      .then(() => showToast("Link copied."))
                      .catch(() => showToast("The link could not be copied.", "error"))
                  }
                >
                  <Copy className="h-3.5 w-3.5" /> Copy link
                </Button>
                <a
                  href={qr || undefined}
                  download={`${sharing.code.toLowerCase()}-qr.png`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--bx-accent)] px-4 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Download QR code
                </a>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[88vh] overflow-y-auto">
          {selected ? (
            <form onSubmit={saveApplication} className="space-y-4">
              <DialogHeader>
                <DialogTitle>{selected.fullName}</DialogTitle>
                <DialogDescription>
                  {selected.roleTitle} ({selected.roleCode}), {selected.reference}
                </DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-xs">
                <dt className="text-slate-500">Email</dt>
                <dd>
                  <a className="underline" href={`mailto:${selected.email}`}>
                    {selected.email}
                  </a>{" "}
                  ({selected.emailState.toLowerCase()})
                </dd>
                <dt className="text-slate-500">Phone</dt>
                <dd>
                  <a className="underline" href={`tel:${selected.phone}`}>
                    {selected.phone}
                  </a>
                </dd>
                <dt className="text-slate-500">Roll number</dt>
                <dd>{selected.rollNumber || "Not given"}</dd>
                <dt className="text-slate-500">Department</dt>
                <dd>
                  {[selected.departmentCode, selected.studyYear ? `Year ${selected.studyYear}` : ""]
                    .filter(Boolean)
                    .join(", ") || "Not given"}
                </dd>
                <dt className="text-slate-500">Skills</dt>
                <dd>{selected.skills || "Not given"}</dd>
                <dt className="text-slate-500">Work</dt>
                <dd className="break-all">
                  {/^https?:\/\//.test(selected.workUrl) ? (
                    <a
                      className="underline"
                      href={selected.workUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      {selected.workUrl}
                    </a>
                  ) : (
                    "Not given"
                  )}
                </dd>
              </dl>
              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500">Why they want to join</p>
                <p className="mt-1 text-sm whitespace-pre-wrap text-slate-800">
                  {selected.motivation}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="app-stage">Stage</Label>
                <select
                  id="app-stage"
                  className={`${selectClass} w-full`}
                  value={selected.stage}
                  onChange={(event) =>
                    setSelected({ ...selected, stage: event.target.value as ApplicationStage })
                  }
                >
                  {APPLICATION_STAGES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500">
                  Applicants are not told about stage changes. Email or call them yourself.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="app-notes">Staff notes</Label>
                <Textarea
                  id="app-notes"
                  rows={3}
                  maxLength={2000}
                  value={selected.staffNotes}
                  onChange={(event) => setSelected({ ...selected, staffNotes: event.target.value })}
                />
              </div>
              <DialogFooter>
                {isSuperAdmin ? (
                  <Button
                    variant="outline"
                    className="mr-auto text-rose-700"
                    disabled={busy}
                    onClick={() => void deleteApplication()}
                  >
                    Delete
                  </Button>
                ) : null}
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  Save
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

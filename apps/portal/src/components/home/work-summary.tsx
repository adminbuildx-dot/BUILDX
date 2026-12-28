"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useStudentStore } from "@/lib/student-store";
import type { ProjectStatus, StudentProject } from "@/lib/types";

const STAGES: { label: string; statuses: ProjectStatus[] }[] = [
  { label: "Draft", statuses: ["draft"] },
  { label: "Submitted", statuses: ["unverified", "submitted"] },
  { label: "In review", statuses: ["under_review", "in_progress"] },
  { label: "Changes asked", statuses: ["revision_required"] },
  { label: "Verified", statuses: ["approved", "published", "featured"] },
];

/** Where the student's own projects stand, in the order a project moves. */
export function ProjectPipeline({ projects }: { projects: StudentProject[] }) {
  return (
    <section aria-label="Your projects by stage">
      <ol className="bg-card grid grid-cols-2 overflow-hidden rounded-xl border sm:grid-cols-5">
        {STAGES.map((stage) => {
          const count = projects.filter((p) => stage.statuses.includes(p.status)).length;
          return (
            <li key={stage.label} className="-mb-px -ml-px border-b border-l">
              <Link
                href="/projects"
                className="hover:bg-muted/60 flex h-full flex-col gap-1 px-4 py-3.5 transition-colors"
              >
                <span
                  className={`text-2xl font-semibold tabular-nums ${count === 0 ? "text-muted-foreground/60" : ""}`}
                >
                  {count}
                </span>
                <span className="text-muted-foreground text-sm">{stage.label}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Things waiting on the student. Renders nothing when there is nothing to do. */
export function NeedsAttention({ projects }: { projects: StudentProject[] }) {
  const { state } = useStudentStore();
  const { viewer } = state;
  const email = viewer.email.toLowerCase();
  const items: { key: string; title: string; detail: string; href: string }[] = [];

  if (!viewer.rollNumber || !viewer.phone) {
    items.push({
      key: "profile",
      title: "Finish your profile",
      detail: `Add your ${[!viewer.rollNumber && "roll number", !viewer.phone && "phone number"].filter(Boolean).join(" and ")} so teammates and staff can identify you.`,
      href: "/settings/profile",
    });
  }
  for (const p of projects) {
    if (p.ownerId !== viewer.id || p.status !== "revision_required") continue;
    items.push({
      key: p.id,
      title: `Changes asked on ${p.title}`,
      detail: p.latestReview?.feedback || "Open the project to update and resubmit it.",
      href: `/projects/${p.id}`,
    });
  }
  const invites = state.invites.filter(
    (i) =>
      i.status === "pending" &&
      (i.direction ? i.direction === "received" : i.email?.toLowerCase() === email),
  );
  if (invites.length > 0) {
    items.push({
      key: "invites",
      title: invites.length === 1 ? "1 team invitation" : `${invites.length} team invitations`,
      detail: `From ${invites.map((i) => i.teamName).join(", ")}`,
      href: "/teams",
    });
  }
  for (const t of state.supportTickets) {
    if (t.unreadAdminReplyCount < 1) continue;
    items.push({
      key: t.id,
      title: "The support team replied",
      detail: t.subject,
      href: "/help",
    });
  }
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="attention-heading" className="grid gap-2">
      <h2 id="attention-heading" className="text-sm font-semibold">
        Needs your attention
      </h2>
      <ul className="bg-card divide-y rounded-xl border">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className="hover:bg-muted/60 group flex items-center justify-between gap-4 px-4 py-3 transition-colors"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium">{item.title}</span>
                <span className="text-muted-foreground line-clamp-1 text-sm">{item.detail}</span>
              </span>
              <ChevronRight
                className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

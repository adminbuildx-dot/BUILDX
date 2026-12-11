import { DepartmentCode, Project, ProjectCategory } from "../types";

type ProjectRow = Record<string, unknown>;

const DEPARTMENTS: DepartmentCode[] = [
  "CSM",
  "CSC",
  "CSD",
  "CSE",
  "IT",
  "EEE",
  "ECE",
  "MECH",
  "CIVIL",
];

const CATEGORIES: ProjectCategory[] = [
  "AI/ML",
  "IoT",
  "Cybersecurity",
  "Healthcare",
  "Sustainability",
  "EdTech",
  "Robotics",
  "Software",
  "Hardware",
  "Web",
];
const REQUEST_TIMEOUT_MS = 15_000;

function firstValue(row: ProjectRow, ...keys: string[]): unknown {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key];
  }
  return undefined;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function number(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function isApproved(row: ProjectRow): boolean {
  const status = text(row.status).toLowerCase();
  return status === "published" || status === "featured";
}

function toProject(row: ProjectRow): Project | null {
  if (!isApproved(row)) return null;
  const status = text(row.status).toLowerCase();

  const id = text(firstValue(row, "id", "slug"));
  const title = text(firstValue(row, "title", "name"));
  const department = text(firstValue(row, "department", "department_code")) as DepartmentCode;
  const category = text(firstValue(row, "category", "domain")) as ProjectCategory;
  const shortDesc = text(firstValue(row, "shortDesc", "short_desc", "summary", "description"));
  if (!id || !title || !DEPARTMENTS.includes(department) || !CATEGORIES.includes(category)) {
    return null;
  }

  const teamMembers = Array.isArray(row.teamMembers)
    ? (row.teamMembers as Project["teamMembers"])
    : Array.isArray(row.team_members)
      ? (row.team_members as Project["teamMembers"])
      : [];
  const images = stringArray(firstValue(row, "images", "image_urls", "imageUrls"));
  const uploadedBy = text(firstValue(row, "uploadedBy", "uploaded_by", "creator_name"), "Student");
  const teamSize = number(firstValue(row, "teamSize", "team_size")) ?? (teamMembers.length || undefined);
  const rowTeamType = text(firstValue(row, "teamType", "team_type"));
  const teamType =
    rowTeamType === "Team" || rowTeamType === "Individual"
      ? rowTeamType
      : teamSize === undefined
        ? undefined
        : teamSize > 1
          ? "Team"
          : "Individual";

  return {
    id,
    title,
    shortDesc,
    problemStatement: text(firstValue(row, "problemStatement", "problem_statement")),
    abstract: text(row.abstract),
    department,
    category,
    tags: stringArray(row.tags),
    status: "Verified",
    verified: true,
    featured: status === "featured" || firstValue(row, "featured", "is_featured") === true,
    teamType,
    teamSize,
    teamMembers,
    images,
    githubUrl: text(firstValue(row, "githubUrl", "github_url")),
    deployedUrl: text(firstValue(row, "deployedUrl", "deployed_url", "demo_url")),
    demoVideoUrl: text(firstValue(row, "demoVideoUrl", "demo_video_url")) || undefined,
    demoDuration: text(firstValue(row, "demoDuration", "demo_duration")) || undefined,
    views: number(firstValue(row, "views", "view_count")),
    likes: number(firstValue(row, "likes", "like_count")),
    followersCount: number(firstValue(row, "followersCount", "followers_count")),
    uploadedAt: text(firstValue(row, "uploadedAt", "uploaded_at", "created_at")),
    uploadedBy,
    authorAvatar: text(firstValue(row, "authorAvatar", "author_avatar", "avatar_url")),
    academicYear: text(firstValue(row, "academicYear", "academic_year")),
    verifiedBy: text(firstValue(row, "verifiedBy", "verified_by")) || undefined,
    verificationScore: number(firstValue(row, "verificationScore", "verification_score")),
    lastUpdated: text(firstValue(row, "lastUpdated", "updated_at")) || undefined,
  };
}

export async function fetchPublicProjects(signal?: AbortSignal): Promise<Project[]> {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    throw new Error("Public project data is not configured. Set the Supabase URL and anon key.");
  }

  const endpoint = new URL("/rest/v1/projects", url);
  endpoint.searchParams.set("select", "*");
  endpoint.searchParams.set("or", "(status.eq.published,status.eq.featured)");

  const controller = new AbortController();
  const forwardAbort = () => controller.abort();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    const response = await fetch(endpoint, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Could not load approved projects (HTTP ${response.status}).`);
    }

    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) {
      throw new Error("The project service returned an unexpected response.");
    }

    if (rows.some((row) => typeof row !== "object" || row === null)) {
      throw new Error("The project service returned an unexpected response.");
    }

    const projects = (rows as ProjectRow[]).map(toProject);
    if (projects.some((project) => project === null)) {
      throw new Error("Approved project records are missing required display fields.");
    }

    return projects as Project[];
  } catch (error) {
    if (signal?.aborted) throw error;
    if (controller.signal.aborted) {
      throw new Error("Loading approved projects timed out. Please try again.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

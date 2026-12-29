import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, after } from "next/server";
import { cleanJoinInput, validateJoinInput } from "@/lib/join";
import {
  applicantMessage,
  loadMailSettings,
  sendMessage,
  shouldTellTeam,
  teamMessage,
  type JoinReceipt,
} from "@/lib/join-email";
import { DEVICE_COOKIE, createManageToken, fingerprint, isDeviceId } from "@/lib/join-identity";
import { getSiteAccess } from "@/lib/site-access/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

// A whole seminar hall can share one college address, so this only stops scripted floods.
const MAX_PER_ADDRESS_PER_HOUR = 300;
// Fixed, not taken from the request, so a forged host can never reach an email link.
const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "https://app.buildxsvce.me").replace(
  /\/$/,
  "",
);
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Which rule stopped a second application, by the database index that caught it. */
const DUPLICATES: [string, string][] = [
  [
    "buildx_join_one_per_email",
    "This email has already been used to apply. Check your inbox for the confirmation.",
  ],
  ["buildx_join_one_per_roll", "This roll number has already been used to apply."],
  ["buildx_join_one_per_phone", "This mobile number has already been used to apply."],
  [
    "buildx_join_one_per_device",
    "An application was already sent from this device. Each student applies once, from their own device.",
  ],
];

const refuse = (status: number, error: string, errors?: Record<string, string | undefined>) =>
  NextResponse.json({ ok: false, error, errors }, { status });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && host && URL.canParse(origin) && new URL(origin).host !== host) {
    return refuse(403, "This form can only be sent from the BuildX site.");
  }

  const raw = await request.text();
  if (raw.length > 8_000) return refuse(413, "The application is too long.");
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") throw new Error("shape");
    body = parsed as Record<string, unknown>;
  } catch {
    return refuse(400, "The application could not be read.");
  }

  // Hidden field that people never see. Automated form fillers usually complete it.
  if (body.website) return refuse(400, "The application could not be sent.");

  const input = cleanJoinInput(body);
  const errors = validateJoinInput(input);
  if (Object.keys(errors).length > 0) return refuse(400, "Please check the marked fields.", errors);

  if (!(await getSiteAccess()).applicationsOpen) {
    return refuse(403, "Applications are closed right now.");
  }
  const deviceId = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!isDeviceId(deviceId)) {
    return refuse(400, "Please allow cookies for this site, reload the page and send it again.");
  }
  const admin = createAdminSupabaseClient();
  if (!admin) return refuse(503, "Applications are unavailable right now. Please try again later.");

  const { data: role } = await admin
    .from("buildx_join_roles")
    .select("id, title, is_open, closes_at")
    .eq("code", input.roleCode)
    .maybeSingle();
  if (!role || !role.is_open || (role.closes_at && new Date(role.closes_at) <= new Date())) {
    return refuse(409, "This role is no longer taking applications.");
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  const ipHash = fingerprint("address", address);
  const table = () => admin.from("buildx_join_applications");
  const recent = await table()
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((recent.count ?? 0) >= MAX_PER_ADDRESS_PER_HOUR) {
    return refuse(429, "Too many applications from this network. Please try again in an hour.");
  }

  const token = createManageToken();
  const reference = `BXA-${Array.from({ length: 7 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;
  const { data: saved, error } = await table()
    .insert({
      reference,
      manage_token_hash: fingerprint("token", token),
      device_hash: fingerprint("device", deviceId),
      role_id: role.id,
      full_name: input.fullName,
      email: input.email,
      phone: input.phone,
      roll_number: input.rollNumber,
      department_code: input.departmentCode,
      study_year: input.studyYear ? Number(input.studyYear) : null,
      skills: input.skills,
      work_url: input.workUrl,
      motivation: input.motivation,
      source: input.source,
      ip_hash: ipHash,
    })
    .select("id")
    .single();
  if (error?.code === "23505") {
    const rule = DUPLICATES.find(([index]) => error.message.includes(index));
    return refuse(409, rule?.[1] ?? "You have already applied.");
  }
  if (error) {
    console.error("Join application was not saved:", error.message);
    return refuse(500, "Your application could not be saved. Please try again.");
  }
  const receipt: JoinReceipt = {
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    rollNumber: input.rollNumber,
    department: input.departmentCode,
    year: input.studyYear,
    roleTitle: role.title,
    roleCode: input.roleCode,
    reference,
    source: input.source,
  };
  // The applicant sees the result straight away; the emails follow.
  after(async () => {
    const keys = await loadMailSettings(admin);
    const sent = await sendMessage(
      keys,
      applicantMessage(receipt, `${SITE_URL}/join/confirm/${token}`),
    );
    await table()
      .update({ email_status: sent ? "sent" : "failed" })
      .eq("id", saved.id);
    const today = await table()
      .select("id", { count: "exact", head: true })
      .gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
    const count = today.count ?? 1;
    if (shouldTellTeam(count)) await sendMessage(keys, teamMessage(receipt, keys.teamInbox, count));
  });
  return NextResponse.json({ ok: true, reference, roleTitle: role.title }, { status: 201 });
}

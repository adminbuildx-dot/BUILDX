import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginCard } from "@/components/auth/LoginCard";
import { resolveCurrentSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Staff sign-in" };

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const session = await resolveCurrentSession();
  const sp = await searchParams;
  const next =
    typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//")
      ? sp.next
      : "/";

  if (!session.signedOut && session.user) {
    redirect(next);
  }

  return <LoginCard nextPath={next} />;
}

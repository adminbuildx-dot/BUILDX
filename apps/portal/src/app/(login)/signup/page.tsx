import { cookies } from "next/headers";
import { getSiteAccess } from "@/lib/site-access/server";
import { PREVIEW_COOKIE } from "@/lib/site-access/types";
import { SignUpForm } from "./signup-form";

export default async function SignUpPage() {
  const access = await getSiteAccess((await cookies()).get(PREVIEW_COOKIE)?.value);
  return <SignUpForm emailOpen={access.emailSignupsOpen} />;
}

import type { Metadata } from "next";
import Link from "next/link";
import { OpeningCountdown } from "@/components/join/opening-countdown";
import { PublicFrame } from "@/components/join/public-frame";
import { WaitForOpening } from "@/components/join/wait-for-opening";
import { Button } from "@/components/ui/button";
import { getSiteAccess } from "@/lib/site-access/server";
import { SUPPORT_EMAIL } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "BuildX · Student portal" },
  robots: { index: false },
};

function formatOpening(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

export default async function ClosedPage() {
  const access = await getSiteAccess();
  const email = access.contactEmail || SUPPORT_EMAIL;
  const canJoin = access.showJoinLink && access.applicationsOpen;

  return (
    <PublicFrame>
      <WaitForOpening />
      <div className="max-w-2xl space-y-8 sm:py-10">
        <div className="space-y-4">
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-5xl">
            {access.title || "The student portal is closed for now"}
          </h1>
          <p className="text-muted-foreground text-base leading-relaxed whitespace-pre-line sm:text-lg">
            {access.message || "We are getting things ready. Please check back soon."}
          </p>
        </div>
        {access.opensAt ? (
          <div className="space-y-3">
            <OpeningCountdown opensAt={access.opensAt} />
            <p className="text-sm">Opens {formatOpening(access.opensAt)} IST</p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3">
          {canJoin ? (
            <Button asChild size="lg">
              <Link href="/join">Join the BuildX team</Link>
            </Button>
          ) : null}
          {access.buttonLabel && access.buttonUrl ? (
            <Button asChild size="lg" variant={canJoin ? "outline" : "default"}>
              <a href={access.buttonUrl}>{access.buttonLabel}</a>
            </Button>
          ) : null}
        </div>
        <p className="text-muted-foreground text-sm">
          Questions? Write to{" "}
          <a className="text-foreground underline underline-offset-4" href={`mailto:${email}`}>
            {email}
          </a>
          .
        </p>
      </div>
    </PublicFrame>
  );
}

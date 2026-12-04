import { PlaceholderPage } from "@buildx/ui/blocks/placeholder-page";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Settings"
      description="Profile, account, privacy and data export."
      team="portal"
      issue="PORTAL-27"
      capabilities={[
        "Edit profile fields (protected columns enforced by trigger)",
        "Connected accounts (Google)",
        "Download my data (JSON) + request deletion (deletion_requested_at)",
        "Sessions (sessions_audit)",
      ]}
    />
  );
}

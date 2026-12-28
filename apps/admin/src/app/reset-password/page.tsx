import type { Metadata } from "next";
import { ResetPasswordCard } from "@/components/auth/ResetPasswordCard";

export const metadata: Metadata = { title: "Choose a password" };

export default function ResetPasswordPage() {
  return <ResetPasswordCard />;
}

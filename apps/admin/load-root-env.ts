import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";

/**
 * Monorepo: one .env.local at the repo root for local runs.
 * On Vercel, project environment variables are injected directly into process.env.
 */
if (!process.env.VERCEL) {
  loadEnvConfig(
    resolve(process.cwd(), "../.."),
    process.env.NODE_ENV !== "production",
    console,
    true,
  );
}

import { NextResponse } from "next/server";
import { getSiteAccess } from "@/lib/site-access/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getSiteAccess(), { headers: { "Cache-Control": "no-store" } });
}

import { UIProviders } from "@/components/blocks/theme";
import { BrandingProvider } from "@/components/layout/brand";
import { PortalShell } from "@/components/layout/portal-shell";
import { loadBranding } from "@/lib/branding";
import { StudentStoreProvider } from "@/lib/student-store";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/config";
import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const sans = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const display = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

const getBranding = () => loadBranding(getSupabaseUrl(), getSupabaseAnonKey());

export async function generateMetadata(): Promise<Metadata> {
  const { mark } = await getBranding();
  return {
    title: { default: "BuildX Student Portal", template: "%s · BuildX Portal" },
    description: "Share projects, find teammates and get guidance at SVCE.",
    icons: { icon: mark, apple: mark },
  };
}

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
    >
      <body className="min-h-svh font-sans">
        <UIProviders>
          <BrandingProvider value={await getBranding()}>
            <StudentStoreProvider>
              <PortalShell>{children}</PortalShell>
            </StudentStoreProvider>
          </BrandingProvider>
        </UIProviders>
      </body>
    </html>
  );
}

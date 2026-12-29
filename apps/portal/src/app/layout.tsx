import { UIProviders } from "@/components/blocks/theme";
import { PortalShell } from "@/components/layout/portal-shell";
import { StudentStoreProvider } from "@/lib/student-store";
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

export const metadata: Metadata = {
  title: { default: "BuildX Student Portal", template: "%s · BuildX Portal" },
  description: "Share projects, find teammates and get guidance at SVCE.",
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
    >
      <body className="min-h-svh font-sans">
        <UIProviders>
          <StudentStoreProvider>
            <PortalShell>{children}</PortalShell>
          </StudentStoreProvider>
        </UIProviders>
      </body>
    </html>
  );
}

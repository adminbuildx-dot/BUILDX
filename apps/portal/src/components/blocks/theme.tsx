"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import * as React from "react";
import { TooltipProvider } from "@/components/ui/overlay";
import { Toaster } from "@/components/ui/sonner";

/** Root providers. The portal is light only, like the public site. */
export function UIProviders({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" forcedTheme="light" enableSystem={false}>
      <TooltipProvider delayDuration={200}>
        {children}
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </NextThemesProvider>
  );
}

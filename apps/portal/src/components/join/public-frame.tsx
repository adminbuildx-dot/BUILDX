import { Brand, PartnerLogos } from "@/components/layout/brand";

/** Plain page frame for visitors who are not signed in. */
export function PublicFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background flex min-h-svh flex-col">
      <header className="bg-card border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <a href="https://www.buildxsvce.me" aria-label="BuildX home">
            <Brand />
          </a>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {children}
      </main>
      <footer className="bg-card border-t">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-6 px-4 py-5 sm:px-6">
          <PartnerLogos />
          <p className="text-muted-foreground text-xs">
            Sri Venkateswara College of Engineering, Tirupati
          </p>
        </div>
      </footer>
    </div>
  );
}

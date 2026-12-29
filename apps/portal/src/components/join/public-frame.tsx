import { ThemeToggle } from "@/components/blocks/theme";

/** Plain page frame for visitors who are not signed in. */
export function PublicFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <a href="https://www.buildxsvce.me" className="flex items-center gap-2 text-lg font-bold">
            <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-lg text-xs font-extrabold">
              BX
            </span>
            <span>
              Build<span className="text-accent-brand">X</span>
            </span>
          </a>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {children}
      </main>
      <footer className="text-muted-foreground border-t py-5 text-center text-xs">
        BuildX · Sri Venkateswara College of Engineering
      </footer>
    </div>
  );
}

import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/images/brand-mark.png"
      alt=""
      width={36}
      height={36}
      priority
      className={cn("size-8 shrink-0 object-contain", className)}
    />
  );
}

/** Logo and name, as on the public site. */
export function Brand() {
  return (
    <span className="font-display flex items-center gap-2 text-xl leading-none font-extrabold tracking-tight">
      <BrandMark />
      <span>
        Build-<span className="text-primary">X</span>
      </span>
    </span>
  );
}

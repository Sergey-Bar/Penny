import Link from "next/link";
import type { LucideIcon } from "lucide-react";

/** One round action under a page's figure: an icon in a circle with its name below. */
export function HeroLink({ href, label, Icon }: { href: string; label: string; Icon: LucideIcon }) {
  return (
    <Link
      href={href}
      className="press group grid w-20 justify-items-center gap-2 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <span className="hero-circle">
        <Icon className="size-5" strokeWidth={2.2} aria-hidden />
      </span>
      <span className="text-footnote font-medium text-balance">{label}</span>
    </Link>
  );
}

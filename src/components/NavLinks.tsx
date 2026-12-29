"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquareText, SlidersHorizontal, Sparkles } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Coach", icon: MessageSquareText },
  { href: "/tools", label: "Tools", icon: Sparkles },
  { href: "/admin", label: "Studio", icon: SlidersHorizontal },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active =
          item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
              active
                ? "bg-white text-zinc-950 shadow-sm"
                : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 ${
                active ? "text-zinc-950" : "text-zinc-400"
              }`}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

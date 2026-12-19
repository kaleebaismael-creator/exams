"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  FileDown,
  GraduationCap,
  LayoutDashboard,
  Settings,
  Users,
  UserRoundCog,
} from "lucide-react";

const items = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Students", href: "/students", icon: Users },
  { label: "Teachers", href: "/teachers", icon: UserRoundCog },
  { label: "Examinations", href: "/examinations", icon: BookOpenCheck },
  { label: "Room Management", href: "/rooms", icon: ClipboardCheck },
  { label: "Allocations", href: "/allocations", icon: BarChart3 },
  { label: "Reports", href: "/reports", icon: FileDown },
  { label: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col bg-[#102a43] text-white lg:flex">
      <div className="flex h-24 items-center gap-3 border-b border-white/10 px-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#c7a34b]/50 bg-white/10">
          <GraduationCap className="h-6 w-6 text-[#e0c276]" />
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d7b968]">Nyamata</p>
          <p className="mt-0.5 text-sm font-bold">High School</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex h-11 items-center gap-3 rounded-md px-3 text-sm transition ${
                active
                  ? "border-l-2 border-[#d7b968] bg-white/12 font-semibold text-white"
                  : "text-slate-300 hover:bg-white/7 hover:text-white"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 px-5 py-4">
        <p className="text-xs text-slate-400">Dean of Studies</p>
        <p className="mt-1 text-sm font-semibold">Administrator</p>
      </div>
    </aside>
  );
}

"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  NotebookPen,
  Settings,
  Sparkles,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { NAV_ITEMS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/lib/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Button } from "@/components/ui/button";

const ICONS: Record<(typeof NAV_ITEMS)[number]["icon"], LucideIcon> = {
  dashboard: LayoutDashboard,
  focus: Timer,
  sparkles: Sparkles,
  calendar: CalendarDays,
  tasks: ListChecks,
  analytics: BarChart3,
  review: NotebookPen,
  settings: Settings,
};

function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand({
  compact = false,
  onNavigate,
}: {
  compact?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href="/dashboard"
      onClick={onNavigate}
      className="flex items-center gap-2.5"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
        <GraduationCap className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Study Dashboard
        </span>
        {!compact ? (
          <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-slate-400">
            Personal Study
          </span>
        ) : null}
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className="flex-1 space-y-1 px-3 py-3" aria-label="メインメニュー">
      <p className="px-3 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
        メニュー
      </p>
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon];
        const active = isActivePath(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100",
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                active
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200",
              )}
            />
            <span className="truncate">{item.label}</span>
            {active ? (
              <span className="ml-auto size-1.5 rounded-full bg-indigo-500" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function UserPanel({ userEmail }: { userEmail: string }) {
  const initial = (userEmail[0] ?? "S").toUpperCase();

  return (
    <div className="border-t border-slate-200/80 p-3 dark:border-slate-800">
      <div className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              ログイン中
            </p>
            <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
              {userEmail || "ユーザー"}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <ThemeToggle />
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOut className="size-3.5" />
              ログアウト
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  userEmail,
  children,
}: {
  userEmail: string;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-dvh">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(60%_45%_at_50%_0%,rgba(99,102,241,0.07),transparent_70%)] dark:bg-[radial-gradient(60%_45%_at_50%_0%,rgba(129,140,248,0.09),transparent_70%)]" />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-slate-200/80 bg-white/85 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/85 lg:flex">
        <div className="flex h-16 items-center justify-between gap-2 px-5">
          <Brand />
          <NotificationBell align="left" />
        </div>
        <NavLinks />
        <UserPanel userEmail={userEmail} />
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/85 lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="メニューを開く"
            className="inline-flex size-9 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Menu className="size-5" />
          </button>
          <Brand compact />
        </div>
        <div className="flex items-center gap-1">
          <NotificationBell align="right" />
          <ThemeToggle />
        </div>
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="メニューを閉じる"
            className="absolute inset-0 animate-fade-in bg-slate-950/45 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex h-full w-[288px] animate-drawer-in flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex h-16 items-center justify-between px-5">
              <Brand onNavigate={() => setMobileOpen(false)} />
              <div className="flex items-center gap-1">
                <NotificationBell align="left" />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="閉じる"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <NavLinks onNavigate={() => setMobileOpen(false)} />
            <UserPanel userEmail={userEmail} />
          </div>
        </div>
      ) : null}

      <main className="lg:pl-[264px]">
        <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}

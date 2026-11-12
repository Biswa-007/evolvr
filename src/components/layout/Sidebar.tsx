"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  Dumbbell,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Swords,
  UserCircle2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useEvolvrStore } from "@/lib/store";

interface NavItem {
  key: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  isActive: (pathname: string) => boolean;
}

const isExactOrChild = (pathname: string, base: string) =>
  pathname === base || pathname.startsWith(`${base}/`);

const NAV_ITEMS: NavItem[] = [
  {
    key: "home",
    href: "/",
    label: "Home",
    icon: LayoutDashboard,
    isActive: (pathname) => pathname === "/",
  },
  {
    key: "quests",
    href: "/habits",
    label: "Quests",
    icon: ScrollText,
    isActive: (pathname) =>
      isExactOrChild(pathname, "/habits") || isExactOrChild(pathname, "/quests"),
  },
  {
    key: "activities",
    href: "/gym",
    label: "Activities",
    icon: Dumbbell,
    isActive: (pathname) =>
      isExactOrChild(pathname, "/gym") || isExactOrChild(pathname, "/study"),
  },
  {
    key: "character",
    href: "/profile",
    label: "Character",
    icon: UserCircle2,
    isActive: (pathname) => isExactOrChild(pathname, "/profile"),
  },
  {
    key: "progress",
    href: "/analytics",
    label: "Progress",
    icon: BarChart3,
    isActive: (pathname) => isExactOrChild(pathname, "/analytics"),
  },
];

const ACTIVITY_LINKS = [
  { href: "/gym", label: "Gym", icon: Dumbbell },
  { href: "/study", label: "Study", icon: BookOpen },
] as const;

/** Fixed RPG top navigation bar (desktop nav links + brand & player HUD across viewports). */
export function Sidebar() {
  const pathname = usePathname();
  const characterLevel = useEvolvrStore((s) => s.characterLevel);
  const rank = useEvolvrStore((s) => s.rank);
  const displayName = useEvolvrStore((s) => s.displayName);
  const signOut = useEvolvrStore((s) => s.signOut);

  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activitiesRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (activitiesRef.current && !activitiesRef.current.contains(target)) {
        setActivitiesOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setMobileMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActivitiesOpen(false);
        setAccountOpen(false);
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const closeAllMenus = () => {
    setActivitiesOpen(false);
    setAccountOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <header
      className="fixed inset-x-0 top-0 z-50 h-16 border-b border-[var(--rpg-border)]/70 bg-[var(--rpg-bg-deep)]/90 backdrop-blur-md"
      role="banner"
    >
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
        {/* Left: Brand */}
        <Link
          href="/"
          onClick={closeAllMenus}
          className="flex shrink-0 items-center gap-2 rounded-md px-1 py-1.5 text-[var(--rpg-gold)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
          aria-label="Evolvr home"
        >
          <Swords size={20} />
          <span className="font-display text-base font-bold tracking-[0.14em] uppercase text-[var(--rpg-gold)]">
            EVOLVR
          </span>
        </Link>

        {/* Center: Desktop Primary Navigation */}
        <nav
          className="hidden flex-1 items-center justify-center gap-1 lg:gap-2 md:flex"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.isActive(pathname);

            if (item.key === "activities") {
              return (
                <div
                  key={item.key}
                  ref={activitiesRef}
                  className="relative flex items-center"
                  onMouseEnter={() => setActivitiesOpen(true)}
                  onMouseLeave={() => setActivitiesOpen(false)}
                >
                  <div className="relative flex items-center">
                    <Link
                      href={item.href}
                      onClick={closeAllMenus}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "rounded-l-md px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                        active
                          ? "text-[var(--rpg-gold)]"
                          : "text-[var(--rpg-text)] hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
                      )}
                    >
                      {item.label}
                    </Link>
                    <button
                      type="button"
                      onClick={() => setActivitiesOpen((v) => !v)}
                      aria-expanded={activitiesOpen}
                      aria-haspopup="menu"
                      aria-label="Toggle activities menu"
                      className={cn(
                        "flex items-center justify-center rounded-r-md py-2 pr-2 pl-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                        active
                          ? "text-[var(--rpg-gold)]"
                          : "text-[var(--rpg-text)]/80 hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
                      )}
                    >
                      <ChevronDown
                        size={14}
                        className={cn("transition-transform", activitiesOpen && "rotate-180")}
                      />
                    </button>

                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute right-2 bottom-0.5 left-2 h-0.5 rounded-full bg-[var(--rpg-gold)]"
                      />
                    )}
                  </div>

                  {activitiesOpen && (
                    <div className="absolute top-full left-0 z-50 pt-1.5">
                      <div
                        role="menu"
                        aria-label="Activities"
                        className="min-w-[152px] rounded-lg border border-[var(--rpg-border)] bg-[var(--rpg-panel)] p-1 shadow-xl"
                      >
                        {ACTIVITY_LINKS.map((sub) => {
                          const SubIcon = sub.icon;
                          const subActive = isExactOrChild(pathname, sub.href);
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              role="menuitem"
                              onClick={closeAllMenus}
                              aria-current={subActive ? "page" : undefined}
                              className={cn(
                                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                                subActive
                                  ? "bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                                  : "text-[var(--rpg-text)] hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
                              )}
                            >
                              <SubIcon size={15} />
                              <span>{sub.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={closeAllMenus}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                  active
                    ? "text-[var(--rpg-gold)]"
                    : "text-[var(--rpg-text)] hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
                )}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 bottom-0.5 left-2.5 h-0.5 rounded-full bg-[var(--rpg-gold)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: XP/Level Pill, Display Name + Account Menu, Sign Out */}
        <div className="flex shrink-0 items-center gap-2 md:gap-3">
          <div
            className="flex items-center gap-1.5 rounded-full border border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--rpg-gold)]"
            title={`Level ${characterLevel} · ${rank}`}
          >
            <span className="font-mono-tabular">Lv {characterLevel}</span>
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
            <span>{rank}</span>
          </div>

          {/* Desktop Account Trigger + Security/Profile Popover */}
          <div ref={accountRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setAccountOpen((v) => !v)}
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              aria-label="Account menu"
              className="flex items-center gap-1 rounded-md px-2 py-1.5 text-sm font-medium text-[var(--rpg-text)] transition-colors hover:bg-white/[0.04] hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span className="max-w-[112px] truncate">{displayName}</span>
              <ChevronDown
                size={13}
                className={cn("text-[var(--rpg-muted)] transition-transform", accountOpen && "rotate-180")}
              />
            </button>

            {accountOpen && (
              <div
                role="menu"
                aria-label="Account options"
                className="absolute top-full right-0 z-50 mt-1.5 min-w-[184px] rounded-lg border border-[var(--rpg-border)] bg-[var(--rpg-panel)] p-1 shadow-xl"
              >
                <div className="border-b border-[var(--rpg-border-muted)] px-3 py-2">
                  <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">{displayName}</p>
                  <p className="text-[11px] text-[var(--rpg-muted)]">
                    Lv {characterLevel} · {rank}
                  </p>
                </div>
                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={closeAllMenus}
                  className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--rpg-text)] transition-colors hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
                >
                  <UserCircle2 size={15} />
                  <span>Character</span>
                </Link>
                <Link
                  href="/update-password"
                  role="menuitem"
                  onClick={closeAllMenus}
                  className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--rpg-text)] transition-colors hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
                >
                  <KeyRound size={15} />
                  <span>Security</span>
                </Link>
              </div>
            )}
          </div>

          {/* Direct 1-click Sign-out Button */}
          <button
            type="button"
            onClick={() => signOut()}
            aria-label="Sign out"
            title="Sign out"
            className="hidden h-9 w-9 items-center justify-center rounded-md border border-transparent text-[var(--rpg-muted)] transition-colors hover:border-[var(--status-danger)]/35 hover:bg-[var(--status-danger)]/10 hover:text-[var(--status-danger)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] md:flex"
          >
            <LogOut size={16} />
          </button>

          {/* Mobile Quick Menu (ensures /study, /habits, /update-password, sign-out are 1-tap reachable) */}
          <div ref={mobileMenuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-haspopup="menu"
              aria-label="Open quick menu"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--rpg-text)] transition-colors hover:bg-white/[0.04] hover:text-[var(--rpg-gold)]"
            >
              {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>

            {mobileMenuOpen && (
              <div
                role="menu"
                aria-label="Quick navigation and account"
                className="absolute top-full right-0 z-50 mt-1.5 min-w-[200px] rounded-lg border border-[var(--rpg-border)] bg-[var(--rpg-panel)] p-1.5 shadow-xl"
              >
                <div className="border-b border-[var(--rpg-border-muted)] px-3 py-2">
                  <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">{displayName}</p>
                  <p className="text-[11px] text-[var(--rpg-muted)]">
                    Lv {characterLevel} · {rank}
                  </p>
                </div>
                <Link
                  href="/gym"
                  role="menuitem"
                  onClick={closeAllMenus}
                  className={cn(
                    "mt-1 flex min-h-[44px] items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors",
                    isExactOrChild(pathname, "/gym")
                      ? "bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                      : "text-[var(--rpg-text)] hover:bg-white/[0.04]"
                  )}
                >
                  <Dumbbell size={16} />
                  <span>Gym</span>
                </Link>
                <Link
                  href="/study"
                  role="menuitem"
                  onClick={closeAllMenus}
                  className={cn(
                    "flex min-h-[44px] items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors",
                    isExactOrChild(pathname, "/study")
                      ? "bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                      : "text-[var(--rpg-text)] hover:bg-white/[0.04]"
                  )}
                >
                  <BookOpen size={16} />
                  <span>Study</span>
                </Link>
                <Link
                  href="/update-password"
                  role="menuitem"
                  onClick={closeAllMenus}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-md px-3 text-sm font-medium text-[var(--rpg-text)] transition-colors hover:bg-white/[0.04]"
                >
                  <KeyRound size={16} />
                  <span>Security</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeAllMenus();
                    signOut();
                  }}
                  className="mt-1 flex min-h-[44px] w-full items-center gap-2.5 rounded-md border-t border-[var(--rpg-border-muted)] px-3 text-left text-sm font-medium text-[var(--status-danger)] transition-colors hover:bg-[var(--status-danger)]/10"
                >
                  <LogOut size={16} />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/** Mobile bottom navigation bar with safe-area padding and 44px+ tap targets. */
export function MobileNav() {
  const pathname = usePathname();
  const showActivitiesSwitcher =
    isExactOrChild(pathname, "/gym") || isExactOrChild(pathname, "/study");

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--rpg-border)]/75 bg-[var(--rpg-bg-deep)]/95 backdrop-blur-md md:hidden"
    >
      {showActivitiesSwitcher && (
        <div className="grid grid-cols-2 gap-1.5 border-b border-[var(--rpg-border-muted)] px-3 py-1.5">
          {ACTIVITY_LINKS.map((sub) => {
            const SubIcon = sub.icon;
            const subActive = isExactOrChild(pathname, sub.href);
            return (
              <Link
                key={sub.href}
                href={sub.href}
                aria-current={subActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors",
                  subActive
                    ? "border-[var(--rpg-gold)]/50 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                    : "border-transparent text-[var(--rpg-text)]/80 hover:text-[var(--rpg-gold)]"
                )}
              >
                <SubIcon size={15} />
                <span>{sub.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-5 gap-1 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {NAV_ITEMS.map((item) => {
          const active = item.isActive(pathname);
          const Icon = item.icon;

          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition-colors",
                active
                  ? "bg-[var(--rpg-gold)]/10 text-[var(--rpg-gold)]"
                  : "text-[var(--rpg-text)]/80 hover:text-[var(--rpg-gold)]"
              )}
            >
              <Icon size={19} />
              <span className="truncate">{item.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-3 left-3 h-0.5 rounded-full bg-[var(--rpg-gold)]"
                />
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

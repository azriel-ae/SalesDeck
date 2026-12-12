"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import Logo from "./Logo";
import {
  IconChart,
  IconContact,
  IconCog,
  IconFolder,
  IconGrid,
  IconLogout,
  IconMenu,
  IconReceipt,
  IconTarget,
  IconUsers,
} from "./icons";

export interface AppShellUser {
  username: string;
  role: "admin" | "staff";
}

interface NavItem {
  href: string;
  label: string;
  icon: (p: { size?: number }) => ReactNode;
  adminOnly?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Utama",
    items: [
      { href: "/", label: "Dashboard", icon: IconGrid },
      { href: "/transaksi", label: "Detail Transaksi", icon: IconReceipt },
      { href: "/project", label: "Project", icon: IconFolder },
    ],
  },
  {
    label: "Analitik",
    items: [
      { href: "/pelanggan", label: "Pelanggan", icon: IconContact },
      { href: "/laporan", label: "Laporan Bulanan", icon: IconChart },
      { href: "/target", label: "Target Penjualan", icon: IconTarget },
    ],
  },
  {
    label: "Manajemen",
    items: [
      { href: "/akun", label: "Kelola Akun", icon: IconUsers, adminOnly: true },
      { href: "/pengaturan", label: "Pengaturan", icon: IconCog },
    ],
  },
];

const TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/transaksi": "Detail Transaksi",
  "/project": "Project",
  "/pelanggan": "Pelanggan",
  "/laporan": "Laporan Bulanan",
  "/target": "Target Penjualan",
  "/akun": "Kelola Akun",
  "/pengaturan": "Pengaturan",
};

export default function AppShell({
  user,
  children,
}: {
  user: AppShellUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [navOpen, setNavOpen] = useState(false);

  const title = TITLES[pathname] ?? "SalesDeck";

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const initials = user.username.slice(0, 2);

  return (
    <div className={navOpen ? "app nav-open" : "app"}>
      <aside className="sidebar">
        <div className="side-brand">
          <Logo size={34} />
          <div>
            <div className="t">SalesDeck</div>
            <div className="s">pantau penjualan dari Drivebase</div>
          </div>
        </div>

        <nav className="side-nav">
          {NAV_GROUPS.map((group) => {
            const items = group.items.filter(
              (n) => !n.adminOnly || user.role === "admin",
            );
            if (items.length === 0) return null;
            return (
              <div className="side-group" key={group.label}>
                <div className="side-label">{group.label}</div>
                {items.map((item) => {
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={active ? "side-link on" : "side-link"}
                      onClick={() => setNavOpen(false)}
                    >
                      <Icon size={19} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="side-spacer" />

        <div className="side-foot">
          <div className="side-user">
            <span className="av">{initials}</span>
            <span className="who">
              <b>{user.username}</b>
              <span>{user.role === "admin" ? "Administrator" : "Staff"}</span>
            </span>
          </div>
          <button className="side-logout" onClick={handleLogout}>
            <IconLogout size={17} />
            Keluar
          </button>
        </div>
      </aside>

      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

      <div className="content">
        <header className="topbar">
          <button
            className="hamburger"
            onClick={() => setNavOpen(true)}
            aria-label="Buka menu"
          >
            <IconMenu size={18} />
          </button>
          <span className="crumb">
            SalesDeck / <b>{title}</b>
          </span>
          <div className="right">
            <Link href="/pengaturan" className="chip" title="Pengaturan">
              {user.username} · {user.role === "admin" ? "admin" : "staff"}
            </Link>
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
    </div>
  );
}

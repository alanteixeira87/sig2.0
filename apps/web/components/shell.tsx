"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Bell, Braces, Building2, CalendarDays, ClipboardCheck, Database, FileClock, FileSpreadsheet, ListChecks, LogOut, ShieldCheck, Tags, Upload, UserCog, WalletCards } from "lucide-react";
import { getUser, logout } from "../lib/api";
import { Button, labelOf } from "./ui";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/notifications", label: "Mensagens", icon: Bell, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/users", label: "Usuarios", icon: UserCog, roles: ["ADMIN_MASTER"] },
  { href: "/institutions", label: "Marcas", icon: Building2, roles: ["ADMIN_MASTER", "GESTOR"] },
  { href: "/accounts", label: "Cadastro de contas", icon: WalletCards, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/catalog", label: "Catalogo", icon: Database, roles: ["ADMIN_MASTER", "GESTOR"] },
  { href: "/tests", label: "Testes", icon: FileSpreadsheet, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA"] },
  { href: "/scheduling", label: "Agendamento", icon: CalendarDays, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/json-generator", label: "Gerador JSON", icon: Braces, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/nomenclature", label: "Nomenclatura", icon: Tags, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/imports", label: "Importacoes", icon: Upload, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA"] },
  { href: "/history", label: "Historico", icon: FileClock, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA", "QA"] },
  { href: "/validation", label: "Validacao", icon: ClipboardCheck, roles: ["ADMIN_MASTER", "GESTOR", "ANALISTA"] },
  { href: "/audit", label: "Auditoria", icon: ShieldCheck, roles: ["ADMIN_MASTER"] }
];

export function Shell({ children }: { children: React.ReactNode }) {
  const user = getUser();
  const path = usePathname();
  const items = nav.filter((item) => user && item.roles.includes(user.role));
  return (
    <div className="min-h-screen lg:flex">
      <aside className="border-r border-line bg-white lg:w-64">
        <div className="flex items-center gap-2 border-b border-line px-4 py-4">
          <ListChecks className="h-5 w-5 text-accent" />
          <div>
            <div className="font-semibold">Open Finance Tests</div>
            <div className="text-xs text-slate-500">MVP operacional</div>
          </div>
        </div>
        <nav className="grid gap-1 p-3">
          {items.map((item) => {
            const Icon = item.icon;
            const active = path.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={`flex items-center gap-2 rounded px-3 py-2 text-sm ${active ? "bg-accent text-white" : "text-slate-700 hover:bg-panel"}`}>
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-5 py-3">
          <div>
            <div className="font-semibold">{user?.name ?? "Sessao"}</div>
            <div className="text-xs text-slate-500">{labelOf(user?.role)}</div>
          </div>
          <Button variant="quiet" onClick={logout}><LogOut className="h-4 w-4" />Sair</Button>
        </header>
        <div className="p-5">{children}</div>
      </main>
    </div>
  );
}

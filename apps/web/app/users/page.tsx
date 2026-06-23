"use client";

import { useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Field, Panel, StateMessage, labelOf } from "../../components/ui";
import { api } from "../../lib/api";

export default function UsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "QA", status: "ACTIVE" });
  const load = () => api<any[]>("/users").then(setUsers).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await api("/users", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", email: "", password: "", role: "QA", status: "ACTIVE" });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar usuário.");
    }
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Usuários</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <Panel>
          <form onSubmit={create} className="grid gap-3 md:grid-cols-5">
            <Field label="Nome"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label="E-mail"><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} type="email" required /></Field>
            <Field label="Senha"><input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} type="password" required /></Field>
            <Field label="Perfil"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="ADMIN_MASTER">Administrador master</option><option value="GESTOR">Gestor</option><option value="ANALISTA">Analista</option><option value="QA">QA</option></select></Field>
            <Button className="self-end"><Plus className="h-4 w-4" />Criar</Button>
          </form>
        </Panel>
        <Panel>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Nome</th><th>E-mail</th><th>Perfil</th><th>Status</th><th></th></tr></thead>
            <tbody>{users.map((user) => (
              <tr key={user.id} className="border-t border-line">
                <td className="py-2">{user.name}</td><td>{user.email}</td><td>{labelOf(user.role)}</td><td><Badge value={user.status} /></td>
                <td><Button variant="quiet" onClick={() => api(`/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ status: user.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }) }).then(load)}><Save className="h-4 w-4" />Alternar</Button></td>
              </tr>
            ))}</tbody>
          </table>
        </Panel>
      </div>
    </Shell>
  );
}

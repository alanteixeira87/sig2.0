"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Field, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

export default function InstitutionsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", alias: "", authorizationServerId: "", segment: "PF", status: "ACTIVE", notes: "" });
  const load = () => api<any[]>("/institutions").then(setItems).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/institutions", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", alias: "", authorizationServerId: "", segment: "PF", status: "ACTIVE", notes: "" });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar marca.");
    }
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Marcas</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <Panel>
          <form onSubmit={create} className="grid gap-3 md:grid-cols-5">
            <Field label="Nome"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label="Alias"><input value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} required /></Field>
            <Field label="Authorization Server ID"><input value={form.authorizationServerId} onChange={(e) => setForm({ ...form, authorizationServerId: e.target.value })} required /></Field>
            <Field label="Segmento"><select value={form.segment} onChange={(e) => setForm({ ...form, segment: e.target.value })}><option>PF</option><option>PJ</option><option>BOTH</option></select></Field>
            <Button className="self-end"><Plus className="h-4 w-4" />Criar</Button>
          </form>
        </Panel>
        <Panel>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Nome</th><th>Alias</th><th>AS ID</th><th>Segmento</th><th>Status</th></tr></thead>
            <tbody>{items.map((item) => <tr key={item.id} className="border-t border-line"><td className="py-2">{item.name}</td><td>{item.alias}</td><td>{item.authorizationServerId}</td><td>{item.segment}</td><td><Badge value={item.status} /></td></tr>)}</tbody>
          </table>
        </Panel>
      </div>
    </Shell>
  );
}

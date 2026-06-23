"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Field, Panel, StateMessage } from "../../components/ui";
import { api, getUser } from "../../lib/api";

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<any>(null);
  const [brandOrder, setBrandOrder] = useState("az");
  const [form, setForm] = useState<any>({ financialInstitutionId: "", accountType: "PF", devicePlatform: "ANDROID", canSendPix: true, canReceivePix: true, canUseForSweeping: true, canUseForPaymentTests: true, canUseForZeroBalanceTests: true });
  const user = getUser();
  const orderedAccounts = useMemo(() => [...accounts].sort((a, b) => {
    const result = String(a.financialInstitution?.name ?? "").localeCompare(String(b.financialInstitution?.name ?? ""), "pt-BR");
    return brandOrder === "za" ? -result : result;
  }), [accounts, brandOrder]);
  const load = () => {
    api<any[]>("/qa-accounts").then(setAccounts).catch((err) => setError(err.message));
    api<any[]>("/institutions").then((items) => { setInstitutions(items); setForm((f: any) => ({ ...f, financialInstitutionId: f.financialInstitutionId || items[0]?.id || "" })); });
  };
  useEffect(() => { load(); }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/qa-accounts", { method: "POST", body: JSON.stringify(form) });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar conta.");
    }
  }

  async function updateAccount() {
    if (!editing) return;
    const payload = {
      accountType: editing.accountType,
      devicePlatform: editing.devicePlatform,
      status: editing.status,
      canSendPix: editing.canSendPix,
      canReceivePix: editing.canReceivePix,
      canUseForSweeping: editing.canUseForSweeping,
      canUseForPaymentTests: editing.canUseForPaymentTests,
      canUseForZeroBalanceTests: editing.canUseForZeroBalanceTests
    };
    await api(`/qa-accounts/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })
      .then(() => { setEditing(null); load(); })
      .catch((err) => setError(err.message));
  }

  async function deleteAccount(account: any) {
    const brand = account.financialInstitution?.name ?? "esta marca";
    if (!window.confirm(`Excluir a conta de ${brand}? Essa acao remove a conta do sistema e nao podera ser desfeita.`)) return;
    await api(`/qa-accounts/${account.id}`, { method: "DELETE" })
      .then(() => load())
      .catch((err) => setError(err.message));
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Cadastro de contas</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {editing ? <EditAccountModal account={editing} setAccount={setEditing} onClose={() => setEditing(null)} onSave={updateAccount} /> : null}
        {["QA", "ANALISTA", "ADMIN_MASTER"].includes(user?.role ?? "") ? (
          <Panel>
            <form onSubmit={create} className="grid gap-3 md:grid-cols-4">
              <Field label="Marca"><select value={form.financialInstitutionId} onChange={(e) => setForm({ ...form, financialInstitutionId: e.target.value })}>{institutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
              <Field label="Segmento"><select value={form.accountType} onChange={(e) => setForm({ ...form, accountType: e.target.value })}><option>PF</option><option>PJ</option><option>BOTH</option></select></Field>
              <Field label="Dispositivo"><select value={normalizeAccountPlatform(form.devicePlatform)} onChange={(e) => setForm({ ...form, devicePlatform: e.target.value })}><option value="ANDROID">Android</option><option value="IOS">iOS</option></select></Field>
              <Field label="Status"><select value={form.status ?? "ACTIVE"} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="ACTIVE">Ativo</option><option value="INACTIVE">Inativo</option></select></Field>
              <Button className="self-end"><Plus className="h-4 w-4" />Cadastrar</Button>
              {accountCapabilities.map((capability) => (
                <label key={capability.key} className="flex items-center gap-2 text-sm"><input className="w-auto" type="checkbox" checked={form[capability.key]} onChange={(e) => setForm({ ...form, [capability.key]: e.target.checked })} />{capability.label}</label>
              ))}
            </form>
          </Panel>
        ) : null}
        <Panel>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Contas cadastradas</h2>
            <Field label="Organizar por marca"><select value={brandOrder} onChange={(event) => setBrandOrder(event.target.value)}><option value="az">A-Z</option><option value="za">Z-A</option></select></Field>
          </div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">QA/Executor</th><th>Marca</th><th>Conta</th><th>Dispositivo</th><th>Status</th><th>Capacidades</th><th></th></tr></thead>
            <tbody>{orderedAccounts.map((a) => <tr key={a.id} className="border-t border-line"><td className="py-2">{a.user.name}</td><td>{a.financialInstitution.name}</td><td>{a.accountType}</td><td>{platformLabel(a.devicePlatform)}</td><td><Badge value={a.status} /></td><td>{capabilitySummary(a)}</td><td><div className="flex gap-1"><Button type="button" variant="quiet" className="px-2" title="Editar conta" onClick={() => setEditing({ ...a, devicePlatform: normalizeAccountPlatform(a.devicePlatform) })}><Pencil className="h-4 w-4" /></Button><Button type="button" variant="quiet" className="px-2 text-red-700" title="Excluir conta" onClick={() => deleteAccount(a)}><Trash2 className="h-4 w-4" /></Button></div></td></tr>)}</tbody>
          </table>
        </Panel>
      </div>
    </Shell>
  );
}

function EditAccountModal({ account, setAccount, onClose, onSave }: { account: any; setAccount: (value: any) => void; onClose: () => void; onSave: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div className="w-full max-w-2xl border border-line bg-white p-5 shadow-xl">
        <h2 className="text-lg font-semibold">Editar conta</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Field label="Segmento"><select value={account.accountType} onChange={(e) => setAccount({ ...account, accountType: e.target.value })}><option>PF</option><option>PJ</option><option>BOTH</option></select></Field>
          <Field label="Dispositivo"><select value={normalizeAccountPlatform(account.devicePlatform)} onChange={(e) => setAccount({ ...account, devicePlatform: e.target.value })}><option value="ANDROID">Android</option><option value="IOS">iOS</option></select></Field>
          <Field label="Status"><select value={account.status} onChange={(e) => setAccount({ ...account, status: e.target.value })}><option value="ACTIVE">Ativo</option><option value="INACTIVE">Inativo</option></select></Field>
        </div>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {accountCapabilities.map((capability) => (
            <label key={capability.key} className="flex items-center gap-2 text-sm"><input className="w-auto" type="checkbox" checked={account[capability.key]} onChange={(e) => setAccount({ ...account, [capability.key]: e.target.checked })} />{capability.label}</label>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onClose}>Cancelar</Button>
          <Button type="button" onClick={onSave}>Salvar</Button>
        </div>
      </div>
    </div>
  );
}

const accountCapabilities = [
  { key: "canSendPix", label: "Pode enviar Pix" },
  { key: "canReceivePix", label: "Pode receber Pix" },
  { key: "canUseForSweeping", label: "Pode usar em Sweeping" },
  { key: "canUseForPaymentTests", label: "Pode usar em testes com saldo" },
  { key: "canUseForZeroBalanceTests", label: "Pode usar em testes com saldo zerado" }
];

function capabilitySummary(account: any) {
  return accountCapabilities
    .filter((capability) => account[capability.key])
    .map((capability) => capability.label)
    .join(", ") || "Nenhuma capacidade ativa";
}

function normalizeAccountPlatform(value?: string) {
  return value === "IOS" ? "IOS" : "ANDROID";
}

function platformLabel(value?: string) {
  return normalizeAccountPlatform(value) === "IOS" ? "iOS" : "Android";
}

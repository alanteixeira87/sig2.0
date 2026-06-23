"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Shell } from "../../components/shell";
import { Button, Field, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

export default function CatalogPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState({ name: "", description: "" });
  const [module, setModule] = useState({ testPlanId: "", name: "", description: "" });
  const [rule, setRule] = useState<any>({ name: "", description: "", requiresPositiveBalance: false, requiresZeroBalance: false, requiresBalanceEvidence: false, requiresLogEvidence: false, blocksConflictingBalanceTests: false, blockingWindowHours: 24 });
  const load = () => {
    api<any[]>("/catalog/plans").then((items) => { setPlans(items); setModule((m) => ({ ...m, testPlanId: m.testPlanId || items[0]?.id || "" })); }).catch((err) => setError(err.message));
    api<any[]>("/catalog/rules").then(setRules);
  };
  useEffect(() => { load(); }, []);

  async function createPlan(event: React.FormEvent) {
    event.preventDefault();
    await api("/catalog/plans", { method: "POST", body: JSON.stringify(plan) }).then(load).catch((err) => setError(err.message));
  }

  async function createModule(event: React.FormEvent) {
    event.preventDefault();
    await api("/catalog/modules", { method: "POST", body: JSON.stringify(module) }).then(load).catch((err) => setError(err.message));
  }

  async function createRule(event: React.FormEvent) {
    event.preventDefault();
    await api("/catalog/rules", { method: "POST", body: JSON.stringify({ ...rule, allowedStatuses: ["OK", "NOK", "DCR"] }) }).then(load).catch((err) => setError(err.message));
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Catálogo de testes</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <div className="grid gap-5 xl:grid-cols-3">
          <Panel>
            <h2 className="mb-3 font-semibold">Plano</h2>
            <form onSubmit={createPlan} className="grid gap-3">
              <Field label="Nome"><input value={plan.name} onChange={(e) => setPlan({ ...plan, name: e.target.value })} required /></Field>
              <Field label="Descrição"><textarea value={plan.description} onChange={(e) => setPlan({ ...plan, description: e.target.value })} /></Field>
              <Button><Plus className="h-4 w-4" />Criar plano</Button>
            </form>
          </Panel>
          <Panel>
            <h2 className="mb-3 font-semibold">Módulo</h2>
            <form onSubmit={createModule} className="grid gap-3">
              <Field label="Plano"><select value={module.testPlanId} onChange={(e) => setModule({ ...module, testPlanId: e.target.value })}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Nome"><input value={module.name} onChange={(e) => setModule({ ...module, name: e.target.value })} required /></Field>
              <Button><Plus className="h-4 w-4" />Criar módulo</Button>
            </form>
          </Panel>
          <Panel>
            <h2 className="mb-3 font-semibold">Regra</h2>
            <form onSubmit={createRule} className="grid gap-3">
              <Field label="Nome"><input value={rule.name} onChange={(e) => setRule({ ...rule, name: e.target.value })} required /></Field>
              <label className="flex gap-2 text-sm"><input className="w-auto" type="checkbox" checked={rule.requiresPositiveBalance} onChange={(e) => setRule({ ...rule, requiresPositiveBalance: e.target.checked })} />Exige saldo positivo</label>
              <label className="flex gap-2 text-sm"><input className="w-auto" type="checkbox" checked={rule.requiresZeroBalance} onChange={(e) => setRule({ ...rule, requiresZeroBalance: e.target.checked })} />Exige saldo zerado</label>
              <label className="flex gap-2 text-sm"><input className="w-auto" type="checkbox" checked={rule.requiresBalanceEvidence} onChange={(e) => setRule({ ...rule, requiresBalanceEvidence: e.target.checked })} />Evidência de saldo</label>
              <label className="flex gap-2 text-sm"><input className="w-auto" type="checkbox" checked={rule.requiresLogEvidence} onChange={(e) => setRule({ ...rule, requiresLogEvidence: e.target.checked })} />Evidência de log</label>
              <label className="flex gap-2 text-sm"><input className="w-auto" type="checkbox" checked={rule.blocksConflictingBalanceTests} onChange={(e) => setRule({ ...rule, blocksConflictingBalanceTests: e.target.checked })} />Bloqueia saldo conflitante</label>
              <Button><Plus className="h-4 w-4" />Salvar regra</Button>
            </form>
          </Panel>
        </div>
        <Panel>
          <h2 className="mb-3 font-semibold">Planos e regras</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div>{plans.map((p) => <div key={p.id} className="border-b border-line py-2 text-sm"><b>{p.name}</b><br />{p.modules?.map((m: any) => m.name).join(", ")}</div>)}</div>
            <div>{rules.map((r) => <div key={r.id} className="border-b border-line py-2 text-sm"><b>{r.name}</b><br />Saldo: {String(r.requiresPositiveBalance || r.requiresZeroBalance)} · Log: {String(r.requiresLogEvidence)}</div>)}</div>
          </div>
        </Panel>
      </div>
    </Shell>
  );
}

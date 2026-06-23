"use client";

import { useEffect, useState } from "react";
import { ClipboardList, Plus, Upload, Wand2 } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Empty, Field, Panel, StateMessage } from "../../components/ui";
import { api, getUser } from "../../lib/api";

export default function TestsPage() {
  const [tests, setTests] = useState<any[]>([]);
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [modules, setModules] = useState<any[]>([]);
  const [modulesByPlan, setModulesByPlan] = useState<Record<string, any[]>>({});
  const [rules, setRules] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<any>();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [activeTab, setActiveTab] = useState<"pending" | "assigned" | "all">("pending");
  const [assigningId, setAssigningId] = useState("");
  const [bulkAssigning, setBulkAssigning] = useState(false);
  const [bulkPreviewOpen, setBulkPreviewOpen] = useState(false);
  const [filters, setFilters] = useState({ institutionId: "", group: "", qaId: "", status: "" });
  const user = getUser();
  const canCreateTests = user?.role === "ADMIN_MASTER" || user?.role === "GESTOR";
  const canAssignTests = user?.role === "ADMIN_MASTER" || user?.role === "GESTOR" || user?.role === "ANALISTA";
  const [form, setForm] = useState<any>({
    testId: "",
    financialInstitutionId: "",
    testPlanId: "",
    testModuleId: "",
    testRuleId: "",
    assignedQaId: "",
    type: "COMUM",
    segment: "PF",
    ciclo: `${new Date().getFullYear()}.1`,
    grupoTeste: "Reteste",
    serviceDesk: "",
    slaDueAt: ""
  });

  const load = () => {
    setError("");
    api<any[]>("/tests").then(setTests).catch((err) => setError(err.message));
    api<any[]>("/institutions").then((items) => {
      setInstitutions(items);
      setForm((current: any) => ({ ...current, financialInstitutionId: current.financialInstitutionId || items[0]?.id || "" }));
    });
    api<any[]>("/catalog/plans").then((items) => {
      setPlans(items);
      const byPlan = items.reduce((acc: Record<string, any[]>, plan: any) => {
        acc[plan.id] = plan.modules || [];
        return acc;
      }, {});
      setModulesByPlan(byPlan);
      setForm((current: any) => {
        const testPlanId = current.testPlanId || items[0]?.id || "";
        const planModules = byPlan[testPlanId] || [];
        setModules(planModules);
        return { ...current, testPlanId, testModuleId: current.testModuleId || planModules[0]?.id || "" };
      });
    });
    api<any[]>("/catalog/rules").then((items) => {
      setRules(items);
      setForm((current: any) => ({ ...current, testRuleId: current.testRuleId || items[0]?.id || "" }));
    });
    api<any[]>("/users?status=ACTIVE").then((items) => {
      const executors = items.filter((item) => item.role === "QA" || item.role === "ANALISTA");
      setUsers(executors);
      setForm((current: any) => ({ ...current, assignedQaId: current.assignedQaId || "" }));
    }).catch((err) => setError(err.message));
  };

  useEffect(() => { load(); }, []);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSuccess("");
    await api("/tests", { method: "POST", body: JSON.stringify(form) }).then(() => {
      setSuccess("Teste criado com sucesso.");
      load();
    }).catch((err) => setError(err.message));
  }

  async function previewCsv() {
    await api<any>("/tests/csv/preview", { method: "POST", body: JSON.stringify({ csv }) }).then(setPreview).catch((err) => setError(err.message));
  }

  async function importCsv() {
    setSuccess("");
    await api<any>("/tests/csv/import", { method: "POST", body: JSON.stringify({ csv }) }).then((data) => {
      setPreview(data);
      setSuccess("Importacao concluida.");
      load();
    }).catch((err) => setError(err.message));
  }

  async function assignResponsible(testId: string, qaId: string) {
    setError("");
    setSuccess("");
    setAssignmentError("");
    setAssigningId(testId);
    await api<any>(`/tests/${testId}/responsible`, { method: "POST", body: JSON.stringify({ qaId }) }).then((updated) => {
      setSuccess(qaId ? `Teste ${updated.testId} atribuido para ${updated.assignedQa?.name}.` : `Responsavel removido do teste ${updated.testId}.`);
      setTests((current) => current.map((item) => item.id === updated.id ? updated : item));
    }).catch((err) => setAssignmentError(err.message)).finally(() => setAssigningId(""));
  }

  async function smartAssign(testId: string) {
    setError("");
    setSuccess("");
    setAssignmentError("");
    setAssigningId(testId);
    await api<any>(`/tests/${testId}/smart-assign`, { method: "POST", body: JSON.stringify({}) }).then((updated) => {
      setSuccess(`Teste ${updated.testId} atribuido automaticamente para ${updated.assignedQa?.name}.`);
      setTests((current) => current.map((item) => item.id === updated.id ? updated : item));
    }).catch((err) => setAssignmentError(err.message)).finally(() => setAssigningId(""));
  }

  async function bulkSmartAssign() {
    const targets = pendingTests.filter((test) => !test.assignedQaId || test.status === "DRAFT");
    if (targets.length === 0) {
      setSuccess("Nao ha testes pendentes para atribuir.");
      return;
    }

    setError("");
    setSuccess("");
    setAssignmentError("");
    setBulkAssigning(true);

    let assignedCount = 0;
    const failures: string[] = [];
    const updatedTests = new Map<string, any>();

    for (const test of targets) {
      setAssigningId(test.id);
      try {
        const updated = await api<any>(`/tests/${test.id}/smart-assign`, { method: "POST", body: JSON.stringify({}) });
        updatedTests.set(updated.id, updated);
        assignedCount += 1;
      } catch (err) {
        failures.push(`${test.testId}: ${err instanceof Error ? err.message : "Erro inesperado."}`);
      }
    }

    setTests((current) => current.map((item) => updatedTests.get(item.id) ?? item));
    setAssigningId("");
    setBulkAssigning(false);

    if (failures.length) {
      setAssignmentError(`Atribuidos: ${assignedCount}. Pendentes com erro: ${failures.join(" | ")}`);
      return;
    }
    setSuccess(`${assignedCount} teste(s) atribuido(s) automaticamente.`);
    setBulkPreviewOpen(false);
  }

  function changePlan(testPlanId: string) {
    const planModules = modulesByPlan[testPlanId] || [];
    setModules(planModules);
    setForm({ ...form, testPlanId, testModuleId: planModules[0]?.id || "" });
  }

  const filteredTests = tests.filter((test) => {
    if (filters.institutionId && test.financialInstitutionId !== filters.institutionId) return false;
    if (filters.group && (test.grupoTeste ?? test.type ?? "") !== filters.group) return false;
    if (filters.qaId && test.assignedQaId !== filters.qaId) return false;
    if (filters.status && test.status !== filters.status) return false;
    return true;
  });
  const pendingTests = filteredTests.filter((test) => !test.assignedQaId || test.status === "DRAFT");
  const assignedTests = filteredTests.filter((test) => Boolean(test.assignedQaId) && test.status !== "DRAFT");
  const visibleTests = activeTab === "pending" ? pendingTests : activeTab === "assigned" ? assignedTests : filteredTests;
  const groups = [...new Set(tests.map((test) => test.grupoTeste ?? test.type).filter(Boolean))].sort();
  const statuses = [...new Set(tests.map((test) => test.status).filter(Boolean))].sort();

  if (user?.role === "QA") {
    return (
      <Shell>
        <Panel>
          <h1 className="text-xl font-semibold">Meus testes ficam no dashboard</h1>
          <p className="mt-2 text-sm text-slate-600">A execucao dos testes atribuídos ao QA deve ser feita diretamente pelo dashboard, na area Meus testes.</p>
        </Panel>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">{user?.role === "QA" ? "Meus testes" : "Cadastro e distribuicao de testes"}</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {success ? <StateMessage type="success">{success}</StateMessage> : null}
        {assignmentError ? <AssignmentErrorModal message={assignmentError} onClose={() => setAssignmentError("")} /> : null}
        {bulkPreviewOpen ? <BulkAssignPreviewModal tests={pendingTests} onClose={() => setBulkPreviewOpen(false)} onConfirm={bulkSmartAssign} loading={bulkAssigning} /> : null}
        {canCreateTests ? (
          <>
            <Panel>
              <form onSubmit={create} className="grid gap-3 md:grid-cols-4">
                <Field label="ID"><input value={form.testId} onChange={(event) => setForm({ ...form, testId: event.target.value.replace(/\D/g, "").slice(0, 8) })} placeholder="0001" /></Field>
                <Field label="Marca"><select value={form.financialInstitutionId} onChange={(event) => setForm({ ...form, financialInstitutionId: event.target.value })}>{institutions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
                <Field label="Plano"><select value={form.testPlanId} onChange={(event) => changePlan(event.target.value)}>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select></Field>
                <Field label="Modulo"><select value={form.testModuleId} onChange={(event) => setForm({ ...form, testModuleId: event.target.value })}>{modules.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
                <Field label="Regra"><select value={form.testRuleId} onChange={(event) => setForm({ ...form, testRuleId: event.target.value })}>{rules.map((rule) => <option key={rule.id} value={rule.id}>{rule.name}</option>)}</select></Field>
                <Field label="Responsavel"><select value={form.assignedQaId} onChange={(event) => setForm({ ...form, assignedQaId: event.target.value })}><option value="">Atribuir depois</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
                <Field label="Tipo"><select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}><option value="COMUM">Comum</option><option value="MONITORAMENTO">Monitoramento</option><option value="RETESTE">Reteste</option><option value="TESTE_ASSISTIDO">Teste assistido</option></select></Field>
                <Field label="Segmento"><select value={form.segment} onChange={(event) => setForm({ ...form, segment: event.target.value })}><option>PF</option><option>PJ</option><option>BOTH</option></select></Field>
                <Field label="Ciclo"><input value={form.ciclo} onChange={(event) => setForm({ ...form, ciclo: event.target.value })} /></Field>
                <Field label="Grupo de teste"><input value={form.grupoTeste} onChange={(event) => setForm({ ...form, grupoTeste: event.target.value })} /></Field>
                <Field label="Service Desk"><input value={form.serviceDesk} onChange={(event) => setForm({ ...form, serviceDesk: event.target.value })} /></Field>
                <Field label="SLA"><input value={form.slaDueAt} onChange={(event) => setForm({ ...form, slaDueAt: event.target.value })} type="datetime-local" required /></Field>
                <Button className="md:col-span-4"><Plus className="h-4 w-4" />Criar teste</Button>
              </form>
            </Panel>
            <Panel>
              <h2 className="mb-3 font-semibold">Importacao CSV</h2>
              <textarea className="min-h-32 font-mono text-xs" value={csv} onChange={(event) => setCsv(event.target.value)} placeholder="testId,brandName,segment,slaDueAt,testPlanName,testModuleName,testType,assignedQaEmail,ruleName,notes" />
              <div className="mt-3 flex gap-2"><Button variant="quiet" onClick={previewCsv}><ClipboardList className="h-4 w-4" />Previa</Button><Button onClick={importCsv}><Upload className="h-4 w-4" />Importar validos</Button></div>
              {preview ? <pre className="mt-3 max-h-56 overflow-auto bg-panel p-3 text-xs">{JSON.stringify(preview, null, 2)}</pre> : null}
            </Panel>
          </>
        ) : null}
        <Panel>
          <div className="mb-4 grid gap-3 md:grid-cols-4">
            <Field label="Instituicao"><select value={filters.institutionId} onChange={(event) => setFilters({ ...filters, institutionId: event.target.value })}><option value="">Todas</option>{institutions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
            <Field label="Grupo"><select value={filters.group} onChange={(event) => setFilters({ ...filters, group: event.target.value })}><option value="">Todos</option>{groups.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field label="Responsavel"><select value={filters.qaId} onChange={(event) => setFilters({ ...filters, qaId: event.target.value })}><option value="">Todos</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
            <Field label="Status"><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">Todos</option>{statuses.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
          </div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <TabButton active={activeTab === "pending"} onClick={() => setActiveTab("pending")}>A atribuir ({pendingTests.length})</TabButton>
              <TabButton active={activeTab === "assigned"} onClick={() => setActiveTab("assigned")}>Atribuidos ({assignedTests.length})</TabButton>
              <TabButton active={activeTab === "all"} onClick={() => setActiveTab("all")}>Todos ({tests.length})</TabButton>
            </div>
            {canAssignTests ? (
              <Button type="button" onClick={() => setBulkPreviewOpen(true)} disabled={bulkAssigning || pendingTests.length === 0}>
                <Wand2 className="h-4 w-4" />Atribuir pendentes em massa
              </Button>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            {visibleTests.length === 0 ? <Empty>Nenhum teste nesta aba.</Empty> : (
              <table className="w-full table-fixed text-xs">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="w-24 py-2">ID teste</th>
                    <th className="w-[20%]">Instituicao</th>
                    <th className="w-24">Grupo</th>
                    <th>Teste a executar</th>
                    <th className="w-24">SLA</th>
                    <th className="w-48">Responsavel</th>
                  </tr>
                </thead>
                <tbody>{visibleTests.map((test) => {
                  const requestedTestName = getRequestedTestName(test);
                  return <tr key={test.id} className="border-t border-line align-top">
                  <td className="py-2">
                    <div className="font-semibold">{test.testId}</div>
                    <div className="mt-1"><Badge value={test.status} /></div>
                  </td>
                  <td className="py-2 pr-4">
                    <div className="truncate font-medium" title={test.financialInstitution.name}>{test.financialInstitution.name}</div>
                  </td>
                  <td className="py-2 pr-3"><div className="truncate" title={test.grupoTeste ?? test.type ?? "-"}>{test.grupoTeste ?? test.type ?? "-"}</div></td>
                  <td className="py-2 pr-4">
                    <div className="whitespace-normal break-words text-sm font-semibold leading-snug" title={requestedTestName}>{requestedTestName}</div>
                  </td>
                  <td className="py-2 pr-3">{new Date(test.slaDueAt).toLocaleDateString("pt-BR")}</td>
                  <td className="py-2 pr-3">{canAssignTests ? <div className="flex min-w-0 items-center gap-2"><select className="min-w-0 flex-1 text-xs" value={test.assignedQaId ?? ""} disabled={assigningId === test.id || bulkAssigning} onChange={(event) => assignResponsible(test.id, event.target.value)}><option value="">Sem resp.</option>{users.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><Button type="button" variant="quiet" disabled={assigningId === test.id || bulkAssigning} onClick={() => smartAssign(test.id)} title="Atribuir inteligente" className="px-2 py-2"><Wand2 className="h-4 w-4" /></Button></div> : (test.assignedQa?.name ?? "-")}</td>
                </tr>;
                })}</tbody>
              </table>
            )}
          </div>
        </Panel>
      </div>
    </Shell>
  );
}

function AssignmentErrorModal({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div className="w-full max-w-lg border border-line bg-white p-5 shadow-xl">
        <h2 className="text-lg font-semibold">Nao foi possivel atribuir o teste</h2>
        <p className="mt-3 text-sm text-slate-700">{message}</p>
        <p className="mt-3 text-sm text-slate-600">
          Verifique se o QA possui uma conta ativa para a marca do teste, com o segmento correto e as capacidades exigidas pela regra.
        </p>
        <div className="mt-5 flex justify-end">
          <Button type="button" onClick={onClose}>Entendi</Button>
        </div>
      </div>
    </div>
  );
}

function BulkAssignPreviewModal({ tests, onClose, onConfirm, loading }: { tests: any[]; onClose: () => void; onConfirm: () => void; loading: boolean }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div className="w-full max-w-2xl border border-line bg-white p-5 shadow-xl">
        <h2 className="text-lg font-semibold">Previa da atribuicao em massa</h2>
        <p className="mt-2 text-sm text-slate-600">
          O sistema vai processar {tests.length} teste(s) pendente(s) usando a regra inteligente de compatibilidade, saldo, retry e marca/alias ativo.
        </p>
        <div className="mt-4 max-h-72 overflow-auto border border-line">
          <table className="w-full text-xs">
            <thead><tr className="bg-panel text-left text-slate-500"><th className="p-2">ID</th><th>Instituicao</th><th>Teste</th><th>SLA</th></tr></thead>
            <tbody>{tests.map((test) => <tr key={test.id} className="border-t border-line"><td className="p-2 font-medium">{test.testId}</td><td>{test.financialInstitution.name}</td><td>{getRequestedTestName(test)}</td><td>{new Date(test.slaDueAt).toLocaleDateString("pt-BR")}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="quiet" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button type="button" onClick={onConfirm} disabled={loading}>{loading ? "Atribuindo..." : "Confirmar atribuicao"}</Button>
        </div>
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`border px-3 py-2 text-sm font-medium ${active ? "border-accent bg-accent text-white" : "border-line bg-white text-ink hover:bg-panel"}`}
    >
      {children}
    </button>
  );
}

function getRequestedTestName(test: any) {
  const notes = String(test.notes ?? "");
  const mainTestMatch = notes.match(/Teste principal(?: do plano)?:\s*([^\n.]+)/i);
  const importedTypeMatch = notes.match(/Tipo teste:\s*([^\n.]+)/i);
  const moduleName = test.testModule?.name;

  return cleanTestName(mainTestMatch?.[1])
    || cleanTestName(moduleName)
    || cleanTestName(importedTypeMatch?.[1])
    || cleanTestName(test.testRule?.name)
    || "-";
}

function cleanTestName(value?: string | null) {
  const text = String(value ?? "").trim();
  if (!text || text === "-") return "";
  if (text.toLowerCase() === "regra simulada padrao") return "";
  return text;
}

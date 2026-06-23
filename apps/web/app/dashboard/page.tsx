"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "../../components/shell";
import { Empty, Field, labelOf, Metric, Panel, StateMessage } from "../../components/ui";
import { api, getUser } from "../../lib/api";

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<any>();
  const [error, setError] = useState("");
  const [blockMessage, setBlockMessage] = useState("");
  const [blockedTest, setBlockedTest] = useState<any>(null);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [filters, setFilters] = useState({ search: "", brand: "", type: "", status: "", segment: "", platform: "", sla: "", responsible: "" });
  const user = getUser();
  const isQa = user?.role === "QA";
  const canExecute = user?.role === "QA" || user?.role === "ANALISTA";

  useEffect(() => {
    api<any>("/dashboard").then(setData).catch((err) => setError(err.message));
  }, []);

  const count = (status: string) => data?.statusGroups?.find((x: any) => x.status === status)?._count ?? 0;
  const sourceQueue = useMemo(() => canExecute ? data?.myAssignedQueue ?? [] : data?.assignedQueue ?? [], [canExecute, data]);
  const workQueue = useMemo(() => {
    return sourceQueue.filter((test: any) => {
      const search = filters.search.trim().toLowerCase();
      if (search && ![
        test.testId,
        test.financialInstitution?.name,
        test.testModule?.name,
        getRequestedTestName(test),
        test.assignedQa?.name
      ].some((value) => String(value ?? "").toLowerCase().includes(search))) return false;
      if (filters.brand && test.financialInstitution?.name !== filters.brand) return false;
      if (filters.type && getRequestedTestName(test) !== filters.type) return false;
      if (filters.status && displayStatus(test) !== filters.status) return false;
      if (filters.segment && test.segment !== filters.segment) return false;
      if (filters.platform && test.executionPlatform !== filters.platform) return false;
      if (filters.responsible && test.assignedQa?.name !== filters.responsible) return false;
      if (filters.sla && !slaMatches(test.slaDueAt, filters.sla)) return false;
      return true;
    });
  }, [sourceQueue, filters]);
  const brandOptions = useMemo<string[]>(() => uniqueSorted(sourceQueue.map((test: any) => test.financialInstitution?.name)), [sourceQueue]);
  const typeOptions = useMemo<string[]>(() => uniqueSorted(sourceQueue.map((test: any) => getRequestedTestName(test))), [sourceQueue]);
  const responsibleOptions = useMemo<string[]>(() => uniqueSorted(sourceQueue.map((test: any) => test.assignedQa?.name)), [sourceQueue]);
  const activeFilters = activeFilterChips(filters);
  const clearFilters = () => setFilters({ search: "", brand: "", type: "", status: "", segment: "", platform: "", sla: "", responsible: "" });
  const removeFilter = (key: string) => setFilters({ ...filters, [key]: "" });

  async function openExecution(test: any) {
    setError("");
    setBlockMessage("");
    setBlockedTest(null);
    const latestExecution = test.executions?.[0];
    const alreadyCompletedLocally = Boolean(latestExecution?.finishedAt && !latestExecution?.submittedAt);
    if (test.activeAliasUsage && !alreadyCompletedLocally) {
      setBlockedTest(test);
      setBlockMessage(`A marca/alias ja esta em uso por ${test.activeAliasUsage.qaName}. Aguarde a conclusao para executar este teste.`);
      return;
    }
    if (test.status === "ASSIGNED" && !alreadyCompletedLocally) {
      await api(`/execution/${test.id}/start-check`, { method: "POST", body: JSON.stringify({}) })
        .then(() => router.push(`/execution/${test.id}`))
        .catch((err) => {
          setBlockedTest(test);
          setBlockMessage(err.message);
        });
      return;
    }
    router.push(`/execution/${test.id}`);
  }

  function requestQualityRedirect() {
    if (!blockedTest) return;
    api<{ ok: boolean; recipients: number }>("/notifications/quality-redirect", {
      method: "POST",
      body: JSON.stringify({ testRequestId: blockedTest.id, reason: blockMessage })
    })
      .then((result) => {
        setBlockMessage(`Solicitacao enviada para Qualidade (${result.recipients} destinatario(s) internos).`);
      })
      .catch((err) => setError(err.message));
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">{isQa ? "Meu dashboard" : "Dashboard operacional"}</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {blockMessage ? (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
            <div className="w-full max-w-md border border-line bg-white p-5 shadow-xl">
              <h2 className="text-lg font-semibold">Teste bloqueado no momento</h2>
              <p className="mt-3 text-sm text-slate-700">{blockMessage}</p>
              <div className="mt-5 flex justify-end">
                {isQualityRedirectBlock(blockMessage) ? <button type="button" onClick={requestQualityRedirect} className="mr-2 border border-accent bg-accent px-2 py-2 text-sm font-medium text-white hover:opacity-90">Solicitar redirecionamento do teste</button> : null}
                <button type="button" onClick={() => { setBlockMessage(""); setBlockedTest(null); }} className="border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-panel">Entendi</button>
              </div>
            </div>
          </div>
        ) : null}
        {!data ? <StateMessage type="loading">Carregando metricas...</StateMessage> : (
          <>
            <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
              <Metric label="Total" value={data.statusGroups.reduce((sum: number, item: any) => sum + item._count, 0)} onClick={() => setFilters({ ...filters, status: "" })} />
              <Metric label={isQa ? "Meus pendentes" : "Pendentes"} value={isQa ? data.pendingPersonal ?? count("ASSIGNED") : count("ASSIGNED")} onClick={() => setFilters({ ...filters, status: "Pendente" })} />
              {isQa ? <Metric label="Realizados no mes" value={data.completedThisMonth ?? 0} onClick={() => setFilters({ ...filters, status: "Concluido" })} /> : null}
              {!isQa ? <Metric label="Aguardando validacao" value={count("SUBMITTED_FOR_VALIDATION")} onClick={() => setFilters({ ...filters, status: "Concluido" })} /> : null}
            </div>

            <Panel>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">{canExecute ? "Meus testes" : "Fila de testes atribuidos"}</h2>
                <div className="text-sm text-slate-500">{workQueue.length} de {sourceQueue.length} teste(s)</div>
              </div>
              <div className="mb-4 grid gap-3">
                <div className="grid gap-3 md:grid-cols-[1.5fr_1fr_1fr_auto]">
                  <Field label="Buscar"><input value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} placeholder="ID, marca, modulo ou responsavel" /></Field>
                  <Field label="Marca"><select value={filters.brand} onChange={(event) => setFilters({ ...filters, brand: event.target.value })}><option value="">Todas</option>{brandOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
                  <Field label="Status"><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">Todos</option><option value="Pendente">Pendente</option><option value="Pausado">Pausado</option><option value="Concluido">Concluido</option></select></Field>
                  <button type="button" onClick={() => setShowMoreFilters(!showMoreFilters)} className="self-end border border-line bg-white px-3 py-2 text-sm font-medium hover:bg-panel">{showMoreFilters ? "Menos filtros" : "Mais filtros"}</button>
                </div>
                {showMoreFilters ? (
                  <div className="grid gap-3 md:grid-cols-5">
                    <Field label="Tipo de teste"><select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}><option value="">Todos</option>{typeOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field>
                    <Field label="PF/PJ"><select value={filters.segment} onChange={(event) => setFilters({ ...filters, segment: event.target.value })}><option value="">Todos</option><option value="PF">PF</option><option value="PJ">PJ</option><option value="BOTH">Ambos</option></select></Field>
                    <Field label="SO"><select value={filters.platform} onChange={(event) => setFilters({ ...filters, platform: event.target.value })}><option value="">Todos</option><option value="ANDROID">Android</option><option value="IOS">iOS</option></select></Field>
                    <Field label="SLA"><select value={filters.sla} onChange={(event) => setFilters({ ...filters, sla: event.target.value })}><option value="">Todos</option><option value="overdue">Vencidos</option><option value="today">Hoje</option><option value="3days">Proximos 3 dias</option></select></Field>
                    {!isQa ? <Field label="Responsavel"><select value={filters.responsible} onChange={(event) => setFilters({ ...filters, responsible: event.target.value })}><option value="">Todos</option>{responsibleOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select></Field> : null}
                  </div>
                ) : null}
                {activeFilters.length ? (
                  <div className="flex flex-wrap gap-2">
                    {activeFilters.map((item) => <button key={item.key} type="button" onClick={() => removeFilter(item.key)} className="border border-line bg-panel px-2 py-1 text-xs text-slate-700">{item.label} x</button>)}
                    <button type="button" onClick={clearFilters} className="px-2 py-1 text-xs font-medium text-accent underline">Limpar filtros</button>
                  </div>
                ) : null}
              </div>
              {workQueue.length === 0 ? <Empty>Nenhum teste atribuido no momento.</Empty> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="py-2">Teste</th>
                        <th>Marca</th>
                        <th>Alias</th>
                        <th>PF/PJ</th>
                        <th>SO</th>
                        <th>Modulo</th>
                        {!isQa ? <th>Responsavel</th> : null}
                        <th>Status</th>
                        <th>Data inicio</th>
                        <th>Data fim</th>
                        {canExecute ? <th></th> : null}
                      </tr>
                    </thead>
                    <tbody>{workQueue.map((test: any) => {
                      const slaTone = getSlaTone(test.slaDueAt);
                      return (
                      <tr key={test.id} className={`border-t border-line ${slaTone === "overdue" ? "border-l-4 border-l-red-500 bg-red-50/70" : slaTone === "today" ? "border-l-4 border-l-amber-400 bg-amber-50/70" : ""}`}>
                        <td className="py-2 font-medium">{test.testId}</td>
                        <td>{test.financialInstitution.name}</td>
                        <td><AliasState test={test} /></td>
                        <td>{labelOf(test.segment)}</td>
                        <td>{labelOf(test.executionPlatform)}</td>
                        <td>{test.testModule?.name ?? "-"}</td>
                        {!isQa ? <td>{test.assignedQa?.name ?? "-"}</td> : null}
                        <td>{displayStatus(test)}</td>
                        <td>{new Date(test.createdAt).toLocaleDateString("pt-BR")}</td>
                        <td className={slaTone === "overdue" ? "font-semibold text-red-700" : slaTone === "today" ? "font-semibold text-amber-700" : ""}>{new Date(test.slaDueAt).toLocaleDateString("pt-BR")}</td>
                        {canExecute ? <td><button type="button" className="text-accent underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline" disabled={Boolean(test.activeAliasUsage)} onClick={() => openExecution(test)}>{actionLabel(test)}</button></td> : null}
                      </tr>
                    );
                    })}</tbody>
                  </table>
                </div>
              )}
            </Panel>

            {!isQa ? <Panel>
              <h2 className="mb-3 font-semibold">Fila de validacao</h2>
              {data.validationQueue.length === 0 ? <Empty>Nenhum teste aguardando validacao.</Empty> : (
                <div className="grid gap-2">
                  {data.validationQueue.map((test: any) => (
                    <div key={test.id} className="flex items-center justify-between border-b border-line py-2 text-sm">
                      <span>{test.testId} - {test.financialInstitution.name}</span>
                      <span className="text-slate-500">{simpleStatus(test.status)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Panel> : null}
          </>
        )}
      </div>
    </Shell>
  );
}

function simpleStatus(status: string) {
  if (status === "CANCELED") return "Fechado";
  return ["APPROVED", "REJECTED", "SUBMITTED_FOR_VALIDATION", "IN_VALIDATION"].includes(status) ? "Concluido" : "Pendente";
}

function displayStatus(test: any) {
  const latestExecution = test.executions?.[0];
  if (test.status === "ASSIGNED" && latestExecution?.startedAt && !latestExecution?.finishedAt && !latestExecution?.submittedAt) return "Pausado";
  return simpleStatus(test.status);
}

function AliasState({ test }: { test: any }) {
  const alias = test.financialInstitution?.alias ?? "-";
  if (!test.activeAliasUsage) {
    return <span className="text-xs text-slate-600" title={alias}>Livre</span>;
  }
  return (
    <span
      className="inline-flex cursor-help items-center border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800"
      title={`Alias ${alias} em uso por ${test.activeAliasUsage.qaName} no teste ${test.activeAliasUsage.testId}.`}
    >
      Em uso
    </span>
  );
}

function getRequestedTestName(test: any) {
  const notes = String(test.notes ?? "");
  const mainTestMatch = notes.match(/Teste principal(?: do plano)?:\s*([^\n.]+)/i);
  return cleanTestName(mainTestMatch?.[1]) || cleanTestName(test.testModule?.name) || cleanTestName(test.testRule?.name) || "-";
}

function cleanTestName(value?: string | null) {
  const text = String(value ?? "").trim();
  if (!text || text === "-") return "";
  if (text.toLowerCase() === "regra simulada padrao") return "";
  return text;
}

function actionLabel(test: any) {
  const status = test.status;
  if (displayStatus(test) === "Pausado") return "Continuar";
  if (status === "IN_PROGRESS") return "Continuar";
  if (["SUBMITTED_FOR_VALIDATION", "IN_VALIDATION", "APPROVED", "REJECTED", "BLOCKED"].includes(status)) return "Detalhes";
  return "Executar";
}

function isQualityRedirectBlock(message: string) {
  const text = message.toLowerCase();
  return text.includes("bloqueio ativo") || text.includes("pagamento") || text.includes("saldo") || text.includes("retry");
}

function uniqueSorted(values: any[]) {
  return [...new Set<string>(values.map((value) => String(value ?? "")).filter(Boolean).filter((value) => value !== "-"))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function slaMatches(value: string, filter: string) {
  const due = new Date(value);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endToday = new Date(startToday);
  endToday.setDate(endToday.getDate() + 1);
  const nextThreeDays = new Date(startToday);
  nextThreeDays.setDate(nextThreeDays.getDate() + 3);
  if (filter === "overdue") return due < startToday;
  if (filter === "today") return due >= startToday && due < endToday;
  if (filter === "3days") return due >= startToday && due < nextThreeDays;
  return true;
}

function getSlaTone(value: string) {
  const due = new Date(value);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endToday = new Date(startToday);
  endToday.setDate(endToday.getDate() + 1);
  if (due < startToday) return "overdue";
  if (due >= startToday && due < endToday) return "today";
  return "normal";
}

function activeFilterChips(filters: Record<string, string>) {
  const labels: Record<string, string> = {
    search: "Busca",
    brand: "Marca",
    type: "Tipo",
    status: "Status",
    segment: "PF/PJ",
    platform: "SO",
    sla: "SLA",
    responsible: "Responsavel"
  };
  const valueLabels: Record<string, string> = {
    ANDROID: "Android",
    IOS: "iOS",
    BOTH: "Ambos",
    overdue: "Vencidos",
    today: "Hoje",
    "3days": "Proximos 3 dias"
  };
  return Object.entries(filters)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => ({ key, label: `${labels[key] ?? key}: ${valueLabels[value] ?? value}` }));
}

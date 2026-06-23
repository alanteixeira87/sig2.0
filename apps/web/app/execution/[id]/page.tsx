"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Braces, CheckCircle2, Pause, Play, Plus, Send, Trash2, X } from "lucide-react";
import { Shell } from "../../../components/shell";
import { Button, Field, Panel, StateMessage, labelOf } from "../../../components/ui";
import { api } from "../../../lib/api";

export default function ExecutionPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [test, setTest] = useState<any>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState<any>({ result: "OK", failureStep: "", appVersion: "", attempts: 1, attemptTestIds: [""], platform: "ANDROID", qaAnalysisText: "", evidenceLink: "", generatedEvidenceName: "" });

  const load = () => api<any>(`/tests/${params.id}`).then((data) => {
    setTest(data);
    const latest = data.executions?.[0];
    if (latest && (latest.submittedAt || latest.result !== "EMPTY")) {
      setForm({
        result: latest.result || "OK",
        failureStep: latest.failureStep || "",
        appVersion: latest.appVersion || "",
        attempts: latest.attempts || 1,
        attemptTestIds: latest.attemptTestIds?.length ? latest.attemptTestIds : [""],
        platform: latest.platform || "ANDROID",
        qaAnalysisText: latest.qaAnalysisText || "",
        evidenceLink: latest.evidenceLink || "",
        generatedEvidenceName: latest.generatedEvidenceName || ""
      });
    }
  }).catch((err) => setError(err.message));

  useEffect(() => { load(); }, [params.id]);

  async function toggleExecution() {
    const endpoint = isInProgress ? "pause" : "start";
    await api(`/execution/${params.id}/${endpoint}`, { method: "POST", body: JSON.stringify({}) })
      .then(async () => {
        setMessage(isInProgress ? "Teste pausado. Voce pode continuar depois." : hasStartedExecution ? "Teste retomado." : "Execucao iniciada.");
        if (!form.qaAnalysisText.trim()) {
          const data = await api<{ text: string }>("/execution/analysis-template", { method: "POST", body: JSON.stringify({ result: form.result, failureStep: form.failureStep }) });
          setForm((current: any) => ({ ...current, qaAnalysisText: withAppVersion(data.text, current.appVersion) }));
        }
        load();
      })
      .catch((err) => setError(err.message));
  }

  async function completeExecution() {
    await api(`/execution/${params.id}/complete`, { method: "POST", body: JSON.stringify({}) })
      .then(() => {
        setMessage("Teste concluido. A marca foi liberada e o relatorio pode ser preenchido normalmente.");
        load();
      })
      .catch((err) => setError(err.message));
  }

  function closeTest() {
    router.push("/dashboard");
  }

  async function template() {
    setError("");
    await api<{ text: string }>("/execution/analysis-template", { method: "POST", body: JSON.stringify({ result: form.result, failureStep: form.failureStep }) })
      .then((data) => {
        setForm((current: any) => ({ ...current, qaAnalysisText: withAppVersion(data.text, current.appVersion) }));
        setMessage("Texto padrao aplicado.");
      })
      .catch((err) => setError(err.message));
  }

  async function changeResult(result: string) {
    const next = { ...form, result, failureStep: result === "NOK" ? form.failureStep : "" };
    if (shouldAutoReplaceAnalysis(form.qaAnalysisText)) {
      try {
        const data = await api<{ text: string }>("/execution/analysis-template", { method: "POST", body: JSON.stringify({ result, failureStep: next.failureStep }) });
        next.qaAnalysisText = withAppVersion(data.text, next.appVersion);
      } catch {
        next.qaAnalysisText = "";
      }
    }
    setForm(next);
  }

  async function changeFailureStep(failureStep: string) {
    const next = { ...form, failureStep };
    if (form.result === "NOK" && shouldAutoReplaceAnalysis(form.qaAnalysisText)) {
      try {
        const data = await api<{ text: string }>("/execution/analysis-template", { method: "POST", body: JSON.stringify({ result: form.result, failureStep }) });
        next.qaAnalysisText = withAppVersion(data.text, next.appVersion);
      } catch {
        next.qaAnalysisText = form.qaAnalysisText;
      }
    }
    setForm(next);
  }

  function applyAppVersionToAnalysis() {
    const version = form.appVersion.trim();
    if (!version) return;
    setForm((current: any) => ({ ...current, qaAnalysisText: withAppVersion(current.qaAnalysisText, version) }));
    setMessage("Versao do app aplicada na analise.");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit) {
      setError("Inicie o teste antes de enviar para validacao.");
      return;
    }
    if (!form.qaAnalysisText.trim()) {
      setError("Analise do QA obrigatoria. Clique em Texto padrao e complemente quando necessario.");
      return;
    }
    const ids = cleanAttemptIds();
    if (!ids.length) {
      setError("Informe pelo menos um ID por tentativa antes de enviar o teste.");
      return;
    }
    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (key === "attemptTestIds") return;
      if (value) data.append(key, String(value));
    });
    data.set("attempts", String(ids.length || visibleAttemptIds().length || 1));
    data.set("attemptTestIds", JSON.stringify(ids));
    await api(`/execution/${params.id}/submit`, { method: "POST", body: data })
      .then(() => {
        setMessage("Teste enviado para validacao.");
        load();
      })
      .catch((err) => setError(err.message));
  }

  const isAdjustment = test?.status === "ADJUSTMENT_REQUESTED";
  const latestExecution = test?.executions?.[0];
  const hasSubmittedExecution = Boolean(latestExecution?.submittedAt || (latestExecution && latestExecution.result !== "EMPTY"));
  const hasStartedExecution = Boolean(latestExecution?.startedAt && !latestExecution?.submittedAt);
  const isExecutionCompleted = Boolean(latestExecution?.finishedAt && !latestExecution?.submittedAt);
  const isPaused = Boolean(test?.status === "ASSIGNED" && hasStartedExecution && !isExecutionCompleted);
  const isInProgress = test?.status === "IN_PROGRESS";
  const isSubmittedEdit = hasSubmittedExecution && !isAdjustment;
  const canEdit = true;
  const canToggleExecution = (isInProgress || !hasSubmittedExecution) && !["APPROVED", "CANCELED", "BLOCKED"].includes(test?.status);
  const canCompleteExecution = (isInProgress || isPaused || hasStartedExecution) && !hasSubmittedExecution && !["APPROVED", "CANCELED", "BLOCKED"].includes(test?.status);
  const canSubmit = ["IN_PROGRESS", "ADJUSTMENT_REQUESTED", "SUBMITTED_FOR_VALIDATION", "APPROVED", "REJECTED"].includes(test?.status) || hasStartedExecution;
  const attempts = visibleAttemptIds();
  const pendingReview = test?.reviews?.[0]?.status === "ADJUSTMENT_REQUESTED" ? test.reviews[0] : null;
  const hasEvidence = Boolean(form.evidenceLink.trim() || test?.executions?.[0]?.evidenceFiles?.length);
  const failureStepError = form.result === "NOK" && !form.failureStep ? "Selecione a etapa em que ocorreu a falha." : "";
  const appVersionError = test?.testRule?.requiresAppVersionEvidence && !form.appVersion.trim() ? "Informe a versao do app. Depois pressione Enter para refletir no texto." : "";
  const evidenceError = !hasEvidence ? "Informe o link de evidencia do teste." : "";
  const attemptIdsError = !cleanAttemptIds().length ? "Informe pelo menos um ID por tentativa." : "";
  const analysisError = !form.qaAnalysisText.trim() ? "A analise e obrigatoria. Use Texto padrao e ajuste o conteudo se necessario." : "";

  function visibleAttemptIds() {
    const values = Array.isArray(form.attemptTestIds) ? form.attemptTestIds : [""];
    return values.length ? values.slice(0, 3) : [""];
  }

  function cleanAttemptIds() {
    return visibleAttemptIds().map((item: string) => item.trim()).filter(Boolean).slice(0, 3);
  }

  function updateAttempt(index: number, value: string) {
    const next = [...attempts];
    next[index] = value;
    setForm({ ...form, attemptTestIds: next });
  }

  function addAttempt() {
    if (attempts.length >= 3) return;
    setForm({ ...form, attemptTestIds: [...attempts, ""] });
  }

  function removeAttempt(index: number) {
    const next = attempts.filter((_: string, itemIndex: number) => itemIndex !== index);
    setForm({ ...form, attemptTestIds: next.length ? next : [""] });
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">{isAdjustment ? "Editar ajuste do teste" : isSubmittedEdit ? "Editar envio do teste" : isInProgress ? "Teste em andamento" : isExecutionCompleted ? "Teste concluido" : isPaused ? "Teste pausado" : "Execucao QA"}</h1>
          <Button variant="danger" onClick={closeTest} disabled={!test}><X className="h-4 w-4" />Fechar tela</Button>
        </div>
        {error ? <div className="border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div> : null}
        {message ? <StateMessage type="success">{message}</StateMessage> : null}
        {!test ? <StateMessage type="loading">Carregando teste...</StateMessage> : (
          <>
            <Panel>
              <div className="grid gap-3 md:grid-cols-4">
                <Info label="ID do teste" value={test.testId} />
                <Info label="Marca" value={test.financialInstitution.name} />
                <Info label="Responsavel" value={test.assignedQa?.name ?? "-"} />
                <Info label="Ciclo" value={test.ciclo ?? "-"} />
                <Info label="Grupo de teste" value={test.grupoTeste ?? "-"} />
                <Info label="Service Desk" value={test.serviceDesk ?? "-"} />
                <Info label="Alias" value={test.financialInstitution.alias} />
                <Info label="Servidor de autorizacao" value={test.financialInstitution.authorizationServerId} />
                <Info label="Segmento" value={test.segment} />
                <Info label="Plano" value={test.testPlan.name} />
                <Info label="Modulo" value={test.testModule.name} />
                <Info label="Tipo" value={labelOf(test.type)} />
                <Info label="SLA" value={new Date(test.slaDueAt).toLocaleString("pt-BR")} />
                <Info label="Status" value={simpleStatus(test.status)} />
              </div>
              {isAdjustment ? <div className="mt-4 border border-cyan-200 bg-cyan-50 p-3 text-sm text-cyan-900">Este teste teve ajuste solicitado. Revise a analise, evidencias e envie novamente para validacao.</div> : null}
              {pendingReview ? <div className="mt-3 border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><b>Pendencia informada na validacao:</b><pre className="mt-2 whitespace-pre-wrap font-sans">{pendingReview.technicalAnalysis || "Ajuste solicitado sem descricao."}</pre></div> : null}
              {isSubmittedEdit ? <div className="mt-4 border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Este teste ja foi enviado. As informacoes continuam disponiveis abaixo para consulta, ajuste e reenvio se necessario.</div> : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" variant="quiet" onClick={toggleExecution} disabled={!canToggleExecution || isExecutionCompleted}>
                  {isInProgress ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {executionButtonLabel({ isInProgress, isPaused, hasStartedExecution })}
                </Button>
                <Button type="button" variant="quiet" onClick={completeExecution} disabled={!canCompleteExecution || isExecutionCompleted}>
                  <CheckCircle2 className="h-4 w-4" />Concluido
                </Button>
                <Button type="button" variant="quiet" onClick={template} disabled={!canEdit}>Texto padrao</Button>
                <Link className="inline-flex items-center justify-center gap-2 border border-line bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-panel" href={`/json-generator?testId=${params.id}`}><Braces className="h-4 w-4" />Abrir gerador JSON</Link>
              </div>
            </Panel>
            <Panel>
              <form onSubmit={submit} className="grid gap-3 md:grid-cols-3">
                <Field label="Resultado"><select disabled={!canEdit} value={form.result} onChange={(e) => changeResult(e.target.value)}><option value="OK">OK</option><option value="NOK">NOK</option><option value="DCR">DCR</option></select></Field>
                {form.result === "NOK" ? <Field label="Etapa da falha"><select disabled={!canEdit} value={form.failureStep} onChange={(e) => changeFailureStep(e.target.value)} required><option value="">Selecione</option><option value="REDIRECT">{labelOf("REDIRECT")}</option><option value="LOGIN">{labelOf("LOGIN")}</option><option value="CONSENT">{labelOf("CONSENT")}</option><option value="PAYMENT_CONFIRMATION">{labelOf("PAYMENT_CONFIRMATION")}</option><option value="RETURN_TO_FVP">{labelOf("RETURN_TO_FVP")}</option><option value="BRAND_UNEXPECTED_BEHAVIOR">{labelOf("BRAND_UNEXPECTED_BEHAVIOR")}</option><option value="OTHER">{labelOf("OTHER")}</option></select>{failureStepError ? <span className="text-xs font-medium text-red-700">{failureStepError}</span> : null}</Field> : null}
                <Field label="Versao do app"><input disabled={!canEdit} value={form.appVersion} onChange={(e) => setForm({ ...form, appVersion: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyAppVersionToAnalysis(); } }} />{appVersionError ? <span className="text-xs font-medium text-red-700">{appVersionError}</span> : <span className="text-xs text-slate-500">Pressione Enter para incluir a versao na analise.</span>}</Field>
                <Field label="Plataforma"><select disabled={!canEdit} value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}><option value="ANDROID">Android</option><option value="IOS">iOS</option><option value="WEB">Web</option><option value="OTHER">Outro</option></select></Field>
                <Field label="Link de evidencia"><input disabled={!canEdit} value={form.evidenceLink} onChange={(e) => setForm({ ...form, evidenceLink: e.target.value })} />{evidenceError ? <span className="text-xs font-medium text-red-700">{evidenceError}</span> : null}</Field>
                <div className="grid gap-3 md:col-span-3 md:grid-cols-[1fr_1fr]">
                  <div className="border border-line bg-panel p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-medium text-slate-700">ID por tentativa</div>
                      <Button type="button" variant="quiet" onClick={addAttempt} disabled={!canEdit || attempts.length >= 3} title="Adicionar tentativa" className="h-9 w-9 px-0"><Plus className="h-4 w-4" /></Button>
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-3">
                      {attempts.map((value: string, index: number) => (
                        <Field key={index} label={`${index + 1}° tentativa`}>
                          <div className="flex gap-2">
                            <input disabled={!canEdit} value={value} onChange={(e) => updateAttempt(index, e.target.value)} placeholder="ID" />
                            {index > 0 ? <Button type="button" variant="quiet" onClick={() => removeAttempt(index)} title="Remover tentativa" className="h-10 w-10 px-0"><Trash2 className="h-4 w-4" /></Button> : null}
                          </div>
                        </Field>
                      ))}
                    </div>
                    {attemptIdsError ? <span className="mt-2 block text-xs font-medium text-red-700">{attemptIdsError}</span> : null}
                  </div>
                </div>
                <label className="grid gap-1 text-sm font-medium text-slate-700 md:col-span-3"><span>Analise editavel</span><textarea disabled={!canEdit} className="min-h-52" value={form.qaAnalysisText} onChange={(e) => setForm({ ...form, qaAnalysisText: e.target.value })} />{analysisError ? <span className="text-xs font-medium text-red-700">{analysisError}</span> : null}</label>
                {!canSubmit ? <div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 md:col-span-3">Para enviar o resultado, clique em Iniciar teste primeiro. O preenchimento pode ser preparado antes, mas o envio fica bloqueado ate o inicio do teste.</div> : null}
                <Button disabled={!canEdit || !canSubmit} className="md:col-span-3"><Send className="h-4 w-4" />{isAdjustment ? "Reenviar ajuste para validacao" : isSubmittedEdit ? "Salvar correcao e reenviar" : "Enviar para validacao"}</Button>
              </form>
            </Panel>
          </>
        )}
      </div>
    </Shell>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="border-b border-line pb-2"><div className="text-xs uppercase text-slate-500">{label}</div><div className="mt-1 text-sm font-medium">{value}</div></div>;
}

function simpleStatus(status?: string) {
  if (status === "CANCELED") return "Fechado";
  return ["APPROVED", "REJECTED", "SUBMITTED_FOR_VALIDATION", "IN_VALIDATION"].includes(status ?? "") ? "Concluido" : "Pendente";
}

function executionButtonLabel(state: { isInProgress: boolean; isPaused: boolean; hasStartedExecution: boolean }) {
  if (state.isInProgress) return "Pausar teste";
  if (state.isPaused || state.hasStartedExecution) return "Continuar teste";
  return "Iniciar teste";
}

function shouldAutoReplaceAnalysis(value?: string) {
  const text = String(value ?? "").trim();
  return !text || text.startsWith("Boa tarde!") || /^Vers[aÃ£]o do app\s*:/i.test(text);
}

function withAppVersion(text: string, version: string) {
  const current = String(text ?? "");
  const line = `Versao do app: ${version}`;
  if (!current.trim()) return line;
  if (/Vers[aã]o do app\s*:.*/i.test(current)) return current.replace(/Vers[aã]o do app\s*:.*/i, line);
  return `${current.trim()}\n${line}`;
}

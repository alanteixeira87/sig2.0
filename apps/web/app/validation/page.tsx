"use client";

import { useEffect, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Field, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

const checkLabels: Record<string, string> = {
  checkedTestIdMatches: "ID do teste confere",
  checkedBrandMatches: "Marca confere",
  checkedAliasMatches: "Alias confere",
  checkedAuthorizationServerMatches: "Servidor de autorizacao confere",
  checkedQaMatches: "QA confere",
  checkedRequiredEvidence: "Evidencias obrigatorias conferem"
};

export default function ValidationPage() {
  const [queue, setQueue] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>();
  const [error, setError] = useState("");
  const [technicalAnalysis, setTechnicalAnalysis] = useState("");
  const [checks, setChecks] = useState<any>({ checkedTestIdMatches: true, checkedBrandMatches: true, checkedAliasMatches: true, checkedAuthorizationServerMatches: true, checkedQaMatches: true, checkedRequiredEvidence: true });
  const load = () => api<any[]>("/validation/queue").then((items) => { setQueue(items); setSelected(items[0]); }).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);

  async function review(status: string) {
    const execution = selected?.executions?.[0];
    await api("/validation/reviews", {
      method: "POST",
      body: JSON.stringify({ testRequestId: selected.id, testExecutionId: execution.id, status, technicalAnalysis, ...checks })
    }).then(() => { setTechnicalAnalysis(""); load(); }).catch((err) => setError(err.message));
  }

  const execution = selected?.executions?.[0];

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Fila de validacao</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
          <Panel>
            {queue.map((item) => <button key={item.id} onClick={() => setSelected(item)} className="mb-2 block w-full border border-line bg-white p-3 text-left text-sm hover:bg-panel"><b>{item.testId}</b><br />{item.financialInstitution.name} · <Badge value={item.status} /></button>)}
          </Panel>
          {selected ? (
            <Panel>
              <div className="grid gap-3 md:grid-cols-3">
                <Info label="Teste" value={selected.testId} /><Info label="Marca" value={selected.financialInstitution.name} /><Info label="QA" value={selected.assignedQa?.name} />
                <Info label="Alias" value={selected.financialInstitution.alias} /><Info label="Servidor de autorizacao" value={selected.financialInstitution.authorizationServerId} /><Info label="Resultado" value={<Badge value={selected.result} />} />
                <Info label="Nomenclatura" value={execution?.generatedEvidenceName || "-"} /><Info label="Plataforma" value={execution?.platform ? execution.platform : "-"} /><Info label="Tentativas" value={execution?.attempts ?? "-"} />
              </div>
              <div className="mt-4 border-t border-line pt-4 text-sm">
                <div className="mb-4">
                  <b>ID por tentativa</b>
                  <div className="mt-2 grid gap-2 md:grid-cols-3">
                    {execution?.attemptTestIds?.length ? execution.attemptTestIds.map((id: string, index: number) => <Info key={`${id}-${index}`} label={`${index + 1}° tentativa`} value={id} />) : <span className="text-slate-500">Nenhum ID manual informado.</span>}
                  </div>
                </div>
                <b>Analise QA</b>
                <pre className="mt-2 whitespace-pre-wrap bg-panel p-3">{execution?.qaAnalysisText}</pre>
                <div className="mt-3 grid gap-2">
                  <b>Evidencias enviadas</b>
                  {execution?.evidenceLink ? <a className="text-accent underline" href={execution.evidenceLink} target="_blank" rel="noreferrer">{execution.evidenceLink}</a> : null}
                  {execution?.evidenceFiles?.length ? execution.evidenceFiles.map((file: any) => <span key={file.id} className="text-slate-700">{file.fileName}</span>) : null}
                  {!execution?.evidenceLink && !execution?.evidenceFiles?.length ? <span className="text-slate-500">Nenhuma evidencia anexada.</span> : null}
                </div>
              </div>
              <div className="mt-4 grid gap-2 md:grid-cols-2">
                {Object.keys(checks).map((key) => <label key={key} className="flex items-center gap-2 text-sm"><input className="w-auto" type="checkbox" checked={checks[key]} onChange={(e) => setChecks({ ...checks, [key]: e.target.checked })} />{checkLabels[key]}</label>)}
              </div>
              <div className="mt-4"><Field label="Analise tecnica"><textarea value={technicalAnalysis} onChange={(e) => setTechnicalAnalysis(e.target.value)} /></Field></div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => review("APPROVED")}><Check className="h-4 w-4" />Aprovar</Button>
                <Button variant="danger" onClick={() => review("REJECTED")}><X className="h-4 w-4" />Reprovar</Button>
                <Button variant="quiet" onClick={() => review("ADJUSTMENT_REQUESTED")}><RotateCcw className="h-4 w-4" />Solicitar ajuste</Button>
              </div>
            </Panel>
          ) : <Panel>Nenhum teste aguardando validacao.</Panel>}
        </div>
      </div>
    </Shell>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><div className="text-xs uppercase text-slate-500">{label}</div><div className="text-sm font-medium">{value}</div></div>;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileSpreadsheet, History, Upload } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Empty, Field, Metric, Panel, StateMessage } from "../../components/ui";
import { api, getUser } from "../../lib/api";

type UploadFile = { name: string; base64: string };

export default function ImportsPage() {
  const user = getUser();
  const [baseFile, setBaseFile] = useState<UploadFile | null>(null);
  const [reportFile, setReportFile] = useState<UploadFile | null>(null);
  const [config, setConfig] = useState({ ciclo: `${new Date().getFullYear()}`, grupo: "Reteste", wellKnown: "1", slaTeste: "" });
  const [batch, setBatch] = useState<any>();
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const canManage = user?.role === "ADMIN_MASTER" || user?.role === "GESTOR";
  const inconsistencies = useMemo(() => batch?.inconsistencies ?? [], [batch]);
  const validRows = useMemo(() => batch?.validRows ?? [], [batch]);

  const loadHistory = () => {
    api<any[]>("/imports").then(setHistory).catch((err) => setError(err.message));
  };

  useEffect(() => { loadHistory(); }, []);

  async function selectFile(file: File | undefined, setter: (file: UploadFile) => void) {
    if (!file) return;
    const base64 = await fileToBase64(file);
    setter({ name: file.name, base64 });
  }

  async function preview() {
    if (!baseFile || !reportFile) {
      setError("Selecione a base principal e o relatorio diario.");
      return;
    }
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const data = await api<any>("/imports/preview", {
        method: "POST",
        body: JSON.stringify({
          baseFileName: baseFile.name,
          reexecutionFileName: reportFile.name,
          baseWorkbookBase64: baseFile.base64,
          reexecutionWorkbookBase64: reportFile.base64,
          config: { ...config, cliente: "1" }
        })
      });
      setBatch(data);
      setMessage("Previa gerada com sucesso.");
      loadHistory();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function confirmImport() {
    if (!batch?.id) return;
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const data = await api<any>(`/imports/${batch.id}/confirm`, { method: "POST" });
      setBatch(data);
      setMessage("Importacao confirmada. Os testes validos foram cadastrados.");
      loadHistory();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function openBatch(id: string) {
    setError("");
    const data = await api<any>(`/imports/${id}`).catch((err) => {
      setError(err.message);
      return null;
    });
    if (data) setBatch(data);
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <div>
          <h1 className="text-xl font-semibold">Importacao diaria de testes</h1>
          <p className="mt-1 text-sm text-slate-500">Processe a base principal e o relatorio diario para gerar retestes, inconsistencias e historico.</p>
        </div>

        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {message ? <StateMessage type="success">{message}</StateMessage> : null}
        {loading ? <StateMessage type="loading">Processando planilhas...</StateMessage> : null}

        {canManage ? (
          <Panel>
            <div className="grid gap-4 lg:grid-cols-2">
              <FileInput title="Base principal" fileName={baseFile?.name} onChange={(file) => selectFile(file, setBaseFile)} />
              <FileInput title="Relatorio diario" fileName={reportFile?.name} onChange={(file) => selectFile(file, setReportFile)} />
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-4">
              <Field label="Ciclo"><input value={config.ciclo} onChange={(e) => setConfig({ ...config, ciclo: e.target.value })} /></Field>
              <Field label="Grupo"><input value={config.grupo} onChange={(e) => setConfig({ ...config, grupo: e.target.value })} /></Field>
              <Field label="Well-known"><input value={config.wellKnown} onChange={(e) => setConfig({ ...config, wellKnown: e.target.value })} /></Field>
              <Field label="SLA padrao"><input type="datetime-local" value={config.slaTeste} onChange={(e) => setConfig({ ...config, slaTeste: e.target.value })} /></Field>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={preview} disabled={loading}><Upload className="h-4 w-4" />Gerar previa</Button>
              <Button variant="quiet" onClick={confirmImport} disabled={loading || !batch?.id || batch?.status === "IMPORTED" || validRows.length === 0}>
                <CheckCircle2 className="h-4 w-4" />Confirmar importacao
              </Button>
            </div>
          </Panel>
        ) : null}

        {batch ? (
          <>
            <div className="grid gap-3 md:grid-cols-4">
              <Metric label="Validos para importar" value={validRows.length} />
              <Metric label="Inconsistencias" value={inconsistencies.length} />
              <Metric label="Bloqueados por cadastro" value={batch.summary?.totalBloqueadosPorCadastro ?? 0} />
              <Metric label="Criados" value={batch.importSummary?.created ?? 0} />
            </div>

            <Panel>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Previa de importacao</h2>
                <Badge value={batch.status} />
              </div>
              {validRows.length ? (
                <div className="max-h-80 overflow-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-slate-500"><th className="py-2">Service Desk</th><th>Chave nativa</th><th>Plano</th><th>Teste principal</th><th>Tipo</th></tr></thead>
                    <tbody>{validRows.slice(0, 100).map((row: any, index: number) => (
                      <tr key={`${row.serviceDesk}-${index}`} className="border-t border-line">
                        <td className="py-2">{row.serviceDesk}</td><td>{row.chaveNativaMarca}</td><td>{row.planoDeTeste}</td><td>{row.testePrincipal}</td><td>{row.tipoTeste}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <Empty>Nenhuma linha valida para importar.</Empty>}
            </Panel>

            <Panel>
              <h2 className="mb-3 font-semibold">Inconsistencias</h2>
              {inconsistencies.length ? (
                <div className="max-h-96 overflow-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-slate-500"><th className="py-2">Ticket filho</th><th>Ticket pai</th><th>Campo</th><th>Motivo</th><th>Severidade</th></tr></thead>
                    <tbody>{inconsistencies.slice(0, 200).map((row: any, index: number) => (
                      <tr key={`${row.rowKey}-${index}`} className="border-t border-line">
                        <td className="py-2">{row.ticketFilho || "-"}</td><td>{row.ticketPai || "-"}</td><td>{row.campoComErro}</td><td>{row.motivo}</td><td>{row.severidade}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <Empty>Nenhuma inconsistencia encontrada.</Empty>}
            </Panel>
          </>
        ) : null}

        <Panel>
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-accent" />
            <h2 className="font-semibold">Historico de importacoes</h2>
          </div>
          {history.length ? (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-2">Data</th><th>Arquivos</th><th>Criado por</th><th>Status</th><th>Validos</th><th>Incons.</th><th></th></tr></thead>
              <tbody>{history.map((item) => (
                <tr key={item.id} className="border-t border-line">
                  <td className="py-2">{new Date(item.createdAt).toLocaleString("pt-BR")}</td>
                  <td>{item.baseFileName}<br /><span className="text-slate-500">{item.reexecutionFileName}</span></td>
                  <td>{item.createdBy?.name}</td>
                  <td><Badge value={item.status} /></td>
                  <td>{item.summary?.totalValidos ?? item.validRows?.length ?? 0}</td>
                  <td>{item.summary?.totalInconsistencias ?? item.inconsistencies?.length ?? 0}</td>
                  <td><Button variant="quiet" onClick={() => openBatch(item.id)}>Detalhes</Button></td>
                </tr>
              ))}</tbody>
            </table>
          ) : <Empty>Nenhuma importacao registrada.</Empty>}
        </Panel>
      </div>
    </Shell>
  );
}

function FileInput({ title, fileName, onChange }: { title: string; fileName?: string; onChange: (file?: File) => void }) {
  return (
    <label className="grid gap-2 border border-dashed border-line bg-panel p-4 text-sm">
      <span className="flex items-center gap-2 font-medium"><FileSpreadsheet className="h-4 w-4 text-accent" />{title}</span>
      <input type="file" accept=".xlsx" onChange={(event) => onChange(event.target.files?.[0])} />
      <span className="text-xs text-slate-500">{fileName ?? "Nenhum arquivo selecionado"}</span>
    </label>
  );
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

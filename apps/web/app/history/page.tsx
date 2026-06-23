"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Shell } from "../../components/shell";
import { Badge, Empty, Field, Panel, StateMessage, labelOf } from "../../components/ui";
import { api } from "../../lib/api";

export default function HistoryPage() {
  const [tests, setTests] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    api<any[]>("/tests").then(setTests).catch((err) => setError(err.message));
  }, []);

  const filtered = useMemo(() => tests.filter((test) => {
    if (status && test.status !== status) return false;
    if (result && test.result !== result) return false;
    return true;
  }), [tests, status, result]);

  const completed = filtered.filter((test) => test.status !== "CANCELED" && (hasSubmittedExecution(test) || ["SUBMITTED_FOR_VALIDATION", "IN_VALIDATION", "APPROVED", "REJECTED", "ADJUSTMENT_REQUESTED"].includes(test.status) || test.result !== "EMPTY"));

  return (
    <Shell>
      <div className="grid gap-5">
        <div>
          <h1 className="text-xl font-semibold">Historico de testes</h1>
          <p className="mt-1 text-sm text-slate-600">Consulta geral de testes realizados, enviados, aprovados, reprovados e com ajuste solicitado.</p>
        </div>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <Panel>
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Status">
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Todos</option>
                <option value="SUBMITTED_FOR_VALIDATION">{labelOf("SUBMITTED_FOR_VALIDATION")}</option>
                <option value="IN_VALIDATION">{labelOf("IN_VALIDATION")}</option>
                <option value="APPROVED">{labelOf("APPROVED")}</option>
                <option value="REJECTED">{labelOf("REJECTED")}</option>
                <option value="ADJUSTMENT_REQUESTED">{labelOf("ADJUSTMENT_REQUESTED")}</option>
              </select>
            </Field>
            <Field label="Resultado">
              <select value={result} onChange={(event) => setResult(event.target.value)}>
                <option value="">Todos</option>
                <option value="OK">OK</option>
                <option value="NOK">NOK</option>
                <option value="DCR">DCR</option>
              </select>
            </Field>
          </div>
        </Panel>
        <Panel>
          {completed.length === 0 ? <Empty>Nenhum teste realizado encontrado.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="py-2">Teste</th>
                    <th>Marca</th>
                    <th>QA</th>
                    <th>Status</th>
                    <th>Resultado</th>
                    <th>Enviado em</th>
                    <th>Evidencia</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {completed.map((test) => {
                    const execution = test.executions?.[0];
                    return (
                      <tr key={test.id} className="border-t border-line">
                        <td className="py-2 font-medium">{test.testId}</td>
                        <td>{test.financialInstitution.name}</td>
                        <td>{test.assignedQa?.name ?? "-"}</td>
                        <td><Badge value={test.status} /></td>
                        <td><Badge value={test.result} /></td>
                        <td>{execution?.submittedAt ? new Date(execution.submittedAt).toLocaleString("pt-BR") : "-"}</td>
                        <td>{execution?.evidenceLink ? <a className="text-accent underline" href={execution.evidenceLink} target="_blank" rel="noreferrer">Abrir link</a> : execution?.evidenceFiles?.length ? "Arquivo anexado" : "-"}</td>
                        <td><Link className="text-accent underline" href={`/execution/${test.id}`}>Detalhes</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </Shell>
  );
}

function hasSubmittedExecution(test: any) {
  return Boolean(test.executions?.some((execution: any) => execution?.submittedAt || (execution?.result && execution.result !== "EMPTY")));
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { Empty, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

export default function SchedulingPage() {
  const [schedules, setSchedules] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    api<any[]>("/schedules")
      .then((items) => setSchedules(items))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <Shell>
      <div className="grid gap-5">
        <div>
          <h1 className="text-xl font-semibold">Agendamento</h1>
          <p className="text-sm text-slate-500">Testes de longa duração aprovados entram automaticamente nesta aba.</p>
        </div>

        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {loading ? <StateMessage type="loading">Carregando agendamentos...</StateMessage> : null}

        {!loading && schedules.length === 0 ? (
          <Panel><Empty>Nenhum teste aprovado de longa duração encontrado.</Empty></Panel>
        ) : null}

        {!loading && schedules.length > 0 ? (
          <Panel>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="py-2">ID</th>
                    <th>Marca</th>
                    <th>Plano</th>
                    <th>Modulo</th>
                    <th>QA</th>
                    <th>Inicio</th>
                    <th>Fim</th>
                    <th>Cronograma</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((schedule) => (
                    <tr key={schedule.id} className="border-t border-line align-top">
                      <td className="py-2 font-medium">{schedule.testRequest.testId}</td>
                      <td>{schedule.brandName}</td>
                      <td>{schedule.testRequest.testPlan?.name ?? "-"}</td>
                      <td>{schedule.testRequest.testModule?.name ?? "-"}</td>
                      <td>{schedule.qa?.name ?? "-"}</td>
                      <td>{new Date(schedule.startDate).toLocaleDateString("pt-BR")}</td>
                      <td>{new Date(schedule.endDate).toLocaleDateString("pt-BR")}</td>
                      <td><pre className="max-h-40 min-w-80 overflow-auto whitespace-pre-wrap bg-panel p-2 text-xs">{schedule.instructions}</pre></td>
                      <td className="space-y-2">
                        <Link href={`/execution/${schedule.testRequest.id}`} className="block text-accent underline">Abrir</Link>
                        {schedule.googleUrl ? <a href={schedule.googleUrl} target="_blank" rel="noreferrer" className="block text-accent underline">Google</a> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}
      </div>
    </Shell>
  );
}

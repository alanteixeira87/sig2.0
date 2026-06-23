"use client";

import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { Panel, StateMessage, labelOf } from "../../components/ui";
import { api } from "../../lib/api";

export default function AuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { api<any[]>("/audit").then(setLogs).catch((err) => setError(err.message)); }, []);
  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Histórico e auditoria</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        <Panel>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Data</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>ID</th></tr></thead>
            <tbody>{logs.map((log) => <tr key={log.id} className="border-t border-line"><td className="py-2">{new Date(log.createdAt).toLocaleString("pt-BR")}</td><td>{log.user.name}</td><td>{auditLabel(log.action)}</td><td>{entityLabel(log.entity)}</td><td className="font-mono text-xs">{log.entityId}</td></tr>)}</tbody>
          </table>
        </Panel>
      </div>
    </Shell>
  );
}

function auditLabel(action: string) {
  const map: Record<string, string> = {
    USER_CREATED: "Usuario criado",
    USER_UPDATED: "Usuario atualizado",
    INSTITUTION_CREATED: "Marca criada",
    INSTITUTION_UPDATED: "Marca atualizada",
    QA_ACCOUNT_CREATED: "Conta QA criada",
    QA_ACCOUNT_UPDATED: "Conta QA atualizada",
    TEST_PLAN_CREATED: "Plano criado",
    TEST_MODULE_CREATED: "Modulo criado",
    TEST_RULE_CREATED: "Regra criada",
    TEST_RULE_UPDATED: "Regra atualizada",
    TEST_CREATED: "Teste criado",
    TEST_ASSIGNED: "Teste atribuido",
    TEST_EXECUTION_STARTED: "Execucao iniciada",
    TEST_SUBMITTED_FOR_VALIDATION: "Teste enviado para validacao"
  };
  if (action.startsWith("VALIDATION_")) return `Validacao: ${labelOf(action.replace("VALIDATION_", ""))}`;
  return map[action] ?? action;
}

function entityLabel(entity: string) {
  const map: Record<string, string> = {
    User: "Usuario",
    FinancialInstitution: "Marca",
    QaAccount: "Conta QA",
    TestPlan: "Plano",
    TestModule: "Modulo",
    TestRule: "Regra",
    TestRequest: "Teste"
  };
  return map[entity] ?? entity;
}

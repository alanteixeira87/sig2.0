"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Shell } from "../../components/shell";
import { Button, Field, Panel, StateMessage } from "../../components/ui";

const testSuggestions = [
  "JO Automatic Pix",
  "JO Payments",
  "JO Sweeping Payments Balances",
  "Customer Data Happy Path",
  "Pix Scheduling 1-2",
  "JSR Pix Verification 1-2",
  "Pix Retry 1-3",
  "Consents V3",
  "Accounts V3",
  "Debtor V4",
  "Not Cancelled V4",
  "Resources",
  "Unique",
  "Custom Core V4",
  "Payments Core V2.2",
  "Pix Verification 1-2",
  "JSR Pix Schedulling 1-2",
  "Optimised Journey Core"
];

export default function NomenclaturePage() {
  const [form, setForm] = useState({
    teste: "",
    marca: "",
    segmento: "PF",
    status: "OK",
    data: new Date().toISOString().slice(0, 10),
    plataforma: "ANDROID"
  });
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const allSuggestions = [...new Set(testSuggestions)].sort();
  const evidenceNames = [
    { label: "Saldo", value: `Evidencia - ${form.marca || "..."} - ${form.segmento} - Saldo` },
    { label: "Versao App", value: `Evidencia - ${form.marca || "..."} - ${form.segmento} - Versao app` },
    { label: "Erro", value: `Evidencia - ${form.marca || "..."} - ${form.segmento} - Mensagem de erro` }
  ];

  async function generate() {
    const value = `${form.status} - ${form.marca} - ${form.segmento} - ${form.teste} - ${form.data.split("-").reverse().join("-")} - ${form.plataforma}`;
    setName(value);
    await navigator.clipboard.writeText(value);
    setMessage("Nomenclatura gerada e copiada.");
  }

  async function copyEvidenceName(value: string) {
    await navigator.clipboard.writeText(value);
    setMessage("Nome da evidencia copiado.");
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <div>
          <h1 className="text-xl font-semibold">Gerador de nomenclatura</h1>
          <p className="mt-1 text-sm text-slate-500">Modelo antigo: status - marca - segmento - teste abreviado - data - plataforma.</p>
        </div>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {message ? <StateMessage type="success">{message}</StateMessage> : null}

        <Panel>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Marca"><input value={form.marca} onChange={(event) => setForm({ ...form, marca: event.target.value })} /></Field>
            <Field label="Teste realizado">
              <input list="test-suggestions" value={form.teste} onChange={(event) => setForm({ ...form, teste: event.target.value })} />
              <datalist id="test-suggestions">{allSuggestions.map((item) => <option key={item} value={item} />)}</datalist>
            </Field>
            <Field label="Status"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option>OK</option><option>NOK</option><option>DCR</option></select></Field>
            <Field label="Segmento"><select value={form.segmento} onChange={(event) => setForm({ ...form, segmento: event.target.value })}><option>PF</option><option>PJ</option><option>BOTH</option></select></Field>
            <Field label="Data"><input type="date" value={form.data} onChange={(event) => setForm({ ...form, data: event.target.value })} /></Field>
            <Field label="Plataforma"><select value={form.plataforma} onChange={(event) => setForm({ ...form, plataforma: event.target.value })}><option>ANDROID</option><option>IOS</option><option>WEB</option><option>OTHER</option></select></Field>
          </div>
          <div className="mt-4">
            <Button onClick={generate} disabled={!form.marca || !form.teste}><Copy className="h-4 w-4" />Gerar e copiar</Button>
          </div>
        </Panel>

        <Panel>
          <h2 className="mb-3 font-semibold">Resultado</h2>
          <div className="border border-line bg-panel p-4 font-mono text-sm">{name || "Aguardando geracao..."}</div>
        </Panel>

        <Panel>
          <h2 className="mb-3 font-semibold">Renomear evidencias</h2>
          <div className="grid gap-3">
            {evidenceNames.map((item) => (
              <div key={item.label} className="grid gap-2">
                <div className="text-xs font-semibold uppercase text-slate-500">{item.label}</div>
                <div className="flex shadow-sm">
                  <div className="min-w-0 flex-1 truncate border border-line bg-panel px-3 py-2 font-mono text-sm">{item.value}</div>
                  <Button type="button" variant="quiet" className="rounded-l-none" onClick={() => copyEvidenceName(item.value)}><Copy className="h-4 w-4" />Copiar</Button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </Shell>
  );
}

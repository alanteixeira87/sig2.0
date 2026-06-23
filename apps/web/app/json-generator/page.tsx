"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Copy, Database, Terminal, User, Zap } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Field, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

const emptyParameters = {
  usuario: "",
  cpf: "",
  cnpj: "",
  empresa: "",
  ispb: "",
  ispbpj: "",
  issuer: "",
  issuerpj: "",
  conta: "",
  contapj: "",
  tipo: "TRAN",
  tipopj: "TRAN"
};

export default function JsonGeneratorPage() {
  const [tests, setTests] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [parameters, setParameters] = useState<any>(emptyParameters);
  const [jsonPreview, setJsonPreview] = useState<any>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const queryId = new URLSearchParams(window.location.search).get("testId") ?? "";
    api<any[]>("/tests")
      .then((items) => {
        setTests(items);
        setSelectedId(queryId || items[0]?.id || "");
      })
      .catch((err) => setError(err.message));
  }, []);

  const selected = useMemo(() => tests.find((test) => test.id === selectedId), [tests, selectedId]);
  const jsonText = jsonPreview ? JSON.stringify(jsonPreview, null, 2) : "";

  async function generate() {
    if (!selectedId) return;
    const data = await api<any>(`/execution/${selectedId}/fvp-json`, {
      method: "POST",
      body: JSON.stringify({ parameters })
    });
    const text = JSON.stringify(data, null, 2);
    setJsonPreview(data);
    await navigator.clipboard.writeText(text);
    setMessage("JSON gerado e copiado.");
  }

  function updateParameter(key: string, value: string) {
    setParameters({ ...parameters, [key]: value });
  }

  function copyJson() {
    if (!jsonText) return;
    navigator.clipboard.writeText(jsonText);
    setMessage("JSON copiado.");
  }

  function saveSession() {
    localStorage.setItem("oftp-json-parameters", JSON.stringify(parameters));
    setMessage("Configuracao salva neste computador.");
  }

  function restoreSession() {
    const saved = localStorage.getItem("oftp-json-parameters");
    if (!saved) {
      setMessage("Nenhuma configuracao salva encontrada.");
      return;
    }
    setParameters({ ...emptyParameters, ...JSON.parse(saved) });
    setMessage("Configuracao restaurada.");
  }

  return (
    <Shell>
      <div className="grid gap-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-xl font-semibold">Gerador de JSON</h1>
            <p className="mt-1 text-sm text-slate-500">Referencia visual do gerenciador antigo, usando o payload padrao da plataforma atual.</p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={restoreSession}>Restaurar</Button>
            <Button type="button" variant="quiet" onClick={saveSession}>Salvar</Button>
          </div>
        </div>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {message ? <StateMessage type="success">{message}</StateMessage> : null}

        <div className="grid gap-6 xl:grid-cols-12">
          <Panel className="overflow-hidden p-0 xl:col-span-4">
            <div className="flex items-center justify-between border-b border-line bg-slate-50 px-5 py-4">
              <h2 className="flex items-center gap-2 font-semibold"><Database className="h-4 w-4 text-accent" />Configuracao de dados</h2>
            </div>
            <div className="grid max-h-[690px] gap-7 overflow-y-auto p-5">
              <section className="grid gap-4">
                <h3 className="flex items-center gap-2 border-b border-line pb-2 text-sm font-semibold uppercase text-accent"><User className="h-4 w-4" />Pessoa Fisica (PF)</h3>
                <Field label="Nome Completo"><input value={parameters.usuario} onChange={(event) => updateParameter("usuario", event.target.value.replace(/[^a-zA-ZÀ-ÿ\s]/g, ""))} /></Field>
                <Field label="CPF"><input className="font-mono" value={parameters.cpf} onChange={(event) => updateParameter("cpf", event.target.value.replace(/\D/g, ""))} maxLength={11} placeholder="Apenas numeros" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="ISPB"><input className="font-mono" value={parameters.ispb} onChange={(event) => updateParameter("ispb", event.target.value.replace(/\D/g, ""))} /></Field>
                  <Field label="Issuer"><input className="font-mono" value={parameters.issuer} onChange={(event) => updateParameter("issuer", event.target.value.replace(/\D/g, ""))} /></Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Conta Bancaria"><input className="font-mono" value={parameters.conta} onChange={(event) => updateParameter("conta", event.target.value.replace(/\D/g, ""))} /></Field>
                  <Field label="Tipo de Conta"><input value={parameters.tipo} onChange={(event) => updateParameter("tipo", event.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase())} placeholder="Ex: TRAN" /></Field>
                </div>
              </section>

              <section className="grid gap-4 border-t border-line pt-5">
                <h3 className="flex items-center gap-2 pb-1 text-sm font-semibold uppercase text-coral"><Building2 className="h-4 w-4" />Pessoa Juridica (PJ)</h3>
                <Field label="Nome da Empresa"><input value={parameters.empresa} onChange={(event) => updateParameter("empresa", event.target.value)} /></Field>
                <Field label="CNPJ"><input className="font-mono" value={parameters.cnpj} onChange={(event) => updateParameter("cnpj", event.target.value.replace(/\D/g, ""))} maxLength={14} placeholder="Apenas numeros" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="ISPB PJ"><input className="font-mono" value={parameters.ispbpj} onChange={(event) => updateParameter("ispbpj", event.target.value.replace(/\D/g, ""))} /></Field>
                  <Field label="Issuer PJ"><input className="font-mono" value={parameters.issuerpj} onChange={(event) => updateParameter("issuerpj", event.target.value.replace(/\D/g, ""))} /></Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Conta Bancaria PJ"><input className="font-mono" value={parameters.contapj} onChange={(event) => updateParameter("contapj", event.target.value.replace(/\D/g, ""))} /></Field>
                  <Field label="Tipo de Conta PJ"><input value={parameters.tipopj} onChange={(event) => updateParameter("tipopj", event.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase())} /></Field>
                </div>
              </section>
            </div>
          </Panel>

          <div className="grid gap-6 xl:col-span-8">
            <Panel className="overflow-hidden p-0">
              <div className="border-b border-line bg-gradient-to-r from-slate-50 to-white p-5">
                <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
                  <Field label="Teste">
                    <select value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setJsonPreview(undefined); }}>
                      {tests.map((test) => <option key={test.id} value={test.id}>{test.testId} - {test.financialInstitution.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Segmento"><input readOnly value={selected?.segment ?? "-"} /></Field>
                </div>
                {selected ? (
                  <div className="mt-4 grid gap-3 border-t border-line pt-4 md:grid-cols-4">
                    <Info label="Marca" value={selected.financialInstitution.name} />
                    <Info label="Alias" value={selected.financialInstitution.alias} />
                    <Info label="AS-ID" value={selected.financialInstitution.authorizationServerId} />
                    <Info label="Status" value={<Badge value={selected.status} />} />
                  </div>
                ) : null}
                <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
                  <Info label="Tipo de teste" value={selected?.testModule?.name ?? "-"} />
                  <Button onClick={generate} disabled={!selectedId} className="h-11 px-5"><Zap className="h-4 w-4" />Gerar JSON</Button>
                </div>
              </div>
            </Panel>

            <div className="min-h-[430px] overflow-hidden rounded-md border border-slate-800 bg-[#1e1e1e] shadow-xl">
              <div className="flex items-center justify-between border-b border-black bg-[#2d2d2d] px-5 py-3">
                <span className="flex items-center gap-2 font-mono text-xs text-slate-300"><Terminal className="h-4 w-4" />payload_request.json</span>
                <Button type="button" variant="quiet" className="border-white/10 bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20" disabled={!jsonText} onClick={copyJson}>
                  <Copy className="h-3.5 w-3.5" />Copiar Codigo
                </Button>
              </div>
              <textarea
                readOnly
                className="min-h-[330px] w-full resize-none border-0 bg-transparent p-5 font-mono text-xs text-emerald-300 outline-none md:text-sm"
                value={jsonText}
                placeholder="// Preencha os campos e clique em Gerar JSON..."
              />
              <div className="flex items-center justify-between border-t border-black bg-[#151515] px-5 py-3">
                <span className="font-mono text-xs text-slate-500">JSON pronto para uso na suite FVP</span>
                <Button type="button" disabled={!jsonText} onClick={copyJson}><Copy className="h-4 w-4" />Copiar JSON</Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="border-b border-line pb-2"><div className="text-xs uppercase text-slate-500">{label}</div><div className="mt-1 break-words text-sm font-medium">{value}</div></div>;
}

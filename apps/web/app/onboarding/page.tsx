"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Shell } from "../../components/shell";
import { Badge, Button, Empty, Field, Panel, StateMessage } from "../../components/ui";
import { api } from "../../lib/api";

const emptyAccount = {
  financialInstitutionId: "",
  accountType: "PF",
  devicePlatform: "ANDROID",
  canSendPix: true,
  canReceivePix: true,
  canUseForSweeping: false,
  canUseForPaymentTests: true,
  canUseForZeroBalanceTests: true
};

export default function OnboardingPage() {
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [status, setStatus] = useState<any>();
  const [accounts, setAccounts] = useState<any[]>([{ ...emptyAccount }]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<any[]>("/institutions").then((items) => {
      setInstitutions(items);
      setAccounts([{ ...emptyAccount, financialInstitutionId: items[0]?.id ?? "" }]);
    }).catch((err) => setError(err.message));
    api<any>("/onboarding/status").then(setStatus).catch((err) => setError(err.message));
  }, []);

  function updateAccount(index: number, patch: any) {
    setAccounts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  async function submit() {
    setError("");
    setMessage("");
    await api<any>("/onboarding/submit", { method: "POST", body: JSON.stringify({ accounts }) }).then((result) => {
      setMessage(`Onboarding concluido com ${result.accounts} conta(s).`);
      return api<any>("/onboarding/status").then(setStatus);
    }).catch((err) => setError(err.message));
  }

  return (
    <Shell>
      <div className="grid gap-5">
        <h1 className="text-xl font-semibold">Onboarding QA</h1>
        {error ? <StateMessage type="error">{error}</StateMessage> : null}
        {message ? <StateMessage type="success">{message}</StateMessage> : null}
        <Panel>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold">Regras minimas da conta</div>
              <div className="text-sm text-slate-600">Informe as instituicoes em que possui conta, segmento PF/PJ, dispositivo e capacidades para testes.</div>
            </div>
            {status?.user ? <Badge value={status.user.onboardingCompleted ? "ACTIVE" : "OBSERVATION"} /> : null}
          </div>
          <div className="grid gap-4">
            {accounts.map((account, index) => (
              <div key={index} className="grid gap-3 border border-line p-3 md:grid-cols-4">
                <Field label="Instituicao"><select value={account.financialInstitutionId} onChange={(event) => updateAccount(index, { financialInstitutionId: event.target.value })}>{institutions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
                <Field label="Segmento"><select value={account.accountType} onChange={(event) => updateAccount(index, { accountType: event.target.value })}><option>PF</option><option>PJ</option><option>BOTH</option></select></Field>
                <Field label="Dispositivo"><select value={normalizeAccountPlatform(account.devicePlatform)} onChange={(event) => updateAccount(index, { devicePlatform: event.target.value })}><option value="ANDROID">Android</option><option value="IOS">iOS</option></select></Field>
                <div className="grid gap-2 text-sm">
                  {capabilities.map((capability) => <label key={capability.key} className="flex items-center gap-2"><input className="w-auto" type="checkbox" checked={account[capability.key]} onChange={(event) => updateAccount(index, { [capability.key]: event.target.checked })} />{capability.label}</label>)}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="quiet" onClick={() => setAccounts((current) => [...current, { ...emptyAccount, financialInstitutionId: institutions[0]?.id ?? "" }])}><Plus className="h-4 w-4" />Adicionar conta</Button>
            <Button type="button" onClick={submit}>Concluir onboarding</Button>
          </div>
        </Panel>
        <Panel>
          <h2 className="mb-3 font-semibold">Contas cadastradas</h2>
          {!status?.accounts?.length ? <Empty>Nenhuma conta cadastrada.</Empty> : (
            <div className="grid gap-2 text-sm">
              {status.accounts.map((account: any) => <div key={account.id} className="border-b border-line py-2">{account.financialInstitution.name} - {account.accountType} - {platformLabel(account.devicePlatform)}</div>)}
            </div>
          )}
        </Panel>
      </div>
    </Shell>
  );
}

const capabilities = [
  { key: "canSendPix", label: "Envia Pix" },
  { key: "canReceivePix", label: "Recebe Pix" },
  { key: "canUseForPaymentTests", label: "Testes com saldo" },
  { key: "canUseForZeroBalanceTests", label: "Saldo zerado" },
  { key: "canUseForSweeping", label: "Sweeping" }
];

function normalizeAccountPlatform(value?: string) {
  return value === "IOS" ? "IOS" : "ANDROID";
}

function platformLabel(value?: string) {
  return normalizeAccountPlatform(value) === "IOS" ? "iOS" : "Android";
}

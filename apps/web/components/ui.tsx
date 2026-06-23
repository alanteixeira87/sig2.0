import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

export function Button(props: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" }) {
  const variant = props.variant ?? "primary";
  const cls = variant === "primary"
    ? "bg-accent text-white hover:bg-[#066a74]"
    : variant === "danger"
      ? "bg-coral text-white hover:bg-[#ab422d]"
      : "bg-white text-ink border border-line hover:bg-panel";
  return <button {...props} className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium disabled:opacity-60 ${cls} ${props.className ?? ""}`} />;
}

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`border border-line bg-white p-4 shadow-sm ${className}`}>{children}</section>;
}

export function Badge({ value }: { value: string }) {
  const color = value.includes("APPROVED") || value === "OK" ? "bg-emerald-100 text-emerald-800"
    : value.includes("REJECTED") || value === "NOK" ? "bg-red-100 text-red-800"
      : value.includes("SUBMITTED") || value.includes("VALIDATION") ? "bg-cyan-100 text-cyan-800"
        : "bg-slate-100 text-slate-700";
  return <span className={`inline-flex rounded px-2 py-1 text-xs font-semibold ${color}`}>{labelOf(value)}</span>;
}

const labels: Record<string, string> = {
  ACTIVE: "Ativo",
  INACTIVE: "Inativo",
  OBSERVATION: "Em observacao",
  ADMIN_MASTER: "Administrador master",
  GESTOR: "Gestor",
  ANALISTA: "Analista",
  QA: "QA",
  DRAFT: "Rascunho",
  ASSIGNED: "Atribuido",
  IN_PROGRESS: "Em execucao",
  SUBMITTED_FOR_VALIDATION: "Enviado para validacao",
  IN_VALIDATION: "Em validacao",
  APPROVED: "Aprovado",
  REJECTED: "Reprovado",
  ADJUSTMENT_REQUESTED: "Ajuste solicitado",
  REDIRECTED: "Redirecionado",
  BLOCKED: "Bloqueado",
  CANCELED: "Cancelado",
  EMPTY: "Sem resultado",
  MONITORAMENTO: "Monitoramento",
  RETESTE: "Reteste",
  COMUM: "Comum",
  TESTE_ASSISTIDO: "Teste assistido",
  PREVIEWED: "Previa gerada",
  IMPORTED: "Importado",
  FAILED: "Falhou",
  ANDROID: "Android",
  IOS: "iOS",
  WEB: "Web",
  OTHER: "Outro",
  REDIRECT: "Redirecionamento",
  LOGIN: "Login",
  CONSENT: "Consentimento",
  PAYMENT_CONFIRMATION: "Confirmacao de pagamento",
  RETURN_TO_FVP: "Retorno para FVP",
  BRAND_UNEXPECTED_BEHAVIOR: "Comportamento inesperado da marca"
};

export function labelOf(value?: string | null) {
  if (!value) return "-";
  return labels[value] ?? value;
}

export function Metric({ label, value, onClick }: { label: string; value: number | string; onClick?: () => void }) {
  const content = (
    <div className={`border border-line bg-white p-4 text-left shadow-sm ${onClick ? "cursor-pointer transition hover:border-accent hover:shadow" : ""}`}>
      <div className="text-xs uppercase text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold">{value}</div>
    </div>
  );
  return onClick ? <button type="button" onClick={onClick} className="block w-full">{content}</button> : content;
}

export function StateMessage({ type, children }: { type: "error" | "success" | "loading"; children: React.ReactNode }) {
  const Icon = type === "error" ? AlertCircle : type === "success" ? CheckCircle2 : Loader2;
  return <div className="flex items-center gap-2 text-sm"><Icon className={`h-4 w-4 ${type === "loading" ? "animate-spin" : ""}`} />{children}</div>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1 text-sm font-medium text-slate-700"><span>{label}</span>{children}</label>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="border border-dashed border-line p-6 text-center text-sm text-slate-500">{children}</div>;
}

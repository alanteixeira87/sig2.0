export enum UserRole {
  ADMIN_MASTER = "ADMIN_MASTER",
  GESTOR = "GESTOR",
  ANALISTA = "ANALISTA",
  QA = "QA"
}

export enum ActiveStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE"
}

export enum InstitutionStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
  OBSERVATION = "OBSERVATION"
}

export enum Segment {
  PF = "PF",
  PJ = "PJ",
  BOTH = "BOTH"
}

export enum TestRequestStatus {
  DRAFT = "DRAFT",
  ASSIGNED = "ASSIGNED",
  IN_PROGRESS = "IN_PROGRESS",
  SUBMITTED_FOR_VALIDATION = "SUBMITTED_FOR_VALIDATION",
  IN_VALIDATION = "IN_VALIDATION",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  ADJUSTMENT_REQUESTED = "ADJUSTMENT_REQUESTED",
  REDIRECTED = "REDIRECTED",
  BLOCKED = "BLOCKED",
  CANCELED = "CANCELED"
}

export enum TestResult {
  OK = "OK",
  NOK = "NOK",
  DCR = "DCR",
  EMPTY = "EMPTY"
}

export enum TestType {
  MONITORAMENTO = "MONITORAMENTO",
  RETESTE = "RETESTE",
  COMUM = "COMUM",
  TESTE_ASSISTIDO = "TESTE_ASSISTIDO"
}

export enum FailureStep {
  REDIRECT = "REDIRECT",
  LOGIN = "LOGIN",
  CONSENT = "CONSENT",
  PAYMENT_CONFIRMATION = "PAYMENT_CONFIRMATION",
  RETURN_TO_FVP = "RETURN_TO_FVP",
  BRAND_UNEXPECTED_BEHAVIOR = "BRAND_UNEXPECTED_BEHAVIOR",
  OTHER = "OTHER"
}

export enum Platform {
  ANDROID = "ANDROID",
  IOS = "IOS",
  WEB = "WEB",
  OTHER = "OTHER"
}

export enum ReviewStatus {
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  ADJUSTMENT_REQUESTED = "ADJUSTMENT_REQUESTED"
}

export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  [UserRole.ADMIN_MASTER]: ["*"],
  [UserRole.GESTOR]: ["dashboard:all", "tests:manage", "institutions:manage", "accounts:read", "validation:review"],
  [UserRole.ANALISTA]: ["validation:review", "dashboard:validation"],
  [UserRole.QA]: ["qa:dashboard", "accounts:self", "tests:execute"]
};

export interface FvpJson {
  alias: string;
  server: {
    authorisationServerId: string;
  };
  resource: Record<string, string>;
  directory?: Record<string, string>;
}

export function defaultAnalysisText(result: TestResult, failureStep?: string): string {
  if (result === TestResult.OK) {
    return "Boa tarde!\n\nTeste executado conforme solicitação.\n\nVersão do app:\nResultado: OK\nAnálise da execução: teste realizado com sucesso, sem impedimentos durante a jornada.\n\nEvidências e logs anexados na pasta correspondente.";
  }
  if (result === TestResult.NOK) {
    return `Boa tarde!\n\nTeste executado conforme solicitação, porém apresentou falha durante a etapa de ${failureStep ?? "[ETAPA_DA_FALHA]"}.\n\nVersão do app:\nResultado: NOK\nAnálise da falha:\n\nEvidências e logs anexados na pasta correspondente.`;
  }
  if (result === TestResult.DCR) {
    return "Boa tarde!\n\nTeste classificado como DCR conforme análise da execução.\n\nVersão do app:\nResultado: DCR\nAnálise:\n\nEvidências e logs anexados na pasta correspondente.";
  }
  return "";
}

export function normalizeEvidencePart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_")
    .toUpperCase();
}

export function generateEvidenceName(input: {
  date: Date | string;
  brand: string;
  segment: Segment;
  testId: string;
  module: string;
  qa: string;
  result: TestResult;
  platform?: Platform | string;
}): string {
  const rawDate = typeof input.date === "string" ? new Date(input.date) : input.date;
  const date = rawDate.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const platform = input.platform ? String(input.platform).replace("ANDROID", "Android").replace("IOS", "iOS").replace("WEB", "Web").replace("OTHER", "Outro") : "Outro";
  const name = [
    input.result,
    input.brand,
    input.segment,
    abbreviateTestName(input.module || input.testId),
    date,
    platform
  ].map((part) => String(part).trim().replace(/\s+/g, " ")).filter(Boolean).join(" - ");
  return name.slice(0, 180);
}

export function abbreviateTestName(value: string): string {
  const text = value.toLowerCase();
  if (text.includes("customer")) return "Customer Data V3";
  if (text.includes("no redirect") && text.includes("automatic") && (text.includes("scheduling") || text.includes("schedulling"))) return "No Redirect Auto Sched";
  if (text.includes("no redirect") && (text.includes("scheduling") || text.includes("schedulling"))) return "No Redirect Sched";
  if (text.includes("no redirect") && text.includes("automatic")) return "No Redirect Auto Pix";
  if (text.includes("no redirect")) return "No Redirect Pix";
  if ((text.includes("optimised") || text.includes("optimized")) && text.includes("core")) return "OJ Core";
  if ((text.includes("optimised") || text.includes("optimized")) && (text.includes("automatic") || text.includes("sweeping"))) return "OJ Auto Payments";
  if (text.includes("optimised") || text.includes("optimized")) return "OJ No Redirect";
  if (text.includes("sweeping")) return "Sweeping";
  if (text.includes("verification") || text.includes("verify")) return "Pix Verification 1-2";
  if (text.includes("retry")) return "Pix Retry 1-3";
  if (text.includes("scheduling") || text.includes("schedulling")) return "Pix Scheduling 1-2";
  if (text.includes("e2e") && (text.includes("name") || text.includes("no_debtor"))) return "E2E No Debtor";
  if (text.includes("e2e")) return "E2E V4";
  if (text.includes("payment") || text.includes("pix")) return "Pix Payments";
  return value;
}

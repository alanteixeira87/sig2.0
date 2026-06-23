import { Segment, TestRequestStatus, TestResult } from "@oftp/shared";

export type RuleResult = { ok: true } | { ok: false; reason: string };

export interface AssignmentInput {
  qaExists: boolean;
  qaActive: boolean;
  institutionExists: boolean;
  institutionActive: boolean;
  hasActiveAccount: boolean;
  accountType?: Segment;
  testSegment: Segment;
  requiresPositiveBalance?: boolean;
  requiresZeroBalance?: boolean;
  requiresPixSend?: boolean;
  requiresPixReceive?: boolean;
  requiresSweeping?: boolean;
  accountCanSendPix?: boolean;
  accountCanReceivePix?: boolean;
  accountCanUseForSweeping?: boolean;
  accountCanUseForPaymentTests?: boolean;
  accountCanUseForZeroBalanceTests?: boolean;
  hasActiveBalanceLock: boolean;
  planValid: boolean;
  moduleValid: boolean;
  hasSla: boolean;
}

export function isSegmentCompatible(accountType: Segment, testSegment: Segment): boolean {
  if (accountType === Segment.BOTH || testSegment === Segment.BOTH) return true;
  return accountType === testSegment;
}

export function validateAssignment(input: AssignmentInput): RuleResult {
  if (!input.qaExists) return { ok: false, reason: "Executor inexistente." };
  if (!input.qaActive) return { ok: false, reason: "Executor inativo nao pode receber novos testes." };
  if (!input.institutionExists) return { ok: false, reason: "Marca inexistente." };
  if (!input.institutionActive) return { ok: false, reason: "Marca inativa nao pode receber novos testes." };
  if (!input.hasActiveAccount || !input.accountType) return { ok: false, reason: "Executor nao possui conta ativa na marca." };
  if (!isSegmentCompatible(input.accountType, input.testSegment)) return { ok: false, reason: "Conta do executor incompativel com o segmento do teste." };
  if (input.requiresPixSend && !input.accountCanSendPix) return { ok: false, reason: "Conta do executor nao permite Pix enviado." };
  if (input.requiresPixReceive && !input.accountCanReceivePix) return { ok: false, reason: "Conta do executor nao permite Pix recebido." };
  if (input.requiresSweeping && !input.accountCanUseForSweeping) return { ok: false, reason: "Conta do executor nao permite Sweeping." };
  if (input.requiresPositiveBalance && !input.accountCanUseForPaymentTests) return { ok: false, reason: "Conta do executor nao esta habilitada para testes com saldo." };
  if (input.requiresZeroBalance && !input.accountCanUseForZeroBalanceTests) return { ok: false, reason: "Conta do executor nao esta habilitada para testes com saldo zerado." };
  if (input.hasActiveBalanceLock) return { ok: false, reason: "Executor possui bloqueio ativo por saldo para esta marca." };
  if (!input.planValid) return { ok: false, reason: "Plano de teste invalido ou inativo." };
  if (!input.moduleValid) return { ok: false, reason: "Modulo de teste invalido ou inativo." };
  if (!input.hasSla) return { ok: false, reason: "SLA obrigatorio para atribuicao." };
  return { ok: true };
}

export interface SubmissionInput {
  requestAssignedToQa: boolean;
  requestStatus: TestRequestStatus;
  result: TestResult;
  failureStep?: string | null;
  appVersion?: string | null;
  qaAnalysisText?: string | null;
  evidenceLink?: string | null;
  uploadedFilesCount: number;
  requiresAppVersionEvidence?: boolean;
  requiresBalanceEvidence?: boolean;
  requiresExternalSchedulingEvidence?: boolean;
  requiresLogEvidence?: boolean;
}

export function validateSubmission(input: SubmissionInput): RuleResult {
  if (!input.requestAssignedToQa) return { ok: false, reason: "Executor so pode executar teste atribuido a ele." };
  if (!["IN_PROGRESS", "ADJUSTMENT_REQUESTED", "SUBMITTED_FOR_VALIDATION", "APPROVED", "REJECTED"].includes(input.requestStatus)) {
    return { ok: false, reason: "Inicie o teste antes de enviar para validacao." };
  }
  if (input.result === TestResult.EMPTY) return { ok: false, reason: "Resultado e obrigatorio para envio a validacao." };
  if (input.result === TestResult.NOK && !input.failureStep) return { ok: false, reason: "NOK exige etapa da falha." };
  if (!input.qaAnalysisText?.trim()) return { ok: false, reason: "Analise do QA e obrigatoria. Use o texto padrao e complemente quando necessario." };
  if (input.requiresAppVersionEvidence && !input.appVersion?.trim()) return { ok: false, reason: "Versao do app obrigatoria para esta regra." };
  const hasEvidence = Boolean(input.evidenceLink?.trim()) || input.uploadedFilesCount > 0;
  if (!hasEvidence) return { ok: false, reason: "Evidencia ou link e obrigatorio." };
  if ((input.requiresBalanceEvidence || input.requiresExternalSchedulingEvidence || input.requiresLogEvidence) && !hasEvidence) {
    return { ok: false, reason: "Evidencia obrigatoria ausente para a regra do teste." };
  }
  return { ok: true };
}

export function validateReview(status: "APPROVED" | "REJECTED" | "ADJUSTMENT_REQUESTED", technicalAnalysis?: string | null): RuleResult {
  if ((status === "REJECTED" || status === "ADJUSTMENT_REQUESTED") && !technicalAnalysis?.trim()) {
    return { ok: false, reason: "Analise tecnica e obrigatoria para reprovar ou solicitar ajuste." };
  }
  return { ok: true };
}

export function shouldCreateBalanceLock(blocksConflictingBalanceTests: boolean, result: TestResult): boolean {
  return blocksConflictingBalanceTests && result === TestResult.OK;
}

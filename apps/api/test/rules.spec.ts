import { Segment, TestRequestStatus, TestResult } from "@oftp/shared";
import { isSegmentCompatible, shouldCreateBalanceLock, validateAssignment, validateReview, validateSubmission } from "../src/domain/rules";

describe("business rules", () => {
  const baseAssignment = {
    qaExists: true,
    qaActive: true,
    institutionExists: true,
    institutionActive: true,
    hasActiveAccount: true,
    accountType: Segment.PF,
    testSegment: Segment.PF,
    accountCanSendPix: true,
    accountCanReceivePix: true,
    accountCanUseForSweeping: true,
    accountCanUseForPaymentTests: true,
    accountCanUseForZeroBalanceTests: true,
    hasActiveBalanceLock: false,
    planValid: true,
    moduleValid: true,
    hasSla: true
  };

  it("validates assignment for an eligible QA", () => {
    expect(validateAssignment(baseAssignment).ok).toBe(true);
  });

  it("blocks inactive QA accounts", () => {
    const result = validateAssignment({ ...baseAssignment, hasActiveAccount: false });
    expect(result).toEqual({ ok: false, reason: "Executor nao possui conta ativa na marca." });
  });

  it("enforces PF/PJ compatibility", () => {
    expect(isSegmentCompatible(Segment.PF, Segment.PJ)).toBe(false);
    expect(isSegmentCompatible(Segment.BOTH, Segment.PJ)).toBe(true);
    expect(validateAssignment({ ...baseAssignment, accountType: Segment.PF, testSegment: Segment.PJ }).ok).toBe(false);
  });

  it("blocks assignment when balance lock is active", () => {
    const result = validateAssignment({ ...baseAssignment, hasActiveBalanceLock: true });
    expect(result).toEqual({ ok: false, reason: "Executor possui bloqueio ativo por saldo para esta marca." });
  });

  it("validates submission and requires failure step for NOK", () => {
    const result = validateSubmission({
      requestAssignedToQa: true,
      requestStatus: TestRequestStatus.IN_PROGRESS,
      result: TestResult.NOK,
      qaAnalysisText: "Falha no login.",
      evidenceLink: "https://evidencias.local/teste",
      uploadedFilesCount: 0
    });
    expect(result).toEqual({ ok: false, reason: "NOK exige etapa da falha." });
  });

  it("allows OK submission with required evidence", () => {
    const result = validateSubmission({
      requestAssignedToQa: true,
      requestStatus: TestRequestStatus.IN_PROGRESS,
      result: TestResult.OK,
      qaAnalysisText: "Teste executado com sucesso.",
      evidenceLink: "https://evidencias.local/teste",
      uploadedFilesCount: 0,
      requiresBalanceEvidence: true
    });
    expect(result.ok).toBe(true);
  });

  it("allows QA to correct an already submitted test before approval", () => {
    const result = validateSubmission({
      requestAssignedToQa: true,
      requestStatus: TestRequestStatus.SUBMITTED_FOR_VALIDATION,
      result: TestResult.OK,
      qaAnalysisText: "Correcao de dados enviada.",
      evidenceLink: "https://evidencias.local/correcao",
      uploadedFilesCount: 0
    });
    expect(result.ok).toBe(true);
  });

  it("allows correction even after approval when QA needs to fix execution data", () => {
    const result = validateSubmission({
      requestAssignedToQa: true,
      requestStatus: TestRequestStatus.APPROVED,
      result: TestResult.OK,
      qaAnalysisText: "Ajuste posterior dos dados da execucao.",
      evidenceLink: "https://evidencias.local/teste",
      uploadedFilesCount: 0
    });
    expect(result.ok).toBe(true);
  });

  it("blocks submission before the test is started", () => {
    const result = validateSubmission({
      requestAssignedToQa: true,
      requestStatus: TestRequestStatus.ASSIGNED,
      result: TestResult.OK,
      qaAnalysisText: "Tentativa sem iniciar.",
      evidenceLink: "https://evidencias.local/teste",
      uploadedFilesCount: 0
    });
    expect(result).toEqual({ ok: false, reason: "Inicie o teste antes de enviar para validacao." });
  });

  it("requires technical analysis for rejected or adjustment reviews", () => {
    expect(validateReview("APPROVED").ok).toBe(true);
    expect(validateReview("REJECTED").ok).toBe(false);
    expect(validateReview("ADJUSTMENT_REQUESTED", "Ajustar evidência.").ok).toBe(true);
  });

  it("creates balance lock only for OK when rule blocks conflicts", () => {
    expect(shouldCreateBalanceLock(true, TestResult.OK)).toBe(true);
    expect(shouldCreateBalanceLock(true, TestResult.NOK)).toBe(false);
    expect(shouldCreateBalanceLock(false, TestResult.OK)).toBe(false);
  });
});

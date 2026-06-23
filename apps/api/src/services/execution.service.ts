import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { FailureStep, Platform, TestResult } from "@prisma/client";
import { generateEvidenceName } from "@oftp/shared";
import { validateSubmission } from "../domain/rules";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";
import { StorageService } from "./storage.service";

type FvpJsonParameters = {
  usuario?: string;
  cpf?: string;
  cnpj?: string;
  empresa?: string;
  ispb?: string;
  ispbpj?: string;
  issuer?: string;
  issuerpj?: string;
  conta?: string;
  contapj?: string;
  tipo?: string;
  tipopj?: string;
};

@Injectable()
export class ExecutionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: StorageService
  ) {}

  async start(userId: string, testRequestId: string) {
    const request = await this.assertCanStart(userId, testRequestId);
    const currentExecution = await this.prisma.testExecution.findFirst({
      where: { testRequestId, qaId: userId, submittedAt: null },
      include: { evidenceFiles: true },
      orderBy: { createdAt: "desc" }
    });
    await this.prisma.testRequest.update({ where: { id: testRequestId }, data: { status: "IN_PROGRESS" } });
    if (currentExecution) return currentExecution;
    const execution = await this.prisma.testExecution.create({
      data: { testRequestId, qaId: userId, startedAt: new Date(), result: "EMPTY" as TestResult }
    });
    await this.audit.log(userId, "TEST_EXECUTION_STARTED", "TestRequest", testRequestId, execution);
    return execution;
  }

  async checkStart(userId: string, testRequestId: string) {
    const request = await this.prisma.testRequest.findUnique({ where: { id: testRequestId } });
    if (request?.assignedQaId === userId && request.status === "IN_PROGRESS") return { ok: true };
    await this.assertCanStart(userId, testRequestId);
    return { ok: true };
  }

  async pause(userId: string, testRequestId: string) {
    const request = await this.fullRequest(testRequestId);
    this.assertAssignedToUser(request, userId);
    if (request.status !== "IN_PROGRESS") throw new BadRequestException("Somente teste em andamento pode ser pausado.");
    const execution = await this.prisma.testExecution.findFirst({
      where: { testRequestId, qaId: userId, submittedAt: null },
      orderBy: { createdAt: "desc" }
    });
    await this.prisma.testRequest.update({ where: { id: testRequestId }, data: { status: "ASSIGNED" } });
    await this.audit.log(userId, "TEST_EXECUTION_PAUSED", "TestRequest", testRequestId, { executionId: execution?.id });
    return this.fullRequest(testRequestId);
  }

  async complete(userId: string, testRequestId: string) {
    const request = await this.fullRequest(testRequestId);
    this.assertAssignedToUser(request, userId);
    if (!["IN_PROGRESS", "ASSIGNED", "ADJUSTMENT_REQUESTED"].includes(request.status)) {
      throw new BadRequestException("Teste nao pode ser concluido neste status.");
    }
    const execution = await this.ensureOpenExecution(userId, testRequestId);
    await this.prisma.testExecution.update({
      where: { id: execution.id },
      data: { finishedAt: execution.finishedAt ?? new Date() }
    });
    const updated = await this.prisma.testRequest.update({
      where: { id: testRequestId },
      data: { status: "ASSIGNED" }
    });
    await this.audit.log(userId, "TEST_EXECUTION_COMPLETED", "TestRequest", testRequestId, { executionId: execution.id, previousStatus: request.status });
    return { ...updated, executionId: execution.id };
  }

  private async assertCanStart(userId: string, testRequestId: string) {
    const request = await this.prisma.testRequest.findUnique({
      where: { id: testRequestId },
      include: { financialInstitution: true, testRule: true, testModule: true, testPlan: true }
    });
    if (!request) throw new NotFoundException("Teste nao encontrado.");
    if (request.assignedQaId !== userId) throw new BadRequestException("Executor so pode iniciar teste atribuido a ele.");
    const blockedStatuses = ["SUBMITTED_FOR_VALIDATION", "IN_VALIDATION", "APPROVED", "REJECTED", "CANCELED", "BLOCKED"];
    if (blockedStatuses.includes(request.status)) throw new BadRequestException("Teste nao pode ser executado neste status.");
    const activeSameAlias = await this.prisma.testRequest.findFirst({
      where: {
        id: { not: request.id },
        assignedQaId: { not: userId },
        status: "IN_PROGRESS",
        financialInstitution: { alias: request.financialInstitution.alias }
      },
      include: { assignedQa: { select: { name: true } }, financialInstitution: true }
    });
    if (activeSameAlias) {
      throw new BadRequestException(`A marca/alias ja esta em execucao por ${activeSameAlias.assignedQa?.name}. Quem iniciou primeiro tem prioridade de execucao.`);
    }
    const activeLock = await this.findActiveBalanceLockForAlias(userId, request.financialInstitution.alias);
    if (activeLock && activeLock.sourceTestRequestId !== request.id) {
      throw new BadRequestException("QA possui bloqueio ativo por teste retry/pagamento OK nesta marca/alias. No caso de NOK o bloqueio nao e criado.");
    }
    const openRetry = await this.findOpenRetryForQaAndAlias(userId, request.financialInstitution.alias, request.id);
    if (!isRetryTest(request) && openRetry) {
      throw new BadRequestException(`QA possui teste retry pendente para esta marca/alias (${openRetry.testId}). Finalize o retry antes de iniciar teste de pagamento.`);
    }
    return request;
  }

  async defaultAnalysis(result: TestResult, failureStep?: string) {
    return { text: defaultAnalysisText(result, failureStep) };
  }

  async fvpJson(testRequestId: string, userId: string, userRole = "QA", attemptTestIds: string[] = [], parameters: FvpJsonParameters = {}) {
    const request = await this.fullRequest(testRequestId);
    if (["QA", "ANALISTA"].includes(userRole) && request.assignedQaId !== userId) throw new BadRequestException("Executor so pode gerar JSON do proprio teste.");
    this.sanitizeAttemptTestIds(attemptTestIds);
    return this.buildLegacyFvpPayload({
      alias: request.financialInstitution.alias,
      asId: request.financialInstitution.authorizationServerId,
      segment: request.segment,
      planName: request.testPlan.name,
      moduleName: request.testModule.name,
      parameters
    });
  }

  async close(userId: string, testRequestId: string) {
    const request = await this.fullRequest(testRequestId);
    if (request.assignedQaId !== userId) throw new BadRequestException("Executor so pode fechar teste atribuido a ele.");
    if (request.status === "CANCELED") throw new BadRequestException("Teste ja esta fechado.");
    const updated = await this.prisma.testRequest.update({
      where: { id: testRequestId },
      data: { status: "CANCELED" },
      include: {
        financialInstitution: true,
        testPlan: true,
        testModule: true,
        assignedQa: { select: { id: true, name: true, email: true, role: true, status: true } },
        testRule: true,
        executions: { include: { evidenceFiles: true }, orderBy: { createdAt: "desc" }, take: 1 }
      }
    });
    await this.audit.log(userId, "TEST_CLOSED_BY_QA", "TestRequest", testRequestId, { previousStatus: request.status });
    return updated;
  }

  async evidenceName(testRequestId: string, userId: string, result: TestResult, platform?: Platform, userRole = "QA") {
    const request = await this.fullRequest(testRequestId);
    if (["QA", "ANALISTA"].includes(userRole) && request.assignedQaId !== userId) throw new BadRequestException("Executor so pode gerar nomenclatura do proprio teste.");
    return {
      name: generateEvidenceName({
        date: new Date(),
        brand: request.financialInstitution.name,
        segment: request.segment as any,
        testId: request.testId,
        module: request.testModule.name,
        qa: request.assignedQa?.name ?? "QA",
        result: result as any,
        platform
      })
    };
  }

  async submit(userId: string, testRequestId: string, data: {
    result: TestResult;
    failureStep?: FailureStep;
    appVersion?: string;
    attempts?: number;
    platform?: Platform;
    qaAnalysisText?: string;
    generatedEvidenceName?: string;
    evidenceLink?: string;
    attemptTestIds?: string[];
  }, files: Express.Multer.File[] = []) {
    const request = await this.fullRequest(testRequestId);
    const attemptTestIds = this.sanitizeAttemptTestIds(data.attemptTestIds);
    const savedFiles = [];
    for (const file of files) savedFiles.push(await this.storage.save(file));
    const previousExecution = request.executions?.[0];
    const previousEvidenceFiles = previousExecution?.evidenceFiles ?? [];
    const effective = {
      result: data.result ?? previousExecution?.result,
      failureStep: data.failureStep ?? previousExecution?.failureStep,
      appVersion: data.appVersion ?? previousExecution?.appVersion,
      attempts: attemptTestIds.length || data.attempts || previousExecution?.attempts || 1,
      attemptTestIds: attemptTestIds.length ? attemptTestIds : previousExecution?.attemptTestIds ?? [],
      platform: data.platform ?? previousExecution?.platform ?? "OTHER",
      qaAnalysisText: data.qaAnalysisText ?? previousExecution?.qaAnalysisText,
      generatedEvidenceName: data.generatedEvidenceName ?? previousExecution?.generatedEvidenceName,
      evidenceLink: data.evidenceLink || previousExecution?.evidenceLink
    };
    if (!effective.attemptTestIds.length) {
      throw new BadRequestException("Informe pelo menos um ID por tentativa antes de enviar o teste.");
    }
    const validation = validateSubmission({
      requestAssignedToQa: request.assignedQaId === userId,
      requestStatus: request.status === "ASSIGNED" && previousExecution?.startedAt ? "IN_PROGRESS" as any : request.status as any,
      result: effective.result as any,
      failureStep: effective.failureStep,
      appVersion: effective.appVersion,
      qaAnalysisText: effective.qaAnalysisText,
      evidenceLink: effective.evidenceLink,
      uploadedFilesCount: savedFiles.length + previousEvidenceFiles.length,
      requiresAppVersionEvidence: request.testRule.requiresAppVersionEvidence,
      requiresBalanceEvidence: request.testRule.requiresBalanceEvidence,
      requiresExternalSchedulingEvidence: request.testRule.requiresExternalSchedulingEvidence,
      requiresLogEvidence: request.testRule.requiresLogEvidence
    });
    if (!validation.ok) throw new BadRequestException(validation.reason);
    const execution = await this.prisma.testExecution.create({
      data: {
        testRequestId,
        qaId: userId,
        startedAt: request.status === "IN_PROGRESS" ? undefined : new Date(),
        finishedAt: new Date(),
        submittedAt: new Date(),
        result: effective.result,
        failureStep: effective.failureStep,
        appVersion: effective.appVersion,
        attempts: effective.attempts,
        attemptTestIds: effective.attemptTestIds,
        platform: effective.platform,
        qaAnalysisText: effective.qaAnalysisText,
        generatedEvidenceName: effective.generatedEvidenceName,
        evidenceLink: effective.evidenceLink,
        evidenceFiles: {
          create: [
            ...previousEvidenceFiles.map((file) => ({
              fileName: file.fileName,
              filePath: file.filePath,
              mimeType: file.mimeType,
              size: file.size,
              uploadedById: file.uploadedById
            })),
            ...savedFiles.map((file) => ({ ...file, uploadedById: userId }))
          ]
        }
      },
      include: { evidenceFiles: true }
    });
    await this.prisma.testRequest.update({
      where: { id: testRequestId },
      data: { status: "SUBMITTED_FOR_VALIDATION", result: effective.result }
    });
    if (request.testRule.blocksConflictingBalanceTests && effective.result === "OK") {
      await this.createBalanceLock(userId, request);
    }
    await this.audit.log(userId, "TEST_SUBMITTED_FOR_VALIDATION", "TestRequest", testRequestId, execution);
    return execution;
  }

  private async createBalanceLock(userId: string, request: Awaited<ReturnType<ExecutionService["fullRequest"]>>) {
    const endsAt = request.testRule.blockingWindowHours
      ? new Date(Date.now() + request.testRule.blockingWindowHours * 60 * 60 * 1000)
      : null;
    await this.prisma.balanceLock.create({
      data: {
        qaId: userId,
        financialInstitutionId: request.financialInstitutionId,
        sourceTestRequestId: request.id,
        lockReason: "Bloqueio gerado por teste OK com regra de saldo conflitante.",
        endsAt
      }
    });
  }

  private async findActiveBalanceLockForAlias(qaId: string, alias: string) {
    const institutions = await this.prisma.financialInstitution.findMany({ where: { alias }, select: { id: true } });
    return this.prisma.balanceLock.findFirst({
      where: {
        qaId,
        financialInstitutionId: { in: institutions.map((item) => item.id) },
        status: "ACTIVE",
        OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }]
      }
    });
  }

  private async findOpenRetryForQaAndAlias(qaId: string, alias: string, excludeId: string) {
    return this.prisma.testRequest.findFirst({
      where: {
        id: { not: excludeId },
        assignedQaId: qaId,
        status: { in: ["ASSIGNED", "IN_PROGRESS", "ADJUSTMENT_REQUESTED"] },
        financialInstitution: { alias },
        OR: [
          { testRule: { name: { contains: "retry", mode: "insensitive" } } },
          { testModule: { name: { contains: "retry", mode: "insensitive" } } }
        ]
      }
    });
  }

  private async fullRequest(testRequestId: string) {
    const request = await this.prisma.testRequest.findUnique({
      where: { id: testRequestId },
      include: {
        financialInstitution: true,
        testPlan: true,
        testModule: true,
        testRule: true,
        assignedQa: true,
        executions: { include: { evidenceFiles: true }, orderBy: { createdAt: "desc" }, take: 1 }
      }
    });
    if (!request) throw new NotFoundException("Teste nao encontrado.");
    return request;
  }

  private assertAssignedToUser(request: Awaited<ReturnType<ExecutionService["fullRequest"]>>, userId: string) {
    if (request.assignedQaId !== userId) throw new BadRequestException("Executor so pode alterar teste atribuido a ele.");
  }

  private async ensureOpenExecution(userId: string, testRequestId: string) {
    const execution = await this.prisma.testExecution.findFirst({
      where: { testRequestId, qaId: userId, submittedAt: null },
      orderBy: { createdAt: "desc" }
    });
    if (execution) return execution;
    return this.prisma.testExecution.create({
      data: { testRequestId, qaId: userId, startedAt: new Date(), result: "EMPTY" as TestResult }
    });
  }

  private sanitizeAttemptTestIds(value?: string[]) {
    if (!Array.isArray(value)) return [];
    return value.map((item) => String(item).trim()).filter(Boolean).slice(0, 3);
  }

  private buildLegacyFvpPayload(input: {
    alias: string;
    asId: string;
    segment: string;
    planName: string;
    moduleName: string;
    parameters: FvpJsonParameters;
  }) {
    const d = this.normalizeJsonParameters(input.parameters);
    const type = `${this.inferLegacyJsonType(input.planName, input.moduleName)}_${input.segment.toLowerCase()}`;
    let payload: { alias: string; server: { authorisationServerId: string }; resource: Record<string, string>; directory?: Record<string, string> } = {
      alias: input.alias,
      server: { authorisationServerId: input.asId },
      resource: {},
      directory: {}
    };

    switch (type) {
      case "customer_data_v3_pf":
        payload.resource = { brazilCpf: d.cpf };
        break;
      case "customer_data_v3_pj":
        payload.resource = { brazilCpf: d.cpf, brazilCnpj: d.cnpj };
        break;
      case "sweeping_pf":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispb, creditorAccountIssuer: d.issuer, creditorAccountNumber: d.conta, creditorAccountAccountType: d.tipo, creditorName: d.usuario, brazilCpf: d.cpf };
        break;
      case "sweeping_pj":
        payload.resource = { loggedUserIdentification: d.cpf, businessEntityIdentification: d.cnpj, creditorAccountIspb: d.ispbpj, creditorAccountIssuer: d.issuerpj, creditorAccountNumber: d.contapj, creditorAccountAccountType: d.tipopj, creditorName: d.empresa, brazilCpf: d.cpf, brazilCnpj: d.cnpj };
        break;
      case "payments_pf":
      case "scheduling_pf":
        payload.resource = { loggedUserIdentification: d.cpf, contractDebtorName: d.usuario, contractDebtorIdentification: d.cpf, ...this.jsrCreditor(), brazilCpf: d.cpf };
        break;
      case "payments_pj":
      case "scheduling_pj":
        payload.resource = { loggedUserIdentification: d.cpf, businessEntityIdentification: d.cnpj, contractDebtorName: d.usuario, contractDebtorIdentification: d.cpf, ...this.jsrCreditor(), brazilCpf: d.cpf, brazilCnpj: d.cnpj };
        break;
      case "redirect_pf":
      case "e2e_pf":
        payload.resource = { loggedUserIdentification: d.cpf, contractDebtorIdentification: d.cpf, ...this.jsrCreditor(), creditorProxy: this.jsrProxy(), brazilCpf: d.cpf };
        break;
      case "redirect_pj":
      case "e2e_pj":
        payload.resource = { loggedUserIdentification: d.cpf, businessEntityIdentification: d.cnpj, ...this.jsrCreditor(), creditorProxy: this.jsrProxy(), brazilCpf: d.cpf, brazilCnpj: d.cnpj };
        break;
      case "e2e_name_pf":
        payload.resource = { loggedUserIdentification: d.cpf, ...this.jsrCreditor(), creditorProxy: this.jsrProxy(), name: d.usuario, brazilCpf: d.cpf };
        break;
      case "e2e_name_pj":
        payload.resource = { loggedUserIdentification: d.cpf, businessEntityIdentification: d.cnpj, ...this.jsrCreditor(), creditorProxy: this.jsrProxy(), name: d.usuario, brazilCpf: d.cpf, brazilCnpj: d.cnpj };
        break;
      case "no_redirect_pix_novo_pf":
        delete payload.directory;
        payload.resource = { loggedUserIdentification: d.cpf, ...this.jsrCreditor(), brazilCpf: d.cpf };
        break;
      case "no_redirect_pix_novo_pj":
        delete payload.directory;
        payload.resource = { loggedUserIdentification: d.cpf, ...this.jsrCreditor(), brazilCpf: d.cpf, businessEntityIdentification: d.cnpj, brazilCnpj: d.cnpj };
        break;
      case "no_redirect_auto_novo_pf":
      case "no_redirect_auto_sched_novo_pf":
        payload.resource = { loggedUserIdentification: d.cpf, contractDebtorName: d.usuario, contractDebtorIdentification: d.cpf, ...this.jsrCreditor(), brazilCpf: d.cpf };
        break;
      case "no_redirect_auto_novo_pj":
      case "no_redirect_auto_sched_novo_pj":
        payload.resource = { loggedUserIdentification: d.cpf, contractDebtorName: d.usuario, contractDebtorIdentification: d.cpf, ...this.jsrCreditor(), brazilCpf: d.cpf, businessEntityIdentification: d.cnpj, brazilCnpj: d.cnpj };
        break;
      case "no_redirect_sched_novo_pf":
        payload.resource = { loggedUserIdentification: d.cpf, ...this.jsrCreditor(), creditorProxy: this.jsrProxy(), brazilCpf: d.cpf };
        break;
      case "no_redirect_sched_novo_pj":
        payload.resource = { loggedUserIdentification: d.cpf, businessEntityIdentification: d.cnpj, ...this.jsrCreditor(), creditorProxy: this.jsrProxy(), brazilCpf: d.cpf, brazilCnpj: d.cnpj };
        break;
      case "opt_core_v1_pf":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispbpj, creditorAccountIssuer: d.issuerpj, creditorAccountNumber: d.contapj, creditorAccountAccountType: d.tipopj, creditorName: d.empresa, brazilCpf: d.cpf, contractDebtorName: d.usuario, contractDebtorIdentification: d.cpf, creditorCpfCnpj: d.cnpj };
        break;
      case "opt_core_v1_pj":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispbpj, creditorAccountIssuer: d.issuerpj, creditorAccountNumber: d.contapj, creditorAccountAccountType: d.tipopj, creditorName: d.empresa, brazilCpf: d.cpf, businessEntityIdentification: d.cnpj, brazilCnpj: d.cnpj, contractDebtorName: d.usuario, contractDebtorIdentification: d.cpf, creditorCpfCnpj: d.cnpj };
        break;
      case "opt_auto_v1_pf":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispb, creditorAccountIssuer: d.issuer, creditorAccountNumber: d.conta, creditorAccountAccountType: d.tipo, creditorName: d.usuario, brazilCpf: d.cpf };
        break;
      case "opt_auto_v1_pj":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispbpj, creditorAccountIssuer: d.issuerpj, creditorAccountNumber: d.contapj, creditorAccountAccountType: d.tipopj, creditorName: d.empresa, brazilCpf: d.cpf, businessEntityIdentification: d.cnpj, brazilCnpj: d.cnpj };
        break;
      case "opt_noredirect_v1_pf":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispbpj, creditorAccountIssuer: d.issuerpj, creditorAccountNumber: d.contapj, creditorAccountAccountType: d.tipopj, creditorName: d.empresa, creditorCpfCnpj: d.cnpj, brazilCpf: d.cpf };
        break;
      case "opt_noredirect_v1_pj":
        payload.resource = { loggedUserIdentification: d.cpf, creditorAccountIspb: d.ispbpj, creditorAccountIssuer: d.issuerpj, creditorAccountNumber: d.contapj, creditorAccountAccountType: d.tipopj, creditorName: d.empresa, creditorCpfCnpj: d.cnpj, brazilCpf: d.cpf, businessEntityIdentification: d.cnpj, brazilCnpj: d.cnpj };
        break;
      default:
        payload.resource = input.segment === "PJ" ? { brazilCpf: d.cpf, brazilCnpj: d.cnpj } : { brazilCpf: d.cpf };
        break;
    }
    return payload;
  }

  private normalizeJsonParameters(parameters: FvpJsonParameters) {
    return {
      usuario: parameters.usuario?.trim() || "USUARIO TESTE",
      cpf: onlyDigits(parameters.cpf) || "00000000000",
      cnpj: onlyDigits(parameters.cnpj) || "00000000000000",
      empresa: parameters.empresa?.trim() || "EMPRESA TESTE",
      ispb: onlyDigits(parameters.ispb),
      ispbpj: onlyDigits(parameters.ispbpj),
      issuer: onlyDigits(parameters.issuer),
      issuerpj: onlyDigits(parameters.issuerpj),
      conta: onlyDigits(parameters.conta),
      contapj: onlyDigits(parameters.contapj),
      tipo: (parameters.tipo?.trim() || "TRAN").toUpperCase(),
      tipopj: (parameters.tipopj?.trim() || "TRAN").toUpperCase()
    };
  }

  private inferLegacyJsonType(planName: string, moduleName: string) {
    const text = `${planName} ${moduleName}`.toLowerCase();
    if (text.includes("customer")) return "customer_data_v3";
    if (text.includes("no redirect") && text.includes("automatic") && text.includes("scheduling")) return "no_redirect_auto_sched_novo";
    if (text.includes("no redirect") && text.includes("scheduling")) return "no_redirect_sched_novo";
    if (text.includes("no redirect") && text.includes("automatic")) return "no_redirect_auto_novo";
    if (text.includes("no redirect")) return "no_redirect_pix_novo";
    if (text.includes("optimised") || text.includes("optimized")) {
      if (text.includes("core")) return "opt_core_v1";
      if (text.includes("automatic") || text.includes("sweeping")) return "opt_auto_v1";
      return "opt_noredirect_v1";
    }
    if (text.includes("sweeping")) return "sweeping";
    if (text.includes("scheduling") || text.includes("schedulling")) return "scheduling";
    if (text.includes("e2e") && (text.includes("name") || text.includes("no_debtor"))) return "e2e_name";
    if (text.includes("e2e")) return "e2e";
    if (text.includes("redirect")) return "redirect";
    if (text.includes("payment") || text.includes("pix")) return "payments";
    return "customer_data_v3";
  }

  private jsrCreditor() {
    return {
      creditorAccountIspb: "22896431",
      creditorAccountIssuer: "0001",
      creditorAccountNumber: "1350122360",
      creditorAccountAccountType: "TRAN",
      creditorName: "JSR SERVICE LTDA",
      creditorCpfCnpj: "63602987000134"
    };
  }

  private jsrProxy() {
    return "0d44e14e-23eb-4073-bc61-e8def759d8cc";
  }
}

function onlyDigits(value?: string) {
  return String(value ?? "").replace(/\D/g, "");
}

function defaultAnalysisText(result: TestResult, failureStep?: string) {
  if (result === "OK") {
    return "Boa tarde!\n\nTeste executado conforme solicitacao.\n\nVersao do app:\nResultado: OK\nAnalise da execucao: teste realizado com sucesso, sem impedimentos durante a jornada.\n\nEvidencias e logs anexados na pasta correspondente.";
  }
  if (result === "NOK") {
    return `Boa tarde!\n\nTeste executado conforme solicitacao, porem apresentou falha durante a etapa de ${failureStepLabel(failureStep)}.\n\nVersao do app:\nResultado: NOK\nAnalise da falha:\n\nEvidencias e logs anexados na pasta correspondente.`;
  }
  if (result === "DCR") {
    return "Boa tarde!\n\nTeste classificado como DCR conforme analise da execucao.\n\nVersao do app:\nResultado: DCR\nAnalise:\n\nEvidencias e logs anexados na pasta correspondente.";
  }
  return "";
}

function failureStepLabel(value?: string) {
  const labels: Record<string, string> = {
    REDIRECT: "redirecionamento",
    LOGIN: "login",
    CONSENT: "consentimento",
    PAYMENT_CONFIRMATION: "confirmacao de pagamento",
    RETURN_TO_FVP: "retorno para FVP",
    BRAND_UNEXPECTED_BEHAVIOR: "comportamento inesperado da marca",
    OTHER: "outra etapa"
  };
  return value ? labels[value] ?? value : "[ETAPA_DA_FALHA]";
}

function isRetryTest(request: { testRule?: { name: string }; testModule?: { name: string }; testPlan?: { name: string } }) {
  const source = `${request.testRule?.name ?? ""} ${request.testModule?.name ?? ""} ${request.testPlan?.name ?? ""}`.toLowerCase();
  return source.includes("retry");
}

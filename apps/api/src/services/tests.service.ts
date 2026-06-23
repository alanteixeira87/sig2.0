import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Segment, TestType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { validateAssignment } from "../domain/rules";
import { AuditService } from "./audit.service";

const includeRequest = {
  financialInstitution: true,
  testPlan: true,
  testModule: true,
  assignedQa: { select: { id: true, name: true, email: true, role: true, status: true } },
  assignedBy: { select: { id: true, name: true, email: true, role: true, status: true } },
  testRule: true,
  executions: { include: { evidenceFiles: true }, orderBy: { createdAt: "desc" as const }, take: 1 },
  reviews: { include: { analyst: { select: { id: true, name: true, email: true } } }, orderBy: { reviewedAt: "desc" as const }, take: 1 }
};

@Injectable()
export class TestsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(filters: any, viewer: { id: string; role: string }) {
    const where: any = {
      assignedQaId: viewer.role === "QA" ? viewer.id : filters.assignedQaId,
      financialInstitutionId: filters.financialInstitutionId,
      segment: filters.segment,
      status: filters.status,
      result: filters.result,
      type: filters.type
    };
    if (filters.requiresExternalSchedulingEvidence === "true" || filters.requiresExternalSchedulingEvidence === true) {
      where.testRule = { requiresExternalSchedulingEvidence: true };
    }
    return this.prisma.testRequest.findMany({
      where,
      include: includeRequest,
      orderBy: { createdAt: "desc" }
    });
  }

  get(id: string) {
    return this.prisma.testRequest.findUnique({ where: { id }, include: includeRequest });
  }

  async create(actorId: string, data: {
    testId: string;
    financialInstitutionId: string;
    testPlanId: string;
    testModuleId: string;
    testRuleId: string;
    type: TestType;
    segment: Segment;
    ciclo?: string;
    grupoTeste?: string;
    serviceDesk?: string;
    slaDueAt: string;
    notes?: string;
    assignedQaId?: string;
  }) {
    const testId = normalizeNumericTestId(data.testId) || await this.nextNumericTestId();
    const request = await this.prisma.testRequest.create({
      data: {
        ...data,
        testId,
        ciclo: data.ciclo,
        grupoTeste: data.grupoTeste,
        serviceDesk: data.serviceDesk,
        createdById: actorId,
        slaDueAt: new Date(data.slaDueAt),
        status: data.assignedQaId ? "ASSIGNED" : "DRAFT"
      },
      include: includeRequest
    });
    if (data.assignedQaId) {
      await this.ensureAssignable(request.id, data.assignedQaId);
      await this.prisma.testRequest.update({ where: { id: request.id }, data: { assignedById: actorId } });
    }
    await this.audit.log(actorId, "TEST_CREATED", "TestRequest", request.id, request);
    return request;
  }

  async updateAssignment(actorId: string, testRequestId: string, qaId: string | null) {
    if (qaId) await this.ensureAssignable(testRequestId, qaId);
    const request = await this.prisma.testRequest.update({
      where: { id: testRequestId },
      data: { assignedQaId: qaId, assignedById: qaId ? actorId : null, status: qaId ? "ASSIGNED" : "DRAFT" },
      include: includeRequest
    });
    await this.audit.log(actorId, "TEST_RESPONSIBLE_UPDATED", "TestRequest", request.id, { qaId });
    return request;
  }

  async smartAssign(actorId: string, testRequestId: string) {
    const request = await this.prisma.testRequest.findUnique({
      where: { id: testRequestId },
      include: { financialInstitution: true, testPlan: true, testModule: true, testRule: true }
    });
    if (!request) throw new NotFoundException("Teste nao encontrado.");

    const candidates = await this.prisma.user.findMany({
      where: {
        role: { in: ["QA", "ANALISTA"] },
        status: "ACTIVE",
        qaAccounts: {
          some: {
            financialInstitutionId: request.financialInstitutionId,
            status: "ACTIVE",
            OR: [{ accountType: request.segment }, { accountType: "BOTH" }, ...(request.segment === "BOTH" ? [{ accountType: "PF" as const }, { accountType: "PJ" as const }] : [])],
            canSendPix: request.testRule.requiresPositiveBalance || request.testRule.requiresExternalSchedulingEvidence ? true : undefined,
            canUseForPaymentTests: request.testRule.requiresPositiveBalance ? true : undefined,
            canUseForZeroBalanceTests: request.testRule.requiresZeroBalance ? true : undefined,
            canUseForSweeping: request.testPlan.name.toUpperCase().includes("SWEEPING") ? true : undefined
          }
        }
      },
      select: { id: true, name: true, email: true }
    });

    const ranked = [];
    for (const qa of candidates) {
      try {
        await this.ensureAssignable(testRequestId, qa.id);
      } catch {
        continue;
      }
      const openTests = await this.prisma.testRequest.count({
        where: {
          assignedQaId: qa.id,
          status: { in: ["ASSIGNED", "IN_PROGRESS", "ADJUSTMENT_REQUESTED"] }
        }
      });
      ranked.push({ qa, openTests });
    }

    ranked.sort((a, b) => a.openTests - b.openTests || a.qa.name.localeCompare(b.qa.name, "pt-BR"));
    const selected = ranked[0]?.qa;
    if (!selected) throw new BadRequestException("Nenhum QA compativel encontrado para este teste.");
    return this.assign(actorId, testRequestId, selected.id);
  }

  async assign(actorId: string, testRequestId: string, qaId: string) {
    await this.ensureAssignable(testRequestId, qaId);
    const request = await this.prisma.testRequest.update({
      where: { id: testRequestId },
      data: { assignedQaId: qaId, assignedById: actorId, status: "ASSIGNED" },
      include: includeRequest
    });
    await this.audit.log(actorId, "TEST_ASSIGNED", "TestRequest", request.id, { qaId });
    return request;
  }

  async ensureAssignable(testRequestId: string, qaId: string) {
    const request = await this.prisma.testRequest.findUnique({
      where: { id: testRequestId },
      include: { financialInstitution: true, testPlan: true, testModule: true, testRule: true }
    });
    if (!request) throw new NotFoundException("Teste não encontrado.");
    const qa = await this.prisma.user.findUnique({ where: { id: qaId } });
    const activeAccount = await this.prisma.qaAccount.findFirst({
      where: { userId: qaId, financialInstitutionId: request.financialInstitutionId, status: "ACTIVE" }
    });
    const activeLock = await this.findActiveBalanceLockForAlias(qaId, request.financialInstitution.alias);
    const retryBlock = await this.findOpenRetryForQaAndAlias(qaId, request.financialInstitution.alias, request.id);
    const paymentBlockedByRetry = !isRetryTest(request) && Boolean(retryBlock);
    const simultaneous = await this.findActiveExecutionForAlias(request.financialInstitution.alias, qaId);
    if (activeLock) {
      throw new BadRequestException("QA possui bloqueio ativo por teste retry/pagamento OK nesta marca/alias. No caso de NOK o teste fica liberado.");
    }
    const result = validateAssignment({
      qaExists: Boolean(qa),
      qaActive: qa?.status === "ACTIVE" && ["QA", "ANALISTA"].includes(String(qa.role)),
      institutionExists: Boolean(request.financialInstitution),
      institutionActive: request.financialInstitution.status === "ACTIVE",
      hasActiveAccount: Boolean(activeAccount),
      accountType: activeAccount?.accountType as any,
      testSegment: request.segment as any,
      requiresPositiveBalance: request.testRule.requiresPositiveBalance,
      requiresZeroBalance: request.testRule.requiresZeroBalance,
      requiresSweeping: request.testPlan.name.toUpperCase().includes("SWEEPING"),
      accountCanSendPix: activeAccount?.canSendPix,
      accountCanReceivePix: activeAccount?.canReceivePix,
      accountCanUseForSweeping: activeAccount?.canUseForSweeping,
      accountCanUseForPaymentTests: activeAccount?.canUseForPaymentTests,
      accountCanUseForZeroBalanceTests: activeAccount?.canUseForZeroBalanceTests,
      hasActiveBalanceLock: false,
      planValid: request.testPlan.status === "ACTIVE",
      moduleValid: request.testModule.status === "ACTIVE" || request.testModule.status === "HOMOLOGATION",
      hasSla: Boolean(request.slaDueAt)
    });
    if (!result.ok) throw new BadRequestException(result.reason);
    if (paymentBlockedByRetry) throw new BadRequestException(`QA possui teste retry pendente para esta marca/alias (${retryBlock?.testId}). Finalize o retry antes de receber teste de pagamento.`);
    if (simultaneous) throw new BadRequestException(`A marca/alias ja esta em execucao por ${simultaneous.assignedQa?.name}. Aguarde a finalizacao antes de atribuir outro teste simultaneo.`);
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
      },
      include: { testRule: true, testModule: true }
    });
  }

  private async findActiveExecutionForAlias(alias: string, qaId: string) {
    return this.prisma.testRequest.findFirst({
      where: {
        assignedQaId: { not: qaId },
        status: "IN_PROGRESS",
        financialInstitution: { alias }
      },
      include: { assignedQa: { select: { id: true, name: true, email: true } } }
    });
  }

  async previewCsv(csv: string) {
    const lines = csv.trim().split(/\r?\n/);
    const headers = lines.shift()?.split(",").map((h) => h.trim()) ?? [];
    const rows = await Promise.all(lines.map(async (line, index) => {
      const values = line.split(",").map((v) => v.trim());
      const row = Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""]));
      const errors = await this.validateImportRow(row);
      return { line: index + 2, row, valid: errors.length === 0, errors };
    }));
    return { validRows: rows.filter((r) => r.valid), invalidRows: rows.filter((r) => !r.valid) };
  }

  async importCsv(actorId: string, csv: string) {
    const preview = await this.previewCsv(csv);
    const created = [];
    for (const item of preview.validRows) {
      const row = item.row as any;
      const institution = await this.prisma.financialInstitution.findFirstOrThrow({ where: { name: row.brandName } });
      const plan = await this.prisma.testPlan.findUniqueOrThrow({ where: { name: row.testPlanName } });
      const module = await this.prisma.testModule.findFirstOrThrow({ where: { testPlanId: plan.id, name: row.testModuleName } });
      const qa = await this.prisma.user.findUniqueOrThrow({ where: { email: row.assignedQaEmail } });
      const rule = await this.prisma.testRule.findUniqueOrThrow({ where: { name: row.ruleName } });
      const request = await this.create(actorId, {
        testId: row.testId,
        financialInstitutionId: institution.id,
        testPlanId: plan.id,
        testModuleId: module.id,
        testRuleId: rule.id,
        assignedQaId: qa.id,
        type: row.testType as TestType,
        segment: row.segment as Segment,
        slaDueAt: row.slaDueAt,
        notes: row.notes
      });
      created.push(request);
    }
    return { created, invalidRows: preview.invalidRows };
  }

  private async nextNumericTestId() {
    const requests = await this.prisma.testRequest.findMany({ select: { testId: true } });
    const max = requests.reduce((current, request) => {
      const number = Number(request.testId);
      return Number.isFinite(number) ? Math.max(current, number) : current;
    }, 0);
    return String(max + 1).padStart(4, "0");
  }

  private async validateImportRow(row: any) {
    const errors: string[] = [];
    if (!row.testId) errors.push("testId obrigatório.");
    if (!["PF", "PJ", "BOTH"].includes(row.segment)) errors.push("segment inválido.");
    if (!row.slaDueAt) errors.push("slaDueAt obrigatório.");
    const institution = row.brandName ? await this.prisma.financialInstitution.findFirst({ where: { name: row.brandName } }) : null;
    if (!institution) errors.push("brandName precisa existir.");
    const plan = row.testPlanName ? await this.prisma.testPlan.findUnique({ where: { name: row.testPlanName } }) : null;
    if (!plan) errors.push("testPlanName precisa existir.");
    const module = plan && row.testModuleName ? await this.prisma.testModule.findFirst({ where: { testPlanId: plan.id, name: row.testModuleName } }) : null;
    if (!module) errors.push("testModuleName precisa existir.");
    const qa = row.assignedQaEmail ? await this.prisma.user.findUnique({ where: { email: row.assignedQaEmail } }) : null;
    if (!qa || qa.status !== "ACTIVE" || qa.role !== "QA") errors.push("assignedQaEmail precisa existir e estar ativo como QA.");
    const rule = row.ruleName ? await this.prisma.testRule.findUnique({ where: { name: row.ruleName } }) : null;
    if (!rule) errors.push("ruleName precisa existir.");
    if (institution && qa && plan && module && rule && row.slaDueAt) {
      const draft = await this.prisma.testRequest.create({
        data: {
          testId: `preview-${Date.now()}-${Math.random()}`,
          financialInstitutionId: institution.id,
          testPlanId: plan.id,
          testModuleId: module.id,
          testRuleId: rule.id,
          createdById: qa.id,
          type: (row.testType || "COMUM") as TestType,
          segment: row.segment as Segment,
          slaDueAt: new Date(row.slaDueAt)
        }
      });
      try {
        await this.ensureAssignable(draft.id, qa.id);
      } catch (error) {
        errors.push(error instanceof BadRequestException ? error.message : "QA incompatível.");
      } finally {
        await this.prisma.testRequest.delete({ where: { id: draft.id } });
      }
    }
    return errors;
  }
}

function normalizeNumericTestId(value?: string) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits ? digits.padStart(4, "0") : "";
}

function isRetryTest(request: { testRule?: { name: string }; testModule?: { name: string }; testPlan?: { name: string } }) {
  const source = `${request.testRule?.name ?? ""} ${request.testModule?.name ?? ""} ${request.testPlan?.name ?? ""}`.toLowerCase();
  return source.includes("retry");
}

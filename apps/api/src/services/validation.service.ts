import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ReviewStatus } from "@prisma/client";
import { validateReview } from "../domain/rules";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";
import { NotificationsService } from "./notifications.service";
import { SchedulesService } from "./schedules.service";

@Injectable()
export class ValidationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly schedules: SchedulesService,
    private readonly notifications: NotificationsService
  ) {}

  queue() {
    return this.prisma.testRequest.findMany({
      where: { status: "SUBMITTED_FOR_VALIDATION" },
      include: {
        financialInstitution: true,
        testPlan: true,
        testModule: true,
        assignedQa: { select: { id: true, name: true, email: true } },
        executions: { include: { evidenceFiles: true }, orderBy: { submittedAt: "desc" }, take: 1 }
      },
      orderBy: { updatedAt: "asc" }
    });
  }

  async review(analystId: string, data: {
    testRequestId: string;
    testExecutionId: string;
    status: ReviewStatus;
    technicalAnalysis?: string;
    checkedTestIdMatches?: boolean;
    checkedBrandMatches?: boolean;
    checkedAliasMatches?: boolean;
    checkedAuthorizationServerMatches?: boolean;
    checkedQaMatches?: boolean;
    checkedRequiredEvidence?: boolean;
  }) {
    const request = await this.prisma.testRequest.findUnique({
      where: { id: data.testRequestId },
      include: { testRule: true, testModule: true, financialInstitution: true, assignedQa: true, assignedBy: true, createdBy: true }
    });
    if (!request) throw new NotFoundException("Teste não encontrado.");
    if (request.status !== "SUBMITTED_FOR_VALIDATION") throw new BadRequestException("Teste não está aguardando validação.");
    const validation = validateReview(data.status, data.technicalAnalysis);
    if (!validation.ok) throw new BadRequestException(validation.reason);
    const statusMap = {
      APPROVED: "APPROVED",
      REJECTED: "REJECTED",
      ADJUSTMENT_REQUESTED: "ADJUSTMENT_REQUESTED"
    } as const;
    const review = await this.prisma.validationReview.create({
      data: {
        ...data,
        reviewedAt: new Date(),
        checkedTestIdMatches: data.checkedTestIdMatches ?? false,
        checkedBrandMatches: data.checkedBrandMatches ?? false,
        checkedAliasMatches: data.checkedAliasMatches ?? false,
        checkedAuthorizationServerMatches: data.checkedAuthorizationServerMatches ?? false,
        checkedQaMatches: data.checkedQaMatches ?? false,
        checkedRequiredEvidence: data.checkedRequiredEvidence ?? false,
        analystId
      }
    });
    await this.prisma.testRequest.update({ where: { id: data.testRequestId }, data: { status: statusMap[data.status] } });
    if (data.status === "APPROVED" && request.testRule.blocksConflictingBalanceTests && request.result === "OK" && request.assignedQaId) {
      const endsAt = request.testRule.blockingWindowHours
        ? new Date(Date.now() + request.testRule.blockingWindowHours * 60 * 60 * 1000)
        : null;
      const existing = await this.prisma.balanceLock.findFirst({
        where: { qaId: request.assignedQaId, financialInstitutionId: request.financialInstitutionId, sourceTestRequestId: request.id, status: "ACTIVE" }
      });
      if (!existing) {
        await this.prisma.balanceLock.create({
          data: {
            qaId: request.assignedQaId,
            financialInstitutionId: request.financialInstitutionId,
            sourceTestRequestId: request.id,
            lockReason: "Bloqueio gerado por aprovação de teste OK com regra de saldo conflitante.",
            endsAt
          }
        });
      }
    }
    if (data.status === "APPROVED" && request.result === "OK") {
      await this.schedules.ensureForApprovedLongTest(data.testRequestId);
      if (isLongDuration(request.testRule.name, request.testModule.name, request.testRule.blockingWindowHours)) {
        const recipientId = request.assignedById ?? request.createdById;
        await this.notifications.create(
          recipientId,
          "Teste longo aprovado",
          `O teste ${request.testId} de ${request.financialInstitution.name}, executado por ${request.assignedQa?.name ?? "QA"}, passou com OK. Se necessario, direcione os proximos testes para outro QA.`
        );
      }
    }
    await this.audit.log(analystId, `VALIDATION_${data.status}`, "TestRequest", data.testRequestId, review);
    return review;
  }
}

function isLongDuration(ruleName: string, moduleName: string, blockingWindowHours?: number | null) {
  const source = `${ruleName} ${moduleName}`.toLowerCase();
  return Boolean(blockingWindowHours && blockingWindowHours >= 24) || source.includes("retry") || source.includes("scheduling");
}

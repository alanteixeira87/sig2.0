import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async metrics(filters: any, viewer: { id: string; role: string }) {
    const isPersonalDashboard = viewer.role === "QA";
    const where = {
      assignedQaId: isPersonalDashboard ? viewer.id : filters.qaId,
      financialInstitutionId: filters.financialInstitutionId,
      segment: filters.segment,
      status: filters.status ?? { not: "CANCELED" },
      result: filters.result,
      type: filters.type
    };
    const [statusGroups, resultGroups, qaGroups, brandGroups, blockedByBalance, recent, validationQueue, assignedQueue, myAssignedQueue] = await Promise.all([
      this.prisma.testRequest.groupBy({ by: ["status"], where, _count: true }),
      this.prisma.testRequest.groupBy({ by: ["result"], where, _count: true }),
      this.prisma.testRequest.groupBy({ by: ["assignedQaId"], where, _count: true }),
      this.prisma.testRequest.groupBy({ by: ["financialInstitutionId"], where, _count: true }),
      this.prisma.balanceLock.count({ where: { status: "ACTIVE" } }),
      this.prisma.testRequest.findMany({
        where,
        include: { financialInstitution: true, assignedQa: { select: { id: true, name: true } } },
        orderBy: { updatedAt: "desc" },
        take: 10
      }),
      this.prisma.testRequest.findMany({
        where: { status: "SUBMITTED_FOR_VALIDATION" },
        include: { financialInstitution: true, assignedQa: { select: { id: true, name: true } } },
        orderBy: { updatedAt: "asc" },
        take: 10
      }),
      this.prisma.testRequest.findMany({
        where: { ...where, assignedQaId: { not: null }, status: { in: ["ASSIGNED", "IN_PROGRESS", "ADJUSTMENT_REQUESTED"] } },
        include: { financialInstitution: true, testPlan: true, testModule: true, assignedQa: { select: { id: true, name: true } }, executions: { orderBy: { createdAt: "desc" }, take: 1 } },
        orderBy: { updatedAt: "desc" },
        take: 100
      }),
      this.prisma.testRequest.findMany({
        where: { assignedQaId: viewer.id, status: { in: ["ASSIGNED", "IN_PROGRESS", "ADJUSTMENT_REQUESTED", "SUBMITTED_FOR_VALIDATION", "APPROVED", "REJECTED", "ADJUSTMENT_REQUESTED"] } },
        include: { financialInstitution: true, testPlan: true, testModule: true, assignedQa: { select: { id: true, name: true } }, executions: { orderBy: { createdAt: "desc" }, take: 1 } },
        orderBy: { updatedAt: "desc" },
        take: 100
      })
    ]);
    const now = new Date();
    const soon = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const overdue = await this.prisma.testRequest.count({ where: { ...where, slaDueAt: { lt: now }, status: { notIn: ["APPROVED", "CANCELED"] } } });
    const nearSla = await this.prisma.testRequest.count({ where: { ...where, slaDueAt: { gte: now, lte: soon }, status: { notIn: ["APPROVED", "CANCELED"] } } });
    const pendingPersonal = isPersonalDashboard
      ? await this.prisma.testRequest.count({ where: { assignedQaId: viewer.id, status: { in: ["ASSIGNED", "IN_PROGRESS", "ADJUSTMENT_REQUESTED"] } } })
      : null;
    const completedThisMonth = isPersonalDashboard
      ? await this.prisma.testExecution.count({ where: { qaId: viewer.id, submittedAt: { gte: monthStart, lte: now } } })
      : null;
    const [assignedQueueWithDevice, myAssignedQueueWithDevice] = await Promise.all([
      this.withOperationalMetadata(assignedQueue),
      this.withOperationalMetadata(myAssignedQueue)
    ]);
    return {
      statusGroups,
      resultGroups,
      qaGroups,
      brandGroups,
      blockedByBalance,
      overdue,
      nearSla,
      recent,
      validationQueue,
      assignedQueue: assignedQueueWithDevice,
      myAssignedQueue: myAssignedQueueWithDevice,
      pendingPersonal,
      completedThisMonth
    };
  }

  private async withOperationalMetadata<T extends { id: string; assignedQaId: string | null; financialInstitutionId: string; segment: string; financialInstitution?: { alias: string } }>(tests: T[]) {
    const qaIds = [...new Set(tests.map((test) => test.assignedQaId).filter(Boolean))] as string[];
    const institutionIds = [...new Set(tests.map((test) => test.financialInstitutionId))];
    const aliases = [...new Set(tests.map((test) => test.financialInstitution?.alias).filter(Boolean))] as string[];
    if (!qaIds.length || !institutionIds.length) {
      return tests.map((test) => ({ ...test, executionPlatform: "OTHER", activeAliasUsage: null }));
    }

    const [accounts, activeAliasTests] = await Promise.all([
      this.prisma.qaAccount.findMany({
        where: {
          userId: { in: qaIds },
          financialInstitutionId: { in: institutionIds },
          status: "ACTIVE"
        },
        select: {
          userId: true,
          financialInstitutionId: true,
          accountType: true,
          devicePlatform: true
        }
      }),
      aliases.length
        ? this.prisma.testRequest.findMany({
            where: {
              status: "IN_PROGRESS",
              financialInstitution: { alias: { in: aliases } }
            },
            include: {
              financialInstitution: true,
              assignedQa: { select: { id: true, name: true, email: true } }
            }
          })
        : []
    ]);

    return tests.map((test) => {
      const matchingAccounts = accounts.filter((account) => (
        account.userId === test.assignedQaId &&
        account.financialInstitutionId === test.financialInstitutionId &&
        (account.accountType === test.segment || account.accountType === "BOTH" || test.segment === "BOTH")
      ));
      const exactAccount = matchingAccounts.find((account) => account.accountType === test.segment);
      const activeAliasUsage = activeAliasTests.find((active) => (
        active.id !== test.id &&
        active.assignedQaId !== test.assignedQaId &&
        active.financialInstitution.alias === test.financialInstitution?.alias
      ));
      return {
        ...test,
        executionPlatform: (exactAccount ?? matchingAccounts[0])?.devicePlatform ?? "OTHER",
        activeAliasUsage: activeAliasUsage ? {
          testRequestId: activeAliasUsage.id,
          testId: activeAliasUsage.testId,
          qaName: activeAliasUsage.assignedQa?.name ?? "Outro QA",
          qaEmail: activeAliasUsage.assignedQa?.email,
          alias: activeAliasUsage.financialInstitution.alias
        } : null
      };
    });
  }
}

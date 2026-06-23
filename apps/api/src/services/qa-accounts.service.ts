import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ActiveStatus, Platform, Segment } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

@Injectable()
export class QaAccountsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(filters: { qaId?: string; institutionId?: string; segment?: Segment; status?: ActiveStatus }) {
    return this.prisma.qaAccount.findMany({
      where: {
        userId: filters.qaId,
        financialInstitutionId: filters.institutionId,
        accountType: filters.segment,
        status: filters.status
      },
      include: {
        user: { select: { id: true, name: true, email: true, role: true, status: true } },
        financialInstitution: true
      },
      orderBy: { createdAt: "desc" }
    });
  }

  async create(actorId: string, qaId: string, data: {
    financialInstitutionId: string;
    accountType: Segment;
    canSendPix: boolean;
    canReceivePix: boolean;
    canUseForSweeping: boolean;
    canUseForPaymentTests: boolean;
    canUseForZeroBalanceTests: boolean;
    devicePlatform?: Platform;
    status?: ActiveStatus;
    notes?: string;
  }) {
    const institution = await this.prisma.financialInstitution.findUnique({ where: { id: data.financialInstitutionId } });
    if (!institution) throw new BadRequestException("QA só pode cadastrar contas para marcas existentes.");
    const account = await this.prisma.qaAccount.create({
      data: { ...data, devicePlatform: normalizeAccountPlatform(data.devicePlatform), userId: qaId, status: data.status ?? "ACTIVE", lastConfirmedAt: new Date() },
      include: { financialInstitution: true }
    });
    await this.audit.log(actorId, "QA_ACCOUNT_CREATED", "QaAccount", account.id, account);
    return account;
  }

  async update(actorId: string, id: string, data: Partial<{ status: ActiveStatus; accountType: Segment; devicePlatform: Platform; canSendPix: boolean; canReceivePix: boolean; canUseForSweeping: boolean; canUseForPaymentTests: boolean; canUseForZeroBalanceTests: boolean; notes: string }>) {
    const current = await this.prisma.qaAccount.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Conta QA não encontrada.");
    const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (actor?.role !== "ADMIN_MASTER" && current.userId !== actorId) throw new BadRequestException("Executor so pode editar as proprias contas.");
    const account = await this.prisma.qaAccount.update({ where: { id }, data: { ...data, devicePlatform: data.devicePlatform ? normalizeAccountPlatform(data.devicePlatform) : undefined, lastConfirmedAt: new Date() }, include: { financialInstitution: true } });
    await this.audit.log(actorId, "QA_ACCOUNT_UPDATED", "QaAccount", id, account, current);
    return account;
  }

  async remove(actorId: string, id: string) {
    const current = await this.prisma.qaAccount.findUnique({ where: { id }, include: { financialInstitution: true } });
    if (!current) throw new NotFoundException("Conta QA nao encontrada.");
    const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (actor?.role !== "ADMIN_MASTER" && current.userId !== actorId) throw new BadRequestException("Executor so pode excluir as proprias contas.");
    await this.prisma.qaAccount.delete({ where: { id } });
    await this.audit.log(actorId, "QA_ACCOUNT_DELETED", "QaAccount", id, current);
    return { ok: true };
  }
}

function normalizeAccountPlatform(value?: Platform) {
  return value === "IOS" ? "IOS" : "ANDROID";
}

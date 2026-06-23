import { BadRequestException, Injectable } from "@nestjs/common";
import { Platform, Segment } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

type OnboardingAccount = {
  financialInstitutionId: string;
  accountType: Segment;
  devicePlatform: Platform;
  canSendPix?: boolean;
  canReceivePix?: boolean;
  canUseForSweeping?: boolean;
  canUseForPaymentTests?: boolean;
  canUseForZeroBalanceTests?: boolean;
};

@Injectable()
export class OnboardingService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async status(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, onboardingCompleted: true }
    });
    const accounts = await this.prisma.qaAccount.findMany({
      where: { userId },
      include: { financialInstitution: true },
      orderBy: { createdAt: "desc" }
    });
    return { user, accounts };
  }

  async submit(userId: string, accounts: OnboardingAccount[]) {
    if (!accounts?.length) throw new BadRequestException("Informe pelo menos uma conta para concluir o onboarding.");
    const created = [];
    for (const account of accounts.slice(0, 50)) {
      const institution = await this.prisma.financialInstitution.findUnique({ where: { id: account.financialInstitutionId } });
      if (!institution) throw new BadRequestException("Instituicao informada nao existe.");
      const saved = await this.prisma.qaAccount.upsert({
        where: {
          userId_financialInstitutionId_accountType: {
            userId,
            financialInstitutionId: account.financialInstitutionId,
            accountType: account.accountType
          }
        },
        update: {
          status: "ACTIVE",
          devicePlatform: normalizeAccountPlatform(account.devicePlatform),
          canSendPix: Boolean(account.canSendPix),
          canReceivePix: Boolean(account.canReceivePix),
          canUseForSweeping: Boolean(account.canUseForSweeping),
          canUseForPaymentTests: Boolean(account.canUseForPaymentTests),
          canUseForZeroBalanceTests: Boolean(account.canUseForZeroBalanceTests),
          lastConfirmedAt: new Date()
        },
        create: {
          userId,
          financialInstitutionId: account.financialInstitutionId,
          accountType: account.accountType,
          devicePlatform: normalizeAccountPlatform(account.devicePlatform),
          status: "ACTIVE",
          canSendPix: Boolean(account.canSendPix),
          canReceivePix: Boolean(account.canReceivePix),
          canUseForSweeping: Boolean(account.canUseForSweeping),
          canUseForPaymentTests: Boolean(account.canUseForPaymentTests),
          canUseForZeroBalanceTests: Boolean(account.canUseForZeroBalanceTests),
          lastConfirmedAt: new Date()
        }
      });
      created.push(saved);
    }
    await this.prisma.user.update({ where: { id: userId }, data: { onboardingCompleted: true } });
    await this.audit.log(userId, "QA_ONBOARDING_COMPLETED", "User", userId, { accounts: created.length });
    return { completed: true, accounts: created.length };
  }
}

function normalizeAccountPlatform(value?: Platform) {
  return value === "IOS" ? "IOS" : "ANDROID";
}

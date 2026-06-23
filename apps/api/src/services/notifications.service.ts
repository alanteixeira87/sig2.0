import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50
    });
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  create(userId: string, title: string, message: string) {
    return this.prisma.notification.create({ data: { userId, title, message } });
  }

  async requestQualityRedirect(actorId: string, data: { testRequestId: string; reason?: string }) {
    const actor = await this.prisma.user.findUnique({ where: { id: actorId } });
    const test = await this.prisma.testRequest.findUnique({
      where: { id: data.testRequestId },
      include: {
        financialInstitution: true,
        testPlan: true,
        testModule: true,
        assignedQa: { select: { name: true, email: true } }
      }
    });
    if (!test) throw new NotFoundException("Teste nao encontrado para redirecionamento.");
    const recipients = await this.prisma.user.findMany({
      where: { role: { in: ["ANALISTA", "GESTOR"] }, status: "ACTIVE" },
      select: { id: true }
    });
    const title = `Redirecionamento solicitado - teste ${test.testId}`;
    const message = [
      `${actor?.name ?? "Usuario"} solicitou redirecionamento de teste para Qualidade.`,
      `Teste: ${test.testId}`,
      `Marca: ${test.financialInstitution.name}`,
      `Alias: ${test.financialInstitution.alias}`,
      `Plano: ${test.testPlan.name}`,
      `Modulo: ${test.testModule.name}`,
      `QA atual: ${test.assignedQa?.name ?? "-"}`,
      `Motivo: ${data.reason?.trim() || "Bloqueio operacional informado no dashboard."}`
    ].join("\n");
    await Promise.all(recipients.map((recipient) => this.create(recipient.id, title, message)));
    return { ok: true, recipients: recipients.length };
  }

  markRead(userId: string, id: string) {
    return this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() }
    });
  }
}

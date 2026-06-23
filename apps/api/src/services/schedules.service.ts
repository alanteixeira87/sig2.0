import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  list(viewer: { id: string; role: string }) {
    return this.prisma.testSchedule.findMany({
      where: viewer.role === "QA" ? { qaId: viewer.id } : {},
      include: {
        qa: { select: { id: true, name: true, email: true } },
        testRequest: {
          include: {
            financialInstitution: true,
            testPlan: true,
            testModule: true,
            testRule: true
          }
        }
      },
      orderBy: { startDate: "desc" }
    });
  }

  async ensureForApprovedLongTest(testRequestId: string) {
    const request = await this.prisma.testRequest.findUnique({
      where: { id: testRequestId },
      include: {
        financialInstitution: true,
        testModule: true,
        testRule: true,
        assignedQa: true
      }
    });
    if (!request?.assignedQaId) return null;
    if (!this.isLongDuration(request.testRule.name, request.testModule.name, request.testRule.blockingWindowHours)) return null;

    const startDate = startOfLocalDay(new Date());
    const days = this.durationDays(request.testRule.name, request.testModule.name, request.testRule.blockingWindowHours);
    const endDate = addDays(startDate, days);
    const testName = this.scheduleName(request.testRule.name, request.testModule.name);
    const instructions = buildInstructions({
      brand: request.financialInstitution.name,
      segment: request.segment,
      testName,
      startDate,
      days
    });
    const googleUrl = buildGoogleUrl(request.financialInstitution.name, testName, startDate, endDate, instructions);

    return this.prisma.testSchedule.upsert({
      where: { testRequestId },
      update: {
        qaId: request.assignedQaId,
        brandName: request.financialInstitution.name,
        segment: request.segment,
        testName,
        startDate,
        endDate,
        instructions,
        googleUrl
      },
      create: {
        testRequestId,
        qaId: request.assignedQaId,
        brandName: request.financialInstitution.name,
        segment: request.segment,
        testName,
        startDate,
        endDate,
        instructions,
        googleUrl
      }
    });
  }

  private isLongDuration(ruleName: string, moduleName: string, blockingWindowHours?: number | null) {
    const source = `${ruleName} ${moduleName}`.toLowerCase();
    return Boolean(blockingWindowHours && blockingWindowHours >= 24) || source.includes("scheduling") || source.includes("schedulling") || source.includes("verification") || source.includes("retry");
  }

  private durationDays(ruleName: string, moduleName: string, blockingWindowHours?: number | null) {
    const source = `${ruleName} ${moduleName}`.toLowerCase();
    if (source.includes("retry")) return 3;
    if (blockingWindowHours && blockingWindowHours >= 72) return 3;
    return 2;
  }

  private scheduleName(ruleName: string, moduleName: string) {
    const source = `${ruleName} ${moduleName}`.toLowerCase();
    if (source.includes("retry")) return "Pix Retry 1-3";
    if (source.includes("verification")) return "JSR Pix Verification 1-2";
    if (source.includes("scheduling") || source.includes("schedulling")) return source.includes("no redirect") || source.includes("enrollments") ? "JSR Pix Scheduling 1-2" : "Pix Scheduling 1-2";
    return ruleName || moduleName;
  }
}

function buildInstructions(input: { brand: string; segment: string; testName: string; startDate: Date; days: number }) {
  const fmt = (date: Date) => date.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const lines = [`=== GUIA: ${input.brand.toUpperCase()} [${input.segment}] ===`, `Teste: ${input.testName}`, ""];
  if (input.days === 3) {
    lines.push("SALDO: R$ 0,00 (obrigatorio)", "Bloqueio total de pagamentos.", "CRONOGRAMA:");
    lines.push(`[ ] ${fmt(input.startDate)} (D+0): R$ 0,00`);
    lines.push(`[ ] ${fmt(addDays(input.startDate, 1))} (D+1): R$ 0,00`);
    lines.push(`[ ] ${fmt(addDays(input.startDate, 2))} (D+2): R$ 0,00`);
    lines.push(`[>] ${fmt(addDays(input.startDate, 3))} (D+3): Pagar R$ 1,00`);
  } else {
    lines.push("SALDO: minimo R$ 5,00", "CRONOGRAMA:");
    lines.push(`[ ] ${fmt(input.startDate)} (D+0): Saldo R$ 2,00`);
    lines.push(`[ ] ${fmt(addDays(input.startDate, 1))} (D+1): Saldo R$ 2,00`);
    lines.push(`[ ] ${fmt(addDays(input.startDate, 2))} (D+2): Saldo R$ 1,00`);
  }
  return lines.join("\n");
}

function buildGoogleUrl(brand: string, testName: string, startDate: Date, endDate: Date, instructions: string) {
  const format = (date: Date) => date.toISOString().slice(0, 10).replace(/-/g, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `FINALIZAR: ${brand} - ${testName}`,
    dates: `${format(startDate)}/${format(endDate)}`,
    details: instructions
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function startOfLocalDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(date.getDate() + days);
  return next;
}

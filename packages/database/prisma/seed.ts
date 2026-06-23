import { PrismaClient, Segment, TestResult, TestType, UserRole } from "@prisma/client";
import bcrypt from "bcrypt";
import fs from "fs";
import vm from "vm";

const prisma = new PrismaClient();

type SeedInstitution = {
  name: string;
  alias: string;
  authorizationServerId: string;
  segment: Segment;
  source?: string;
};

type SeedModule = {
  planName: string;
  moduleName: string;
  description: string;
};

type SeedRequest = {
  testId: string;
  institutionId: string;
  planName: string;
  moduleName: string;
  ruleName: string;
  type: TestType;
  segment: Segment;
  assignedQaEmail: string;
  ciclo: string;
  grupoTeste: string;
  serviceDesk: string;
  daysToSla: number;
  notes: string;
};

async function upsertUser(name: string, email: string, password: string, role: UserRole) {
  const passwordHash = await bcrypt.hash(password, 12);
  return prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, role, status: "ACTIVE", onboardingCompleted: role === "QA" },
    create: { name, email, passwordHash, role, status: "ACTIVE", onboardingCompleted: role === "QA" }
  });
}

async function clearOperationalSeedData() {
  await prisma.validationReview.deleteMany();
  await prisma.evidenceFile.deleteMany();
  await prisma.testExecution.deleteMany();
  await prisma.testSchedule.deleteMany();
  await prisma.balanceLock.deleteMany();
  await prisma.testRequest.deleteMany();
  await prisma.spreadsheetImportBatch.deleteMany();
  await prisma.testModule.deleteMany();
  await prisma.testPlan.deleteMany();
  await prisma.testRule.deleteMany();
  await prisma.qaAccount.deleteMany({
    where: {
      financialInstitution: {
        name: { startsWith: "Marca importada" }
      }
    }
  });
  await prisma.financialInstitution.deleteMany({
    where: {
      name: { startsWith: "Marca importada" }
    }
  });
}

function safeRead(path: string) {
  try {
    return fs.readFileSync(path, "utf8");
  } catch {
    return "";
  }
}

function normalizeExternalRows(rows: SeedInstitution[]) {
  const byKey = new Map<string, SeedInstitution>();
  for (const row of rows) {
    if (!row.authorizationServerId || !row.name) continue;
    const segment = row.segment === "BOTH" ? "BOTH" : row.segment;
    const key = `${row.authorizationServerId.toLowerCase()}|${segment}`;
    const current = byKey.get(key);
    if (!current || (row.alias && !current.alias) || row.source === "gerenciador") {
      byKey.set(key, { ...row, segment, alias: row.alias || row.authorizationServerId });
    }
  }
  return [...byKey.values()];
}

function loadGerenciadorInstitutions(): SeedInstitution[] {
  const source = safeRead("f:/Gerenciador_2.0-main/Gerenciador_2.0-main/brand-mapping.js");
  if (!source) return [];

  const context: { BRAND_MAPPING?: Record<string, { alias?: string; asId?: { PF?: string; PJ?: string } }> } = {};
  vm.createContext(context);
  vm.runInContext(`${source}\nthis.BRAND_MAPPING = BRAND_MAPPING;`, context);

  const rows: SeedInstitution[] = [];
  for (const [name, value] of Object.entries(context.BRAND_MAPPING ?? {})) {
    const alias = value.alias || "";
    const pf = value.asId?.PF;
    const pj = value.asId?.PJ;
    if (pf) rows.push({ name, alias, authorizationServerId: pf, segment: "PF", source: "gerenciador" });
    if (pj && pj !== pf) rows.push({ name, alias, authorizationServerId: pj, segment: "PJ", source: "gerenciador" });
  }
  return rows;
}

function loadValidationInstitutions(): SeedInstitution[] {
  const mappingSource = safeRead("f:/Ferramento-de-valida-o-main/Ferramento-de-valida-o-main/mapping-utf8.json").replace(/^\uFEFF/, "");
  const appSource = safeRead("f:/Ferramento-de-valida-o-main/Ferramento-de-valida-o-main/app.js");
  const rows: SeedInstitution[] = [];

  if (mappingSource) {
    const mapping = JSON.parse(mappingSource) as Record<string, string>;
    for (const [name, authorizationServerId] of Object.entries(mapping)) {
      if (typeof authorizationServerId === "string") {
        rows.push({
          name,
          alias: authorizationServerId,
          authorizationServerId,
          segment: "BOTH",
          source: "validacao-mapping"
        });
      }
    }
  }

  const match = appSource.match(/const dbAsId\s*=\s*(\{[\s\S]*?\n\};)/);
  if (match) {
    const context: { dbAsId?: Record<string, { nome: string; conglomerado?: string }> } = {};
    vm.createContext(context);
    vm.runInContext(`this.dbAsId = ${match[1].replace(/;\s*$/, "")};`, context);
    for (const [authorizationServerId, value] of Object.entries(context.dbAsId ?? {})) {
      rows.push({
        name: value.nome,
        alias: value.conglomerado || authorizationServerId,
        authorizationServerId,
        segment: "BOTH",
        source: "validacao-dbAsId"
      });
    }
  }

  return rows;
}

async function upsertInstitutionFromMapping(row: SeedInstitution) {
  const existing = await prisma.financialInstitution.findFirst({
    where: {
      authorizationServerId: row.authorizationServerId,
      segment: row.segment
    }
  });
  const data = {
    name: row.name,
    alias: row.alias,
    authorizationServerId: row.authorizationServerId,
    segment: row.segment,
    status: "ACTIVE" as const,
    notes: `Fonte: ${row.source ?? "seed"}. Alias/AS-ID importados dos modulos externos.`
  };
  if (existing) {
    return prisma.financialInstitution.update({ where: { id: existing.id }, data });
  }
  return prisma.financialInstitution.create({ data });
}

async function main() {
  const admin = await upsertUser("Admin Master", "admin@demo.com", "Admin@123", "ADMIN_MASTER");
  await upsertUser("Gestor Demo", "gestor@demo.com", "Gestor@123", "GESTOR");
  const analyst = await upsertUser("Analista Demo", "analista@demo.com", "Analista@123", "ANALISTA");
  const qa = await upsertUser("QA Demo", "qa@demo.com", "Qa@123", "QA");
  const qaUsers = [
    await upsertUser("Alan", "alan@demo.com", "Qa@123", "QA"),
    await upsertUser("David", "david@demo.com", "Qa@123", "QA"),
    await upsertUser("Pamela", "pamela@demo.com", "Qa@123", "QA"),
    await upsertUser("Ygor", "ygor@demo.com", "Qa@123", "QA"),
    qa,
    analyst
  ];

  await clearOperationalSeedData();

  const institutionRows: SeedInstitution[] = [
    {
      name: "Banco Inter - Pagamento PF",
      alias: "31ee4f72-8769-5136-83e4-03f2dd4c935e",
      authorizationServerId: "d7e27a98-ef6c-4b79-b2d8-c2527eba8d84",
      segment: "PF",
      source: "seed-simulados"
    },
    {
      name: "Banco Inter - Pagamento PJ",
      alias: "31ee4f72-8769-5136-83e4-03f2dd4c935e",
      authorizationServerId: "edb215da-d1f1-47f0-b794-62a7d798ba6a",
      segment: "PJ",
      source: "seed-simulados"
    },
    {
      name: "Banrisul",
      alias: "2a01e202-e8f0-5f5a-9651-ebc257371e6e",
      authorizationServerId: "88dc57a4-1dab-4493-8b02-b8f0c15a2d89",
      segment: "BOTH",
      source: "seed-simulados"
    }
  ];

  const gerenciadorInstitutions = loadGerenciadorInstitutions();
  const gerenciadorAsIds = new Set(gerenciadorInstitutions.map((item) => item.authorizationServerId.toLowerCase()));
  const validationComplements = loadValidationInstitutions().filter(
    (item) => !gerenciadorAsIds.has(item.authorizationServerId.toLowerCase())
  );
  const externalInstitutions = normalizeExternalRows([
    ...institutionRows,
    ...validationComplements,
    ...gerenciadorInstitutions
  ]);
  const institutions = new Map<string, { id: string; segment: Segment }>();
  const allSeedInstitutions: { id: string; segment: Segment }[] = [];
  for (const row of externalInstitutions) {
    const institution = await upsertInstitutionFromMapping(row);
    allSeedInstitutions.push(institution);
    const simulated = institutionRows.find(
      (item) => item.authorizationServerId === row.authorizationServerId && item.segment === row.segment
    );
    if (simulated?.segment === "PF") institutions.set("seed-bank-pf", institution);
    if (simulated?.segment === "PJ") institutions.set("seed-bank-pj", institution);
    if (simulated?.segment === "BOTH") institutions.set("seed-bank-both", institution);
  }

  for (const institution of allSeedInstitutions) {
    for (const qaUser of qaUsers) {
      await prisma.qaAccount.upsert({
        where: {
          userId_financialInstitutionId_accountType: {
            userId: qaUser.id,
            financialInstitutionId: institution.id,
            accountType: institution.segment
          }
        },
        update: {
          status: "ACTIVE",
          canSendPix: true,
          canReceivePix: true,
          canUseForSweeping: true,
          canUseForPaymentTests: true,
          canUseForZeroBalanceTests: true,
          devicePlatform: "ANDROID",
          lastConfirmedAt: new Date()
        },
        create: {
          userId: qaUser.id,
          financialInstitutionId: institution.id,
          accountType: institution.segment,
          status: "ACTIVE",
          canSendPix: true,
          canReceivePix: true,
          canUseForSweeping: true,
          canUseForPaymentTests: true,
          canUseForZeroBalanceTests: true,
          devicePlatform: "ANDROID",
          lastConfirmedAt: new Date()
        }
      });
    }
  }

  const planDescriptions = new Map<string, string>([
    [
      "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      "Plano principal para testes longos de Pix Scheduling, Pix Verification e Pix Retry."
    ],
    [
      "Production Functional Test for No Redirect Automatic Pix Payments Scheduling - API Version 2.2",
      "Plano principal para cenarios JSR/no redirect com agendamento automatico."
    ],
    [
      "Production Functional Tests for Optimised Journey Core - API Version 1",
      "Plano principal de exemplo para jornada otimizada core."
    ]
  ]);

  for (const [name, description] of planDescriptions) {
    await prisma.testPlan.create({ data: { name, description, status: "ACTIVE" } });
  }

  const moduleRows: SeedModule[] = [
    {
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-scheduling",
      description: "Modulo correspondente ao teste principal Pix Scheduling 1-2."
    },
    {
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-verification",
      description: "Modulo correspondente ao teste principal Pix Verification 1-2."
    },
    {
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-scheduling-retry",
      description: "Modulo correspondente ao teste principal Pix Retry 1-3."
    },
    {
      planName: "Production Functional Test for No Redirect Automatic Pix Payments Scheduling - API Version 2.2",
      moduleName: "enrollments_api_automatic-payments_automatic-pix-scheduling_1-2_test-module_v2-2",
      description: "Modulo correspondente ao teste principal JSR Pix Scheduling 1-2."
    },
    {
      planName: "Production Functional Test for No Redirect Automatic Pix Payments Scheduling - API Version 2.2",
      moduleName: "enrollments_api_automatic-payments_automatic-pix-verification_1-2_test-module_v2-2",
      description: "Modulo correspondente ao teste principal JSR Pix Verification 1-2."
    },
    {
      planName: "Production Functional Tests for Optimised Journey Core - API Version 1",
      moduleName: "fvp-optimised-journey_automatic-pix_test-module-v1",
      description: "Modulo exemplo para jornada otimizada."
    }
  ];

  const modules = new Map<string, { id: string; testPlanId: string }>();
  for (const row of moduleRows) {
    const plan = await prisma.testPlan.findUniqueOrThrow({ where: { name: row.planName } });
    const module = await prisma.testModule.create({
      data: {
        testPlanId: plan.id,
        name: row.moduleName,
        description: row.description,
        status: "ACTIVE"
      }
    });
    modules.set(`${row.planName}|${row.moduleName}`, module);
  }

  const rules = [
    {
      name: "Pix Scheduling 1-2",
      description: "Regra nova: teste longo de 2 dias com saldo positivo, evidencia de saldo e logs. Orientacao operacional: manter saldo minimo e anexar print mesmo em OK.",
      requiresPositiveBalance: true,
      requiresBalanceEvidence: true,
      requiresAppVersionEvidence: true,
      requiresLogEvidence: true,
      blocksConflictingBalanceTests: true,
      blockingWindowHours: 48
    },
    {
      name: "JSR Pix Verification 1-2",
      description: "Regra nova: teste JSR/no redirect de verificacao em 2 dias, com saldo positivo, versao do app e evidencia de saldo.",
      requiresPositiveBalance: true,
      requiresBalanceEvidence: true,
      requiresAppVersionEvidence: true,
      requiresLogEvidence: true,
      blocksConflictingBalanceTests: true,
      blockingWindowHours: 48
    },
    {
      name: "Pix Retry 1-3",
      description: "Regra nova: teste longo de retry em 3 dias com saldo zerado, bloqueio de pagamentos conflitantes e evidencia de agendamento externo.",
      requiresZeroBalance: true,
      requiresBalanceEvidence: true,
      requiresAppVersionEvidence: true,
      requiresExternalSchedulingEvidence: true,
      requiresLogEvidence: true,
      blocksConflictingBalanceTests: true,
      blockingWindowHours: 72
    },
    {
      name: "JSR Pix Scheduling 1-2",
      description: "Regra nova: teste JSR/no redirect de agendamento em 2 dias com saldo positivo, evidencia de saldo e logs.",
      requiresPositiveBalance: true,
      requiresBalanceEvidence: true,
      requiresAppVersionEvidence: true,
      requiresLogEvidence: true,
      blocksConflictingBalanceTests: true,
      blockingWindowHours: 48
    },
    {
      name: "Regra Simulada Padrao",
      description: "Regra auxiliar para exemplos simulados sem restricao especial.",
      requiresLogEvidence: true
    }
  ];

  for (const rule of rules) {
    await prisma.testRule.create({
      data: {
        ...rule,
        allowedStatuses: [TestResult.OK, TestResult.NOK, TestResult.DCR]
      }
    });
  }

  const requestRows: SeedRequest[] = [
    {
      testId: "0001",
      institutionId: "seed-bank-pf",
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-scheduling",
      ruleName: "Pix Scheduling 1-2",
      type: "RETESTE",
      segment: "PF",
      assignedQaEmail: "alan@demo.com",
      ciclo: "2026.1",
      grupoTeste: "Reteste",
      serviceDesk: "SD-1001",
      daysToSla: 2,
      notes: "Teste simulado. Teste principal do plano: Pix Scheduling 1-2. Modulo correspondente: automatic-payments_api_automatic-pix-scheduling."
    },
    {
      testId: "0002",
      institutionId: "seed-bank-pj",
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-scheduling",
      ruleName: "Pix Scheduling 1-2",
      type: "RETESTE",
      segment: "PJ",
      assignedQaEmail: "david@demo.com",
      ciclo: "2026.1",
      grupoTeste: "Reteste",
      serviceDesk: "SD-1002",
      daysToSla: 2,
      notes: "Teste simulado PJ. Teste principal do plano: Pix Scheduling 1-2. Modulo correspondente: automatic-payments_api_automatic-pix-scheduling."
    },
    {
      testId: "0003",
      institutionId: "seed-bank-pf",
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-verification",
      ruleName: "JSR Pix Verification 1-2",
      type: "RETESTE",
      segment: "PF",
      assignedQaEmail: "pamela@demo.com",
      ciclo: "2026.1",
      grupoTeste: "Validação",
      serviceDesk: "SD-1003",
      daysToSla: 2,
      notes: "Teste simulado. Teste principal do plano: JSR Pix Verification 1-2. Modulo correspondente: automatic-payments_api_automatic-pix-verification."
    },
    {
      testId: "0004",
      institutionId: "seed-bank-pf",
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-scheduling-retry",
      ruleName: "Pix Retry 1-3",
      type: "RETESTE",
      segment: "PF",
      assignedQaEmail: "ygor@demo.com",
      ciclo: "2026.1",
      grupoTeste: "Reteste longa duração",
      serviceDesk: "SD-1004",
      daysToSla: 3,
      notes: "Teste simulado. Teste principal do plano: Pix Retry 1-3. Modulo correspondente: automatic-payments_api_automatic-pix-scheduling-retry. Requer saldo zerado."
    },
    {
      testId: "0005",
      institutionId: "seed-bank-pj",
      planName: "Production Functional Tests for Automatic Pix Payments Scheduling - API Version 2",
      moduleName: "automatic-payments_api_automatic-pix-scheduling-retry",
      ruleName: "Pix Retry 1-3",
      type: "RETESTE",
      segment: "PJ",
      assignedQaEmail: "alan@demo.com",
      ciclo: "2026.1",
      grupoTeste: "Reteste longa duração",
      serviceDesk: "SD-1005",
      daysToSla: 3,
      notes: "Teste simulado PJ. Teste principal do plano: Pix Retry 1-3. Modulo correspondente: automatic-payments_api_automatic-pix-scheduling-retry. Requer saldo zerado."
    },
    {
      testId: "0006",
      institutionId: "seed-bank-both",
      planName: "Production Functional Test for No Redirect Automatic Pix Payments Scheduling - API Version 2.2",
      moduleName: "enrollments_api_automatic-payments_automatic-pix-scheduling_1-2_test-module_v2-2",
      ruleName: "JSR Pix Scheduling 1-2",
      type: "TESTE_ASSISTIDO",
      segment: "BOTH",
      assignedQaEmail: "david@demo.com",
      ciclo: "2026.2",
      grupoTeste: "Teste assistido",
      serviceDesk: "SD-1006",
      daysToSla: 2,
      notes: "Teste simulado JSR/no redirect. Teste principal do plano: JSR Pix Scheduling 1-2. Modulo correspondente: enrollments_api_automatic-payments_automatic-pix-scheduling_1-2_test-module_v2-2."
    },
    {
      testId: "0007",
      institutionId: "seed-bank-both",
      planName: "Production Functional Test for No Redirect Automatic Pix Payments Scheduling - API Version 2.2",
      moduleName: "enrollments_api_automatic-payments_automatic-pix-verification_1-2_test-module_v2-2",
      ruleName: "JSR Pix Verification 1-2",
      type: "TESTE_ASSISTIDO",
      segment: "BOTH",
      assignedQaEmail: "pamela@demo.com",
      ciclo: "2026.2",
      grupoTeste: "Teste assistido",
      serviceDesk: "SD-1007",
      daysToSla: 2,
      notes: "Teste simulado JSR/no redirect. Teste principal do plano: JSR Pix Verification 1-2. Modulo correspondente: enrollments_api_automatic-payments_automatic-pix-verification_1-2_test-module_v2-2."
    },
    {
      testId: "0008",
      institutionId: "seed-bank-pf",
      planName: "Production Functional Tests for Optimised Journey Core - API Version 1",
      moduleName: "fvp-optimised-journey_automatic-pix_test-module-v1",
      ruleName: "Regra Simulada Padrao",
      type: "COMUM",
      segment: "PF",
      assignedQaEmail: "ygor@demo.com",
      ciclo: "2026.2",
      grupoTeste: "Comum",
      serviceDesk: "SD-1008",
      daysToSla: 1,
      notes: "Exemplo complementar. Teste principal do plano: Optimised Journey Core. Modulo correspondente: fvp-optimised-journey_automatic-pix_test-module-v1."
    }
  ];

  for (const row of requestRows) {
    const institution = institutions.get(row.institutionId);
    if (!institution) continue;
    const plan = await prisma.testPlan.findUniqueOrThrow({ where: { name: row.planName } });
    const module = modules.get(`${row.planName}|${row.moduleName}`);
    const rule = await prisma.testRule.findUniqueOrThrow({ where: { name: row.ruleName } });
    const assignedQa = await prisma.user.findUniqueOrThrow({ where: { email: row.assignedQaEmail } });
    if (!module) continue;

    await prisma.testRequest.create({
      data: {
        testId: row.testId,
        financialInstitutionId: institution.id,
        testPlanId: plan.id,
        testModuleId: module.id,
        testRuleId: rule.id,
        assignedQaId: assignedQa.id,
        assignedById: admin.id,
        createdById: admin.id,
        type: row.type,
        segment: row.segment,
        ciclo: row.ciclo,
        grupoTeste: row.grupoTeste,
        serviceDesk: row.serviceDesk,
        slaDueAt: new Date(Date.now() + row.daysToSla * 24 * 60 * 60 * 1000),
        status: "ASSIGNED",
        notes: row.notes
      }
    });
  }
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

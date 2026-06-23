import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

type ImportConfig = {
  ciclo: string;
  grupo: string;
  wellKnown: string;
  slaTeste: string;
  cliente: "1";
};

type ImportacaoRow = {
  testId: string;
  chaveNativaMarca: string;
  ciclo: string;
  grupo: string;
  tipoTeste: string;
  serviceDesk: string;
  planoDeTeste: string;
  testePrincipal: string;
  testeSecundario: string;
  wellKnown: string;
  slaTeste: string;
  cliente: string;
};

type InconsistenciaRow = {
  rowKey?: string;
  ticketFilho?: string;
  ticketPai?: string;
  campoComErro: string;
  valorRecebido?: string;
  motivo: string;
  sugestao: string;
  severidade: "critico" | "mapeamento" | "obrigatorio" | "alerta";
};

type ProcessingSummary = {
  totalLinhasLidasReexecucao: number;
  totalLinhasVaziasIgnoradas: number;
  totalTicketsFilhosProcessados: number;
  totalTicketsFilhos: number;
  totalValidos: number;
  totalInconsistencias: number;
  totalCriticas: number;
  totalMapeamento: number;
  totalObrigatorias: number;
  totalSemTicketPai: number;
  totalTicketPaiNaoEncontrado: number;
  totalTesteSemDePara: number;
  totalFormatoSemDePara: number;
  totalAsIdVazio: number;
  totalSegmentoVazio: number;
};

const acceptedSheetNames: Record<string, string[]> = {
  ticketsreexecucao: ["ticketsreexecucao", "report", "relatorio", "relatoriocontestacaoereexecucaofvp"],
  ticketsoriginais: ["ticketsoriginais"],
  deparateste: ["deparateste"],
  deparaformato: ["deparaformato"]
};

const defaultConfig: ImportConfig = {
  ciclo: `${new Date().getFullYear()}`,
  grupo: "Reteste",
  wellKnown: "1",
  slaTeste: "",
  cliente: "1"
};

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() {
    return this.prisma.spreadsheetImportBatch.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { createdBy: { select: { id: true, name: true, email: true, role: true } } }
    });
  }

  get(id: string) {
    return this.prisma.spreadsheetImportBatch.findUnique({
      where: { id },
      include: { createdBy: { select: { id: true, name: true, email: true, role: true } } }
    });
  }

  async preview(actorId: string, body: { baseFileName?: string; reexecutionFileName?: string; baseWorkbookBase64?: string; reexecutionWorkbookBase64?: string; config?: Partial<ImportConfig> }) {
    if (!body.baseWorkbookBase64 || !body.reexecutionWorkbookBase64) {
      throw new BadRequestException("Envie a base principal e o relatorio diario.");
    }

    const config: ImportConfig = { ...defaultConfig, ...(body.config ?? {}), cliente: "1" };
    const baseWorkbook = await this.readWorkbook(body.baseWorkbookBase64);
    const reexecutionWorkbook = await this.readWorkbook(body.reexecutionWorkbookBase64);

    const ticketsOriginais = this.worksheetToJson(this.requiredSheet(baseWorkbook, "ticketsoriginais"), ["#", "Authorization Server ID", "Segmento executado"]);
    const deParaTeste = this.worksheetToJson(this.requiredSheet(baseWorkbook, "deparateste"), ["Teste antigo", "Nome atualizado", "Plano de teste"]);
    const deParaFormato = this.worksheetToJson(this.requiredSheet(baseWorkbook, "deparaformato"), ["Formato Ticket Original", "Formato SigC"]);
    const ticketsReexecucao = this.worksheetToJson(this.requiredSheet(reexecutionWorkbook, "ticketsreexecucao"), ["#", "Numero do ticket gerado pela FVP"]);

    const processed = this.processReexecucoes({ ticketsReexecucao, ticketsOriginais, deParaTeste, deParaFormato, config });
    const enriched = await this.validateRowsAgainstDatabase(processed.validRows, processed.inconsistencies);

    const batch = await this.prisma.spreadsheetImportBatch.create({
      data: {
        baseFileName: body.baseFileName ?? "base-principal.xlsx",
        reexecutionFileName: body.reexecutionFileName ?? "relatorio-diario.xlsx",
        config: config as unknown as Prisma.InputJsonValue,
        summary: enriched.summary as unknown as Prisma.InputJsonValue,
        validRows: enriched.validRows as unknown as Prisma.InputJsonValue,
        inconsistencies: enriched.inconsistencies as unknown as Prisma.InputJsonValue,
        createdById: actorId
      },
      include: { createdBy: { select: { id: true, name: true, email: true, role: true } } }
    });

    await this.audit.log(actorId, "SPREADSHEET_IMPORT_PREVIEWED", "SpreadsheetImportBatch", batch.id, enriched.summary);
    return batch;
  }

  async confirm(actorId: string, id: string) {
    const batch = await this.prisma.spreadsheetImportBatch.findUnique({ where: { id } });
    if (!batch) throw new NotFoundException("Importacao nao encontrada.");
    if (batch.status === "IMPORTED") throw new BadRequestException("Este lote ja foi importado.");

    const rows = (batch.validRows as unknown as ImportacaoRow[]) ?? [];
    const created: string[] = [];
    const skipped: Array<{ serviceDesk: string; reason: string }> = [];
    const errors: InconsistenciaRow[] = [];

    for (const row of rows) {
      const key = this.parseNativeKey(row.chaveNativaMarca);
      if (!key) {
        errors.push(this.createIssue(row.serviceDesk, row.serviceDesk, "", "Chave Nativa Marca", row.chaveNativaMarca, "Chave nativa invalida.", "Verificar AS-ID e segmento.", "critico"));
        continue;
      }

      let institution = await this.prisma.financialInstitution.findFirst({
        where: {
          authorizationServerId: { equals: key.authorizationServerId, mode: "insensitive" },
          status: { not: "INACTIVE" },
          OR: [{ segment: key.segment }, { segment: "BOTH" }]
        }
      });
      if (!institution) {
        institution = await this.prisma.financialInstitution.create({
          data: {
            name: `Marca importada ${key.authorizationServerId} ${key.segment}`,
            alias: `IMPORTADA_${key.authorizationServerId}_${key.segment}`.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 120),
            authorizationServerId: key.authorizationServerId,
            segment: key.segment,
            status: "OBSERVATION",
            notes: "Criada automaticamente pela importacao diaria. Revisar nome, alias e status."
          }
        });
      }

      const testId = await this.nextNumericTestId(created.length);
      if (!testId) {
        errors.push(this.createIssue(row.serviceDesk, row.serviceDesk, "", "Test_ID", row.testId, "Test_ID/Service Desk vazio.", "Verificar ticket filho no relatorio.", "critico"));
        continue;
      }

      const existing = await this.prisma.testRequest.findUnique({
        where: { testId_financialInstitutionId: { testId, financialInstitutionId: institution.id } }
      });
      if (existing) {
        skipped.push({ serviceDesk: row.serviceDesk, reason: "Teste ja existe para esta marca." });
        continue;
      }

      const plan = await this.prisma.testPlan.upsert({
        where: { name: row.planoDeTeste },
        update: { status: "ACTIVE" },
        create: { name: row.planoDeTeste, description: "Criado por importacao diaria.", status: "ACTIVE" }
      });
      const module = await this.prisma.testModule.upsert({
        where: { testPlanId_name: { testPlanId: plan.id, name: row.testePrincipal } },
        update: { status: "ACTIVE" },
        create: { testPlanId: plan.id, name: row.testePrincipal, description: "Criado por importacao diaria.", status: "ACTIVE" }
      });
      const rule = await this.resolveRule(row.planoDeTeste, row.testePrincipal);

      const request = await this.prisma.testRequest.create({
        data: {
          testId,
          financialInstitutionId: institution.id,
          testPlanId: plan.id,
          testModuleId: module.id,
          testRuleId: rule.id,
          createdById: actorId,
          type: this.resolveType(row.grupo),
          segment: key.segment,
          ciclo: row.ciclo,
          grupoTeste: row.grupo,
          serviceDesk: row.serviceDesk,
          slaDueAt: this.parseDate(row.slaTeste) ?? new Date(Date.now() + 72 * 60 * 60 * 1000),
          status: "DRAFT",
          notes: [
            `Importado do lote ${batch.id}.`,
            `Service Desk: ${row.serviceDesk || "-"}.`,
            `Tipo teste: ${row.tipoTeste || "-"}.`,
            `Well-known: ${row.wellKnown || "-"}.`
          ].join("\n")
        }
      });
      created.push(request.id);
    }

    const importSummary = {
      created: created.length,
      skipped: skipped.length,
      errors: errors.length,
      createdIds: created,
      skippedRows: skipped,
      errorRows: errors
    };
    const updated = await this.prisma.spreadsheetImportBatch.update({
      where: { id },
      data: {
        status: errors.length > 0 && created.length === 0 ? "FAILED" : "IMPORTED",
        importSummary: importSummary as unknown as Prisma.InputJsonValue,
        importedAt: new Date()
      },
      include: { createdBy: { select: { id: true, name: true, email: true, role: true } } }
    });

    await this.audit.log(actorId, "SPREADSHEET_IMPORT_CONFIRMED", "SpreadsheetImportBatch", id, importSummary);
    return updated;
  }

  private async readWorkbook(base64: string) {
    const workbook = new ExcelJS.Workbook();
    const clean = base64.includes(",") ? base64.split(",").pop()! : base64;
    const buffer = Buffer.from(clean, "base64");
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    return workbook;
  }

  private requiredSheet(workbook: ExcelJS.Workbook, key: keyof typeof acceptedSheetNames) {
    const names = new Set(acceptedSheetNames[key]);
    const worksheet = workbook.worksheets.find((item) => names.has(normalizeHeader(item.name)));
    if (!worksheet) throw new BadRequestException(`Aba obrigatoria nao encontrada: ${key}.`);
    return worksheet;
  }

  private worksheetToJson(worksheet: ExcelJS.Worksheet, expectedColumns: string[]) {
    const header = this.detectHeaderRow(worksheet, expectedColumns);
    if (!header) return [];
    const rows: Array<Record<string, string>> = [];
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber <= header.rowNumber) return;
      const item: Record<string, string> = {};
      for (let index = 1; index <= header.headers.length; index += 1) {
        const key = header.headers[index - 1];
        if (!key) continue;
        item[key] = cellToText(row.getCell(index).value);
      }
      if (Object.values(item).some((value) => normalizeText(value))) rows.push(item);
    });
    return rows;
  }

  private detectHeaderRow(worksheet: ExcelJS.Worksheet, expectedColumns: string[]) {
    const expected = expectedColumns.map(normalizeHeader);
    let best: { rowNumber: number; headers: string[]; matched: number } | null = null;
    const maxRows = Math.min(10, worksheet.rowCount);
    for (let rowNumber = 1; rowNumber <= maxRows; rowNumber += 1) {
      const row = worksheet.getRow(rowNumber);
      const headers: string[] = [];
      for (let index = 1; index <= Math.max(row.cellCount, 1); index += 1) {
        headers.push(normalizeHeader(cellToText(row.getCell(index).value)));
      }
      const matched = expected.filter((item) => headers.includes(item)).length;
      if (!best || matched > best.matched || (matched === best.matched && headers.filter(Boolean).length > best.headers.filter(Boolean).length)) {
        best = { rowNumber, headers, matched };
      }
    }
    return best && (best.matched > 0 || best.headers.filter(Boolean).length > 3) ? best : null;
  }

  private processReexecucoes(input: {
    ticketsReexecucao: Array<Record<string, string>>;
    ticketsOriginais: Array<Record<string, string>>;
    deParaTeste: Array<Record<string, string>>;
    deParaFormato: Array<Record<string, string>>;
    config: ImportConfig;
  }) {
    const originalsMap = new Map<string, Record<string, string>>();
    input.ticketsOriginais.forEach((row) => {
      const ticketPai = normalizeTicket(getValue(row, ["#", "ticketpai", "ticket"]));
      if (ticketPai) originalsMap.set(ticketPai, row);
    });
    const testMapping = buildTestMapping(input.deParaTeste);
    const formatMapping = buildFormatMapping(input.deParaFormato);
    const validRows: ImportacaoRow[] = [];
    const inconsistencies: InconsistenciaRow[] = [];
    const summary: ProcessingSummary = {
      totalLinhasLidasReexecucao: input.ticketsReexecucao.length,
      totalLinhasVaziasIgnoradas: 0,
      totalTicketsFilhosProcessados: 0,
      totalTicketsFilhos: 0,
      totalValidos: 0,
      totalInconsistencias: 0,
      totalCriticas: 0,
      totalMapeamento: 0,
      totalObrigatorias: 0,
      totalSemTicketPai: 0,
      totalTicketPaiNaoEncontrado: 0,
      totalTesteSemDePara: 0,
      totalFormatoSemDePara: 0,
      totalAsIdVazio: 0,
      totalSegmentoVazio: 0
    };

    input.ticketsReexecucao.forEach((row, index) => {
      const rowKey = `reexec-${index}`;
      if (!Object.values(row).some((value) => normalizeText(value))) {
        summary.totalLinhasVaziasIgnoradas += 1;
        return;
      }
      summary.totalTicketsFilhos += 1;
      summary.totalTicketsFilhosProcessados += 1;

      const ticketFilho = normalizeTicket(getValue(row, ["#", "ticketfilho"]));
      const ticketPaiFvp = normalizeTicket(getValue(row, ["numerodoticketgeradopelafvp", "ticketpai", "ticket"]));
      const ticketPaiContestacao = normalizeTicket(getValue(row, ["numerodoticketparacontestacao"]));
      const ticketPai = originalsMap.has(ticketPaiFvp) ? ticketPaiFvp : originalsMap.has(ticketPaiContestacao) ? ticketPaiContestacao : ticketPaiFvp || ticketPaiContestacao;
      const rowIssues: InconsistenciaRow[] = [];

      if (!ticketFilho) rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "#", getValue(row, ["#"]), "Ticket filho nao informado.", "Verificar a coluna #.", "critico"));
      if (!ticketPai) {
        rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Numero do ticket gerado pela FVP", ticketPaiFvp, "Ticket de reexecucao sem ticket original vinculado.", "Verificar referencia ao ticket gerado pela FVP.", "critico"));
        summary.totalSemTicketPai += 1;
      }

      const original = ticketPai ? originalsMap.get(ticketPai) : undefined;
      if (ticketPai && !original) {
        rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Ticket Pai", ticketPai, "Ticket original nao localizado na base principal.", "Atualizar a base principal.", "critico"));
        summary.totalTicketPaiNaoEncontrado += 1;
      }
      if (!original) {
        rowIssues.forEach((issue) => countIssue(summary, issue));
        inconsistencies.push(...rowIssues);
        return;
      }

      const nomeTesteOriginal = normalizeText(getValue(original, ["modulodotesteexecutado"])) || normalizeText(getValue(original, ["modulodetesteexecutado"]));
      const testeMapeado = nomeTesteOriginal ? testMapping.get(createComparableKey(nomeTesteOriginal)) : undefined;
      const authorizationServerId = normalizeText(getValue(original, ["authorizationserverid", "asid"]));
      const segmentoExecutado = normalizeSegment(getValue(original, ["segmentoexecutado", "segmento"]));
      const valorBaseTipoTeste = normalizeText(getValue(original, ["sistemaoperacional"])) || normalizeText(getValue(original, ["formadeexecucao"])) || "App";
      const formatoKey = createComparableKey(valorBaseTipoTeste);
      const formatoMapeado = formatMapping.get(formatoKey) ?? (["mobilebrowser", "app"].includes(formatoKey) ? "App" : "");

      if (!nomeTesteOriginal) rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Modulo do teste executado", "", "Nome do teste nao encontrado no ticket original.", "Verificar campos de modulo no ticket original.", "obrigatorio"));
      if (nomeTesteOriginal && !testeMapeado) {
        rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Teste", nomeTesteOriginal, "Teste sem mapeamento na aba De-para Teste.", "Adicionar o teste na tabela De-para Teste.", "mapeamento"));
        summary.totalTesteSemDePara += 1;
      }
      if (!authorizationServerId) {
        rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Authorization Server ID", "", "Authorization Server ID nao encontrado.", "Preencher AS_ID no ticket original.", "obrigatorio"));
        summary.totalAsIdVazio += 1;
      }
      if (!segmentoExecutado) {
        rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Segmento executado", "", "Segmento PF/PJ nao encontrado.", "Preencher segmento executado.", "obrigatorio"));
        summary.totalSegmentoVazio += 1;
      }
      if (!formatoMapeado) {
        rowIssues.push(this.createIssue(rowKey, ticketFilho, ticketPai, "Formato", valorBaseTipoTeste, "Formato de execucao sem mapeamento.", "Adicionar o formato na aba De-para Formato.", "mapeamento"));
        summary.totalFormatoSemDePara += 1;
      }

      if (rowIssues.length > 0) {
        rowIssues.forEach((issue) => countIssue(summary, issue));
        inconsistencies.push(...rowIssues);
        return;
      }

      validRows.push({
        testId: "",
        chaveNativaMarca: `${authorizationServerId}-${segmentoExecutado}`,
        ciclo: input.config.ciclo,
        grupo: input.config.grupo,
        tipoTeste: formatoMapeado,
        serviceDesk: ticketFilho,
        planoDeTeste: testeMapeado!.planoDeTeste,
        testePrincipal: testeMapeado!.testePrincipal,
        testeSecundario: "",
        wellKnown: input.config.wellKnown,
        slaTeste: input.config.slaTeste,
        cliente: input.config.cliente
      });
    });

    summary.totalValidos = validRows.length;
    summary.totalInconsistencias = inconsistencies.length;
    return { validRows, inconsistencies, summary };
  }

  private async validateRowsAgainstDatabase(validRows: ImportacaoRow[], inconsistencies: InconsistenciaRow[]) {
    const acceptedRows: ImportacaoRow[] = [];
    const dbIssues = [...inconsistencies];
    for (const row of validRows) {
      const key = this.parseNativeKey(row.chaveNativaMarca);
      if (!key) {
        dbIssues.push(this.createIssue(row.serviceDesk, row.serviceDesk, "", "Chave Nativa Marca", row.chaveNativaMarca, "Chave nativa invalida.", "Verificar AS-ID e segmento.", "critico"));
        continue;
      }
      const institution = await this.prisma.financialInstitution.findFirst({
        where: {
          authorizationServerId: { equals: key.authorizationServerId, mode: "insensitive" },
          status: { not: "INACTIVE" },
          OR: [{ segment: key.segment }, { segment: "BOTH" }]
        }
      });
      if (!institution) {
        dbIssues.push(this.createIssue(row.serviceDesk, row.serviceDesk, "", "Marca cadastrada", row.chaveNativaMarca, "AS-ID/segmento ainda nao existe nas marcas cadastradas.", "A confirmacao criara a marca em observacao automaticamente.", "alerta"));
      }
      acceptedRows.push(row);
    }
    const summary = {
      totalValidos: acceptedRows.length,
      totalInconsistencias: dbIssues.length,
      totalOriginaisValidos: validRows.length,
      totalBloqueadosPorCadastro: 0
    };
    return { validRows: acceptedRows, inconsistencies: dbIssues, summary };
  }

  private createIssue(rowKey: string, ticketFilho: string, ticketPai: string, campoComErro: string, valorRecebido: string, motivo: string, sugestao: string, severidade: InconsistenciaRow["severidade"]): InconsistenciaRow {
    return { rowKey, ticketFilho, ticketPai, campoComErro, valorRecebido, motivo, sugestao, severidade };
  }

  private parseNativeKey(value: string) {
    const match = normalizeText(value).match(/^(.*)-(PF|PJ|BOTH)$/i);
    if (!match) return null;
    return { authorizationServerId: match[1], segment: match[2].toUpperCase() as "PF" | "PJ" | "BOTH" };
  }

  private resolveType(grupo: string) {
    const value = normalizeHeader(grupo);
    if (value.includes("reteste") || value.includes("reexecucao")) return "RETESTE" as const;
    if (value.includes("monitoramento")) return "MONITORAMENTO" as const;
    if (value.includes("assistido")) return "TESTE_ASSISTIDO" as const;
    return "COMUM" as const;
  }

  private async resolveRule(planName: string, moduleName: string) {
    const source = normalizeHeader(`${planName} ${moduleName}`);
    const candidates = [
      source.includes("retry") ? "Pix Retry" : "",
      source.includes("verification") ? "Pix Verification" : "",
      source.includes("scheduling") ? "Pix Scheduling" : "",
      source.includes("invalid") ? "JO Invalid" : ""
    ].filter(Boolean);
    for (const name of candidates) {
      const rule = await this.prisma.testRule.findUnique({ where: { name } });
      if (rule) return rule;
    }
    return this.prisma.testRule.upsert({
      where: { name: "Regra padrao de importacao" },
      update: {},
      create: { name: "Regra padrao de importacao", description: "Regra geral criada para testes importados de planilha.", requiresLogEvidence: true, allowedStatuses: ["OK", "NOK", "DCR"] }
    });
  }

  private async nextNumericTestId(offset = 0) {
    const requests = await this.prisma.testRequest.findMany({ select: { testId: true } });
    const max = requests.reduce((current, request) => {
      const number = Number(request.testId);
      return Number.isFinite(number) ? Math.max(current, number) : current;
    }, 0);
    return String(max + offset + 1).padStart(4, "0");
  }

  private parseDate(value: string) {
    const text = normalizeText(value);
    if (!text) return null;
    const direct = new Date(text);
    if (!Number.isNaN(direct.getTime())) return direct;
    const match = text.match(/^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
    if (!match) return null;
    return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4] ?? "23"), Number(match[5] ?? "59"));
  }
}

function normalizeText(value: unknown) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normalizeHeader(value: unknown) {
  const text = normalizeText(value);
  if (text === "#") return "#";
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

function normalizeTicket(value: unknown) {
  return normalizeText(value).replace(/\s+/g, "").replace(/^#/, "").replace(/\.0+$/, "").trim();
}

function normalizeSegment(value: unknown) {
  const text = normalizeHeader(value);
  if (text.includes("pj")) return "PJ";
  if (text.includes("pf")) return "PF";
  if (text.includes("both")) return "BOTH";
  return "";
}

function createComparableKey(value: unknown) {
  return normalizeHeader(value);
}

function getValue(row: Record<string, string>, possibleHeaders: string[]) {
  for (const header of possibleHeaders) {
    const normalized = normalizeHeader(header);
    const value = normalizeText(row[normalized]);
    if (value) return value;
  }
  return "";
}

function buildTestMapping(rows: Array<Record<string, string>>) {
  const inputKeys = ["testeantigo", "nomeantigo", "nometesteantigo", "nomedoteste", "teste", "origem", "de"];
  const outputKeys = ["testeprincipal", "testeatualizado", "testenormalizado", "nomeatualizado", "nometestenovo", "destino", "para"];
  const planKeys = ["planodeteste", "plano", "testeplano", "planoteste"];
  const map = new Map<string, { planoDeTeste: string; testePrincipal: string }>();
  rows.forEach((row) => {
    const inputKey = inputKeys.find((key) => normalizeText(row[key]));
    const outputKey = outputKeys.find((key) => normalizeText(row[key]));
    const planKey = planKeys.find((key) => normalizeText(row[key]));
    if (!inputKey || !outputKey) return;
    map.set(createComparableKey(row[inputKey]), {
      planoDeTeste: normalizeText(planKey ? row[planKey] : ""),
      testePrincipal: normalizeText(row[outputKey])
    });
  });
  return map;
}

function buildFormatMapping(rows: Array<Record<string, string>>) {
  const inputKeys = ["formato", "formatoticketoriginal", "tipoteste", "sistemaoperacional", "ambiente", "valorantigo", "entrada", "de"];
  const outputKeys = ["formatonormalizado", "formatosigc", "tipoteste", "saida", "valornovo", "para", "valorfinal"];
  const map = new Map<string, string>();
  rows.forEach((row) => {
    const inputKey = inputKeys.find((key) => normalizeText(row[key]));
    const outputKey = outputKeys.find((key) => normalizeText(row[key]));
    if (!inputKey || !outputKey) return;
    map.set(createComparableKey(row[inputKey]), normalizeText(row[outputKey]));
  });
  return map;
}

function cellToText(value: ExcelJS.CellValue) {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("text" in value) return normalizeText(value.text);
    if ("result" in value) return normalizeText(value.result);
    if ("richText" in value && Array.isArray(value.richText)) return value.richText.map((item) => item.text).join("");
    if ("hyperlink" in value && "text" in value) return normalizeText(value.text);
  }
  return normalizeText(value);
}

function countIssue(summary: ProcessingSummary, issue: InconsistenciaRow) {
  if (issue.severidade === "critico") summary.totalCriticas += 1;
  if (issue.severidade === "mapeamento") summary.totalMapeamento += 1;
  if (issue.severidade === "obrigatorio") summary.totalObrigatorias += 1;
}

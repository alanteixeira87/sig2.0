import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InstitutionStatus, Segment } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

@Injectable()
export class InstitutionsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(status?: InstitutionStatus, segment?: Segment) {
    return this.prisma.financialInstitution.findMany({ where: { status, segment }, orderBy: { name: "asc" } });
  }

  async create(actorId: string, data: { name: string; alias: string; authorizationServerId: string; segment: Segment; status?: InstitutionStatus; notes?: string }) {
    if (!data.name?.trim() || !data.alias?.trim() || !data.authorizationServerId?.trim()) {
      throw new BadRequestException("Nome, alias e Authorization Server ID são obrigatórios.");
    }
    const item = await this.prisma.financialInstitution.create({ data: { ...data, status: data.status ?? "ACTIVE" } });
    await this.audit.log(actorId, "INSTITUTION_CREATED", "FinancialInstitution", item.id, item);
    return item;
  }

  async update(actorId: string, id: string, data: Partial<{ name: string; alias: string; authorizationServerId: string; segment: Segment; status: InstitutionStatus; notes: string }>) {
    const current = await this.prisma.financialInstitution.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Marca não encontrada.");
    const item = await this.prisma.financialInstitution.update({ where: { id }, data });
    await this.audit.log(actorId, "INSTITUTION_UPDATED", "FinancialInstitution", id, item, current);
    return item;
  }
}

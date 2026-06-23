import { Injectable } from "@nestjs/common";
import { ActiveStatus, ModuleStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  plans() {
    return this.prisma.testPlan.findMany({ include: { modules: true }, orderBy: { name: "asc" } });
  }

  modules(testPlanId?: string) {
    return this.prisma.testModule.findMany({ where: { testPlanId }, include: { testPlan: true }, orderBy: { name: "asc" } });
  }

  rules() {
    return this.prisma.testRule.findMany({ orderBy: { name: "asc" } });
  }

  async createPlan(actorId: string, data: { name: string; description?: string; status?: ActiveStatus }) {
    const plan = await this.prisma.testPlan.create({ data: { ...data, status: data.status ?? "ACTIVE" } });
    await this.audit.log(actorId, "TEST_PLAN_CREATED", "TestPlan", plan.id, plan);
    return plan;
  }

  async createModule(actorId: string, data: { testPlanId: string; name: string; description?: string; status?: ModuleStatus }) {
    const module = await this.prisma.testModule.create({ data: { ...data, status: data.status ?? "ACTIVE" } });
    await this.audit.log(actorId, "TEST_MODULE_CREATED", "TestModule", module.id, module);
    return module;
  }

  async upsertRule(actorId: string, data: any) {
    const rule = data.id
      ? await this.prisma.testRule.update({ where: { id: data.id }, data })
      : await this.prisma.testRule.create({ data });
    await this.audit.log(actorId, data.id ? "TEST_RULE_UPDATED" : "TEST_RULE_CREATED", "TestRule", rule.id, rule);
    return rule;
  }
}

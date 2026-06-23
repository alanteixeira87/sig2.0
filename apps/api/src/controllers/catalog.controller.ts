import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CatalogService } from "../services/catalog.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("catalog")
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("plans")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  plans() {
    return this.catalog.plans();
  }

  @Post("plans")
  @Roles("ADMIN_MASTER")
  createPlan(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.catalog.createPlan(user.id, body);
  }

  @Get("modules")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  modules(@Query("testPlanId") testPlanId?: string) {
    return this.catalog.modules(testPlanId);
  }

  @Post("modules")
  @Roles("ADMIN_MASTER")
  createModule(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.catalog.createModule(user.id, body);
  }

  @Get("rules")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  rules() {
    return this.catalog.rules();
  }

  @Post("rules")
  @Roles("ADMIN_MASTER")
  upsertRule(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.catalog.upsertRule(user.id, body);
  }
}

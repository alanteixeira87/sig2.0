import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { DashboardService } from "../services/dashboard.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  metrics(@CurrentUser() user: AuthUser, @Query() query: any) {
    return this.dashboard.metrics(query, user);
  }
}

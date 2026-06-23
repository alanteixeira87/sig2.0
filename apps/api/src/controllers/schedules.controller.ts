import { Controller, Get, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { SchedulesService } from "../services/schedules.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("schedules")
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  list(@CurrentUser() user: AuthUser) {
    return this.schedules.list(user);
  }
}

import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { InstitutionStatus, Segment } from "@prisma/client";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { InstitutionsService } from "../services/institutions.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("institutions")
export class InstitutionsController {
  constructor(private readonly institutions: InstitutionsService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  list(@Query("status") status?: InstitutionStatus, @Query("segment") segment?: Segment) {
    return this.institutions.list(status, segment);
  }

  @Post()
  @Roles("ADMIN_MASTER", "GESTOR")
  create(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.institutions.create(user.id, body);
  }

  @Patch(":id")
  @Roles("ADMIN_MASTER", "GESTOR")
  update(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: any) {
    return this.institutions.update(user.id, id, body);
  }
}

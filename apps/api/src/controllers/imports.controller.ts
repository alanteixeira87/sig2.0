import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { ImportsService } from "../services/imports.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("imports")
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  list() {
    return this.imports.list();
  }

  @Get(":id")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  get(@Param("id") id: string) {
    return this.imports.get(id);
  }

  @Post("preview")
  @Roles("ADMIN_MASTER", "GESTOR")
  preview(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.imports.preview(user.id, body);
  }

  @Post(":id/confirm")
  @Roles("ADMIN_MASTER", "GESTOR")
  confirm(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.imports.confirm(user.id, id);
  }
}

import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ActiveStatus, UserRole } from "@prisma/client";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UsersService } from "../services/users.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  list(@Query("role") role?: UserRole, @Query("status") status?: ActiveStatus) {
    return this.users.list(role, status);
  }

  @Post()
  @Roles("ADMIN_MASTER")
  create(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.users.create(user.id, body);
  }

  @Patch(":id")
  @Roles("ADMIN_MASTER")
  update(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: any) {
    return this.users.update(user.id, id, body);
  }
}

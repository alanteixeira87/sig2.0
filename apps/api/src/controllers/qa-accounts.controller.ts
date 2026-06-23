import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ActiveStatus, Segment } from "@prisma/client";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { QaAccountsService } from "../services/qa-accounts.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("qa-accounts")
export class QaAccountsController {
  constructor(private readonly accounts: QaAccountsService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  list(@CurrentUser() user: AuthUser, @Query("qaId") qaId?: string, @Query("institutionId") institutionId?: string, @Query("segment") segment?: Segment, @Query("status") status?: ActiveStatus) {
    return this.accounts.list({ qaId: ["QA", "ANALISTA"].includes(user.role) ? user.id : qaId, institutionId, segment, status });
  }

  @Post()
  @Roles("ADMIN_MASTER", "ANALISTA", "QA")
  create(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.accounts.create(user.id, ["QA", "ANALISTA"].includes(user.role) ? user.id : body.userId, body);
  }

  @Patch(":id")
  @Roles("ADMIN_MASTER", "ANALISTA", "QA")
  update(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: any) {
    return this.accounts.update(user.id, id, body);
  }

  @Delete(":id")
  @Roles("ADMIN_MASTER", "ANALISTA", "QA")
  remove(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.accounts.remove(user.id, id);
  }
}

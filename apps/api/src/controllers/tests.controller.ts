import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { TestsService } from "../services/tests.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("tests")
export class TestsController {
  constructor(private readonly tests: TestsService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  list(@CurrentUser() user: AuthUser, @Query() query: any) {
    return this.tests.list(query, user);
  }

  @Get(":id")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  get(@Param("id") id: string) {
    return this.tests.get(id);
  }

  @Post()
  @Roles("ADMIN_MASTER", "GESTOR")
  create(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.tests.create(user.id, body);
  }

  @Post(":id/assign")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  assign(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body("qaId") qaId: string) {
    return this.tests.assign(user.id, id, qaId);
  }

  @Post(":id/responsible")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  responsible(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body("qaId") qaId?: string) {
    return this.tests.updateAssignment(user.id, id, qaId || null);
  }

  @Post(":id/smart-assign")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  smartAssign(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.tests.smartAssign(user.id, id);
  }

  @Post("csv/preview")
  @Roles("ADMIN_MASTER", "GESTOR")
  preview(@Body("csv") csv: string) {
    return this.tests.previewCsv(csv);
  }

  @Post("csv/import")
  @Roles("ADMIN_MASTER", "GESTOR")
  import(@CurrentUser() user: AuthUser, @Body("csv") csv: string) {
    return this.tests.importCsv(user.id, csv);
  }
}

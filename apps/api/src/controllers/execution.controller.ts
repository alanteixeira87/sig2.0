import { Body, Controller, Get, Param, Post, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { FilesInterceptor } from "@nestjs/platform-express";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { ExecutionService } from "../services/execution.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("execution")
export class ExecutionController {
  constructor(private readonly execution: ExecutionService) {}

  @Post(":testRequestId/start")
  @Roles("QA", "ANALISTA")
  start(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string) {
    return this.execution.start(user.id, testRequestId);
  }

  @Post(":testRequestId/pause")
  @Roles("QA", "ANALISTA")
  pause(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string) {
    return this.execution.pause(user.id, testRequestId);
  }

  @Post(":testRequestId/complete")
  @Roles("QA", "ANALISTA")
  complete(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string) {
    return this.execution.complete(user.id, testRequestId);
  }

  @Post(":testRequestId/start-check")
  @Roles("QA", "ANALISTA")
  checkStart(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string) {
    return this.execution.checkStart(user.id, testRequestId);
  }

  @Get(":testRequestId/fvp-json")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  fvpJson(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string) {
    return this.execution.fvpJson(testRequestId, user.id, user.role);
  }

  @Post(":testRequestId/fvp-json")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  fvpJsonWithIds(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string, @Body() body: any) {
    return this.execution.fvpJson(testRequestId, user.id, user.role, parseAttemptTestIds(body?.attemptTestIds), body?.parameters ?? {});
  }

  @Post(":testRequestId/close")
  @Roles("QA", "ANALISTA")
  close(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string) {
    return this.execution.close(user.id, testRequestId);
  }

  @Post(":testRequestId/evidence-name")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  evidenceName(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string, @Body("result") result: any, @Body("platform") platform?: any) {
    return this.execution.evidenceName(testRequestId, user.id, result, platform, user.role);
  }

  @Post("analysis-template")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  defaultAnalysis(@Body("result") result: any, @Body("failureStep") failureStep?: string) {
    return this.execution.defaultAnalysis(result, failureStep);
  }

  @Post(":testRequestId/submit")
  @Roles("QA", "ANALISTA")
  @UseInterceptors(FilesInterceptor("files", 8))
  submit(@CurrentUser() user: AuthUser, @Param("testRequestId") testRequestId: string, @Body() body: any, @UploadedFiles() files: Express.Multer.File[] = []) {
    const attemptTestIds = parseAttemptTestIds(body.attemptTestIds);
    return this.execution.submit(user.id, testRequestId, {
      ...body,
      attempts: attemptTestIds.length || (body.attempts ? Number(body.attempts) : undefined),
      attemptTestIds
    }, files);
  }
}

function parseAttemptTestIds(value: any): string[] {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean).slice(0, 3);
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).map((item) => item.trim()).filter(Boolean).slice(0, 3);
  } catch {
    return value.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 3);
  }
  return [];
}

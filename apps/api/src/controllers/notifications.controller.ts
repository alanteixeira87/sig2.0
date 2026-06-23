import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { NotificationsService } from "../services/notifications.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  list(@CurrentUser() user: AuthUser) {
    return this.notifications.list(user.id);
  }

  @Get("unread-count")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(user.id);
  }

  @Patch(":id/read")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  markRead(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.notifications.markRead(user.id, id);
  }

  @Post("quality-redirect")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA", "QA")
  requestQualityRedirect(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.notifications.requestQualityRedirect(user.id, {
      testRequestId: body.testRequestId,
      reason: body.reason
    });
  }
}

import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { ValidationService } from "../services/validation.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("validation")
export class ValidationController {
  constructor(private readonly validation: ValidationService) {}

  @Get("queue")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  queue() {
    return this.validation.queue();
  }

  @Post("reviews")
  @Roles("ADMIN_MASTER", "GESTOR", "ANALISTA")
  review(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.validation.review(user.id, body);
  }
}

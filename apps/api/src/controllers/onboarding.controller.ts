import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { CurrentUser, AuthUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { OnboardingService } from "../services/onboarding.service";

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("onboarding")
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get("status")
  @Roles("QA")
  status(@CurrentUser() user: AuthUser) {
    return this.onboarding.status(user.id);
  }

  @Post("submit")
  @Roles("QA")
  submit(@CurrentUser() user: AuthUser, @Body("accounts") accounts: any[]) {
    return this.onboarding.submit(user.id, accounts);
  }
}

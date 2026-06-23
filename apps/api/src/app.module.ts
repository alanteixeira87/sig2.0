import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { JwtStrategy } from "./auth/jwt.strategy";
import { AuditController } from "./controllers/audit.controller";
import { CatalogController } from "./controllers/catalog.controller";
import { DashboardController } from "./controllers/dashboard.controller";
import { ExecutionController } from "./controllers/execution.controller";
import { InstitutionsController } from "./controllers/institutions.controller";
import { ImportsController } from "./controllers/imports.controller";
import { NotificationsController } from "./controllers/notifications.controller";
import { OnboardingController } from "./controllers/onboarding.controller";
import { QaAccountsController } from "./controllers/qa-accounts.controller";
import { SchedulesController } from "./controllers/schedules.controller";
import { TestsController } from "./controllers/tests.controller";
import { UsersController } from "./controllers/users.controller";
import { ValidationController } from "./controllers/validation.controller";
import { PrismaService } from "./prisma/prisma.service";
import { AuditService } from "./services/audit.service";
import { CatalogService } from "./services/catalog.service";
import { DashboardService } from "./services/dashboard.service";
import { ExecutionService } from "./services/execution.service";
import { InstitutionsService } from "./services/institutions.service";
import { ImportsService } from "./services/imports.service";
import { NotificationsService } from "./services/notifications.service";
import { OnboardingService } from "./services/onboarding.service";
import { QaAccountsService } from "./services/qa-accounts.service";
import { SchedulesService } from "./services/schedules.service";
import { StorageService } from "./services/storage.service";
import { TestsService } from "./services/tests.service";
import { UsersService } from "./services/users.service";
import { ValidationService } from "./services/validation.service";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PassportModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? "dev-secret",
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN ?? "8h" }
    })
  ],
  controllers: [
    AuthController,
    UsersController,
    InstitutionsController,
    ImportsController,
    NotificationsController,
    OnboardingController,
    QaAccountsController,
    SchedulesController,
    CatalogController,
    TestsController,
    ExecutionController,
    ValidationController,
    DashboardController,
    AuditController
  ],
  providers: [
    PrismaService,
    JwtStrategy,
    AuthService,
    UsersService,
    InstitutionsService,
    ImportsService,
    NotificationsService,
    OnboardingService,
    QaAccountsService,
    SchedulesService,
    CatalogService,
    TestsService,
    ExecutionService,
    ValidationService,
    DashboardService,
    AuditService,
    StorageService
  ]
})
export class AppModule {}

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ActiveStatus, UserRole } from "@prisma/client";
import bcrypt from "bcrypt";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(role?: UserRole, status?: ActiveStatus) {
    return this.prisma.user.findMany({
      where: { role, status },
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: "desc" }
    });
  }

  async create(actorId: string, data: { name: string; email: string; password: string; role: UserRole; status?: ActiveStatus }) {
    const exists = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (exists) throw new BadRequestException("E-mail já cadastrado.");
    const user = await this.prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash: await bcrypt.hash(data.password, 12),
        role: data.role,
        status: data.status ?? "ACTIVE"
      },
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true, updatedAt: true }
    });
    await this.audit.log(actorId, "USER_CREATED", "User", user.id, user);
    return user;
  }

  async update(actorId: string, id: string, data: { name?: string; email?: string; role?: UserRole; status?: ActiveStatus; password?: string }) {
    const current = await this.prisma.user.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Usuário não encontrado.");
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        name: data.name,
        email: data.email,
        role: data.role,
        status: data.status,
        passwordHash: data.password ? await bcrypt.hash(data.password, 12) : undefined
      },
      select: { id: true, name: true, email: true, role: true, status: true, createdAt: true, updatedAt: true }
    });
    await this.audit.log(actorId, "USER_UPDATED", "User", user.id, user, current);
    return user;
  }
}

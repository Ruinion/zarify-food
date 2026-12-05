import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { Role, User } from "@prisma/client";
import { forbidden } from "../common/http";
import { PrismaService } from "../common/prisma.service";

const ROLES = "roles";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) throw new UnauthorizedException({ code: "unauthorized" });
    let sub: string;
    try {
      sub = (await this.jwt.verifyAsync<{ sub: string }>(token)).sub;
    } catch {
      throw new UnauthorizedException({ code: "invalid_token" });
    }
    // Load the user on every request so role changes and bans apply immediately.
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    if (!user || user.blocked) throw new UnauthorizedException({ code: "unauthorized" });
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (roles?.length && !roles.includes(user.role) && user.role !== "admin") throw forbidden("role_not_allowed");
    req.user = user;
    return true;
  }
}

/** Require a signed-in user, optionally with one of the given roles (admins always pass). */
export const Auth = (...roles: Role[]) => applyDecorators(SetMetadata(ROLES, roles), UseGuards(AuthGuard));

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): User => ctx.switchToHttp().getRequest().user);

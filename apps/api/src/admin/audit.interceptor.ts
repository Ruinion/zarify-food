import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import type { Prisma, User } from "@prisma/client";
import { isAudited } from "@zarify/shared";
import type { Request } from "express";
import { concatMap } from "rxjs";
import { PrismaService } from "../common/prisma.service";

/** Records each successful change an admin makes, on any controller (see `isAudited`), for the audit log. */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<Request & { user?: User }>();
    const route = ((req.route as { path?: string } | undefined)?.path ?? req.path).replace(/^\/v1/, "");
    if (!isAudited(req.method, route)) return next.handle();
    return next.handle().pipe(
      // Written before the response goes out, so the audit log already shows the change when the admin sees it done.
      concatMap(async (res: unknown) => {
        const user = req.user;
        if (!user || user.role !== "admin") return res;
        const params = Object.values(req.params ?? {});
        await this.prisma.auditEntry
          .create({
            data: {
              actorId: user.id,
              action: `${req.method} ${route}`,
              // The record changed: from the URL, else the one just created.
              entityId: typeof params[0] === "string" ? params[0] : typeof (res as { id?: unknown } | null)?.id === "string" ? (res as { id: string }).id : null,
              data: { params: req.params, body: req.body ?? null } as Prisma.InputJsonValue,
            },
          })
          .catch(() => undefined);
        return res;
      }),
    );
  }
}

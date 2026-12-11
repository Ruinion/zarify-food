import { type ArgumentsHost, Catch, type ExceptionFilter } from "@nestjs/common";
import { Prisma } from "@prisma/client";

/** Turn "record not found" and "unique constraint" database errors into the API's `{ code }` errors. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaErrorsFilter implements ExceptionFilter {
  catch(e: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<{ status: (n: number) => { json: (b: unknown) => void } }>();
    if (e.code === "P2025") return res.status(404).json({ code: "not_found" });
    if (e.code === "P2002") return res.status(409).json({ code: "already_exists" });
    if (e.code === "P2003") return res.status(400).json({ code: "invalid_reference" });
    return res.status(500).json({ code: "generic" });
  }
}

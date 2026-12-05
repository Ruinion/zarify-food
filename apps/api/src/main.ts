import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { PrismaErrorsFilter } from "./common/prisma-errors.filter";
import { rateLimit } from "./common/rate-limit";
import { RealtimeService } from "./realtime/realtime.service";

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ["error", "warn", "log"] });
  // Behind a load balancer or reverse proxy: how many proxy hops to trust for the client IP (e.g. 1).
  if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.enableCors();
  if (process.env.RATE_LIMITS !== "off") app.use(rateLimit());
  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();
  app.useGlobalFilters(new PrismaErrorsFilter());
  app.get(RealtimeService).attach(app.getHttpServer());
  return app;
}

if (require.main === module) {
  createApp().then((app) => app.listen(Number(process.env.PORT ?? 3000)));
}

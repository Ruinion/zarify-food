import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { PrismaErrorsFilter } from "./common/prisma-errors.filter";
import { rateLimit } from "./common/rate-limit";
import { RedisService } from "./common/redis";
import { RealtimeService } from "./realtime/realtime.service";

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ["error", "warn", "log"] });
  // Behind a load balancer or reverse proxy: how many proxy hops to trust for the client IP (e.g. 1).
  if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.enableCors();
  // Counted in Redis when REDIS_URL is set, so every API server shares the counts.
  if (process.env.RATE_LIMITS !== "off") app.use(rateLimit(undefined, app.get(RedisService)));
  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();
  app.useGlobalFilters(new PrismaErrorsFilter());
  app.get(RealtimeService).attach(app.getHttpServer());
  return app;
}

if (require.main === module) {
  createApp().then((app) => app.listen(Number(process.env.PORT ?? 3000)));
}

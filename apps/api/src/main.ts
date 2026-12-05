import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { PrismaErrorsFilter } from "./common/prisma-errors.filter";

export async function createApp() {
  const app = await NestFactory.create(AppModule, { logger: ["error", "warn", "log"] });
  app.enableCors();
  app.setGlobalPrefix("v1");
  app.enableShutdownHooks();
  app.useGlobalFilters(new PrismaErrorsFilter());
  return app;
}

if (require.main === module) {
  createApp().then((app) => app.listen(Number(process.env.PORT ?? 3000)));
}

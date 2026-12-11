import { Global, Module } from "@nestjs/common";
import { AdminController } from "./admin/admin.controller";
import { AdminManageController } from "./admin/admin-manage.controller";
import { AuditInterceptor } from "./admin/audit.interceptor";
import { AuthModule } from "./auth/auth.module";
import { ChatController } from "./chat/chat.controller";
import { ChatService } from "./chat/chat.service";
import { GeoController } from "./geo/geo.controller";
import { GeocoderService } from "./geo/geocoder.service";
import { MapProviders } from "./geo/providers";
import { FilesController } from "./files/files.controller";
import { FilesService } from "./files/files.service";
import { CatalogController } from "./catalog/catalog.controller";
import { PrismaService } from "./common/prisma.service";
import { CourierApplyController } from "./courier/apply.controller";
import { CourierController } from "./courier/courier.controller";
import { CashService } from "./orders/cash.service";
import { DispatchService } from "./orders/dispatch.service";
import { OrdersController } from "./orders/orders.controller";
import { OrdersService } from "./orders/orders.service";
import { PushController } from "./push/push.controller";
import { PushService } from "./push/push.service";
import { RealtimeService } from "./realtime/realtime.service";
import { PartnerManageController } from "./store/partner-manage.controller";
import { StoreController } from "./store/store.controller";

@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
class PrismaModule {}

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CatalogController, OrdersController, StoreController, PartnerManageController, CourierController, AdminController, PushController, CourierApplyController, ChatController, FilesController, AdminManageController, GeoController],
  providers: [OrdersService, CashService, RealtimeService, DispatchService, PushService, ChatService, FilesService, AuditInterceptor, GeocoderService, MapProviders],
})
export class AppModule {}

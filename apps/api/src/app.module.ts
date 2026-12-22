import { CallsService } from "./calls/calls.service";
import { AccountController } from "./account/account.controller";
import { AccountService } from "./account/account.service";
import { Global, Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AdminController } from "./admin/admin.controller";
import { AdminApplicationsController } from "./admin/admin-applications.controller";
import { AdminCouriersController } from "./admin/admin-couriers.controller";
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
import { RedisService } from "./common/redis";
import { CourierApplyController } from "./courier/apply.controller";
import { BonusService } from "./courier/bonus.service";
import { CourierController } from "./courier/courier.controller";
import { DocumentsService } from "./courier/documents.service";
import { PayoutsService } from "./courier/payouts.service";
import { RouterService } from "./geo/router.service";
import { CashService } from "./orders/cash.service";
import { DispatchService } from "./orders/dispatch.service";
import { OrdersController } from "./orders/orders.controller";
import { OrdersService } from "./orders/orders.service";
import { PushController } from "./push/push.controller";
import { PushService } from "./push/push.service";
import { RealtimeService } from "./realtime/realtime.service";
import { ApplicationController } from "./store/application.controller";
import { ApplicationService } from "./store/application.service";
import { PartnerManageController } from "./store/partner-manage.controller";
import { StaffInvitesController } from "./store/staff-invites.controller";
import { StoreController } from "./store/store.controller";

@Global()
@Module({ providers: [PrismaService, RedisService], exports: [PrismaService, RedisService] })
class PrismaModule {}

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [AccountController, CatalogController, OrdersController, StoreController, PartnerManageController, CourierController, AdminController, PushController, CourierApplyController, ChatController, FilesController, AdminManageController, GeoController, AdminCouriersController, ApplicationController, AdminApplicationsController, StaffInvitesController],
  providers: [AccountService, OrdersService, CashService, RealtimeService, DispatchService, PushService, ChatService, FilesService, { provide: APP_INTERCEPTOR, useClass: AuditInterceptor }, GeocoderService, MapProviders, BonusService, DocumentsService, PayoutsService, RouterService, ApplicationService, CallsService],
})
export class AppModule {}

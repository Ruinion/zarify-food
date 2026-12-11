import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { PushService } from "../src/push/push.service";
import { venueSlug } from "../src/store/application.service";
import { login, setupApp } from "./helpers";

/**
 * Venues that sign up by themselves: the application, the admin's checks, and staying hidden until approved.
 */
let app: INestApplication;
let prisma: PrismaClient;

let photo: Buffer;
beforeAll(async () => {
  ({ app, prisma } = await setupApp());
  photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#a87" } }).jpeg().toBuffer();
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

const wait = (ms = 100) => new Promise((r) => setTimeout(r, ms));
const NEXT_YEAR = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
function upload(who: { token: string }, storeId: string, kind: string, expiresAt?: string) {
  const r = request(app.getHttpServer()).post(`/v1/partner/stores/${storeId}/application/documents/${kind}`).set("Authorization", `Bearer ${who.token}`).attach("file", photo, "doc.jpg");
  return expiresAt ? r.field("expiresAt", expiresAt) : r;
}
const INFO = { name: "Чайхана Бахор", cuisine: { ru: "Узбекская", en: "Uzbek" }, address: { ru: "ул. Регистан, 10" }, lat: 39.655, lng: 66.975, phone: "+998901234567", imageUrl: "https://example.com/cover.jpg" };
const LEGAL = { legalForm: "llc", legalName: "ООО «Бахор»", taxId: "301234567", bankName: "Капиталбанк", bankCode: "01088", bankAccount: "2020 8000 9051 2345 6001" };

describe("venue applications", () => {
  it("makes a link name from any script", () => {
    expect(venueSlug("Чайхана Бахор")).toMatch(/^chaykhana-bakhor-[0-9a-f]{4}$/);
    expect(venueSlug("Ҷавоҳир & Co")).toMatch(/^javohir-co-[0-9a-f]{4}$/);
    expect(venueSlug("رستوران")).toMatch(/^venue-[0-9a-f]{4}$/);
  });

  it("are filled in by the owner, checked item by item, and approved before customers see the venue", async () => {
    const push = app.get(PushService);
    const admin = await login(app, DEMO.admin);
    const owner = await login(app, "+998907770001");
    await owner.post("/v1/me/push-token", { token: "ExponentPushToken[venue]", platform: "ios" }).expect(200);

    // A customer starts an application: a hidden, closed draft venue they own.
    const { id } = (await owner.post("/v1/partner/applications", { type: "restaurant", name: "Чайхана Бахор", cityId: "samarkand", ownerName: "Бахтиёр" }).expect(200)).body;
    expect((await owner.post("/v1/partner/applications", { type: "shop", name: "Другое", cityId: "samarkand" }).expect(200)).body.id).toBe(id);
    const me = (await owner.get("/v1/me").expect(200)).body;
    expect(me).toMatchObject({ role: "store_staff", name: "Бахтиёр" });
    let a = (await owner.get(`/v1/partner/stores/${id}/application`).expect(200)).body;
    expect(a).toMatchObject({ verification: "draft", complete: false, required: ["registration", "tax_certificate", "owner_id", "sanitary", "halal", "photo_facade", "photo_hall", "photo_kitchen"] });
    expect(a.sections.info).toEqual({ done: 2, of: 5 }); // the name, and the phone from the account
    expect((await owner.post(`/v1/partner/stores/${id}/application/submit`).expect(400)).body.code).toBe("application_incomplete");
    // Couriers and admins cannot start one.
    expect((await (await login(app, DEMO.courier)).post("/v1/partner/applications", { type: "shop", name: "Лавка", cityId: "samarkand" }).expect(400)).body.code).toBe("already_has_role");

    // Not visible to customers, and cannot open or take orders.
    const customer = await login(app, "+998907770002");
    expect((await customer.get("/v1/stores?city=samarkand").expect(200)).body.map((s: { id: string }) => s.id)).not.toContain(id);
    await customer.get(`/v1/stores/${id}`).expect(404);
    await customer.put(`/v1/me/favorites/${id}`).expect(404);
    expect((await owner.post(`/v1/partner/stores/${id}/open`, { isOpen: true }).expect(400)).body.code).toBe("store_not_verified");

    // Details, legal details (the account number is tidied), documents and photos, and a menu.
    await owner.patch(`/v1/partner/stores/${id}/application`, { info: INFO, legal: LEGAL }).expect(200);
    expect((await owner.patch(`/v1/partner/stores/${id}/application`, { legal: { taxId: "12ab" } }).expect(400)).body.code).toBe("validation_error");
    for (const kind of ["registration", "tax_certificate", "owner_id", "photo_facade", "photo_hall", "photo_kitchen"]) await upload(owner, id, kind).expect(200);
    expect((await upload(owner, id, "sanitary", "2020-01-01").expect(400)).body.code).toBe("document_expired");
    await upload(owner, id, "sanitary", NEXT_YEAR).expect(200);
    await upload(owner, id, "halal", NEXT_YEAR).expect(200);
    const cat = (await owner.post(`/v1/partner/stores/${id}/categories`, { name: { ru: "Горячее" } }).expect(201)).body;
    const items = [];
    for (const [ru, price] of [["Плов", 3500000], ["Шашлык", 2500000], ["Самса", 800000]] as const) {
      items.push((await owner.post(`/v1/partner/stores/${id}/items`, { categoryId: cat.id, name: { ru }, price }).expect(201)).body);
    }
    a = (await owner.get(`/v1/partner/stores/${id}/application`).expect(200)).body;
    expect(a.legal.bankAccount).toBe("20208000905123456001");
    expect(a.complete).toBe(true);
    expect(a.documents[0].url).toMatch(/\/v1\/files\/private\/[0-9a-f]{32}\.jpg\?exp=\d+&sig=/);
    // Another user cannot read it.
    await customer.get(`/v1/partner/stores/${id}/application`).expect(403);

    // Sent: the admin sees it waiting.
    expect((await owner.post(`/v1/partner/stores/${id}/application/submit`).expect(200)).body.verification).toBe("pending");
    expect((await admin.get("/v1/admin/summary").expect(200)).body.stores.applications).toBe(1);
    const list = (await admin.get("/v1/admin/applications").expect(200)).body;
    expect(list[0]).toMatchObject({ id, verification: "pending", unchecked: 11, rejected: 0, owner: { phone: "+998907770001" } });
    expect((await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "approve" }).expect(400)).body.code).toBe("application_not_ready");
    expect((await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "changes" }).expect(400)).body.code).toBe("application_nothing_rejected");

    // The admin approves most items, and sends back the hall photo and the legal details.
    for (const kind of ["registration", "tax_certificate", "owner_id", "sanitary", "halal", "photo_facade", "photo_kitchen"]) {
      await admin.post(`/v1/admin/applications/${id}/documents/${kind}/review`, { status: "approved" }).expect(200);
    }
    await admin.post(`/v1/admin/applications/${id}/documents/photo_hall/review`, { status: "rejected", reason: "Тёмное фото" }).expect(200);
    await admin.post(`/v1/admin/applications/${id}/sections/info/review`, { status: "ok" }).expect(200);
    await admin.post(`/v1/admin/applications/${id}/sections/menu/review`, { status: "ok" }).expect(200);
    await admin.post(`/v1/admin/applications/${id}/sections/legal/review`, { status: "bad", reason: "ИНН не совпадает со свидетельством" }).expect(200);
    await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "changes", note: "Исправьте два пункта" }).expect(200);
    await wait();
    expect(push.outbox.at(-1)).toMatchObject({ to: "ExponentPushToken[venue]", data: { kind: "venue_changes", path: "/partner" } });
    a = (await owner.get(`/v1/partner/stores/${id}/application`).expect(200)).body;
    expect(a).toMatchObject({ verification: "changes", verificationNote: "Исправьте два пункта", rejected: ["photo_hall", "legal"], approvable: false });
    expect((await owner.post(`/v1/partner/stores/${id}/application/submit`).expect(400)).body.code).toBe("application_has_rejected");

    // The owner fixes both; a menu change makes the admin check the menu again.
    await upload(owner, id, "photo_hall").expect(200);
    await owner.patch(`/v1/partner/stores/${id}/application`, { legal: { taxId: "301234568" } }).expect(200);
    await owner.put(`/v1/partner/stores/${id}/items/${items[0].id}`, { price: 3600000 }).expect(200);
    a = (await owner.get(`/v1/partner/stores/${id}/application`).expect(200)).body;
    expect(a.rejected).toEqual([]);
    expect(a.unchecked).toEqual(["photo_hall", "legal", "menu"]);
    expect(a.log.map((l: { action: string; detail: string }) => `${l.action}:${l.detail}`).slice(0, 3)).toEqual(["updated:legal", "updated:photo_hall", "changes:Исправьте два пункта"]);
    await owner.post(`/v1/partner/stores/${id}/application/submit`).expect(200);
    for (const s of ["legal", "menu"]) await admin.post(`/v1/admin/applications/${id}/sections/${s}/review`, { status: "ok" }).expect(200);
    await admin.post(`/v1/admin/applications/${id}/documents/photo_hall/review`, { status: "approved" }).expect(200);
    await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "approve" }).expect(200);
    await wait();
    expect(push.outbox.at(-1)).toMatchObject({ data: { kind: "venue_approved" } });

    // Approved: the halal certificate's date is on the venue, the application is locked, and the venue opens.
    const store = await prisma.store.findUniqueOrThrow({ where: { id } });
    expect(store.halalCertUntil?.toISOString().slice(0, 10)).toBe(NEXT_YEAR);
    expect((await owner.patch(`/v1/partner/stores/${id}/application`, { info: { name: "Бахор 2" } }).expect(400)).body.code).toBe("application_locked");
    await owner.post(`/v1/partner/stores/${id}/open`, { isOpen: true }).expect(200);
    expect((await customer.get("/v1/stores?city=samarkand").expect(200)).body.map((s: { id: string }) => s.id)).toContain(id);
    const order = await customer.post("/v1/orders/quote", { storeId: id, items: [{ menuItemId: items[1].id, quantity: 1 }], address: { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 } });
    expect(order.status).toBe(200);
  });

  it("can be rejected for good, with a reason", async () => {
    const admin = await login(app, DEMO.admin);
    const owner = await login(app, "+998907770003");
    const { id } = (await owner.post("/v1/partner/applications", { type: "shop", name: "Лавка", cityId: "samarkand" }).expect(200)).body;
    // A draft is not the admin's yet.
    expect((await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "reject", reason: "x" }).expect(400)).body.code).toBe("application_not_sent");
    await prisma.store.update({ where: { id }, data: { verification: "pending" } });
    await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "reject" }).expect(400);
    await admin.post(`/v1/admin/applications/${id}/decision`, { decision: "reject", reason: "Нет лицензии на торговлю" }).expect(200);
    const a = (await owner.get(`/v1/partner/stores/${id}/application`).expect(200)).body;
    expect(a).toMatchObject({ verification: "rejected", verificationNote: "Нет лицензии на торговлю", required: expect.not.arrayContaining(["halal"]) });
    expect((await admin.get("/v1/admin/applications?status=rejected").expect(200)).body.map((s: { id: string }) => s.id)).toContain(id);
    expect((await (await login(app, DEMO.admin)).get("/v1/admin/stores").expect(200)).body.map((s: { id: string }) => s.id)).not.toContain(id);
  });
});

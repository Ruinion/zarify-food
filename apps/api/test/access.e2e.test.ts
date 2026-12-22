import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { login, setupApp } from "./helpers";

/**
 * Who may call what, for every route the app really has (read from its router, so a new route is checked
 * the day it is added): guests, customers, couriers, venue staff, staff of another venue, and admins.
 */

let app: INestApplication;
let prisma: PrismaClient;
type Session = Awaited<ReturnType<typeof login>>;
const who = {} as Record<"customer" | "courier" | "staff" | "otherStaff" | "manager" | "cashier" | "admin", Session>;
let storeId: string;
let routes: { method: "get" | "post" | "put" | "patch" | "delete"; path: string }[];

/** Open to anyone: the catalog, sign-in, pictures, and links or webhooks that carry their own signature. */
const PUBLIC = [
  "GET /v1/cities", "GET /v1/stores", "GET /v1/stores/:idOrSlug", "GET /v1/stores/:idOrSlug/slots", "GET /v1/promos",
  "POST /v1/auth/otp/request", "POST /v1/auth/otp/verify", "GET /v1/auth/otp/:requestId", "POST /v1/webhooks/prelude",
  "GET /v1/files/:name", "GET /v1/files/private/:name", "GET /v1/geo/reverse", "GET /v1/geo/search",
];
/** Partner routes a person without a venue may call: starting one. */
const APPLY = "POST /v1/partner/applications";

const key = (r: { method: string; path: string }) => `${r.method.toUpperCase()} ${r.path}`;
/** Ids that exist where that decides access (the venue), and made-up ones elsewhere. */
const url = (path: string) => path.replace(":storeId", storeId).replace(/:kind/, "selfie").replace(/:\w+/g, "nope");

async function call(session: Session | null, r: (typeof routes)[number]) {
  const req = request(app.getHttpServer())[r.method](url(r.path));
  if (session) req.set("Authorization", `Bearer ${session.token}`);
  return (r.method === "get" ? req : req.send({})).then((res) => res.status);
}
/** Routes that did not answer as `expected`, e.g. "GET /v1/admin/orders → 200". */
async function wrong(session: Session | null, list: typeof routes, expected: number[]) {
  const out: string[] = [];
  for (const r of list) {
    const status = await call(session, r);
    if (!expected.includes(status)) out.push(`${key(r)} → ${status}`);
  }
  return out;
}

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
  storeId = (await prisma.store.findUniqueOrThrow({ where: { slug: "platan" } })).id;
  const other = await prisma.store.findUniqueOrThrow({ where: { slug: "karimbek" } });
  who.admin = await login(app, DEMO.admin);
  who.staff = await login(app, DEMO.partner);
  who.courier = await login(app, DEMO.courier);
  who.customer = await login(app, "+998907780001");
  await who.admin.post(`/v1/admin/stores/${other.id}/staff`, { phone: "+998907780002", name: "Other", role: "owner" }).expect(201);
  await who.staff.post(`/v1/partner/stores/${storeId}/staff`, { phone: "+998907780003", name: "Manager", role: "manager" }).expect(201);
  await who.staff.post(`/v1/partner/stores/${storeId}/staff`, { phone: "+998907780004", name: "Cashier", role: "cashier" }).expect(201);
  who.otherStaff = await login(app, "+998907780002");
  who.manager = await login(app, "+998907780003");
  who.cashier = await login(app, "+998907780004");
  type Layer = { route?: { path: string; methods: Record<string, boolean> } };
  const stack = (app.getHttpAdapter().getInstance() as { router: { stack: Layer[] } }).router.stack;
  routes = stack.flatMap((l) => (l.route ? Object.keys(l.route.methods).map((m) => ({ method: m as "get", path: l.route!.path })) : [])).filter((r) => r.path.startsWith("/v1/"));
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

describe("access, for every route of the API", () => {
  it("finds the routes, and only the listed ones are public", async () => {
    expect(routes.length).toBeGreaterThan(130);
    expect(PUBLIC.filter((p) => !routes.some((r) => key(r) === p))).toEqual([]);
    expect(await wrong(null, routes.filter((r) => !PUBLIC.includes(key(r))), [401])).toEqual([]);
  });

  it("admin routes refuse customers, couriers and venue staff", async () => {
    const admin = routes.filter((r) => r.path.startsWith("/v1/admin"));
    expect(admin.length).toBeGreaterThan(50);
    for (const s of [who.customer, who.courier, who.staff]) expect(await wrong(s, admin, [403])).toEqual([]);
  });

  it("courier routes refuse customers and venue staff", async () => {
    const courier = routes.filter((r) => r.path.startsWith("/v1/courier/"));
    expect(courier.length).toBeGreaterThan(15);
    for (const s of [who.customer, who.staff]) expect(await wrong(s, courier, [403])).toEqual([]);
  });

  it("venue routes refuse customers, couriers and the staff of another venue", async () => {
    const venue = routes.filter((r) => r.path.startsWith("/v1/partner/stores/:storeId"));
    expect(venue.length).toBeGreaterThan(25);
    for (const s of [who.customer, who.courier, who.otherStaff]) expect(await wrong(s, venue, [403, 404])).toEqual([]);
    const actions = routes.filter((r) => r.path.startsWith("/v1/partner/") && key(r) !== APPLY);
    for (const s of [who.customer, who.courier]) expect(await wrong(s, actions, [403, 404])).toEqual([]);
  });

  it("inside a venue, only owners manage staff, and cashiers cannot edit the menu or the hours", async () => {
    const base = `/v1/partner/stores/${storeId}`;
    const item = await prisma.menuItem.findFirstOrThrow({ where: { storeId, unit: "pcs" } });
    const me = (await prisma.storeStaff.findFirstOrThrow({ where: { storeId, userId: who.cashier.user.id } })).userId;
    const tries = (s: Session) => ({
      menu: s.put(`${base}/items/${item.id}`, { price: item.price }),
      hours: s.put(`${base}/hours`, { hours: null }),
      staff: s.post(`${base}/staff`, { phone: "+998907780005", role: "cashier" }),
      promoteSelf: s.patch(`${base}/staff/${me}`, { role: "owner" }),
      stopList: s.patch(`${base}/items/${item.id}`, { available: item.available }),
      orders: s.get(`${base}/orders`),
    });
    const statuses = async (s: Session) => {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(tries(s))) out[k] = (await v).status;
      return out;
    };
    expect(await statuses(who.cashier)).toEqual({ menu: 403, hours: 403, staff: 403, promoteSelf: 403, stopList: 200, orders: 200 });
    expect(await statuses(who.manager)).toEqual({ menu: 200, hours: 200, staff: 403, promoteSelf: 403, stopList: 200, orders: 200 });
  });

  it("the last owner of a venue cannot leave it without one", async () => {
    const base = `/v1/partner/stores/${storeId}/staff/${who.staff.user.id}`;
    expect((await who.staff.patch(base, { role: "cashier" })).body.code).toBe("last_owner");
    expect((await who.staff.delete(base)).body.code).toBe("last_owner");
  });

  it("a blocked person is signed out at once, on every route", async () => {
    const s = await login(app, "+998907780006");
    await s.get("/v1/me").expect(200);
    await who.admin.patch(`/v1/admin/users/${s.user.id}`, { blocked: true }).expect(200);
    expect(await wrong(s, routes.filter((r) => !PUBLIC.includes(key(r))), [401])).toEqual([]);
  });
});

describe("other people's data", () => {
  it("orders, chats, calls and saved addresses are closed to strangers", async () => {
    const stranger = await login(app, "+998907780007");
    const store = await prisma.store.findUniqueOrThrow({ where: { id: storeId } });
    const plov = await prisma.menuItem.findFirstOrThrow({ where: { storeId, tag: "plov", price: 650 } });
    const address = { street: "Registan 1", lat: 39.6522, lng: 66.9605 };
    const order = (await who.customer.post("/v1/orders", { storeId: store.id, items: [{ menuItemId: plov.id, quantity: 2 }], address }).expect(201)).body;
    const saved = (await who.customer.post("/v1/me/addresses", { label: "Home", ...address }).expect(201)).body;
    for (const s of [stranger, who.courier, who.otherStaff]) {
      expect([
        (await s.get(`/v1/orders/${order.id}`)).status, (await s.get(`/v1/orders/${order.id}/chat`)).status,
        (await s.post(`/v1/orders/${order.id}/chat`, { body: "hi" })).status, (await s.post(`/v1/orders/${order.id}/call`)).status,
        (await s.post(`/v1/orders/${order.id}/cancel`)).status, (await s.post(`/v1/orders/${order.id}/rating`, { food: 1 })).status,
      ].filter((x) => x !== 403 && x !== 404)).toEqual([]);
      for (const a of ["accept", "ready", "handover"]) expect([403, 404]).toContain((await s.post(`/v1/partner/orders/${order.id}/${a}`)).status);
    }
    await stranger.delete(`/v1/me/addresses/${saved.id}`).expect(404);
    expect((await who.customer.get("/v1/me/addresses").expect(200)).body).toHaveLength(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe("placed");
  });

  it("a courier only moves their own orders", async () => {
    const order = await prisma.order.findFirstOrThrow({ where: { customerId: who.customer.user.id } });
    await who.staff.post(`/v1/partner/orders/${order.id}/accept`).expect(200);
    for (const a of ["accept", "arrived", "pickup", "deliver"]) expect((await who.courier.post(`/v1/courier/orders/${order.id}/${a}`)).status, a).toBeGreaterThanOrEqual(400);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).courierId).toBeNull();
  });
});

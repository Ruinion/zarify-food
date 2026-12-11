import type { INestApplication } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO } from "../prisma/seed";
import { login, setupApp } from "./helpers";

let app: INestApplication;
let prisma: PrismaClient;
const ADDRESS = { street: "ул. Пушкина, 5", lat: 39.6522, lng: 66.9605 };

beforeAll(async () => {
  ({ app, prisma } = await setupApp());
});
afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
});

type Group = { id: string; name: { ru: string }; min: number; max: number; options: { id: string; name: { ru: string }; price: number; available: boolean }[] };

describe("menu add-ons", () => {
  it("are edited by the venue, priced at checkout and kept on the order as they were", async () => {
    const owner = await login(app, DEMO.partner);
    const customer = await login(app, "+998905550091");
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore } });
    const base = `/v1/partner/stores/${store.id}`;
    const category = await prisma.menuCategory.findFirstOrThrow({ where: { storeId: store.id } });
    const dish = (await owner.post(`${base}/items`, { categoryId: category.id, name: { ru: "Самса" }, price: 1000 }).expect(201)).body;

    // Limits that can't be met are refused.
    const size = { name: { ru: "Размер", en: "Size" }, min: 1, max: 1, options: [{ name: { ru: "Обычная" }, price: 0 }, { name: { ru: "Большая" }, price: 300 }] };
    expect((await owner.put(`${base}/items/${dish.id}/options`, { groups: [{ ...size, min: 2, max: 1 }] }).expect(400)).body).toMatchObject({ code: "option_group_invalid", index: 0 });
    expect((await owner.put(`${base}/items/${dish.id}/options`, { groups: [{ ...size, max: 3 }] }).expect(400)).body.code).toBe("option_group_invalid");

    const extras = {
      name: { ru: "Добавки" },
      min: 0,
      max: 2,
      options: [{ name: { ru: "Сыр" }, price: 100 }, { name: { ru: "Яйцо" }, price: 50 }, { name: { ru: "Бекон" }, price: 200, available: false }],
    };
    const groups: Group[] = (await owner.put(`${base}/items/${dish.id}/options`, { groups: [size, extras] }).expect(200)).body;
    expect(groups.map((g) => [g.name.ru, g.options.map((o) => o.name.ru)])).toEqual([["Размер", ["Обычная", "Большая"]], ["Добавки", ["Сыр", "Яйцо", "Бекон"]]]);
    const [small, large] = groups[0]!.options;
    const [cheese, egg, bacon] = groups[1]!.options;

    // Customers see them on the menu; the venue's own menu has them too.
    const page = (await customer.get(`/v1/stores/${store.slug}`).expect(200)).body;
    const listed = page.categories.flatMap((c: { items: { id: string }[] }) => c.items).find((i: { id: string }) => i.id === dish.id);
    expect(listed.optionGroups.map((g: Group) => g.id)).toEqual(groups.map((g) => g.id));
    const menu = (await owner.get(`${base}/menu`).expect(200)).body;
    expect(menu.flatMap((c: { items: { id: string; optionGroups: Group[] }[] }) => c.items).find((i: { id: string }) => i.id === dish.id).optionGroups).toHaveLength(2);

    // Checkout checks the choice.
    const quote = (items: { menuItemId: string; quantity: number; options?: string[] }[]) => customer.post("/v1/orders/quote", { storeId: store.id, items, address: ADDRESS });
    expect((await quote([{ menuItemId: dish.id, quantity: 1 }]).expect(400)).body).toMatchObject({ code: "options_required", groupId: groups[0]!.id });
    expect((await quote([{ menuItemId: dish.id, quantity: 1, options: [small!.id, large!.id] }]).expect(400)).body.code).toBe("options_invalid");
    expect((await quote([{ menuItemId: dish.id, quantity: 1, options: [small!.id, "nope"] }]).expect(400)).body.code).toBe("options_invalid");
    expect((await quote([{ menuItemId: dish.id, quantity: 1, options: [small!.id, bacon!.id] }]).expect(400)).body.code).toBe("option_unavailable");

    // The same dish with other options is another line; options add to its price.
    const items = [
      { menuItemId: dish.id, quantity: 2, options: [egg!.id, large!.id, cheese!.id] },
      { menuItemId: dish.id, quantity: 1, options: [small!.id] },
    ];
    expect((await quote(items).expect(200)).body.subtotal).toBe(2 * (1000 + 300 + 100 + 50) + 1000);
    const order = (await customer.post("/v1/orders", { storeId: store.id, items, address: ADDRESS }).expect(201)).body;
    expect(order.items.map((i: { unitPrice: number; lineTotal: number }) => [i.unitPrice, i.lineTotal])).toEqual([[1450, 2900], [1000, 1000]]);
    expect(order.items[0].options).toEqual([
      { groupId: groups[0]!.id, group: { ru: "Размер", en: "Size" }, id: large!.id, name: { ru: "Большая" }, price: 300 },
      { groupId: groups[1]!.id, group: { ru: "Добавки" }, id: cheese!.id, name: { ru: "Сыр" }, price: 100 },
      { groupId: groups[1]!.id, group: { ru: "Добавки" }, id: egg!.id, name: { ru: "Яйцо" }, price: 50 },
    ]);

    // An edit keeps the ids sent back, drops the rest, and leaves past orders as they were.
    const edited: Group[] = (
      await owner.put(`${base}/items/${dish.id}/options`, {
        groups: [
          { ...size, id: groups[0]!.id, options: [{ id: small!.id, name: { ru: "Обычная" }, price: 0 }, { id: large!.id, name: { ru: "Двойная" }, price: 400 }] },
          { ...extras, id: groups[1]!.id, max: 1, options: [{ id: cheese!.id, name: { ru: "Сыр" }, price: 120 }, { id: bacon!.id, name: { ru: "Бекон" }, price: 200, available: true }] },
        ],
      }).expect(200)
    ).body;
    expect(edited[0]!.options.map((o) => [o.id, o.name.ru, o.price])).toEqual([[small!.id, "Обычная", 0], [large!.id, "Двойная", 400]]);
    expect(edited[1]!.options.map((o) => o.id)).toEqual([cheese!.id, bacon!.id]);
    expect(await prisma.menuOption.count({ where: { id: egg!.id } })).toBe(0);
    expect((await quote([{ menuItemId: dish.id, quantity: 1, options: [large!.id, bacon!.id] }]).expect(200)).body.subtotal).toBe(1600);
    const kept = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id, unitPrice: 1450 } });
    expect((kept.options as { name: { ru: string } }[]).map((o) => o.name.ru)).toEqual(["Большая", "Сыр", "Яйцо"]);

    // Cashiers can't change them; dishes sold by weight have none.
    await owner.post(`${base}/staff`, { phone: "+998905550092", name: "Malika", role: "cashier" }).expect(201);
    await (await login(app, "+998905550092")).put(`${base}/items/${dish.id}/options`, { groups: [] }).expect(403);
    await owner.put(`${base}/items/${dish.id}`, { unit: "kg" }).expect(200);
    expect(await prisma.menuOptionGroup.count({ where: { itemId: dish.id } })).toBe(0);
    expect((await owner.put(`${base}/items/${dish.id}/options`, { groups: [size] }).expect(400)).body.code).toBe("options_invalid");
  });

  it("come with the demo menu, optional so any dish can be ordered as it is", async () => {
    const customer = await login(app, "+998905550093");
    const store = await prisma.store.findUniqueOrThrow({ where: { slug: DEMO.partnerStore }, include: { items: { where: { tag: "plov" }, include: { optionGroups: { include: { options: true } } } } } });
    const plov = store.items[0]!;
    expect(plov.optionGroups[0]).toMatchObject({ name: { ru: "Добавки", en: "Extras" }, min: 0, max: 3 });
    const body = { storeId: store.id, address: ADDRESS };
    const plain = (await customer.post("/v1/orders/quote", { ...body, items: [{ menuItemId: plov.id, quantity: 1 }] }).expect(200)).body;
    const eggs = plov.optionGroups[0]!.options[0]!;
    const more = (await customer.post("/v1/orders/quote", { ...body, items: [{ menuItemId: plov.id, quantity: 1, options: [eggs.id] }] }).expect(200)).body;
    expect(more.subtotal - plain.subtotal).toBe(eggs.price);
  });
});

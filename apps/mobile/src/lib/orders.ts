import { router } from "expo-router";
import type { TFunction } from "i18next";
import { checkOptions, CLOSE_CODES } from "@zarify/shared";
import { api, type Order, type StoreDetail } from "./api";
import { useCart } from "./state";

/** Status headline, with shop/pickup wording as in the prototype. */
export function statusTitle(t: TFunction | ((k: string) => string), o: Pick<Order, "status" | "fulfillment"> & { isShop?: boolean }): string {
  if (o.status === "cooking" && o.isShop) return t("order.cookingShop");
  if (o.status === "ready" && o.fulfillment === "pickup") return t("order.readyPickup");
  if (o.status === "delivered" && o.fulfillment === "pickup") return t("order.deliveredPickup");
  if (o.status === "failed_delivery" && o.fulfillment === "pickup") return t("order.failedPickup");
  return t(`order.${o.status}`);
}

/** Why an order was closed, for its customer: null when they closed it themselves or nothing useful is known. */
export function closedBecause(t: (k: string) => string, o: Pick<Order, "events" | "cancelCode" | "cancelReason">): string | null {
  if (o.events.some((e) => e.to === "cancelled" && e.actor === "customer") || o.cancelCode === "other") return null;
  if (o.cancelCode && (CLOSE_CODES as string[]).includes(o.cancelCode)) return t(`order.why.${o.cancelCode}`);
  return o.cancelReason || null;
}

/** Put a past order back into the cart at current prices, skipping items, or choices of options, no longer available. */
export async function repeatOrder(o: Order) {
  const store = await api<StoreDetail>(`/stores/${o.storeId}`);
  const menu = new Map(store.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  const lines = o.items.flatMap((line) => {
    const item = menu.get(line.menuItemId);
    if (!item?.available) return [];
    const picked = checkOptions(item.optionGroups ?? [], (line.options ?? []).map((x) => x.id));
    if (!picked.ok) return [];
    const options = picked.chosen.map(({ option }) => ({ id: option.id, name: option.name, price: option.price }));
    return [{
      menuItemId: item.id, quantity: line.quantity, unit: item.unit, price: item.price + picked.price,
      name: item.name, emoji: item.emoji, imageUrl: item.imageUrl, weightLabel: item.weightLabel, options,
    }];
  });
  useCart.getState().replaceWith({ id: store.id, name: store.name }, lines);
  router.navigate("/cart");
}

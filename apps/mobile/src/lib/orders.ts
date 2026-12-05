import { router } from "expo-router";
import type { TFunction } from "i18next";
import { api, type Order, type StoreDetail } from "./api";
import { useCart } from "./state";

/** Status headline, with shop/pickup wording as in the prototype. */
export function statusTitle(t: TFunction | ((k: string) => string), o: Pick<Order, "status" | "fulfillment"> & { isShop?: boolean }): string {
  if (o.status === "cooking" && o.isShop) return t("order.cookingShop");
  if (o.status === "ready" && o.fulfillment === "pickup") return t("order.readyPickup");
  if (o.status === "delivered" && o.fulfillment === "pickup") return t("order.deliveredPickup");
  return t(`order.${o.status}`);
}

/** Put a past order back into the cart at current prices, skipping items no longer available. */
export async function repeatOrder(o: Order) {
  const store = await api<StoreDetail>(`/stores/${o.storeId}`);
  const menu = new Map(store.categories.flatMap((c) => c.items).map((i) => [i.id, i]));
  const lines = o.items
    .map((i) => ({ line: i, item: menu.get(i.menuItemId) }))
    .filter((x) => x.item?.available)
    .map(({ line, item }) => ({
      menuItemId: item!.id, quantity: line.quantity, unit: item!.unit, price: item!.price,
      name: item!.name, emoji: item!.emoji, imageUrl: item!.imageUrl, weightLabel: item!.weightLabel,
    }));
  useCart.getState().replaceWith({ id: store.id, name: store.name }, lines);
  router.navigate("/cart");
}

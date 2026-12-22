import type { City, Prisma, Store } from "@prisma/client";

/** What an order says about its venue. The rest of the row (review notes, partner, private phone) stays inside. */
export const orderStore = { id: true, slug: true, name: true, cuisine: true, address: true, lat: true, lng: true, imageUrl: true } satisfies Prisma.StoreSelect;
/** The same for couriers, who may need to call the venue. */
export const courierStore = { ...orderStore, phone: true } satisfies Prisma.StoreSelect;

/** A venue as anyone may see it. */
export const publicStore = (s: Store) => ({
  id: s.id, slug: s.slug, cityId: s.cityId, name: s.name, cuisine: s.cuisine, address: s.address, lat: s.lat, lng: s.lng,
  imageUrl: s.imageUrl, rating: roundRating(s.rating), ratingCount: s.ratingCount, priceLevel: s.priceLevel, minOrder: s.minOrder,
  freeDelivery: s.freeDelivery, discountPercent: s.discountPercent, promoText: s.promoText, deliveryMode: s.deliveryMode,
});

/** A city as anyone may see it: without Shaeen Adolt's cash rules. */
export function publicCity<C extends City>({ newCustomerCashMax: _a, noShowsToBlockCash: _b, courierCashLimit: _c, ...city }: C) {
  return city;
}

/** Averages are kept exact; people see one decimal. */
export const roundRating = (r: number) => Math.round(r * 10) / 10;

/**
 * Changes the audit log records when an admin makes them, by route pattern: the admin panel's, those made to a venue
 * through its pages, and those made to somebody else's order. Not what an admin does as a customer (`/me`, ordering).
 */
const AUDITED = /^\/(admin|partner|courier\/orders)\/|^\/orders\/:id\/cancel$/;
export const isAudited = (method: string, route: string) => method !== "GET" && AUDITED.test(route);

import { QueryClient } from "@tanstack/react-query";

/** What the app has loaded from the API; emptied on signing out, so the next person doesn't see it. */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

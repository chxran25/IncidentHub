import { QueryClient } from '@tanstack/react-query';

// One shared cache for all server data. Exported on its own so the API client
// can mark the user as logged out when any request comes back 401.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // data counts as fresh for 30s: no refetch storm when switching pages
      retry: (count, error) => error.status >= 500 && count < 2, // never retry 4xx errors
      refetchOnWindowFocus: true, // come back to the tab → see the latest incident state
    },
  },
});

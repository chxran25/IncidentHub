import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { queryClient } from '../api/queryClient.js';

const ROLES = ['viewer', 'responder', 'admin'];
const AuthContext = createContext(null);

// The logged-in user is just server state under the ['me'] key. On page load
// (or refresh) we ask the server "who am I?". The httpOnly cookie is sent
// automatically; JS never sees the token itself.
async function fetchMe() {
  try {
    return (await api.auth.me()).user;
  } catch (err) {
    if (err.status === 401) return null; // not logged in: not an error
    throw err;
  }
}

export function AuthProvider({ children }) {
  const { data: user, isPending } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    staleTime: Infinity, // only changes on login/logout, which update it directly
  });

  const setUser = (u) => queryClient.setQueryData(['me'], u);

  const value = {
    user: user ?? null,
    isLoading: isPending,
    login: async (credentials) => setUser((await api.auth.login(credentials)).user),
    register: async (details) => setUser((await api.auth.register(details)).user),
    logout: async () => {
      await api.auth.logout();
      queryClient.clear(); // drop every cached incident etc. from the old session
      setUser(null);
    },
    // can('responder') → true for responders and admins
    can: (role) => !!user && ROLES.indexOf(user.role) >= ROLES.indexOf(role),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

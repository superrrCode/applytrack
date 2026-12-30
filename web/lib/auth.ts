"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type User } from "./api";

// Who is signed in. A 401 from /auth/me just means "nobody", so it isn't treated as an error.
export function useUser() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return (await api<{ user: User }>("/auth/me")).user;
      } catch {
        return null;
      }
    },
    staleTime: Infinity,
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return async () => {
    await api("/auth/logout", { method: "POST" });
    // Set "me" first so the layout redirects, then drop everyone else's cached data.
    // (client.clear() would detach the layout from the "me" query and it would never redirect.)
    client.setQueryData(["me"], null);
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
  };
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Application, type Resume, type Stage, type Stats } from "./api";

export function useApplications() {
  return useQuery({
    queryKey: ["applications"],
    queryFn: async () => (await api<{ applications: Application[] }>("/applications")).applications,
  });
}

export function useDue() {
  return useQuery({
    queryKey: ["due"],
    queryFn: async () => (await api<{ applications: Application[] }>("/applications/due?hours=72")).applications,
  });
}

export function useResumes() {
  return useQuery({
    queryKey: ["resumes"],
    queryFn: async () => (await api<{ resumes: Resume[] }>("/resumes")).resumes,
  });
}

export function useStats() {
  return useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/stats") });
}

// Anything that changes applications also changes deadlines and stats.
export function useRefreshAll() {
  const client = useQueryClient();
  return () => {
    client.invalidateQueries({ queryKey: ["applications"] });
    client.invalidateQueries({ queryKey: ["due"] });
    client.invalidateQueries({ queryKey: ["stats"] });
    client.invalidateQueries({ queryKey: ["resumes"] });
  };
}

// Moving a card updates the screen straight away, then rolls back if the server says no.
export function useMoveStage() {
  const client = useQueryClient();
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, stage }: { id: number; stage: Stage }) =>
      api(`/applications/${id}`, { method: "PATCH", body: { stage } }),
    onMutate: async ({ id, stage }) => {
      await client.cancelQueries({ queryKey: ["applications"] });
      const previous = client.getQueryData<Application[]>(["applications"]);
      client.setQueryData<Application[]>(["applications"], (apps = []) =>
        apps.map((a) => (a.id === id ? { ...a, stage } : a)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => client.setQueryData(["applications"], context?.previous),
    onSettled: refresh,
  });
}

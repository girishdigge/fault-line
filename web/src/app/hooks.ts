// TanStack Query hooks. Every investigation-scoped key carries the investigation id; results for another id are never returned.
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, fetchGraph, fetchGuided, fetchHealth, postCancel, postStart, type StartBody } from "./api";
import { abortStart, attachId, beginCancel, beginStart } from "@/lib/store";

export const keys = {
  health: ["health"] as const,
  guided: ["guided"] as const,
  graph: (id: string | null) => ["investigation", id, "graph"] as const,
};

export const useHealth = () => useQuery({ queryKey: keys.health, queryFn: fetchHealth });
export const useGuided = () => useQuery({ queryKey: keys.guided, queryFn: fetchGuided });

export function useGraph(currentId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: keys.graph(currentId),
    enabled: enabled && currentId !== null,
    queryFn: async () => {
      const g = await fetchGraph(currentId as string);
      if (g.id !== currentId) throw new Error("stale graph discarded");
      return g;
    },
  });
}

const describe = (e: unknown): string => (e instanceof ApiError ? e.message : "The local server could not be reached.");

/** Start: bump currentId (store.beginStart) BEFORE the request is sent; bind the id only if no later bump happened. */
export function useStart() {
  return useMutation({
    mutationKey: ["investigation", "start"],
    mutationFn: async (body: StartBody) => {
      const generation = beginStart();
      try {
        const { id } = await postStart(body);
        if (!attachId(generation, id)) {
          // Superseded or cancelled while the request was in flight: stop it on the server, show nothing.
          void postCancel(id).catch(() => undefined);
        }
      } catch (e) {
        abortStart(generation);
        toast.error(describe(e));
        throw e;
      }
    },
  });
}

/** Cancel: bump currentId first, then tell the server. */
export function useCancel() {
  return useMutation({
    mutationKey: ["investigation", "cancel"],
    mutationFn: async () => {
      const previous = beginCancel();
      if (previous) {
        try {
          await postCancel(previous);
        } catch (e) {
          toast.error(describe(e));
          throw e;
        }
      }
      toast("Investigation cancelled. Partial results are marked incomplete.");
    },
  });
}

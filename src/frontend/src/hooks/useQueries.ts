import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CommandEntry } from "../backend.d";
import { useActor } from "./useActor";

export function useGetRecentCommands() {
  const { actor, isFetching } = useActor();
  return useQuery<CommandEntry[]>({
    queryKey: ["recentCommands"],
    queryFn: async () => {
      if (!actor) return [];
      return actor.getRecentCommands();
    },
    enabled: !!actor && !isFetching,
    staleTime: 0,
  });
}

export function useAddCommand() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      text,
      timestamp,
    }: {
      text: string;
      timestamp: bigint;
    }) => {
      if (!actor) return;
      return actor.addCommand(text, timestamp);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recentCommands"] });
    },
  });
}

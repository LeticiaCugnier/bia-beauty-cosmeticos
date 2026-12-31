import { trpc } from "@/lib/trpc";
import { TRPCClientError } from "@trpc/client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

type UseAuthOptions = {
  redirectOnUnauthenticated?: boolean;
  redirectPath?: string;
};

export function useAuth(options?: UseAuthOptions) {
  // A tela de login local controla a entrada; o hook apenas consulta a sessão atual.
  void options;
  const utils = trpc.useUtils();
  const hadAuthenticatedUser = useRef(false);
  const intentionalLogout = useRef(false);
  const notifiedRevokedSession = useRef(false);

  const meQuery = trpc.auth.me.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });

  const logoutMutation = trpc.auth.logout.useMutation({
    onSuccess: () => {
      utils.auth.me.setData(undefined, null);
    },
  });

  useEffect(() => {
    if (meQuery.data) {
      hadAuthenticatedUser.current = true;
      notifiedRevokedSession.current = false;
      intentionalLogout.current = false;
      return;
    }
    if (!meQuery.isLoading && hadAuthenticatedUser.current && !intentionalLogout.current && !notifiedRevokedSession.current) {
      notifiedRevokedSession.current = true;
      toast.error("Sua sessão expirou ou foi revogada. Faça login novamente.");
    }
  }, [meQuery.data, meQuery.isLoading]);

  const logout = useCallback(async () => {
    intentionalLogout.current = true;
    try {
      await logoutMutation.mutateAsync();
    } catch (error: unknown) {
      if (
        error instanceof TRPCClientError &&
        error.data?.code === "UNAUTHORIZED"
      ) {
        return;
      }
      throw error;
    } finally {
      // A sessão local é encerrada pelo cookie HTTP-only no servidor.
      utils.auth.me.setData(undefined, null);
      await utils.auth.me.invalidate();
    }
  }, [logoutMutation, utils]);

  const state = useMemo(() => {
    localStorage.setItem(
      "manus-runtime-user-info",
      JSON.stringify(meQuery.data)
    );
    return {
      user: meQuery.data ?? null,
      loading: meQuery.isLoading || logoutMutation.isPending,
      error: meQuery.error ?? logoutMutation.error ?? null,
      isAuthenticated: Boolean(meQuery.data),
    };
  }, [
    meQuery.data,
    meQuery.error,
    meQuery.isLoading,
    logoutMutation.error,
    logoutMutation.isPending,
  ]);


  return {
    ...state,
    refresh: () => meQuery.refetch(),
    logout,
  };
}

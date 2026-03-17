import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { createSyncEngine, createUseCases } from "@atodolist/core";
import { createAuthPort, createNetworkPort, createRemoteSyncPort, clockPort, localStorePort } from "./ports";
import { createSupabaseClient } from "./supabase";

const supabase = createSupabaseClient();

const auth = createAuthPort(supabase);
const remote = createRemoteSyncPort(supabase);
const network = createNetworkPort();

export const usecases = createUseCases({ auth, local: localStorePort, remote, clock: clockPort });
export const syncEngine = createSyncEngine({ auth, remote, local: localStorePort, network, clock: clockPort });

type AppContextValue = {
  userId: string | null;
  refreshAuth(): Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);

  async function refreshAuth() {
    setUserId(await auth.getUserId());
  }

  useEffect(() => {
    refreshAuth();
    const unsub = auth.onAuthStateChanged?.(() => {
      refreshAuth();
    });
    return () => unsub?.();
  }, []);

  useEffect(() => {
    const unsub = network.onOnline(() => {
      syncEngine.syncNow().catch(() => {});
    });
    return () => unsub();
  }, []);

  const value = useMemo(() => ({ userId, refreshAuth }), [userId]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("AppProvider missing");
  return ctx;
}

export { supabase };


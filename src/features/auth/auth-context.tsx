import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { clearAllDrafts } from "@/lib/drafts";

type AuthState = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const userId = useRef<string | null | undefined>(undefined);
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setLoading(false);
      // Supabase repeats SIGNED_IN whenever the tab regains focus. Only a different account
      // may clear the cache; otherwise switching tabs would reload the page under the user.
      const next = s?.user.id ?? null;
      const changed = userId.current !== undefined && userId.current !== next;
      userId.current = next;
      if (changed) qc.clear();
      if (changed || event === "USER_UPDATED") void router.invalidate();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, qc]);

  const signOut = async () => {
    clearAllDrafts();
    const { error } = await supabase.auth.signOut();
    // If the server is unreachable, still end the session on this device.
    if (error) await supabase.auth.signOut({ scope: "local" });
    await router.navigate({ to: "/" });
  };

  return (
    <Ctx.Provider value={{ user: session?.user ?? null, session, loading, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);

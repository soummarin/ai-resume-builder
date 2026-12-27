import { useLocation } from "@tanstack/react-router";
import { useAuth } from "@/features/auth/auth-context";
import type { ReactNode } from "react";

export function useWorkspaceNavigation() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  return Boolean(user) && pathname !== "/" && pathname !== "/auth" && !pathname.startsWith("/p/");
}

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  const workspace = useWorkspaceNavigation();
  return (
    <div className={workspace ? "min-h-screen min-w-0 lg:pl-64" : "min-h-screen min-w-0"}>
      {children}
    </div>
  );
}

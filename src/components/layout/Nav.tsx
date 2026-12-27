import { Link } from "@tanstack/react-router";
import {
  LogOut,
  LayoutDashboard,
  Menu,
  X,
  FileText,
  Target,
  Briefcase,
  GraduationCap,
  KanbanSquare,
  BarChart3,
  Settings,
  Mail,
  MessageSquare,
  Globe,
  ArrowRight,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/features/auth/auth-context";
import { Button } from "@/components/ui/button";
import { useWorkspaceNavigation } from "./WorkspaceFrame";
import { Logo } from "@/components/brand/Logo";

const workspaceLinks = [
  { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { to: "/resume", label: "Resume Studio", icon: FileText },
  { to: "/ats", label: "ATS Analyzer", icon: Target },
  { to: "/job-matching", label: "Job Matching", icon: Briefcase },
  { to: "/skills", label: "Skills Analysis", icon: GraduationCap },
  { to: "/applications", label: "Applications Tracker", icon: KanbanSquare },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/cover-letter", label: "Cover Letters", icon: Mail },
  { to: "/interview", label: "Interview Practice", icon: MessageSquare },
  { to: "/portfolio", label: "Portfolio", icon: Globe },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export function Nav() {
  const { user, signOut } = useAuth();
  const workspace = useWorkspaceNavigation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const brand = (
    <Link
      to="/"
      onClick={() => setMobileOpen(false)}
      aria-label="CareerForge home"
      className="flex shrink-0 items-center"
    >
      <Logo />
    </Link>
  );
  const links = (
    <nav aria-label="Workspace" className="flex flex-col gap-1">
      {workspaceLinks.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          activeProps={{ className: "bg-secondary text-primary" }}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {label}
        </Link>
      ))}
    </nav>
  );
  if (workspace)
    return (
      <>
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-card px-4 py-5 lg:flex">
          <div className="mb-7 px-1">{brand}</div>
          <p className="mb-3 px-3 text-[11px] uppercase tracking-widest text-muted-foreground">
            Workspace
          </p>
          <div className="min-h-0 flex-1 overflow-y-auto">{links}</div>
          <div className="mt-5 border-t border-border pt-4">
            <p className="truncate px-3 text-xs text-muted-foreground">{user?.email}</p>
            <div className="mt-3 flex items-center justify-between px-3">
              <span className="text-xs text-primary">Free workspace</span>
              <Button
                variant="ghost"
                size="icon"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => void signOut()}
              >
                <LogOut />
              </Button>
            </div>
          </div>
        </aside>
        <header className="sticky top-0 z-40 border-b border-border bg-background px-4 lg:hidden">
          <div className="flex min-h-18 items-center justify-between gap-3">
            {brand}
            <Button
              variant="ghost"
              size="icon"
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              {mobileOpen ? <X /> : <Menu />}
            </Button>
          </div>
          {mobileOpen && (
            <div className="max-h-[75dvh] overflow-y-auto border-t border-border py-4">
              {links}
              <Button
                variant="ghost"
                className="mt-3 w-full justify-start"
                onClick={() => void signOut()}
              >
                <LogOut />
                Sign out
              </Button>
            </div>
          )}
        </header>
      </>
    );
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex min-h-20 max-w-6xl items-center justify-between gap-3 px-4">
        {brand}
        <nav
          aria-label="Product"
          className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
        >
          <Link to="/resume" className="hover:text-foreground">
            Resume Studio
          </Link>
          <Link to="/ats" className="hover:text-foreground">
            ATS Analyzer
          </Link>
          <Link to="/cover-letter" className="hover:text-foreground">
            Cover Letters
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild className="hidden sm:inline-flex">
            <Link to={user ? "/dashboard" : "/auth"}>
              {user ? "Open workspace" : "Get started"}
              <ArrowRight />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {mobileOpen && (
        <div className="border-t border-border px-4 py-4 md:hidden">
          {links}
          <Button asChild className="mt-4 w-full">
            <Link to={user ? "/dashboard" : "/auth"}>{user ? "Open workspace" : "Sign in"}</Link>
          </Button>
        </div>
      )}
    </header>
  );
}

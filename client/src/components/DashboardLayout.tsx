import { REFERRAL_REWARD } from "@shared/referralReward";
import { NotificationBell } from "./Navbar";
import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { getLoginUrl } from "@/const";
import { useIsMobile } from "@/hooks/useMobile";
import { trpc } from "@/lib/trpc";
import {
  LayoutDashboard, LogOut, PanelLeft, Home, Building2, Building,
  Briefcase, Calculator, UserCircle, HeadphonesIcon, Heart,
  FileText, Sparkles, Shield, ChevronDown, Wrench, BookOpen, Award, Landmark, Rocket, Users, TrendingUp
} from "lucide-react";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from './DashboardLayoutSkeleton';
import { Button } from "./ui/button";
import { LOGO_URL } from "@/lib/brand";
import { canSellProHere } from "@/native/platform";

const coreMenuItems = [
  { icon: LayoutDashboard, label: "Dashboard", path: "/dashboard", group: "main" },
  { icon: Home, label: "My Listings", path: "/my-listings", group: "main" },
  { icon: Building2, label: "Purchase listings", path: "/buyers", group: "main" },
  { icon: Heart, label: "Saved", path: "/saved", group: "main" },
];

const proMenuItems = [
  {icon:Sparkles,label:"Action center",path:"/actions",group:"pro"},
  {icon:UserCircle,label:"Properties & tenants",path:"/crm",group:"pro"},
  {icon:Rocket,label:"Import portfolio",path:"/move-to-keycove",group:"pro"},
  { icon: Building2, label: "Complexes", path: "/complexes", group: "pro" },
  { icon: FileText, label: "Applications", path: "/applications", group: "pro" },
  { icon: Briefcase, label: "Work Orders", path: "/work-orders", group: "pro" },
  { icon: FileText, label: "Lease Agreements", path: "/leases", group: "pro" },
  { icon: Calculator, label: "Accounting", path: "/accounting", group: "pro" },
  { icon: Building, label: "HOA Dues", path: "/hoa", group: "pro" },
  { icon: Landmark, label: "Payouts", path: "/payouts", group: "pro" },
  { icon: FileText, label: "Contractor 1099s", path: "/contractor-1099", group: "pro" },

];

const directoryMenuItems = [
  { icon: Wrench, label: "Contractors", path: "/contractors", group: "directory" },
  { icon: Award, label: "Creme Agents", path: "/agents", group: "directory" },
  { icon: Users, label: "Agent Dashboard", path: "/broker-dashboard", group: "directory" },
];

const supportMenuItems = [
  { icon: Rocket, label: "How to use Keycove", path: "/how-to-use", group: "support" },
  { icon: BookOpen, label: "Pro Guide", path: "/pro-guide", group: "support" },
  { icon: Award, label: "Agent Guide", path: "/agent-guide", group: "support" },
  { icon: HeadphonesIcon, label: "Support", path: "/support", group: "support" },
];

/**
 * Adaptive "next best action" card for the sidebar. Shows the single most
 * valuable step for where the user is: Free → upgrade; Pro without a connected
 * bank → connect to get paid; Pro who hasn't sent their website brief →
 * set up website; otherwise → refer & earn. Never empty, so the space stays useful.
 */
function SidebarNextStep({ isPro }: { isPro: boolean }) {
  const [, navigate] = useLocation();
  const { data: connect } = trpc.marketplace.getStripeConnectStatus.useQuery(undefined, {
    enabled: isPro, staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false,
  });
  const { data: brandBrief, isSuccess: briefLoaded } = trpc.marketplace.getBrandBrief.useQuery(undefined, {
    enabled: isPro, staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false,
  });

  let step: { title: string; desc: string; cta: string; href: string; icon: any; color: string };
  if (!isPro && !canSellProHere()) return null; // no upgrade prompt inside the phone apps
  if (!isPro) {
    step = { title: "Unlock Pro Portal", desc: "Applications, payouts, AI screening & more", cta: "Upgrade — $25/mo", href: "/pricing", icon: Sparkles, color: "#4F46E5" };
  } else if (connect && connect.status !== "active") {
    step = { title: "Get paid", desc: "Connect your bank to collect rent", cta: "Connect bank", href: "/payouts", icon: Landmark, color: "#059669" };
  } else if (briefLoaded && !brandBrief) {
    step = { title: "Set up your website", desc: "Included with Pro — 2-minute brief", cta: "Start", href: "/portal-setup", icon: Sparkles, color: "#D97706" };
  } else {
    step = { title: `Refer & earn ${REFERRAL_REWARD}`, desc: "After their first paid Pro month", cta: "Get your link", href: "/affiliate/signup", icon: TrendingUp, color: "#4F46E5" };
  }

  return (
    <div className="mx-3 mt-3 mb-1 p-3 rounded-xl border shrink-0" style={{ borderColor: `${step.color}26`, background: `${step.color}0f` }}>
      <div className="flex items-center gap-1.5 mb-0.5">
        <step.icon className="h-3.5 w-3.5" style={{ color: step.color }} />
        <p className="text-xs font-semibold text-foreground">{step.title}</p>
      </div>
      <p className="text-[11px] text-muted-foreground mb-2">{step.desc}</p>
      <button
        onClick={() => navigate(step.href)}
        className="w-full text-xs font-semibold py-1.5 px-3 rounded-lg text-white transition-opacity hover:opacity-90 flex items-center justify-center gap-1.5"
        style={{ background: step.color }}
      >
        {step.cta}
      </button>
    </div>
  );
}

const SIDEBAR_WIDTH_KEY = "sidebar-width";
const DEFAULT_WIDTH = 260;
const MIN_WIDTH = 200;
const MAX_WIDTH = 400;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    return saved ? parseInt(saved, 10) : DEFAULT_WIDTH;
  });
  const { loading, user } = useAuth();

  useEffect(() => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, sidebarWidth.toString());
  }, [sidebarWidth]);

  // No more `dark` wrappers — the ThemeProvider drives theme selection
  // from <App /> (defaultTheme="light"). Forcing dark here used to
  // override the provider on every dashboard page, leaving the entire
  // logged-in product stuck on a near-black background regardless of
  // user preference.
  if (loading) return <DashboardLayoutSkeleton />;

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center gap-6 p-8 max-w-sm w-full text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
            <LayoutDashboard className="h-7 w-7 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Sign in to continue</h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Access to this dashboard requires authentication.
            </p>
          </div>
          <Button
            onClick={() => { window.location.href = getLoginUrl(); }}
            className="w-full bg-[#4F46E5] hover:bg-[#4338CA] text-white font-semibold"
            size="lg"
          >
            Sign In
          </Button>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}>
      <DashboardLayoutContent setSidebarWidth={setSidebarWidth}>
        {children}
      </DashboardLayoutContent>
    </SidebarProvider>
  );
}

function DashboardLayoutContent({
  children,
  setSidebarWidth,
}: {
  children: React.ReactNode;
  setSidebarWidth: (width: number) => void;
}) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const { state, toggleSidebar, setOpenMobile } = useSidebar();
  const isCollapsed = state === "collapsed";
  const [search,setSearch]=useState("");
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  useEffect(()=>{setOpenMobile(false);setSearch("")},[location,setOpenMobile]);

  const { data: me } = trpc.auth.me.useQuery(undefined, { enabled: !!user });
  const tier = (me as any)?.tier as "free" | "paid" | undefined;
  const role = (me as any)?.role as "user" | "admin" | undefined;
  const isPro = tier === "paid";
  const isAdmin = role === "admin";

  const activeMenuItem = [...coreMenuItems, ...proMenuItems, ...supportMenuItems]
    .find(item => item.path === location);

  useEffect(() => {
    if (isCollapsed) setIsResizing(false);
  }, [isCollapsed]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      const sidebarLeft = sidebarRef.current?.getBoundingClientRect().left ?? 0;
      const newWidth = e.clientX - sidebarLeft;
      if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) setSidebarWidth(newWidth);
    };
    const handleMouseUp = () => setIsResizing(false);

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing, setSidebarWidth]);

  const NavItem = ({ item }: { item: typeof coreMenuItems[0] }) => {
    const isActive = location === item.path;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          isActive={isActive}
          onClick={() => setLocation(item.path)}
          tooltip={item.label}
          className={`
            h-9 rounded-lg transition-all font-medium text-sm
            ${isActive
              ? "bg-sidebar-accent text-sidebar-primary font-semibold"
              : "text-muted-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent/60"
            }
          `}
        >
          <item.icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#4F46E5]" : ""}`} />
          <span>{item.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const initials = user?.name
    ? user.name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)
    : "U";

  return (
    <>
      <div className="relative" ref={sidebarRef}>
        <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar" disableTransition={isResizing}>

          {/* ── Sidebar Header ── */}
          <SidebarHeader className="h-14 border-b border-sidebar-border">
            <div className="flex items-center gap-3 px-3 h-full">
              <button
                onClick={toggleSidebar}
                className="h-8 w-8 flex items-center justify-center hover:bg-sidebar-accent rounded-lg transition-colors shrink-0"
                aria-label="Toggle sidebar"
              >
                <PanelLeft className="h-4 w-4 text-muted-foreground" />
              </button>
              {!isCollapsed && <a className="text-lg font-bold tracking-tight mr-auto" href="/dashboard">Keycove</a>}
              {!isCollapsed && isPro && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#4F46E5]/15 text-[#4338CA] border border-[#4F46E5]/20 shrink-0">
                  PRO
                </span>
              )}
            </div>
          </SidebarHeader>

          {/* ── Sidebar Content ── */}
          <SidebarContent className="gap-0 py-3">

            {!isCollapsed&&<input aria-label="Search navigation" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a tool…" className="mx-3 mb-3 h-10 rounded-lg border bg-background px-3 text-sm shrink-0"/>}
            {search&&!isCollapsed?<SidebarMenu className="px-2">{[...coreMenuItems,...(isPro?proMenuItems:[]),...directoryMenuItems,...supportMenuItems].filter(t=>(t.label+t.path).toLowerCase().includes(search.toLowerCase())).map(item=><NavItem key={item.path} item={item}/>)}<button onClick={()=>setSearch("")} className="text-xs mt-4">Show all tools</button></SidebarMenu>:<>
            <SidebarMenu className="px-2 gap-0.5 shrink-0">
              {coreMenuItems.map(item => <NavItem key={item.path} item={item} />)}
            </SidebarMenu>

            {/* Pro tools section */}
            {!isCollapsed && (
              <div className="px-4 pt-4 pb-1 shrink-0">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60">
                  {isPro ? "Pro Tools" : "Pro Tools"}
                </p>
              </div>
            )}
            {isCollapsed && <div className="h-3" />}

            <SidebarMenu className="px-2 gap-0.5 shrink-0">
              {proMenuItems.map(item => {
                if (!isPro) {
                  // Show locked items for free users
                  return (
                    <SidebarMenuItem key={item.path}>
                      <SidebarMenuButton
                        onClick={() => setLocation("/pricing")}
                        tooltip={`${item.label} — Pro only`}
                        className="h-9 rounded-lg text-muted-foreground/50 hover:text-muted-foreground hover:bg-sidebar-accent/40 transition-all"
                      >
                        <item.icon className="h-4 w-4 shrink-0 opacity-50" />
                        <span className="opacity-50">{item.label}</span>
                        {!isCollapsed && (
                          <Sparkles className="h-3 w-3 ml-auto text-[#4F46E5]/60 shrink-0" />
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                }
                return <NavItem key={item.path} item={item} />;
              })}
            </SidebarMenu>

            {/* Admin section */}
            {isAdmin && (
              <>
                {!isCollapsed && (
                  <div className="px-4 pt-4 pb-1 shrink-0">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-500/70">
                      Admin
                    </p>
                  </div>
                )}
                <SidebarMenu className="px-2 gap-0.5 shrink-0">
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={location === "/admin"}
                      onClick={() => setLocation("/admin")}
                      tooltip="Admin Panel"
                      className={`h-9 rounded-lg transition-all font-medium text-sm ${location === "/admin" ? "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400" : "text-amber-600/70 hover:text-amber-700 hover:bg-amber-50/60 dark:hover:bg-amber-950/40"}`}
                    >
                      <Shield className="h-4 w-4 shrink-0" />
                      <span>Admin Panel</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </>
            )}

            {/* Directory section */}
            {!isCollapsed && (
              <div className="px-4 pt-4 pb-1 shrink-0">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60">
                  Directory
                </p>
              </div>
            )}
            {isCollapsed && <div className="h-3" />}
            <SidebarMenu className="px-2 gap-0.5 shrink-0">
              {directoryMenuItems.map(item => <NavItem key={item.path} item={item} />)}
            </SidebarMenu>

            {/* Support — sits right under Directory (no big gap) */}
            <div className="mt-1 shrink-0">
              <SidebarMenu className="px-2 gap-0.5 shrink-0">
                {supportMenuItems.map(item => <NavItem key={item.path} item={item} />)}
              </SidebarMenu>
            </div>

            {/* Adaptive "next step" card — one high-value action per user state */}
            {!isCollapsed && <SidebarNextStep isPro={isPro} />}

            {/* Brand logo pinned to the very bottom (mt-auto absorbs the space) */}
            {!isCollapsed && (
              <div className="mt-auto flex items-center justify-center px-3 pt-4 pb-2">
                <img
                  src={LOGO_URL}
                  alt="Keycove"
                  className="h-10 w-auto opacity-90"
                  onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
              </div>
            )}
          </>}</SidebarContent>

          {/* ── Sidebar Footer ── */}
          <SidebarFooter className="p-2 border-t border-sidebar-border">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-sidebar-accent transition-colors w-full text-left">
                  <Avatar className="h-8 w-8 border border-sidebar-border shrink-0">
                    <AvatarFallback className="text-xs font-bold bg-primary text-primary-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  {!isCollapsed && (
                    <>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-sidebar-foreground truncate leading-none">
                          {user?.name || "Account"}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {isPro ? "Pro Landlord" : "Free Plan"}
                        </p>
                      </div>
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" side="top" className="w-52 mb-1">
                <div className="px-3 py-2 border-b border-border">
                  <p className="text-sm font-semibold text-foreground truncate">{user?.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={logout}
                  className="cursor-pointer text-destructive focus:text-destructive gap-2"
                >
                  <LogOut className="h-4 w-4" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </Sidebar>

        {/* Resize handle */}
        {!isCollapsed && (
          <div
            className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-[#4F46E5]/30 active:bg-[#4F46E5]/50 transition-colors z-50"
            onMouseDown={() => setIsResizing(true)}
          />
        )}
      </div>

      {/* ── Main content ── */}
      <SidebarInset className="min-w-0">
        {isMobile && (
          <div className="flex border-b border-border h-14 items-center justify-between bg-background/95 px-4 backdrop-blur sticky top-0 z-40">
            <div className="flex items-center gap-3">
              <SidebarTrigger className="h-8 w-8 rounded-lg" />
              <span className="text-sm font-semibold text-foreground">
                {activeMenuItem?.label ?? "Dashboard"}
              </span>
            </div>
            {isPro && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#4F46E5]/10 text-[#4338CA] border border-[#4F46E5]/20">
                PRO
              </span>
            )}
          </div>
        )}
        {isPro&&<nav className="flex items-center gap-4 bg-white px-4 md:px-8 py-3 text-sm border-b overflow-auto whitespace-nowrap" aria-label="Quick actions"><NotificationBell/>{[["/pro","Pro Portal"],["/actions","Action center"],["/crm","Tenants"],["/leases","Leases"],["/work-orders","Repairs"],["/payouts","Payouts"]].map(([path,label])=><button onClick={()=>setLocation(path)} key={path} className={"flex gap-2 items-center font-semibold "+(path===location?"text-indigo-700":"text-slate-600 hover:text-indigo-600")}>{path==="/actions"&&<Sparkles size={15}/>} {label}</button>)}</nav>}
        <main className="kc-workspace flex-1 min-h-screen bg-slate-50">
          <div className="p-3 sm:p-5 md:p-7 max-w-[1440px] mx-auto">
            {children}
          </div>
        </main>
      </SidebarInset>
    </>
  );
}

"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Menu, LogOut, User, Users, Home, Compass, UserPlus, CreditCard, ChevronRight, Inbox } from "@/components/icons";
import { cn } from "@/lib/utils";
import Logo from "./logo";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/theme-toggle";
import { useAuth } from "@/contexts/auth-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

const LabHeaderBridge = dynamic(() => import("./lab-header-bridge"), {
  ssr: false,
  loading: () => null,
});

const Header = () => {
  const [scrolled, setScrolled] = useState(false);
  const [labState, setLabState] = useState({
    isEditing: false,
    hasItineraryToolbar: false,
  });
  const pathname = usePathname();
  const { user, loading, signOut } = useAuth();
  const handleLabStateChange = useCallback(
    (next: { isEditing: boolean; hasItineraryToolbar: boolean }) => {
      setLabState((prev) =>
        prev.isEditing === next.isEditing &&
        prev.hasItineraryToolbar === next.hasItineraryToolbar
          ? prev
          : next
      );
    },
    []
  );

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navItems = [
    { name: "Home", url: "/", icon: Home },
    { name: "The Lab", url: "/the-lab", icon: Compass },
    { name: "Leads", url: "/leads", icon: Inbox },
    { name: "CRM", url: "/crm", icon: Users },
    { name: "Pricing", url: "/pricing", icon: CreditCard },
  ];

  const isTheLabPage = pathname === '/the-lab' || (pathname ? pathname.startsWith('/the-lab') : false);
  const shouldBlurNavbar = isTheLabPage && labState.isEditing;
  const shouldHideNavbar = isTheLabPage && labState.hasItineraryToolbar && scrolled;

  return (
    <nav className={cn(
      "fixed top-0 w-full z-50 backdrop-blur-md sm:backdrop-blur-xl",
      scrolled 
        ? "bg-[#EFECE5]/95 dark:bg-[#020305]/95 border-b border-slate-200 dark:border-white/10 shadow-sm" 
        : "bg-[#EFECE5]/90 dark:bg-[#020305]/88 border-b border-slate-200/80 dark:border-white/5",
      shouldBlurNavbar && "blur-[1px] opacity-40 pointer-events-none",
      shouldHideNavbar && "-translate-y-full opacity-0 pointer-events-none"
    )}>
      {isTheLabPage && <LabHeaderBridge onStateChange={handleLabStateChange} />}
      <div className="flex justify-between items-center px-4 sm:px-8 py-3 sm:py-4 max-w-7xl mx-auto">
        <Logo />
        
        <div className="hidden md:flex space-x-10 items-center">
          {navItems.map((item) => (
            <Link 
              key={item.name}
              className={cn(
                "text-sm tracking-tight transition-colors font-medium",
                pathname === item.url || (item.url !== "/" && pathname.startsWith(item.url))
                  ? "text-primary font-bold"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              )} 
              href={item.url}
            >
              {item.name}
            </Link>
          ))}
        </div>

        <div className="flex items-center justify-end space-x-3 sm:space-x-4">
          <ThemeToggle />
          {loading ? (
            <div aria-hidden="true" className="h-9 w-[132px] sm:w-[152px]" />
          ) : (
            <>
              {user ? (
                <>
                  <div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-medium hover:text-slate-900 dark:hover:text-white transition-colors flex items-center gap-1.5 px-2.5 sm:px-0 py-1.5 sm:py-0 bg-slate-100 dark:bg-white/5 sm:bg-transparent rounded-xl sm:rounded-none border border-slate-200 dark:border-white/10 sm:border-none">
                          <User className="w-4 h-4 text-purple-500 dark:text-purple-400 sm:text-slate-600 sm:dark:text-slate-300" />
                          <span>Account</span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-white dark:bg-[#0A0A0B] border-slate-200 dark:border-white/10 w-56">
                        <div className="px-2 py-1.5">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{user.email}</p>
                          <p className="text-xs text-slate-600 dark:text-slate-400">Logged in</p>
                        </div>
                        <DropdownMenuSeparator className="bg-slate-200 dark:bg-white/10" />
                        <DropdownMenuItem asChild>
                          <Link href="/profile" className="cursor-pointer text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 focus:bg-slate-200 dark:hover:bg-white/5 dark:focus:bg-white/5">
                            <User className="w-4 h-4 mr-2 text-purple-500 dark:text-purple-400" /> Profile & Account
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href="/clients" className="cursor-pointer text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 focus:bg-slate-200 dark:hover:bg-white/5 dark:focus:bg-white/5">
                            <Users className="w-4 h-4 mr-2 text-blue-500 dark:text-blue-400" /> Clients
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="bg-slate-200 dark:bg-white/10" />
                        <DropdownMenuItem onClick={signOut} className="cursor-pointer text-red-500 dark:text-red-400 focus:bg-red-500/10 focus:text-red-500">
                          <LogOut className="w-4 h-4 mr-2" /> Sign Out
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {/* Mobile Menu */}
                  <div className="md:hidden">
                    <Sheet>
                      <SheetTrigger asChild>
                        <button className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all">
                          <Menu className="h-5 w-5" />
                        </button>
                      </SheetTrigger>
                      <SheetContent side="right" className="bg-white/98 dark:bg-[#020305]/98 backdrop-blur-md border-l border-slate-200 dark:border-white/10 p-0 w-72 flex flex-col">
                        <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                        <SheetDescription className="sr-only">Main navigation and account options</SheetDescription>
                        <div className="flex flex-col h-full">
                          <div className="p-6 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                            <Logo />
                          </div>
                          <nav className="flex-grow flex flex-col space-y-2 p-4">
                            {navItems.map((item) => {
                              const isActive = pathname === item.url || (item.url !== "/" && pathname.startsWith(item.url));
                              return (
                                <Link 
                                  key={item.name}
                                  href={item.url} 
                                  className={cn(
                                    "group px-4 py-3 rounded-2xl border border-transparent transition-all duration-300 flex items-center justify-between text-[15px] font-semibold",
                                    isActive
                                      ? "bg-primary/10 border-primary/20 text-primary shadow-md shadow-primary/5"
                                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 hover:border-slate-200 dark:hover:border-white/5"
                                  )}
                                >
                                  <div className="flex items-center gap-3.5">
                                    <item.icon className={cn(
                                      "w-5 h-5 transition-transform duration-300 group-hover:scale-110",
                                      isActive ? "text-primary" : "text-slate-600 dark:text-slate-400 group-hover:text-primary"
                                    )} />
                                    <span>{item.name}</span>
                                  </div>
                                  <ChevronRight className="w-4 h-4 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-primary" />
                                </Link>
                              );
                            })}
                          </nav>
                          <div className="p-5 border-t border-slate-200 dark:border-white/5 space-y-4 bg-slate-50/50 dark:bg-white/[0.01]">
                            <Link href="/profile" className="flex items-center gap-3 group/user hover:bg-slate-100 dark:hover:bg-white/5 p-2 -mx-2 rounded-xl transition-colors">
                              <div className="w-10 h-10 rounded-full bg-primary/20 border border-primary/20 flex items-center justify-center font-black text-xs text-primary dark:text-white shadow-inner shrink-0">
                                {user?.email ? user.email.slice(0, 2).toUpperCase() : "U"}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-[8px] text-slate-500 font-bold uppercase tracking-wider mb-0.5 flex items-center justify-between">
                                  <span>Signed In</span>
                                  <span className="text-purple-500 dark:text-purple-400 group-hover/user:underline">View Account &rarr;</span>
                                </p>
                                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user?.email}</p>
                              </div>
                            </Link>
                            <div className="grid grid-cols-2 gap-2">
                              <Link href="/profile" className="w-full">
                                <button className="w-full py-2.5 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/5 transition-all flex items-center justify-center gap-1.5">
                                  <User className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" /> Account
                                </button>
                              </Link>
                              <Link href="/clients" className="w-full">
                                <button className="w-full py-2.5 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/5 transition-all flex items-center justify-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" /> Clients
                                </button>
                              </Link>
                            </div>
                            <button onClick={signOut} className="w-full py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 dark:text-red-400 rounded-xl text-xs font-bold border border-red-500/20 transition-all flex items-center justify-center gap-2">
                              <LogOut className="w-3.5 h-3.5" /> Sign Out
                            </button>
                          </div>
                        </div>
                      </SheetContent>
                    </Sheet>
                  </div>
                </>
              ) : (
                <>
                  <Link href="/auth/login" prefetch={false} className="hidden sm:block">
                    <button className="text-slate-700 dark:text-slate-300 text-sm font-medium hover:text-slate-900 dark:hover:text-white transition-colors">
                      Sign In
                    </button>
                  </Link>
                  <Link href="/auth/signup" prefetch={false}>
                    <button className="bg-primary text-white px-5 sm:px-7 py-2 sm:py-2.5 rounded-full text-xs sm:text-sm font-extrabold glow-button transform hover:scale-105 active:scale-95 transition-all">
                      Sign Up
                    </button>
                  </Link>
                  {/* Mobile Menu */}
                  <div className="md:hidden">
                    <Sheet>
                      <SheetTrigger asChild>
                        <button className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all">
                          <Menu className="h-5 w-5" />
                        </button>
                      </SheetTrigger>
                      <SheetContent side="right" className="bg-white/98 dark:bg-[#020305]/98 backdrop-blur-md border-l border-slate-200 dark:border-white/10 p-0 w-72 flex flex-col">
                        <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
                        <SheetDescription className="sr-only">Site navigation links</SheetDescription>
                        <div className="flex flex-col h-full">
                          <div className="p-6 border-b border-slate-200 dark:border-white/5">
                            <Logo />
                          </div>
                          <nav className="flex-grow flex flex-col space-y-2 p-4">
                            {navItems.map((item) => {
                              const isActive = pathname === item.url || (item.url !== "/" && pathname.startsWith(item.url));
                              return (
                                <Link 
                                  key={item.name}
                                  href={item.url} 
                                  className={cn(
                                    "group px-4 py-3 rounded-2xl border border-transparent transition-all duration-300 flex items-center justify-between text-[15px] font-semibold",
                                    isActive
                                      ? "bg-primary/10 border-primary/20 text-primary shadow-md shadow-primary/5"
                                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 hover:border-slate-200 dark:hover:border-white/5"
                                  )}
                                >
                                  <div className="flex items-center gap-3.5">
                                    <item.icon className={cn(
                                      "w-5 h-5 transition-transform duration-300 group-hover:scale-110",
                                      isActive ? "text-primary" : "text-slate-600 dark:text-slate-400 group-hover:text-primary"
                                    )} />
                                    <span>{item.name}</span>
                                  </div>
                                  <ChevronRight className="w-4 h-4 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-primary" />
                                </Link>
                              );
                            })}
                          </nav>
                          <div className="p-5 border-t border-slate-200 dark:border-white/5 space-y-3 bg-slate-50/50 dark:bg-white/[0.01]">
                            <Link href="/auth/login" prefetch={false} className="block w-full">
                              <button className="w-full py-3 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl text-xs font-bold text-slate-800 dark:text-white border border-slate-200 dark:border-white/10 transition-all flex items-center justify-center gap-2">
                                <User className="w-4 h-4 text-slate-600 dark:text-slate-400" /> Sign In
                              </button>
                            </Link>
                            <Link href="/auth/signup" prefetch={false} className="block w-full">
                              <button className="w-full py-3 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black glow-button transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(var(--primary),0.3)]">
                                <UserPlus className="w-4 h-4 text-white" /> Sign Up
                              </button>
                            </Link>
                          </div>
                        </div>
                      </SheetContent>
                    </Sheet>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Header;

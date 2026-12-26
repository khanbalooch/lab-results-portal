"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { FlaskConical, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { api, type User } from "@/lib/api";
import { navigation } from "@/lib/navigation";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSuccess: () => window.location.assign("/login"),
  });

  const pages = user ? navigation[user.role] : [];
  const allowed = pages.some((page) => page.href === pathname);
  useEffect(() => {
    if (user && !allowed) router.replace(navigation[user.role][0].href);
  }, [user, allowed, router]);

  if (!user || !allowed) return null;

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex items-center gap-2 p-2 font-medium">
            <FlaskConical className="size-4 text-primary" aria-hidden />
            Lab Results Portal
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {pages.map(({ href, label, icon: Icon }) => (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton
                      isActive={href === pathname}
                      render={<Link href={href} />}
                    >
                      <Icon aria-hidden />
                      {label}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="px-2 text-sm">
            <p className="font-medium">{user.displayName}</p>
            <p className="text-muted-foreground">
              {user.role === "DOCTOR" ? "Doctor" : "Lab Staff"}
            </p>
          </div>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={() => logout.mutate()}>
                <LogOut aria-hidden />
                Sign out
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <SidebarTrigger className="m-2 md:hidden" />
        <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Users,
  Mail,
  Inbox,
  LayoutDashboard,
  Calendar,
  Settings,
  Database,
  History,
  Building2,
  Globe,
} from "lucide-react";

const navigation = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Leads", href: "/leads", icon: Users },
  { name: "Sequences", href: "/sequences", icon: Mail },
  { name: "Inbox", href: "/inbox", icon: Inbox },
  { name: "CRM Sync", href: "/crm", icon: Database },
  { name: "Meetings", href: "/meetings", icon: Calendar },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <div className="flex h-full w-64 flex-col bg-white border-r">
      {/* Logo */}
      <div className="flex h-16 items-center px-6 border-b">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-peach-400 to-peach-600 flex items-center justify-center">
            <span className="text-white font-bold text-sm">P</span>
          </div>
          <span className="font-semibold text-lg">Peach SDR</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-4 space-y-1">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
                isActive
                  ? "bg-peach-50 text-peach-600"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>

      {/* Footer - Settings */}
      <div className="border-t p-4 space-y-1">
        <Link
          href="/settings/company"
          className={cn(
            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
            pathname === "/settings/company"
              ? "bg-peach-50 text-peach-600"
              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          )}
        >
          <Building2 className="h-5 w-5" />
          Company Setup
        </Link>
        <Link
          href="/settings/domains"
          className={cn(
            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
            pathname === "/settings/domains"
              ? "bg-peach-50 text-peach-600"
              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          )}
        >
          <Globe className="h-5 w-5" />
          Sending Domains
        </Link>
        <Link
          href="/settings"
          className={cn(
            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
            pathname === "/settings"
              ? "bg-peach-50 text-peach-600"
              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          )}
        >
          <Settings className="h-5 w-5" />
          Email Settings
        </Link>
        <Link
          href="/settings/notion"
          className={cn(
            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
            pathname === "/settings/notion"
              ? "bg-peach-50 text-peach-600"
              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          )}
        >
          <Database className="h-5 w-5" />
          Notion CRM
        </Link>
        <Link
          href="/settings/email-history"
          className={cn(
            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors",
            pathname === "/settings/email-history"
              ? "bg-peach-50 text-peach-600"
              : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
          )}
        >
          <History className="h-5 w-5" />
          Email History
        </Link>
      </div>
    </div>
  );
}

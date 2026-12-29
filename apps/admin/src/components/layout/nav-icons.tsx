"use client";

import React from "react";
import {
  Award,
  BarChart3,
  Building2,
  CalendarDays,
  FileCheck2,
  GraduationCap,
  Image as ImageIcon,
  LayoutDashboard,
  Mail,
  MessageCircle,
  Network,
  PanelsTopLeft,
  Rocket,
  ScrollText,
  Settings,
  Ticket,
  ToggleRight,
  UserCheck,
  UserPlus,
} from "lucide-react";
import type { NavIconKey } from "@/lib/config/navigation";

export const NAV_ICON_COMPONENTS: Record<
  NavIconKey,
  React.ComponentType<{ className?: string }>
> = {
  dashboard: LayoutDashboard,
  students: GraduationCap,
  departments: Building2,
  principals: UserCheck,
  projects: FileCheck2,
  reports: BarChart3,
  logs: ScrollText,
  email: Mail,
  tickets: Ticket,
  organizations: Network,
  events: CalendarDays,
  settings: Settings,
  certificates: Award,
  access: ToggleRight,
  applications: UserPlus,
  branding: ImageIcon,
  landing: PanelsTopLeft,
  assistant: MessageCircle,
  launch: Rocket,
};

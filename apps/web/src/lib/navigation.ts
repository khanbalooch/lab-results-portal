import { ClipboardList, FileUp, type LucideIcon, Stethoscope } from "lucide-react";
import type { Role } from "@/lib/api";

/** Pages for each role; the first is its home page. The API enforces access. */
export const navigation: Record<
  Role,
  { href: string; label: string; icon: LucideIcon }[]
> = {
  DOCTOR: [{ href: "/results", label: "Results", icon: Stethoscope }],
  LAB_STAFF: [
    { href: "/import", label: "Import files", icon: FileUp },
    { href: "/review-list", label: "Review list", icon: ClipboardList },
  ],
};

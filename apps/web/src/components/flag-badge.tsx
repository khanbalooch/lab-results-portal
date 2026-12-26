import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Flag } from "@/lib/api";

const styles = {
  critical: { variant: "critical", label: "Critical" },
  abnormal: { variant: "warning", label: "Abnormal" },
  normal: { variant: "outline", label: "Normal" },
} as const;

/** The word is always shown: colour alone must not carry the meaning. */
export function FlagBadge({ flag }: { flag: Flag }) {
  return (
    <Badge variant={styles[flag].variant}>
      {flag === "critical" && <TriangleAlert aria-hidden />}
      {styles[flag].label}
    </Badge>
  );
}

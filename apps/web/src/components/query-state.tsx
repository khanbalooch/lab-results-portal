import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

/** Shows loading and failure. A failed load must never look like an empty list. */
export function QueryState({ error }: { error: Error | null }) {
  if (!error) {
    return (
      <div className="space-y-2" role="status" aria-label="Loading">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden />
      <AlertTitle>This list could not be loaded</AlertTitle>
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  );
}

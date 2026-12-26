"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { FlagBadge } from "@/components/flag-badge";
import { QueryState } from "@/components/query-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { api, type Result } from "@/lib/api";
import {
  formatDate,
  formatNhsNumber,
  formatRange,
  formatUnit,
  formatValue,
} from "@/lib/format";

function warningsFor(result: Result): string[] {
  const warnings = [];
  if (result.identityConflict) {
    warnings.push(
      "Another record used this NHS number with a different name or date of birth. Confirm the patient's identity.",
    );
  }
  if (result.versionConflict) {
    warnings.push(
      "The lab sent this result again with different content. Lab Staff are checking which one is correct.",
    );
  }
  if (result.heldForPatient > 0) {
    warnings.push(
      `Lab Staff are checking ${result.heldForPatient} other ${result.heldForPatient === 1 ? "record" : "records"} for this patient.`,
    );
  }
  if (result.labFlagDisagrees) {
    warnings.push(
      `The lab marked this result "${result.labFlag}", which does not match the clinic's reference range.`,
    );
  }
  return warnings;
}

export function ResultSheet({
  resultId,
  onClose,
}: {
  resultId: number | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={resultId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {resultId !== null && <Details key={resultId} id={resultId} />}
      </SheetContent>
    </Sheet>
  );
}

function Details({ id }: { id: number }) {
  const queryClient = useQueryClient();
  const { data: result, error } = useQuery({
    queryKey: ["result", id],
    queryFn: () => api<Result>(`/results/${id}`),
    staleTime: 0,
  });
  const review = useMutation({
    mutationFn: () => api<Result>(`/results/${id}/review`, { method: "POST" }),
    onSuccess: () => toast.success("Marked as reviewed."),
    onError: (failure) => toast.error(failure.message),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["result", id] });
      queryClient.invalidateQueries({ queryKey: ["results"] });
    },
  });

  if (!result) {
    return (
      <>
        <SheetHeader>
          <SheetTitle>Result</SheetTitle>
          <SheetDescription>Loading the result.</SheetDescription>
        </SheetHeader>
        <div className="px-4">
          <QueryState error={error} />
        </div>
      </>
    );
  }

  const warnings = warningsFor(result);
  const rows = [
    ["Date of birth", formatDate(result.dateOfBirth)],
    ["NHS number", formatNhsNumber(result.nhsNumber)],
    ["Normal range", `${formatRange(result.normalRange)} ${formatUnit(result.unit)}`],
    ["Collected", formatDate(result.collectedAt)],
    ["As sent by the lab", `${result.originalValue} ${result.originalUnit}`],
    ["Source", `Lab ${result.lab}, ${result.sourceId}`],
  ];

  return (
    <>
      <SheetHeader>
        <SheetTitle>{result.patientName}</SheetTitle>
        <SheetDescription>{result.testName}</SheetDescription>
      </SheetHeader>
      <div className="space-y-6 px-4 pb-6">
        <div className="flex items-center gap-3">
          <p className="text-2xl font-semibold tabular-nums">
            {formatValue(result)}
          </p>
          <FlagBadge flag={result.flag} />
        </div>
        {warnings.length > 0 && (
          <Alert variant="warning">
            <TriangleAlert aria-hidden />
            <AlertTitle>Check before you review</AlertTitle>
            <AlertDescription>
              {warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </AlertDescription>
          </Alert>
        )}
        <Table>
          <TableBody>
            {rows.map(([name, value]) => (
              <TableRow key={name}>
                <TableCell className="text-muted-foreground">{name}</TableCell>
                <TableCell>{value}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {result.reviewedAt ? (
          <Alert>
            <CircleCheck aria-hidden />
            <AlertTitle>Reviewed by {result.reviewedBy}</AlertTitle>
            <AlertDescription>{formatDate(result.reviewedAt)}</AlertDescription>
          </Alert>
        ) : (
          <Button
            className="w-full"
            disabled={review.isPending}
            onClick={() => review.mutate()}
          >
            Mark as reviewed
          </Button>
        )}
      </div>
    </>
  );
}

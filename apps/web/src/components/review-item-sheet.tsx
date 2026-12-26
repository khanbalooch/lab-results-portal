"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api, type ReviewItem } from "@/lib/api";
import { formatDate } from "@/lib/format";

/** { patient: { name: "x" } } becomes [["patient › name", "x"]]. */
function flatten(value: unknown, path: string[] = []): [string, string][] {
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) =>
      flatten(child, [...path, key]),
    );
  }
  return [[path.join(" › "), value === null ? "null" : String(value)]];
}

export function ReviewItemSheet({
  item,
  onClose,
}: {
  item: ReviewItem | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        {item && <Details key={item.id} item={item} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Details({ item, onClose }: { item: ReviewItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const close = useMutation({
    mutationFn: (form: FormData) =>
      api(`/review-items/${item.id}/close`, {
        method: "POST",
        body: { note: form.get("note") },
      }),
    onSuccess: () => {
      toast.success("Record closed.");
      onClose();
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["review-items"] }),
  });

  return (
    <>
      <SheetHeader>
        <SheetTitle>Record {item.sourceId || "without ID"}</SheetTitle>
        <SheetDescription>
          Lab {item.lab}, {item.filename}, {item.position}
        </SheetDescription>
      </SheetHeader>
      <div className="space-y-6 px-4 pb-6">
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <AlertTitle>
            {item.mayBeCritical
              ? "Not imported. This result may be critical."
              : "Not imported"}
          </AlertTitle>
          <AlertDescription>
            {item.issues.map((issue) => (
              <p key={issue.code + issue.message}>{issue.message}</p>
            ))}
          </AlertDescription>
        </Alert>
        <section className="space-y-2">
          <h3 className="font-medium">As sent by the lab</h3>
          <Table>
            <TableBody>
              {flatten(item.original).map(([name, value]) => (
                <TableRow key={name}>
                  <TableCell className="text-muted-foreground">
                    {name}
                  </TableCell>
                  <TableCell className="break-all whitespace-pre-wrap">
                    {value || "(empty)"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
        {item.closedAt ? (
          <section className="space-y-1">
            <h3 className="font-medium">
              Closed by {item.closedBy}, {formatDate(item.closedAt)}
            </h3>
            <p>{item.closedNote}</p>
          </section>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              close.mutate(new FormData(event.currentTarget));
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="note">What was done?</FieldLabel>
                <Textarea
                  id="note"
                  name="note"
                  required
                  minLength={5}
                  maxLength={1000}
                />
                <FieldDescription>
                  Values cannot be edited here. Ask the lab for a corrected file
                  and import it.
                </FieldDescription>
              </Field>
              {close.error && <FieldError>{close.error.message}</FieldError>}
              <Button type="submit" disabled={close.isPending}>
                Close record
              </Button>
            </FieldGroup>
          </form>
        )}
      </div>
    </>
  );
}

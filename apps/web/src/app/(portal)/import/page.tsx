"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, Upload } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Dropzone,
  DropzoneEmptyState,
} from "@/components/kibo-ui/dropzone";
import { PageHeader } from "@/components/page-header";
import { QueryState } from "@/components/query-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, type ImportSummary } from "@/lib/api";
import { formatDate } from "@/lib/format";

type Outcome = { filename: string; summary?: ImportSummary; error?: string };

async function uploadAll(files: File[]): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  // One at a time, so that one bad file does not stop the others.
  for (const file of files) {
    const body = new FormData();
    body.append("file", file);
    try {
      const summary = await api<ImportSummary>("/imports", {
        method: "POST",
        body,
      });
      outcomes.push({ filename: file.name, summary });
    } catch (error) {
      outcomes.push({ filename: file.name, error: (error as Error).message });
    }
  }
  return outcomes;
}

export default function ImportPage() {
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: ["imports"],
    queryFn: () => api<ImportSummary[]>("/imports"),
  });
  const upload = useMutation({
    mutationFn: uploadAll,
    onSettled: () => queryClient.invalidateQueries(),
  });

  return (
    <>
      <PageHeader
        title="Import files"
        description="Upload result files from Lab A, Lab B or Lab C. The lab is recognised from the file's content."
      />
      <Dropzone
        accept={{ "text/csv": [".csv"], "application/json": [".json"] }}
        maxFiles={10}
        maxSize={5 * 1024 * 1024}
        disabled={upload.isPending}
        onDrop={(files) => upload.mutate(files)}
        onError={(error) => toast.error(error.message)}
      >
        <DropzoneEmptyState>
          <Upload aria-hidden />
          <span>Drop files here, or click to choose them</span>
          <span className="text-xs text-muted-foreground">
            CSV or JSON, up to 5 MB each
          </span>
        </DropzoneEmptyState>
      </Dropzone>

      <div aria-live="polite" className="space-y-2">
        {upload.data?.map(({ filename, summary, error }) => (
          <Alert key={filename} variant={error ? "destructive" : "default"}>
            {error ? <CircleAlert aria-hidden /> : <CircleCheck aria-hidden />}
            <AlertTitle>
              {filename}: {error ? "not imported" : "imported"}
            </AlertTitle>
            <AlertDescription>
              {error ??
                `${summary?.total} records read: ${summary?.imported} imported, ${summary?.held} held for checking.`}{" "}
              {!!summary?.held && (
                <Link href="/review-list" className="underline">
                  Open the review list
                </Link>
              )}
            </AlertDescription>
          </Alert>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="font-medium">Import history</h2>
        {!history.data ? (
          <QueryState error={history.error} />
        ) : history.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No files yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>File</TableHead>
                <TableHead>Lab</TableHead>
                <TableHead>Uploaded</TableHead>
                <TableHead className="text-right">Records</TableHead>
                <TableHead className="text-right">Imported</TableHead>
                <TableHead className="text-right">Held</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.data.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.filename}</TableCell>
                  <TableCell>Lab {item.lab}</TableCell>
                  <TableCell>
                    {formatDate(item.uploadedAt)} by {item.uploadedBy}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.total}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.imported}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.held}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}

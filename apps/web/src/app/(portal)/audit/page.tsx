"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/pager";
import { QueryState } from "@/components/query-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, type AuditRow, type Page } from "@/lib/api";
import { formatDate } from "@/lib/format";

const actions: Record<string, string> = {
  LOGIN: "Signed in",
  LOGIN_FAILED: "Failed sign-in",
  LOGOUT: "Signed out",
  ACCESS_DENIED: "Refused access",
  IMPORT: "Imported a file",
  IMPORT_REJECTED: "File refused",
  VIEW_IMPORTS: "Viewed import history",
  VIEW_REVIEW_LIST: "Viewed review list",
  CLOSE_REVIEW_ITEM: "Closed a held record",
  VIEW_RESULTS: "Viewed results list",
  VIEW_RESULT: "Opened a result",
  REVIEW_RESULT: "Marked a result as reviewed",
  VIEW_AUDIT_LOG: "Viewed audit log",
};
const entities: Record<string, string> = {
  result: "Result",
  review_item: "Held record",
  import: "Import",
};

function describe({ entityType, entityId, detail }: AuditRow): string {
  const parts = entityType ? [`${entities[entityType]} #${entityId}`] : [];
  if (Array.isArray(detail.resultIds))
    parts.push(`Results #${detail.resultIds.join(", #") || "none"}`);
  if (detail.searchedByPatient) parts.push("searched by patient");
  if (Array.isArray(detail.itemIds))
    parts.push(`Held records #${detail.itemIds.join(", #") || "none"}`);
  if ("total" in detail)
    parts.push(`${detail.imported} imported, ${detail.held} held`);
  if (detail.reason) parts.push(String(detail.reason));
  if (detail.path) parts.push(`${detail.method} ${detail.path}`);
  return parts.join("; ");
}

export default function AuditPage() {
  const [page, setPage] = useState(1);
  const log = useQuery({
    queryKey: ["audit", page],
    queryFn: () => api<Page<AuditRow>>(`/audit?page=${page}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who viewed or changed what, and when. Entries cannot be changed or deleted."
      />
      {!log.data || log.error ? (
        <QueryState error={log.error} />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {log.data.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="align-top tabular-nums">
                    {formatDate(entry.at)}
                  </TableCell>
                  <TableCell className="align-top">
                    {entry.user ?? "Not signed in"}
                  </TableCell>
                  <TableCell className="align-top font-medium">
                    {actions[entry.action] ?? entry.action}
                  </TableCell>
                  <TableCell className="min-w-64 whitespace-normal text-muted-foreground">
                    {describe(entry)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager
            page={page}
            total={log.data.total}
            pageSize={log.data.pageSize}
            onChange={setPage}
          />
        </>
      )}
    </>
  );
}

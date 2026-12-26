"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/pager";
import { QueryState } from "@/components/query-state";
import { ReviewItemSheet } from "@/components/review-item-sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, type Page, type ReviewItem } from "@/lib/api";

export default function ReviewListPage() {
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ReviewItem | null>(null);
  const list = useQuery({
    queryKey: ["review-items", status, page],
    queryFn: () =>
      api<Page<ReviewItem>>(`/review-items?status=${status}&page=${page}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader
        title="Review list"
        description="Records that could not be imported safely. Doctors cannot see them as results until the lab sends a correction."
      />
      <Tabs
        value={status}
        onValueChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="closed">Closed</TabsTrigger>
        </TabsList>
      </Tabs>
      {!list.data || list.error ? (
        <QueryState error={list.error} />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Record</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="align-top">
                    <p className="font-medium">{item.sourceId || "No ID"}</p>
                    <p className="text-muted-foreground">
                      Lab {item.lab}, {item.position}
                    </p>
                  </TableCell>
                  <TableCell className="space-y-1 whitespace-normal">
                    {item.mayBeCritical && (
                      <Badge variant="critical">
                        <TriangleAlert aria-hidden />
                        May be critical
                      </Badge>
                    )}
                    {item.issues.map((issue) => (
                      <p key={issue.code + issue.message}>{issue.message}</p>
                    ))}
                  </TableCell>
                  <TableCell className="text-right align-top">
                    <Button
                      variant="outline"
                      onClick={() => setSelected(item)}
                      aria-label={`Open record ${item.sourceId || item.position}`}
                    >
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager
            page={page}
            total={list.data.total}
            pageSize={list.data.pageSize}
            onChange={setPage}
          />
        </>
      )}
      <ReviewItemSheet item={selected} onClose={() => setSelected(null)} />
    </>
  );
}

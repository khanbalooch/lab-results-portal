"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { FlagBadge } from "@/components/flag-badge";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/pager";
import { QueryState } from "@/components/query-state";
import { ResultSheet } from "@/components/result-sheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, type Result, type ResultPage } from "@/lib/api";
import { formatDate, formatNhsNumber, formatValue } from "@/lib/format";

const flags = ["all", "critical", "abnormal", "normal"];
const states = { all: undefined, waiting: false, reviewed: true };

const needsCare = (result: Result) =>
  result.identityConflict ||
  result.versionConflict ||
  result.labFlagDisagrees ||
  result.heldForPatient > 0;

export default function ResultsPage() {
  const [flag, setFlag] = useState("all");
  const [state, setState] = useState<keyof typeof states>("all");
  const [patient, setPatient] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);

  const filter = {
    page,
    flag: flag === "all" ? undefined : flag,
    reviewed: states[state],
    patient: patient || undefined,
  };
  const results = useQuery({
    queryKey: ["results", filter],
    queryFn: () =>
      api<ResultPage>("/results/search", { method: "POST", body: filter }),
    placeholderData: keepPreviousData,
  });
  const held = results.data?.held;

  return (
    <>
      <PageHeader
        title="Results"
        description="Results waiting for review come first, most urgent at the top."
      />
      {!!held?.open && (
        <Alert variant="warning">
          <TriangleAlert aria-hidden />
          <AlertTitle>
            {held.open} {held.open === 1 ? "record is" : "records are"} held
            and not in this list
          </AlertTitle>
          <AlertDescription>
            Lab Staff are checking them. {held.mayBeCritical} may be critical.
          </AlertDescription>
        </Alert>
      )}
      <form
        role="search"
        className="flex max-w-md gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setPatient(String(form.get("patient")).trim());
          setPage(1);
        }}
      >
        <Input
          name="patient"
          type="search"
          maxLength={100}
          autoComplete="off"
          aria-label="Patient name or NHS number"
          placeholder="Patient name or NHS number"
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          Search
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={flag}
          onValueChange={(value) => {
            setFlag(value);
            setPage(1);
          }}
        >
          <TabsList aria-label="Filter by flag">
            {flags.map((value) => (
              <TabsTrigger key={value} value={value} className="capitalize">
                {value}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Tabs
          value={state}
          onValueChange={(value) => {
            setState(value);
            setPage(1);
          }}
        >
          <TabsList aria-label="Filter by review">
            <TabsTrigger value="all">Any status</TabsTrigger>
            <TabsTrigger value="waiting">Waiting</TabsTrigger>
            <TabsTrigger value="reviewed">Reviewed</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {!results.data || results.error ? (
        <QueryState error={results.error} />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Flag</TableHead>
                <TableHead>Patient</TableHead>
                <TableHead>Test</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Collected</TableHead>
                <TableHead>Review</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.data.items.map((result) => (
                <TableRow key={result.id}>
                  <TableCell>
                    <FlagBadge flag={result.flag} />
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{result.patientName}</p>
                    <p className="text-muted-foreground tabular-nums">
                      {formatNhsNumber(result.nhsNumber)}
                    </p>
                  </TableCell>
                  <TableCell>{result.testName}</TableCell>
                  <TableCell className="font-medium tabular-nums">
                    {formatValue(result)}
                  </TableCell>
                  <TableCell>{formatDate(result.collectedAt)}</TableCell>
                  <TableCell>
                    <p>
                      {result.reviewedAt
                        ? `Reviewed by ${result.reviewedBy}`
                        : "Waiting"}
                    </p>
                    {needsCare(result) && (
                      <p className="flex items-center gap-1 text-warning-foreground">
                        <TriangleAlert className="size-4" aria-hidden />
                        Has a warning
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      onClick={() => setSelected(result.id)}
                      aria-label={`Open ${result.testName} for ${result.patientName}, ${result.lab} ${result.sourceId}`}
                    >
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {results.data.total === 0 && (
            <p className="text-sm text-muted-foreground">
              No results match. Clear the search or change the filters.
            </p>
          )}
          <Pager
            page={page}
            total={results.data.total}
            pageSize={results.data.pageSize}
            onChange={setPage}
          />
        </>
      )}
      <ResultSheet resultId={selected} onClose={() => setSelected(null)} />
    </>
  );
}

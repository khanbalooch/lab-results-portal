import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from "@/components/ui/pagination";

export function Pager({
  page,
  total,
  pageSize,
  onChange,
}: {
  page: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between gap-4 text-sm text-muted-foreground">
      <p className="shrink-0">
        {total} {total === 1 ? "record" : "records"}
      </p>
      {pages > 1 && (
        <Pagination className="mx-0 w-auto">
          <PaginationContent className="gap-2">
            <PaginationItem>
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => onChange(page - 1)}
              >
                Previous
              </Button>
            </PaginationItem>
            <PaginationItem>
              Page {page} of {pages}
            </PaginationItem>
            <PaginationItem>
              <Button
                variant="outline"
                disabled={page >= pages}
                onClick={() => onChange(page + 1)}
              >
                Next
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  );
}

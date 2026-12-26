import { z } from 'zod';

export const PAGE_SIZE = 25;
export const pageNumber = z.coerce.number().int().min(1).max(10_000).default(1);

export interface Page<T> {
  items: T[];
  total: number;
  pageSize: number;
}

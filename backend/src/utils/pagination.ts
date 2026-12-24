/**
 * Shared server-side pagination parser & response envelope builder.
 */

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: PaginationMeta;
}

function makeValidationError(message: string) {
  const err = new Error(message) as Error & { status?: number };
  err.status = 400;
  return err;
}

/**
 * Parses and validates `page` and `limit` (or `pageSize`) from Express `req.query`.
 * - Rejects non-integer or < 1 values with HTTP 400.
 * - Defaults: page=1, limit=20.
 * - Enforces hard ceiling of MAX_PAGE_SIZE (100).
 */
export function parsePagination(
  query: Record<string, any>,
  defaultLimit = DEFAULT_PAGE_SIZE,
): PaginationParams {
  const rawPage = query.page;
  const rawLimit = query.limit ?? query.pageSize;

  let page = 1;
  if (rawPage !== undefined && rawPage !== '') {
    const parsed = Number(rawPage);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw makeValidationError('page must be a positive integer starting at 1');
    }
    page = parsed;
  }

  let limit = defaultLimit;
  if (rawLimit !== undefined && rawLimit !== '') {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw makeValidationError('limit must be a positive integer');
    }
    limit = Math.min(parsed, MAX_PAGE_SIZE);
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export function buildPaginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<T> {
  const safeTotal = Math.max(0, total);
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / limit);
  return {
    data,
    pagination: {
      page,
      limit,
      total: safeTotal,
      totalPages,
      hasMore: page * limit < safeTotal,
    },
  };
}

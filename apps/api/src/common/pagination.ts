export type Pagination = { page: number; limit: number; skip: number };

export function parsePagination(query: any, defaultLimit = 50, maxLimit = 200): Pagination {
  const rawPage = Number.parseInt(String(query?.page ?? ''), 10);
  const rawLimit = Number.parseInt(String(query?.limit ?? ''), 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(maxLimit, rawLimit) : Math.min(maxLimit, defaultLimit);
  return { page, limit, skip: (page - 1) * limit };
}

export function setPaginationHeaders(res: any, total: number, pagination: Pagination) {
  if (!res?.setHeader) return;
  res.setHeader('X-Total-Count', String(total));
  res.setHeader('X-Page', String(pagination.page));
  res.setHeader('X-Limit', String(pagination.limit));
  res.setHeader('X-Total-Pages', String(Math.max(0, Math.ceil(total / pagination.limit))));
}

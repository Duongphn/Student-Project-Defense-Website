import { Request } from 'express';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

/**
 * Parse `?limit=&offset=` từ query string một cách an toàn.
 * Cap limit ở MAX_LIMIT để tránh client request "limit=10000" làm app
 * pull toàn bộ collection.
 */
export function parsePagination(req: Request): { limit: number; offset: number } {
  const rawLimit = Number.parseInt(String(req.query.limit ?? ''), 10);
  const rawOffset = Number.parseInt(String(req.query.offset ?? ''), 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, MAX_LIMIT) : DEFAULT_LIMIT;
  const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
  return { limit, offset };
}

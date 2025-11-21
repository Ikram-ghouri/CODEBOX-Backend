const { logger } = require('../middleware/logger');

/**
 * Pagination utility for API responses
 * Supports both offset-based and cursor-based pagination
 */

/**
 * Default pagination configuration
 */
const DEFAULT_CONFIG = {
  defaultLimit: 20,
  maxLimit: 100,
  defaultOffset: 0
};

/**
 * Parse pagination parameters from request
 */
const parsePaginationParams = (req, config = {}) => {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };

  let limit = parseInt(req.query.limit) || mergedConfig.defaultLimit;
  let offset = parseInt(req.query.offset) || mergedConfig.defaultOffset;

  // Validate and clamp values
  limit = Math.min(Math.max(1, limit), mergedConfig.maxLimit);
  offset = Math.max(0, offset);

  return {
    limit,
    offset,
    page: Math.floor(offset / limit) + 1
  };
};

/**
 * Parse cursor-based pagination parameters
 */
const parseCursorPaginationParams = (req, config = {}) => {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };

  const limit = Math.min(
    Math.max(1, parseInt(req.query.limit) || mergedConfig.defaultLimit),
    mergedConfig.maxLimit
  );

  const cursor = req.query.cursor || null;
  const direction = req.query.direction === 'before' ? 'before' : 'after';

  return {
    limit,
    cursor,
    direction
  };
};

/**
 * Create pagination metadata for offset-based pagination
 */
const createPaginationMetadata = (totalCount, params, baseUrl, queryParams = {}) => {
  const { limit, offset, page } = params;
  const totalPages = Math.ceil(totalCount / limit);

  const metadata = {
    currentPage: page,
    totalPages,
    totalItems: totalCount,
    itemsPerPage: limit,
    currentOffset: offset,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1
  };

  // Generate pagination links
  const links = {};

  // Clean query params for URL generation
  const cleanParams = { ...queryParams };
  delete cleanParams.limit;
  delete cleanParams.offset;

  const baseQuery = new URLSearchParams(cleanParams).toString();
  const basePath = baseUrl + (baseQuery ? `?${baseQuery}&` : '?');

  if (metadata.hasPrevPage) {
    const prevOffset = (page - 2) * limit;
    links.prev = `${basePath}limit=${limit}&offset=${prevOffset}`;
  }

  if (metadata.hasNextPage) {
    const nextOffset = page * limit;
    links.next = `${basePath}limit=${limit}&offset=${nextOffset}`;
  }

  links.first = `${basePath}limit=${limit}&offset=0`;
  links.last = `${basePath}limit=${limit}&offset=${(totalPages - 1) * limit}`;

  metadata.links = links;

  return metadata;
};

/**
 * Create cursor-based pagination metadata
 */
const createCursorPaginationMetadata = (items, params, baseUrl, queryParams = {}) => {
  const { limit, cursor, direction } = params;
  const hasMore = items.length > limit;
  const actualItems = hasMore ? items.slice(0, limit) : items;

  const metadata = {
    hasNextPage: hasMore,
    hasPrevPage: !!cursor && direction === 'after',
    itemsPerPage: limit,
    direction
  };

  // Generate cursor links
  const links = {};

  if (actualItems.length > 0) {
    const firstItem = actualItems[0];
    const lastItem = actualItems[actualItems.length - 1];

    // Clean query params
    const cleanParams = { ...queryParams };
    delete cleanParams.cursor;
    delete cleanParams.direction;
    delete cleanParams.limit;

    const baseQuery = new URLSearchParams(cleanParams).toString();
    const basePath = baseUrl + (baseQuery ? `?${baseQuery}&` : '?');

    // Next page link
    if (hasMore) {
      links.next = `${basePath}cursor=${lastItem._id || lastItem.id}&direction=after&limit=${limit}`;
    }

    // Previous page link (if we have a cursor)
    if (cursor) {
      links.prev = `${basePath}cursor=${firstItem._id || firstItem.id}&direction=before&limit=${limit}`;
    }
  }

  metadata.links = links;

  return {
    items: actualItems,
    pagination: metadata
  };
};

/**
 * Apply offset-based pagination to MongoDB query
 */
const applyOffsetPagination = (query, params) => {
  const { limit, offset } = params;

  return query
    .limit(limit)
    .skip(offset);
};

/**
 * Apply cursor-based pagination to MongoDB query
 */
const applyCursorPagination = (query, params) => {
  const { limit, cursor, direction } = params;

  if (cursor) {
    const operator = direction === 'before' ? '$lt' : '$gt';
    query = query.where('_id')[operator](cursor);
  }

  // Add one extra item to check if there are more results
  return query
    .limit(limit + 1)
    .sort({ _id: direction === 'before' ? -1 : 1 });
};

/**
 * Pagination middleware for Express routes
 */
const paginationMiddleware = (options = {}) => {
  return (req, res, next) => {
    // Attach pagination utilities to request
    req.pagination = {
      parseOffsetParams: () => parsePaginationParams(req, options),
      parseCursorParams: () => parseCursorPaginationParams(req, options),
      createOffsetMetadata: (totalCount, params, baseUrl, queryParams) =>
        createPaginationMetadata(totalCount, params, baseUrl, queryParams),
      createCursorMetadata: (items, params, baseUrl, queryParams) =>
        createCursorPaginationMetadata(items, params, baseUrl, queryParams),
      applyOffsetPagination,
      applyCursorPagination
    };

    next();
  };
};

/**
 * Response wrapper for paginated data
 */
const createPaginatedResponse = (data, pagination, additionalData = {}) => {
  return {
    status: 'success',
    data,
    pagination,
    ...additionalData,
    timestamp: new Date().toISOString()
  };
};

/**
 * Validate pagination parameters middleware
 */
const validatePaginationParams = (req, res, next) => {
  const { limit, offset, cursor } = req.query;

  // Validate limit
  if (limit !== undefined) {
    const limitNum = parseInt(limit);
    if (isNaN(limitNum) || limitNum < 1 || limitNum > DEFAULT_CONFIG.maxLimit) {
      return res.status(400).json({
        status: 'error',
        message: `Invalid limit parameter. Must be between 1 and ${DEFAULT_CONFIG.maxLimit}`,
        errorCode: 'INVALID_PAGINATION_LIMIT'
      });
    }
  }

  // Validate offset
  if (offset !== undefined) {
    const offsetNum = parseInt(offset);
    if (isNaN(offsetNum) || offsetNum < 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid offset parameter. Must be a non-negative integer',
        errorCode: 'INVALID_PAGINATION_OFFSET'
      });
    }
  }

  // Validate cursor (basic validation)
  if (cursor !== undefined && typeof cursor !== 'string') {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid cursor parameter. Must be a string',
      errorCode: 'INVALID_PAGINATION_CURSOR'
    });
  }

  next();
};

module.exports = {
  parsePaginationParams,
  parseCursorPaginationParams,
  createPaginationMetadata,
  createCursorPaginationMetadata,
  applyOffsetPagination,
  applyCursorPagination,
  paginationMiddleware,
  createPaginatedResponse,
  validatePaginationParams,
  DEFAULT_CONFIG
};

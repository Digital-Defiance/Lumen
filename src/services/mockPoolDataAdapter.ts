import type {
  BsonDocument,
  FilterQuery,
  UpdateQuery,
} from './poolDataAdapter';
import type {
  FindResult,
  FindOptions,
  IndexInfo,
  IndexSpec,
  IPoolDataAdapter,
} from './poolDataAdapter';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

type FilterOperatorMap = {
  $eq?: unknown;
  $ne?: unknown;
  $gt?: unknown;
  $gte?: unknown;
  $lt?: unknown;
  $lte?: unknown;
  $in?: unknown[];
  $nin?: unknown[];
};

function isFilterOperator(value: unknown): value is FilterOperatorMap {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.some((k) => k.startsWith('$'));
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  // fallback: string coercion
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/**
 * Evaluate a single field value against a filter operator object.
 */
function matchesOperator(fieldValue: unknown, ops: FilterOperatorMap): boolean {
  if ('$eq' in ops && ops.$eq !== undefined) {
    if (fieldValue !== ops.$eq) return false;
  }
  if ('$ne' in ops && ops.$ne !== undefined) {
    if (fieldValue === ops.$ne) return false;
  }
  if ('$gt' in ops && ops.$gt !== undefined) {
    if (compareValues(fieldValue, ops.$gt) <= 0) return false;
  }
  if ('$gte' in ops && ops.$gte !== undefined) {
    if (compareValues(fieldValue, ops.$gte) < 0) return false;
  }
  if ('$lt' in ops && ops.$lt !== undefined) {
    if (compareValues(fieldValue, ops.$lt) >= 0) return false;
  }
  if ('$lte' in ops && ops.$lte !== undefined) {
    if (compareValues(fieldValue, ops.$lte) > 0) return false;
  }
  if ('$in' in ops && Array.isArray(ops.$in)) {
    if (!ops.$in.includes(fieldValue)) return false;
  }
  if ('$nin' in ops && Array.isArray(ops.$nin)) {
    if (ops.$nin.includes(fieldValue)) return false;
  }
  return true;
}

/**
 * Recursively evaluate a FilterQuery against a document.
 */
export function matchesFilter(doc: BsonDocument, filter: FilterQuery<BsonDocument>): boolean {
  for (const key of Object.keys(filter)) {
    const filterValue = (filter as Record<string, unknown>)[key];

    if (key === '$and') {
      const clauses = filterValue as FilterQuery<BsonDocument>[];
      if (!clauses.every((clause) => matchesFilter(doc, clause))) return false;
      continue;
    }

    if (key === '$or') {
      const clauses = filterValue as FilterQuery<BsonDocument>[];
      if (!clauses.some((clause) => matchesFilter(doc, clause))) return false;
      continue;
    }

    if (key === '$nor') {
      const clauses = filterValue as FilterQuery<BsonDocument>[];
      if (clauses.some((clause) => matchesFilter(doc, clause))) return false;
      continue;
    }

    // Field-level check
    const docValue = doc[key];

    if (isFilterOperator(filterValue)) {
      if (!matchesOperator(docValue, filterValue as FilterOperatorMap)) return false;
    } else {
      // Plain equality shorthand: { field: value }
      if (docValue !== filterValue) return false;
    }
  }
  return true;
}

/**
 * Apply an UpdateQuery ($set, $unset, $inc, etc.) to a document clone.
 */
function applyUpdate(doc: BsonDocument, update: UpdateQuery<BsonDocument>): BsonDocument {
  const result = { ...doc };
  const ops = update as Record<string, unknown>;

  // If no operator keys, treat as a full replacement (keep _id)
  const hasOperators = Object.keys(ops).some((k) => k.startsWith('$'));
  if (!hasOperators) {
    return { ...ops, _id: doc._id } as BsonDocument;
  }

  if (ops.$set && typeof ops.$set === 'object') {
    Object.assign(result, ops.$set);
  }
  if (ops.$unset && typeof ops.$unset === 'object') {
    for (const field of Object.keys(ops.$unset as object)) {
      delete result[field];
    }
  }
  if (ops.$inc && typeof ops.$inc === 'object') {
    for (const [field, delta] of Object.entries(ops.$inc as Record<string, number>)) {
      result[field] = ((result[field] as number) ?? 0) + delta;
    }
  }
  if (ops.$push && typeof ops.$push === 'object') {
    for (const [field, val] of Object.entries(ops.$push as Record<string, unknown>)) {
      if (!Array.isArray(result[field])) result[field] = [];
      (result[field] as unknown[]).push(val);
    }
  }
  if (ops.$pull && typeof ops.$pull === 'object') {
    for (const [field, val] of Object.entries(ops.$pull as Record<string, unknown>)) {
      if (Array.isArray(result[field])) {
        result[field] = (result[field] as unknown[]).filter((item) => item !== val);
      }
    }
  }

  return result;
}

function getCollection(
  store: Map<string, Map<string, BsonDocument[]>>,
  poolId: string,
  collection: string,
): BsonDocument[] {
  let poolMap = store.get(poolId);
  if (!poolMap) {
    poolMap = new Map();
    store.set(poolId, poolMap);
  }
  let docs = poolMap.get(collection);
  if (!docs) {
    docs = [];
    poolMap.set(collection, docs);
  }
  return docs;
}

// ---------------------------------------------------------------------------
// MockPoolDataAdapter
// ---------------------------------------------------------------------------

export class MockPoolDataAdapter implements IPoolDataAdapter {
  private readonly store: Map<string, Map<string, BsonDocument[]>> = new Map();
  private readonly indexes: Map<string, Map<string, IndexInfo[]>> = new Map();

  // -------------------------------------------------------------------------
  // Seeding helper
  // -------------------------------------------------------------------------

  /** Seed documents into a pool/collection for testing. */
  seed(poolId: string, collection: string, docs: BsonDocument[]): void {
    let poolMap = this.store.get(poolId);
    if (!poolMap) {
      poolMap = new Map();
      this.store.set(poolId, poolMap);
    }
    poolMap.set(collection, docs.map((d) => ({ ...d })));
  }

  // -------------------------------------------------------------------------
  // Query
  // -------------------------------------------------------------------------

  async findDocuments(
    poolId: string,
    collection: string,
    options: FindOptions<BsonDocument>,
  ): Promise<FindResult<BsonDocument>> {
    const { filter = {}, sort, limit, skip = 0 } = options;
    let docs = getCollection(this.store, poolId, collection);

    // Filter
    docs = docs.filter((doc) => matchesFilter(doc, filter));

    // Total before pagination
    const total = docs.length;

    // Sort
    if (sort) {
      const sortEntries = Object.entries(sort) as [string, 1 | -1][];
      docs = [...docs].sort((a, b) => {
        for (const [field, dir] of sortEntries) {
          const cmp = compareValues(a[field], b[field]);
          if (cmp !== 0) return cmp * dir;
        }
        return 0;
      });
    }

    // Pagination
    docs = docs.slice(skip);
    if (limit !== undefined && limit > 0) {
      docs = docs.slice(0, limit);
    }

    return {
      documents: docs.map((d) => ({ ...d })),
      total,
      limit: limit ?? docs.length,
      skip,
    };
  }

  async findById(poolId: string, collection: string, id: string): Promise<BsonDocument | null> {
    const docs = getCollection(this.store, poolId, collection);
    const found = docs.find((d) => d._id === id);
    return found ? { ...found } : null;
  }

  async countDocuments(
    poolId: string,
    collection: string,
    filter: FilterQuery<BsonDocument>,
  ): Promise<number> {
    const docs = getCollection(this.store, poolId, collection);
    return docs.filter((doc) => matchesFilter(doc, filter)).length;
  }

  async distinctValues(
    poolId: string,
    collection: string,
    field: string,
    filter?: FilterQuery<BsonDocument>,
  ): Promise<unknown[]> {
    let docs = getCollection(this.store, poolId, collection);
    if (filter) {
      docs = docs.filter((doc) => matchesFilter(doc, filter));
    }
    const seen = new Set<unknown>();
    for (const doc of docs) {
      const val = doc[field];
      if (val !== undefined) seen.add(val);
    }
    return Array.from(seen);
  }

  async aggregate(
    _poolId: string,
    _collection: string,
    _pipeline: Record<string, unknown>[],
  ): Promise<BsonDocument[]> {
    // Stub: return empty array
    return [];
  }

  // -------------------------------------------------------------------------
  // Write
  // -------------------------------------------------------------------------

  async insertOne(
    poolId: string,
    collection: string,
    doc: Omit<BsonDocument, '_id'>,
  ): Promise<BsonDocument> {
    const docs = getCollection(this.store, poolId, collection);
    const newDoc: BsonDocument = {
      ...doc,
      _id: crypto.randomUUID(),
    };
    docs.push(newDoc);
    return { ...newDoc };
  }

  async insertMany(
    poolId: string,
    collection: string,
    docs: Omit<BsonDocument, '_id'>[],
  ): Promise<BsonDocument[]> {
    const results: BsonDocument[] = [];
    for (const doc of docs) {
      results.push(await this.insertOne(poolId, collection, doc));
    }
    return results;
  }

  async replaceOne(
    poolId: string,
    collection: string,
    id: string,
    doc: BsonDocument,
  ): Promise<BsonDocument> {
    const docs = getCollection(this.store, poolId, collection);
    const idx = docs.findIndex((d) => d._id === id);
    if (idx === -1) throw new Error(`Document with _id "${id}" not found`);
    const replaced: BsonDocument = { ...doc, _id: id };
    docs[idx] = replaced;
    return { ...replaced };
  }

  async updateOne(
    poolId: string,
    collection: string,
    id: string,
    update: UpdateQuery<BsonDocument>,
  ): Promise<BsonDocument> {
    const docs = getCollection(this.store, poolId, collection);
    const idx = docs.findIndex((d) => d._id === id);
    if (idx === -1) throw new Error(`Document with _id "${id}" not found`);
    const updated = applyUpdate(docs[idx], update);
    docs[idx] = updated;
    return { ...updated };
  }

  async updateMany(
    poolId: string,
    collection: string,
    filter: FilterQuery<BsonDocument>,
    update: UpdateQuery<BsonDocument>,
  ): Promise<number> {
    const docs = getCollection(this.store, poolId, collection);
    let count = 0;
    for (let i = 0; i < docs.length; i++) {
      if (matchesFilter(docs[i], filter)) {
        docs[i] = applyUpdate(docs[i], update);
        count++;
      }
    }
    return count;
  }

  async deleteOne(poolId: string, collection: string, id: string): Promise<number> {
    const docs = getCollection(this.store, poolId, collection);
    const idx = docs.findIndex((d) => d._id === id);
    if (idx === -1) return 0;
    docs.splice(idx, 1);
    return 1;
  }

  async deleteMany(
    poolId: string,
    collection: string,
    filter: FilterQuery<BsonDocument>,
  ): Promise<number> {
    const poolMap = this.store.get(poolId);
    if (!poolMap) return 0;
    const docs = poolMap.get(collection);
    if (!docs) return 0;
    const before = docs.length;
    const remaining = docs.filter((doc) => !matchesFilter(doc, filter));
    poolMap.set(collection, remaining);
    return before - remaining.length;
  }

  // -------------------------------------------------------------------------
  // Collection management
  // -------------------------------------------------------------------------

  async listCollections(poolId: string): Promise<string[]> {
    const poolMap = this.store.get(poolId);
    if (!poolMap) return [];
    return Array.from(poolMap.keys());
  }

  async createCollection(poolId: string, name: string): Promise<void> {
    let poolMap = this.store.get(poolId);
    if (!poolMap) {
      poolMap = new Map();
      this.store.set(poolId, poolMap);
    }
    if (!poolMap.has(name)) {
      poolMap.set(name, []);
    }
  }

  async dropCollection(poolId: string, name: string): Promise<void> {
    const poolMap = this.store.get(poolId);
    if (poolMap) {
      poolMap.delete(name);
    }
    // Also drop index metadata
    const idxPoolMap = this.indexes.get(poolId);
    if (idxPoolMap) {
      idxPoolMap.delete(name);
    }
  }

  // -------------------------------------------------------------------------
  // Index management (metadata only, not enforced)
  // -------------------------------------------------------------------------

  async listIndexes(poolId: string, collection: string): Promise<IndexInfo[]> {
    const idxPoolMap = this.indexes.get(poolId);
    if (!idxPoolMap) return [];
    return idxPoolMap.get(collection) ?? [];
  }

  async createIndex(poolId: string, collection: string, spec: IndexSpec): Promise<void> {
    let idxPoolMap = this.indexes.get(poolId);
    if (!idxPoolMap) {
      idxPoolMap = new Map();
      this.indexes.set(poolId, idxPoolMap);
    }
    const existing = idxPoolMap.get(collection) ?? [];
    // Avoid duplicate index names
    if (!existing.some((idx) => idx.name === spec.name)) {
      existing.push({ name: spec.name, key: spec.key, unique: spec.unique });
      idxPoolMap.set(collection, existing);
    }
  }

  async dropIndex(poolId: string, collection: string, name: string): Promise<void> {
    const idxPoolMap = this.indexes.get(poolId);
    if (!idxPoolMap) return;
    const existing = idxPoolMap.get(collection);
    if (existing) {
      idxPoolMap.set(
        collection,
        existing.filter((idx) => idx.name !== name),
      );
    }
  }
}

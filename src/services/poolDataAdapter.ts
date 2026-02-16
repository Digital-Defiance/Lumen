// Local type definitions — no external brightchain dependency required
export type BsonDocument = Record<string, unknown> & { _id: string };
export type FilterQuery<_T = unknown> = Record<string, unknown>;
export type UpdateQuery<_T = unknown> = Record<string, unknown>;

export interface FindResult<T> {
  documents: T[];
  total: number;
  limit: number;
  skip: number;
}

export interface FindOptions<T> {
  filter?: FilterQuery<T>;
  sort?: Partial<Record<keyof T, 1 | -1>>;
  projection?: Partial<Record<keyof T, 0 | 1>>;
  limit?: number;
  skip?: number;
}

export interface IndexInfo {
  name: string;
  key: Record<string, 1 | -1>;
  unique?: boolean;
}

export interface IndexSpec {
  name: string;
  key: Record<string, 1 | -1>;
  unique?: boolean;
}

export interface IPoolDataAdapter {
  // Query
  findDocuments(poolId: string, collection: string, options: FindOptions<BsonDocument>): Promise<FindResult<BsonDocument>>;
  findById(poolId: string, collection: string, id: string): Promise<BsonDocument | null>;
  countDocuments(poolId: string, collection: string, filter: FilterQuery<BsonDocument>): Promise<number>;
  distinctValues(poolId: string, collection: string, field: string, filter?: FilterQuery<BsonDocument>): Promise<unknown[]>;
  aggregate(poolId: string, collection: string, pipeline: Record<string, unknown>[]): Promise<BsonDocument[]>;

  // Write
  insertOne(poolId: string, collection: string, doc: Omit<BsonDocument, '_id'>): Promise<BsonDocument>;
  insertMany(poolId: string, collection: string, docs: Omit<BsonDocument, '_id'>[]): Promise<BsonDocument[]>;
  replaceOne(poolId: string, collection: string, id: string, doc: BsonDocument): Promise<BsonDocument>;
  updateOne(poolId: string, collection: string, id: string, update: UpdateQuery<BsonDocument>): Promise<BsonDocument>;
  updateMany(poolId: string, collection: string, filter: FilterQuery<BsonDocument>, update: UpdateQuery<BsonDocument>): Promise<number>;
  deleteOne(poolId: string, collection: string, id: string): Promise<number>;
  deleteMany(poolId: string, collection: string, filter: FilterQuery<BsonDocument>): Promise<number>;

  // Collection management
  listCollections(poolId: string): Promise<string[]>;
  createCollection(poolId: string, name: string): Promise<void>;
  dropCollection(poolId: string, name: string): Promise<void>;

  // Index management
  listIndexes(poolId: string, collection: string): Promise<IndexInfo[]>;
  createIndex(poolId: string, collection: string, spec: IndexSpec): Promise<void>;
  dropIndex(poolId: string, collection: string, name: string): Promise<void>;
}

# Design Document: pool-data-gui

## Overview

The pool-data-gui feature adds a full database GUI layer to Lumen. It follows the same architectural patterns already established in the codebase: a typed service interface, a concrete HTTP client implementation, a mock implementation for testing, React components wired through `AppShell`, and i18n via `registerComponentIfNotExists`.

The key design decision is the **adapter pattern**: all UI components depend on `IPoolDataAdapter` and `IPoolManagementAdapter` interfaces rather than concrete HTTP clients. This lets the entire UI be built and tested with `MockPoolDataAdapter` / `MockPoolManagementAdapter` while the backend team mounts the `brightchain-db` middleware and pool management endpoints. Swapping in the real client requires only changing the constructor call in `AppShell`.

---

## Architecture

```
AppShell
  └─ AuthAwareContent
       ├─ PoolQueryView          ← new (pool:connId:poolId:collection route)
       │    ├─ QueryBuilder
       │    ├─ DocumentTable     (tabular view)
       │    ├─ DocumentTree      (JSON tree view)
       │    └─ DocumentEditor    (insert / edit modal)
       └─ PoolManagementView     ← new (lumen:pool-management route, Admin only)
            └─ AclPanel

NavigationTree
  └─ pool node
       └─ collection nodes       ← new (loaded via IPoolDataAdapter.listCollections)

Services
  IPoolDataAdapter               ← interface
    ├─ PoolDataClient            ← HTTP impl  → /api/db/:poolId/*
    └─ MockPoolDataAdapter       ← in-memory impl for tests

  IPoolManagementAdapter         ← interface
    ├─ PoolManagementClient      ← HTTP impl  → /api/pools/*
    └─ MockPoolManagementAdapter ← in-memory impl for tests

URL Builder (extended)
  buildPoolDataUrl(host, port, poolId, tls?)
  buildPoolManagementUrl(host, port, tls?)
```

### Route Patterns

| selectedNodeId pattern | View rendered |
|---|---|
| `pool:connId:poolId` | `PoolDetailView` (existing) |
| `pool:connId:poolId:collectionName` | `PoolQueryView` (new) |
| `lumen:pool-management` | `PoolManagementView` (new, Admin only) |

---

## Components and Interfaces

### IPoolDataAdapter

```typescript
export interface FindResult<T> {
  documents: T[];
  total: number;
  limit: number;
  skip: number;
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
```

### IPoolManagementAdapter

```typescript
export interface IPoolCreateRequest {
  name: string;
  encrypted: boolean;
  publicRead: boolean;
  publicWrite: boolean;
  initialAcl?: AclEntry[];
}

export interface AclEntry {
  memberId: string;
  permissions: ('Read' | 'Write' | 'Admin')[];
}

export interface IPoolManagementAdapter {
  createPool(request: IPoolCreateRequest): Promise<IPoolInfo>;
  deletePool(poolId: string): Promise<void>;
  getAcl(poolId: string): Promise<AclEntry[]>;
  addAclEntry(poolId: string, entry: AclEntry): Promise<void>;
  updateAclEntry(poolId: string, entry: AclEntry): Promise<void>;
  removeAclEntry(poolId: string, memberId: string): Promise<void>;
}
```

### PoolDataClient

Mirrors `IntrospectionClient` structure:
- Constructor takes `IAuthService`, `host`, `port`, `tls?`
- `baseUrl = buildPoolDataUrl(host, port, poolId, tls)` — note: poolId is passed per-call, so `baseUrl` is the root `/api/db` prefix
- Private `fetchWithAuth` and `requestWithRetry` methods identical to `IntrospectionClient`
- All methods serialize request bodies as JSON and parse `ApiEnvelope<T>` responses

### MockPoolDataAdapter

In-memory store: `Map<string, Map<string, BsonDocument[]>>` keyed by `poolId → collection → documents[]`.

Filter evaluation uses a recursive `matchesFilter(doc, filter)` function supporting:
- `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte` (field-level operators)
- `$in`, `$nin` (array membership)
- `$and`, `$or` (logical combinators)
- Plain equality shorthand: `{ field: value }` → `{ field: { $eq: value } }`

### QueryBuilder Component

Props: `onSubmit(options: FindOptions<BsonDocument>): void`, `loading: boolean`

State:
- `filterText: string` — raw JSON string for the filter
- `sortText: string` — raw JSON string for sort spec
- `projectionText: string` — raw JSON string for projection
- `limit: number` (default 20)
- `skip: number` (default 0)
- `filterError: string | null`

Validation: `JSON.parse(filterText)` on submit; sets `filterError` on `SyntaxError`.

### DocumentEditor Component

Props: `initialDoc: BsonDocument | null`, `onSubmit(doc: BsonDocument): void`, `onClose(): void`, `mode: 'insert' | 'edit'`

Renders a `<textarea>` (or MUI `TextField` multiline) with the JSON-serialized document. The `_id` field is shown as read-only text above the editor in edit mode. Submit button is disabled when `JSON.parse` throws.

### DocumentTable Component

Props: `documents: BsonDocument[]`

Derives columns from `Object.keys` union across all documents. Nested values rendered as `JSON.stringify(value).slice(0, 40) + '…'` with a MUI `Tooltip` showing the full value.

### DocumentTree Component

Props: `documents: BsonDocument[]`

Renders each document as a MUI `TreeView` (or equivalent recursive component) with expand/collapse per node.

### PoolQueryView Component

Props: `poolDataAdapter: IPoolDataAdapter`, `poolId: string`, `collection: string`

State: `queryOptions`, `result: FindResult<BsonDocument> | null`, `loading`, `error`, `viewMode: 'tree' | 'table'`, `editorState: { open: boolean; doc: BsonDocument | null; mode: 'insert' | 'edit' }`, `snackbar: { open: boolean; message: string }`

On mount: fires default query `{ filter: {}, limit: 20, skip: 0 }`.

### PoolManagementView Component

Props: `poolManagementAdapter: IPoolManagementAdapter`, `introspectionClient: IIntrospectionClient`

Tabs: "Create Pool" | "Manage ACL". Only rendered for Admin/System users (enforced in `AppShell`).

### NavigationTree Changes

- After loading pools for a connection, each pool node gains a sub-expand affordance.
- On pool node expand: calls `poolDataAdapter.listCollections(poolId)` and stores results in `AppState`.
- Collection nodes use route `pool:connId:poolId:collectionName`.
- Right-click context menu on pool nodes: "Create Collection", and (Admin only) "Delete Pool".
- Right-click context menu on collection nodes: "Drop Collection".

### AppShell Changes

- `AuthAwareContent` receives `poolDataAdapter: IPoolDataAdapter` and `poolManagementAdapter: IPoolManagementAdapter` as props (constructed in `AppShellInner` via `useMemo`, same pattern as `introspectionClient`).
- New route cases in the switch:
  - `lumen:pool-management` → `<PoolManagementView />`
  - Routes matching `pool:connId:poolId:collectionName` → `<PoolQueryView />`

---

## Data Models

### FindOptions (passed to adapter)

```typescript
export interface FindOptions<T> {
  filter?: FilterQuery<T>;
  sort?: Partial<Record<keyof T, 1 | -1>>;
  projection?: Partial<Record<keyof T, 0 | 1>>;
  limit?: number;
  skip?: number;
}
```

### IndexInfo

```typescript
export interface IndexInfo {
  name: string;
  key: Record<string, 1 | -1>;
  unique?: boolean;
}
```

### IndexSpec

```typescript
export interface IndexSpec {
  name: string;
  key: Record<string, 1 | -1>;
  unique?: boolean;
}
```

### AppState Extension

```typescript
// Added to AppState
activeCollections: Record<string, Record<string, string[]>>;
// keyed: connectionId → poolId → collectionNames[]
```

### New AppAction types

```typescript
| { type: 'SET_COLLECTIONS'; payload: { connectionId: string; poolId: string; collections: string[] } }
| { type: 'ADD_COLLECTION'; payload: { connectionId: string; poolId: string; name: string } }
| { type: 'REMOVE_COLLECTION'; payload: { connectionId: string; poolId: string; name: string } }
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: MockPoolDataAdapter filter fidelity

*For any* set of seeded documents and any `FilterQuery`, every document returned by `findDocuments` on the `MockPoolDataAdapter` must satisfy the filter, and no document that satisfies the filter must be omitted.

**Validates: Requirements 1.6, 10.1**

---

### Property 2: MockPoolDataAdapter count/find consistency

*For any* document set and any `FilterQuery`, the value returned by `countDocuments` must equal the length of the array returned by `findDocuments` with the same filter and no `limit`/`skip`.

**Validates: Requirements 10.5, 10.6**

---

### Property 3: MockPoolDataAdapter pagination

*For any* document set of size N, any `limit` L, and any `skip` S, `findDocuments` must return at most L documents and the first returned document must be the (S+1)-th document in the unfiltered, unsorted store.

**Validates: Requirements 10.2**

---

### Property 4: MockPoolDataAdapter insert round-trip

*For any* document without an `_id`, after calling `insertOne`, calling `findById` with the returned `_id` must return a document equal to the inserted document (with the assigned `_id`).

**Validates: Requirements 10.3**

---

### Property 5: MockPoolDataAdapter delete non-existent returns zero

*For any* `_id` that was never inserted into the `MockPoolDataAdapter`, calling `deleteOne` must return a deleted count of 0.

**Validates: Requirements 10.4**

---

### Property 6: MockPoolManagementAdapter create then exists

*For any* valid `IPoolCreateRequest`, after calling `createPool`, the returned `IPoolInfo` must have the same `name`, `encrypted`, `publicRead`, and `publicWrite` values as the request.

**Validates: Requirements 2.5**

---

### Property 7: MockPoolManagementAdapter delete non-existent returns error

*For any* `poolId` that was never created in the `MockPoolManagementAdapter`, calling `deletePool` must reject with an error.

**Validates: Requirements 2.6**

---

### Property 8: URL builder round-trip

*For any* valid `host` (non-empty string without slashes), `port` (1–65535), `poolId` (non-empty string), and `tls` boolean, parsing the URL produced by `buildPoolDataUrl` with the `URL` constructor must yield the same `hostname`, `port`, and a `pathname` that starts with `/api/db/` followed by the `poolId`.

**Validates: Requirements 3.1, 3.4**

---

### Property 9: URL builder TLS scheme

*For any* valid inputs, `buildPoolDataUrl` with `tls=true` must produce a URL starting with `https://`, and with `tls=false` or omitted must produce a URL starting with `http://`.

**Validates: Requirements 3.3**

---

### Property 10: QueryBuilder rejects invalid filter JSON

*For any* string that is not valid JSON, submitting it as the filter in `QueryBuilder` must result in a visible validation error and the `onSubmit` callback must not be called.

**Validates: Requirements 4.8**

---

### Property 11: PoolQueryView renders all returned documents

*For any* non-empty array of `BsonDocument` objects returned by the mock adapter, every document's `_id` must appear somewhere in the rendered `PoolQueryView` output (in both tree and tabular view modes).

**Validates: Requirements 4.3, 5.2**

---

### Property 12: Tabular view column headers equal key union

*For any* array of `BsonDocument` objects, the column headers rendered by `DocumentTable` must equal the union of all top-level keys across all documents (no more, no less).

**Validates: Requirements 5.3**

---

### Property 13: DocumentEditor disables submit on invalid JSON

*For any* string that is not valid JSON, the submit button in `DocumentEditor` must be disabled.

**Validates: Requirements 6.7**

---

### Property 14: Collection name validation

*For any* string, the collection name validator must accept it if and only if it is non-empty and contains only characters matching `[a-zA-Z0-9_-]`.

**Validates: Requirements 7.7**

---

### Property 15: PoolQueryView auto-executes default query on mount

*For any* `poolId` and `collectionName`, mounting `PoolQueryView` must result in exactly one call to `findDocuments` with `filter: {}`, `limit: 20`, and `skip: 0`.

**Validates: Requirements 9.3**

---

### Property 16: CRUD error leaves results unchanged

*For any* current result set and any CRUD operation that rejects with an error, the documents displayed in `PoolQueryView` after the error must equal the documents displayed before the operation.

**Validates: Requirements 6.6**

---

## Error Handling

| Scenario | Behavior |
|---|---|
| `findDocuments` network error | Display error alert; preserve last successful result |
| `insertOne` / `replaceOne` / `deleteOne` error | Show snackbar with error message; do not modify displayed results |
| `listCollections` error | Show error tooltip on pool node in NavigationTree |
| `createCollection` / `dropCollection` error | Show snackbar; leave tree unchanged |
| Pool management operation error | Show error message in PoolManagementView; leave state unchanged |
| Invalid filter JSON in QueryBuilder | Inline validation error; block submission |
| Invalid document JSON in DocumentEditor | Disable submit button |
| 401 from PoolDataClient | Retry once after token refresh (same as IntrospectionClient) |
| 403 from PoolDataClient | Display "Access denied" error; do not retry |

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required and complementary:

- **Unit tests** cover specific examples, integration points, and error conditions.
- **Property tests** verify universal correctness across randomly generated inputs.

### Property-Based Testing

Library: **fast-check** (already in devDependencies).

Each property test must run a minimum of **100 iterations** (`numRuns: 100`).

Each test must be tagged with a comment in this format:
```
// Feature: pool-data-gui, Property N: <property title>
```

Each correctness property listed above must be implemented as a single property-based test.

### Unit Testing

Unit tests cover:
- Specific CRUD flow examples (insert → find → update → delete)
- Error state rendering (network error, 403, 404)
- Navigation routing (collection node click → correct selectedNodeId)
- Admin-only access enforcement (PoolManagementView hidden for User role)
- DocumentEditor read-only `_id` in edit mode
- Pagination reset when limit changes

### Mock Adapter Usage

All component tests use `MockPoolDataAdapter` and `MockPoolManagementAdapter`. No real HTTP calls are made in tests. The mock adapters are seeded via their constructor or a `seed()` helper method.

### Test File Naming Convention

Following the existing pattern:
- `src/services/__tests__/poolDataClient.test.ts` — unit tests for PoolDataClient
- `src/services/__tests__/poolDataClient.property.test.ts` — property tests for MockPoolDataAdapter
- `src/services/__tests__/poolManagementClient.property.test.ts` — property tests for MockPoolManagementAdapter
- `src/services/__tests__/urlBuilder.property.test.ts` — extend existing file with new URL builder properties
- `src/components/__tests__/poolQueryView.test.tsx` — unit tests for PoolQueryView
- `src/components/__tests__/poolQueryView.property.test.tsx` — property tests for PoolQueryView
- `src/components/__tests__/documentTable.property.test.tsx` — property tests for DocumentTable
- `src/components/__tests__/documentEditor.property.test.tsx` — property tests for DocumentEditor
- `src/components/__tests__/navigationTree.collections.property.test.tsx` — property tests for collection nodes


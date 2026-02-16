# Implementation Plan: pool-data-gui

## Overview

Build the pool data GUI layer for Lumen in five incremental phases: (1) service interfaces and mock adapters, (2) URL builder extensions, (3) core query UI components, (4) CRUD and collection management, (5) pool management and full wiring. Each phase ends with a checkpoint. All component tests use the mock adapters — no live server required.

## Tasks

- [x] 1. Define adapter interfaces and extend types

  - [x] 1.1 Create `src/services/poolDataAdapter.ts` with `IPoolDataAdapter`, `FindResult`, `FindOptions`, `IndexInfo`, `IndexSpec` interfaces
    - Export all types from this file; no implementation yet
    - `FindOptions<T>` includes `filter`, `sort`, `projection`, `limit`, `skip`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 1.2 Create `src/services/poolManagementAdapter.ts` with `IPoolManagementAdapter`, `IPoolCreateRequest`, `AclEntry` interfaces
    - Export all types from this file; no implementation yet
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 1.3 Extend `src/state/AppContext.tsx` with `activeCollections` state field and `SET_COLLECTIONS`, `ADD_COLLECTION`, `REMOVE_COLLECTION` action types
    - Add reducer cases for the three new action types
    - _Requirements: 9.1_

- [x] 2. Implement MockPoolDataAdapter

  - [x] 2.1 Create `src/services/mockPoolDataAdapter.ts` implementing `IPoolDataAdapter` with an in-memory `Map<string, Map<string, BsonDocument[]>>` store
    - Implement `matchesFilter(doc, filter)` supporting `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$and`, `$or`, and plain equality shorthand
    - Implement `findDocuments` with filter, sort, limit, skip applied in memory
    - Implement `countDocuments` using the same filter logic
    - Implement `findById`, `insertOne` (auto-assign `_id` via `crypto.randomUUID()` if absent), `replaceOne`, `updateOne`, `deleteOne`
    - Implement `insertMany`, `updateMany`, `deleteMany`
    - Implement `listCollections`, `createCollection`, `dropCollection`
    - Implement `listIndexes`, `createIndex`, `dropIndex` (index metadata stored but not enforced)
    - Implement `distinctValues`, `aggregate` (aggregate can return empty array for now)
    - _Requirements: 1.5, 1.6, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 2.2 Write property test for MockPoolDataAdapter filter fidelity
    - **Property 1: MockPoolDataAdapter filter fidelity**
    - **Validates: Requirements 1.6, 10.1**
    - File: `src/services/__tests__/poolDataClient.property.test.ts`

  - [x] 2.3 Write property test for MockPoolDataAdapter count/find consistency
    - **Property 2: MockPoolDataAdapter count/find consistency**
    - **Validates: Requirements 10.5, 10.6**

  - [x] 2.4 Write property test for MockPoolDataAdapter pagination
    - **Property 3: MockPoolDataAdapter pagination**
    - **Validates: Requirements 10.2**

  - [x] 2.5 Write property test for MockPoolDataAdapter insert round-trip
    - **Property 4: MockPoolDataAdapter insert round-trip**
    - **Validates: Requirements 10.3**

  - [x] 2.6 Write property test for MockPoolDataAdapter delete non-existent returns zero
    - **Property 5: MockPoolDataAdapter delete non-existent returns zero**
    - **Validates: Requirements 10.4**

- [x] 3. Implement MockPoolManagementAdapter

  - [x] 3.1 Create `src/services/mockPoolManagementAdapter.ts` implementing `IPoolManagementAdapter` with an in-memory pool and ACL store
    - `createPool` assigns a UUID `poolId`, stores the pool, returns `IPoolInfo`
    - `deletePool` removes the pool or throws if not found
    - `getAcl`, `addAclEntry`, `updateAclEntry`, `removeAclEntry` operate on an in-memory ACL map
    - _Requirements: 2.4, 2.5, 2.6_

  - [x] 3.2 Write property test for MockPoolManagementAdapter create then exists
    - **Property 6: MockPoolManagementAdapter create then exists**
    - **Validates: Requirements 2.5**
    - File: `src/services/__tests__/poolManagementClient.property.test.ts`

  - [x] 3.3 Write property test for MockPoolManagementAdapter delete non-existent returns error
    - **Property 7: MockPoolManagementAdapter delete non-existent returns error**
    - **Validates: Requirements 2.6**

- [x] 4. Extend URL builder

  - [x] 4.1 Add `buildPoolDataUrl(host, port, poolId, tls?)` and `buildPoolManagementUrl(host, port, tls?)` to `src/services/urlBuilder.ts`
    - `buildPoolDataUrl` returns `http(s)://host:port/api/db/:poolId`
    - `buildPoolManagementUrl` returns `http(s)://host:port/api/pools`
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 4.2 Write property tests for URL builder round-trip and TLS scheme
    - **Property 8: URL builder round-trip**
    - **Property 9: URL builder TLS scheme**
    - **Validates: Requirements 3.1, 3.3, 3.4**
    - Extend existing `src/services/__tests__/urlBuilder.property.test.ts`

- [x] 5. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement PoolDataClient (HTTP)

  - [x] 6.1 Create `src/services/poolDataClient.ts` implementing `IPoolDataAdapter`
    - Constructor: `(authService: IAuthService, host: string, port: number, tls?: boolean)`
    - Private `fetchWithAuth` and `requestWithRetry` methods mirroring `IntrospectionClient` (retry on 401)
    - All methods call `/api/db/:poolId/:collection` endpoints, serialize bodies as JSON, parse `ApiEnvelope<T>` responses
    - _Requirements: 1.7_

  - [x] 6.2 Create `src/services/poolManagementClient.ts` implementing `IPoolManagementAdapter`
    - Constructor: `(authService: IAuthService, host: string, port: number, tls?: boolean)`
    - Calls `/api/pools/*` endpoints with Bearer auth
    - _Requirements: 2.7_

- [x] 7. Implement QueryBuilder component

  - [x] 7.1 Create `src/components/QueryBuilder.tsx`
    - Props: `onSubmit(options: FindOptions<BsonDocument>): void`, `loading: boolean`
    - State: `filterText`, `sortText`, `projectionText`, `limit` (default 20), `skip` (default 0), `filterError`
    - Validate `filterText` via `JSON.parse` on submit; set `filterError` on `SyntaxError`
    - MUI `TextField` for filter/sort/projection, `TextField` type="number" for limit/skip, `Button` for submit
    - _Requirements: 4.1, 4.8_

  - [x] 7.2 Create `src/i18n/translations/queryBuilder.ts` with EN/FR strings
    - Keys: `filterLabel`, `sortLabel`, `projectionLabel`, `limitLabel`, `skipLabel`, `submitLabel`, `filterError`, `loadingAriaLabel`

  - [x] 7.3 Write property test for QueryBuilder rejects invalid filter JSON
    - **Property 10: QueryBuilder rejects invalid filter JSON**
    - **Validates: Requirements 4.8**
    - File: `src/components/__tests__/queryBuilder.property.test.tsx`

- [x] 8. Implement DocumentEditor component

  - [x] 8.1 Create `src/components/DocumentEditor.tsx`
    - Props: `initialDoc: BsonDocument | null`, `onSubmit(doc: BsonDocument): void`, `onClose(): void`, `mode: 'insert' | 'edit'`
    - MUI `Dialog` containing a multiline `TextField` for JSON editing
    - In edit mode, display `_id` as read-only `Typography` above the editor
    - Submit button disabled when `JSON.parse(text)` throws
    - _Requirements: 6.1, 6.3, 6.7, 6.8_

  - [x] 8.2 Create `src/i18n/translations/documentEditor.ts` with EN/FR strings
    - Keys: `title`, `insertTitle`, `editTitle`, `idLabel`, `submitLabel`, `cancelLabel`, `jsonError`

  - [x] 8.3 Write property test for DocumentEditor disables submit on invalid JSON
    - **Property 13: DocumentEditor disables submit on invalid JSON**
    - **Validates: Requirements 6.7**
    - File: `src/components/__tests__/documentEditor.property.test.tsx`

- [x] 9. Implement DocumentTable component

  - [x] 9.1 Create `src/components/DocumentTable.tsx`
    - Props: `documents: BsonDocument[]`
    - Derive columns from union of all top-level keys across all documents
    - Render nested values as `JSON.stringify(value).slice(0, 40) + '…'` with MUI `Tooltip` showing full value
    - Use MUI `Table`, `TableHead`, `TableBody`, `TableRow`, `TableCell`
    - _Requirements: 5.3, 5.4_

  - [x] 9.2 Write property test for tabular view column headers equal key union
    - **Property 12: Tabular view column headers equal key union**
    - **Validates: Requirements 5.3**
    - File: `src/components/__tests__/documentTable.property.test.tsx`

- [x] 10. Implement DocumentTree component

  - [x] 10.1 Create `src/components/DocumentTree.tsx`
    - Props: `documents: BsonDocument[]`
    - Render each document as a recursive expandable tree using MUI `Collapse` or a simple recursive component
    - Each node shows `key: value`; nested objects/arrays are collapsible
    - _Requirements: 5.2_

- [x] 11. Implement PoolQueryView

  - [x] 11.1 Create `src/components/PoolQueryView.tsx`
    - Props: `poolDataAdapter: IPoolDataAdapter`, `poolId: string`, `collection: string`
    - State: `queryOptions`, `result: FindResult<BsonDocument> | null`, `loading`, `error`, `viewMode: 'tree' | 'table'`, `editorState`, `snackbar`
    - On mount: fire default query `{ filter: {}, limit: 20, skip: 0 }`
    - Render `QueryBuilder`, view mode toggle (MUI `ToggleButtonGroup`), `DocumentTable` or `DocumentTree` based on mode
    - Render "Insert Document" button; on click open `DocumentEditor` in insert mode
    - Each document row has "Edit" and "Delete" icon buttons
    - On delete: show MUI `Dialog` confirmation; on confirm call `deleteOne`
    - On CRUD error: show MUI `Snackbar`; preserve current results
    - Pagination: MUI `TablePagination` or manual prev/next buttons updating `skip`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 5.1, 5.5, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 9.3_

  - [x] 11.2 Create `src/i18n/translations/poolQueryView.ts` with EN/FR strings
    - Keys: `title`, `insertDocument`, `editDocument`, `deleteDocument`, `confirmDelete`, `confirmDeleteMessage`, `cancel`, `confirm`, `jsonView`, `tableView`, `emptyState`, `fetchError`, `loadingAriaLabel`, `page`, `rowsPerPage`

  - [x] 11.3 Write property test for PoolQueryView renders all returned documents
    - **Property 11: PoolQueryView renders all returned documents**
    - **Validates: Requirements 4.3, 5.2**
    - File: `src/components/__tests__/poolQueryView.property.test.tsx`

  - [x] 11.4 Write property test for PoolQueryView auto-executes default query on mount
    - **Property 15: PoolQueryView auto-executes default query on mount**
    - **Validates: Requirements 9.3**

  - [x] 11.5 Write property test for CRUD error leaves results unchanged
    - **Property 16: CRUD error leaves results unchanged**
    - **Validates: Requirements 6.6**

  - [x] 11.6 Write unit tests for PoolQueryView
    - Test empty state message when findDocuments returns `[]`
    - Test error alert when findDocuments rejects
    - Test pagination: changing page calls findDocuments with updated skip
    - Test limit change resets to page 1
    - Test view mode toggle persists across result refresh
    - File: `src/components/__tests__/poolQueryView.test.tsx`
    - _Requirements: 4.4, 4.5, 4.6, 4.7, 5.5_

- [x] 12. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Extend NavigationTree with collection nodes

  - [x] 13.1 Update `src/components/NavigationTree.tsx` to load and display collection nodes under each pool node
    - Accept `poolDataAdapter?: IPoolDataAdapter` prop (optional, falls back to no collection loading)
    - On pool node expand: call `poolDataAdapter.listCollections(poolId)`, dispatch `SET_COLLECTIONS`
    - Render collection child nodes with route `pool:connId:poolId:collectionName`
    - Show `CircularProgress` while loading collections; show error tooltip on failure
    - _Requirements: 7.1, 9.1, 9.2, 9.4, 9.5_

  - [x] 13.2 Add right-click context menu to pool nodes in `NavigationTree`
    - MUI `Menu` anchored to the pool node on right-click or a `MoreVert` icon button
    - Items: "Create Collection" (all users), "Delete Pool" (Admin/System only)
    - "Create Collection": show inline `TextField` for name with validation; on confirm call `poolDataAdapter.createCollection`, dispatch `ADD_COLLECTION`
    - "Delete Pool": show MUI `Dialog` confirmation; on confirm call `poolManagementAdapter.deletePool`
    - _Requirements: 7.2, 7.3, 8.4_

  - [x] 13.3 Add right-click context menu to collection nodes in `NavigationTree`
    - Items: "Drop Collection"
    - On confirm: call `poolDataAdapter.dropCollection`, dispatch `REMOVE_COLLECTION`
    - _Requirements: 7.4, 7.5, 7.6_

  - [x] 13.4 Add collection name validation utility `src/services/validation.ts` (extend existing file)
    - `isValidCollectionName(name: string): boolean` — non-empty, matches `/^[a-zA-Z0-9_-]+$/`
    - _Requirements: 7.7_

  - [x] 13.5 Write property test for collection name validation
    - **Property 14: Collection name validation**
    - **Validates: Requirements 7.7**
    - Extend `src/services/__tests__/validation.property.test.ts`

  - [x] 13.6 Write property test for NavigationTree renders collection child nodes
    - **Property (from 7.1/9.1): NavigationTree renders one child node per collection**
    - File: `src/components/__tests__/navigationTree.collections.property.test.tsx`
    - _Requirements: 7.1, 9.1_

- [x] 14. Implement PoolManagementView

  - [x] 14.1 Create `src/components/PoolManagementView.tsx`
    - Props: `poolManagementAdapter: IPoolManagementAdapter`, `introspectionClient: IIntrospectionClient`
    - Only rendered for Admin/System users (enforced in AppShell)
    - Tabs: "Create Pool" | "Manage ACL"
    - Create Pool tab: form with pool name `TextField`, encrypted `Switch`, publicRead/publicWrite `Switch`es, submit button
    - Manage ACL tab: pool selector, ACL entry list with add/edit/remove controls
    - On any error: display MUI `Alert` with error message; leave state unchanged
    - _Requirements: 8.1, 8.2, 8.3, 8.5, 8.6, 8.7, 8.8_

  - [x] 14.2 Create `src/i18n/translations/poolManagementView.ts` with EN/FR strings
    - Keys: `title`, `createPoolTab`, `manageAclTab`, `poolNameLabel`, `encryptedLabel`, `publicReadLabel`, `publicWriteLabel`, `createButton`, `deletePoolButton`, `confirmDelete`, `aclMemberIdLabel`, `aclPermissionsLabel`, `addEntryButton`, `removeEntryButton`, `saveButton`, `errorPrefix`

  - [x] 14.3 Write unit tests for PoolManagementView
    - Test that PoolManagementView is not rendered for User role
    - Test create pool form submission calls createPool with correct args
    - Test error display when createPool rejects
    - File: `src/components/__tests__/poolManagementView.test.tsx`
    - _Requirements: 8.1, 8.3, 8.7, 8.8_

- [x] 15. Wire everything into AppShell

  - [x] 15.1 Update `src/components/AppShell.tsx` `AppShellInner` to construct `PoolDataClient` and `PoolManagementClient` via `useMemo` (same pattern as `introspectionClient`)
    - In development/test mode, use `MockPoolDataAdapter` and `MockPoolManagementAdapter` (controlled by an env flag or prop)
    - Pass adapters down to `AuthAwareContent`
    - _Requirements: 1.7, 2.7_

  - [x] 15.2 Update `AuthAwareContent` switch statement to handle new routes
    - `lumen:pool-management` → `<PoolManagementView />` (Admin/System only)
    - Routes matching `pool:connId:poolId:collectionName` → `<PoolQueryView poolId={poolId} collection={collectionName} poolDataAdapter={...} />`
    - _Requirements: 8.1, 8.8, 9.2_

  - [x] 15.3 Add "Pool Management" navigation item to `NavigationTree` for Admin/System users
    - Route: `lumen:pool-management`
    - Icon: `ManageAccountsIcon` or `AdminPanelSettingsIcon`
    - Only visible when `isAdmin` is true
    - Add EN/FR translation key to `src/i18n/translations/navigation.ts`
    - _Requirements: 8.1, 8.8_

  - [x] 15.4 Pass `poolDataAdapter` and `poolManagementAdapter` props to `NavigationTree` from `AppShellInner`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 15.5 Write integration test for AppShell routing to PoolQueryView
    - Test that selecting a collection node renders PoolQueryView with correct poolId and collection
    - File: `src/components/__tests__/appShell.poolData.test.tsx`
    - _Requirements: 9.2_

- [x] 16. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- `MockPoolDataAdapter` and `MockPoolManagementAdapter` are the primary testing vehicles — all component tests use them
- `PoolDataClient` and `PoolManagementClient` are wired in `AppShell` but can be swapped for mocks via a prop or env flag until the backend endpoints are live
- Property tests use `fast-check` with `numRuns: 100` minimum
- Each property test file includes a comment `// Feature: pool-data-gui, Property N: <title>`
- The `brightchain-db` middleware is expected at `/api/db/:poolId` — no changes needed to `urlBuilder` once the backend mounts it

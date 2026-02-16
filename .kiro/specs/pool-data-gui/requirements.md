# Requirements Document

## Introduction

The pool-data-gui feature transforms Lumen from a read-only introspection tool into a full database GUI client — analogous to Robo3T or MongoDB Compass — for BrightChain nodes. It adds a pool query interface with data visualization, CRUD operations on pool documents, pool lifecycle management (create/delete/ACL), and collection management. The Lumen client is built against a well-defined adapter interface so it can operate with mock data while the backend team exposes the new `brightchain-db` middleware and pool management endpoints.

## Glossary

- **Pool_Data_Client**: The new service class (analogous to `IntrospectionClient`) that communicates with `/api/db/:poolId` endpoints.
- **Pool_Data_Adapter**: The interface (`IPoolDataAdapter`) that `Pool_Data_Client` implements, enabling mock substitution in tests.
- **Pool_Management_Client**: The service class that communicates with pool lifecycle and ACL management endpoints.
- **Pool_Management_Adapter**: The interface (`IPoolManagementAdapter`) that `Pool_Management_Client` implements.
- **Collection**: A named group of documents within a pool, analogous to a MongoDB collection.
- **BsonDocument**: The base document type from `@brightchain/brightchain-lib`; every document has an `_id` field.
- **FilterQuery**: A MongoDB-style filter object used to select documents (`FilterQuery<T>` from `@brightchain/brightchain-lib`).
- **QueryResult**: The paginated response returned by a find or aggregate operation, containing documents and metadata.
- **DocumentEditor**: The JSON editor component used to compose or modify a single document.
- **QueryBuilder**: The UI component that lets users compose a `FilterQuery`, sort, projection, limit, and skip.
- **CollectionBrowser**: The view that lists collections within a pool and allows creating or dropping them.
- **PoolQueryView**: The primary view for querying and browsing documents in a collection.
- **PoolManagementView**: The view for creating pools, deleting pools, and managing ACLs.
- **MockPoolDataAdapter**: A test-only in-memory implementation of `IPoolDataAdapter`.
- **MockPoolManagementAdapter**: A test-only in-memory implementation of `IPoolManagementAdapter`.

---

## Requirements

### Requirement 1: Pool Data Adapter Interface

**User Story:** As a frontend developer, I want a typed adapter interface for pool data operations, so that I can build and test the UI against a mock while the backend endpoints are being developed.

#### Acceptance Criteria

1. THE Pool_Data_Adapter SHALL define typed methods for: `findDocuments`, `findById`, `insertOne`, `updateOne`, `replaceOne`, `deleteOne`, `insertMany`, `updateMany`, `deleteMany`, `countDocuments`, `distinctValues`, `aggregate`, `listCollections`, `createCollection`, `dropCollection`, `listIndexes`, `createIndex`, `dropIndex`.
2. THE Pool_Data_Adapter SHALL accept `poolId` and `collection` as parameters on every collection-scoped method.
3. THE Pool_Data_Adapter SHALL use `FilterQuery<BsonDocument>`, `UpdateQuery<BsonDocument>`, and `FindOptions<BsonDocument>` as query parameter types.
4. THE Pool_Data_Adapter SHALL return `Promise`-wrapped typed results for all methods.
5. THE MockPoolDataAdapter SHALL implement `IPoolDataAdapter` entirely in memory with no network calls.
6. WHEN the MockPoolDataAdapter is seeded with documents, THE MockPoolDataAdapter SHALL return those documents from `findDocuments` filtered by the provided `FilterQuery`.
7. THE Pool_Data_Client SHALL implement `IPoolDataAdapter` by calling `/api/db/:poolId/:collection` endpoints with Bearer token authentication, following the same retry-on-401 pattern as `IntrospectionClient`.

### Requirement 2: Pool Management Adapter Interface

**User Story:** As a frontend developer, I want a typed adapter interface for pool lifecycle and ACL operations, so that I can build and test pool management UI against a mock.

#### Acceptance Criteria

1. THE Pool_Management_Adapter SHALL define typed methods for: `createPool`, `deletePool`, `getAcl`, `addAclEntry`, `removeAclEntry`, `updateAclEntry`.
2. THE Pool_Management_Adapter SHALL accept a `poolId` parameter on all pool-scoped methods.
3. THE Pool_Management_Adapter SHALL return `Promise`-wrapped typed results for all methods.
4. THE MockPoolManagementAdapter SHALL implement `IPoolManagementAdapter` entirely in memory with no network calls.
5. WHEN `createPool` is called on the MockPoolManagementAdapter, THE MockPoolManagementAdapter SHALL add the new pool to its internal state and return the created pool's metadata.
6. WHEN `deletePool` is called on the MockPoolManagementAdapter for a pool that does not exist, THE MockPoolManagementAdapter SHALL return an error result.
7. THE Pool_Management_Client SHALL implement `IPoolManagementAdapter` by calling the pool management REST endpoints with Bearer token authentication.

### Requirement 3: URL Builder Extension

**User Story:** As a developer, I want URL builder functions for the new pool data and pool management endpoints, so that all URL construction is centralized and testable.

#### Acceptance Criteria

1. THE URL_Builder SHALL expose a `buildPoolDataUrl(host, port, poolId, tls?)` function that returns `http(s)://host:port/api/db/:poolId`.
2. THE URL_Builder SHALL expose a `buildPoolManagementUrl(host, port, tls?)` function that returns `http(s)://host:port/api/pools`.
3. WHEN `tls` is `true`, THE URL_Builder SHALL use the `https` scheme; WHEN `tls` is `false` or omitted, THE URL_Builder SHALL use the `http` scheme.
4. FOR ALL valid `(host, port, poolId, tls)` inputs, parsing the URL produced by `buildPoolDataUrl` SHALL yield the same `host`, `port`, and path prefix `/api/db/:poolId` (round-trip property).

### Requirement 4: Pool Query Interface

**User Story:** As a user, I want to query documents in a pool's collection using filters, sort, and pagination, so that I can find and inspect specific data.

#### Acceptance Criteria

1. WHEN a user selects a pool and collection in the navigation tree, THE PoolQueryView SHALL display a QueryBuilder panel and a results area.
2. WHEN a user submits a query in the QueryBuilder, THE PoolQueryView SHALL call `Pool_Data_Adapter.findDocuments` with the composed `FilterQuery`, sort, projection, limit, and skip, then display the results.
3. WHEN `findDocuments` returns documents, THE PoolQueryView SHALL render each document in both a JSON tree view and a tabular view, switchable by the user.
4. WHEN `findDocuments` returns an empty result set, THE PoolQueryView SHALL display an empty-state message.
5. IF `findDocuments` returns an error, THEN THE PoolQueryView SHALL display the error message and preserve the last successful result.
6. WHEN the user changes the page in the results area, THE PoolQueryView SHALL call `findDocuments` again with the updated `skip` value.
7. WHEN the user changes the `limit` value, THE PoolQueryView SHALL reset to page 1 and re-execute the query.
8. THE QueryBuilder SHALL validate that the filter JSON is syntactically valid before submitting; IF the filter JSON is invalid, THEN THE QueryBuilder SHALL display an inline validation error and prevent submission.

### Requirement 5: Data Visualization

**User Story:** As a user, I want to view query results as a JSON tree or as a table, so that I can choose the most readable format for the data.

#### Acceptance Criteria

1. THE PoolQueryView SHALL provide a toggle control to switch between JSON tree view and tabular view.
2. WHEN JSON tree view is active, THE PoolQueryView SHALL render each document as an expandable/collapsible JSON tree.
3. WHEN tabular view is active, THE PoolQueryView SHALL derive column headers from the union of all top-level keys across the result set and render one row per document.
4. WHEN tabular view is active and a cell value is a nested object or array, THE PoolQueryView SHALL render the cell as a truncated JSON string with a tooltip showing the full value.
5. WHEN the result set changes, THE PoolQueryView SHALL preserve the user's current view mode (JSON tree or tabular).

### Requirement 6: CRUD Operations

**User Story:** As a user, I want to create, update, and delete documents in a pool's collection, so that I can manage data directly from the GUI.

#### Acceptance Criteria

1. WHEN a user clicks "Insert Document", THE PoolQueryView SHALL open a DocumentEditor pre-populated with an empty `{}` template.
2. WHEN a user submits a valid document in the DocumentEditor, THE PoolQueryView SHALL call `Pool_Data_Adapter.insertOne` and, on success, refresh the current query results.
3. WHEN a user clicks "Edit" on a document row, THE PoolQueryView SHALL open the DocumentEditor pre-populated with the selected document's current data.
4. WHEN a user submits an edited document in the DocumentEditor, THE PoolQueryView SHALL call `Pool_Data_Adapter.replaceOne` with the document's `_id` and, on success, refresh the current query results.
5. WHEN a user clicks "Delete" on a document row, THE PoolQueryView SHALL display a confirmation dialog; WHEN the user confirms, THE PoolQueryView SHALL call `Pool_Data_Adapter.deleteOne` and, on success, remove the document from the displayed results.
6. IF any CRUD operation returns an error, THEN THE PoolQueryView SHALL display the error in a non-blocking snackbar and leave the results unchanged.
7. THE DocumentEditor SHALL validate that the document JSON is syntactically valid before enabling the submit button.
8. WHEN the DocumentEditor is open for an edit operation, THE DocumentEditor SHALL display the document's `_id` as read-only.

### Requirement 7: Collection Management

**User Story:** As a user, I want to list, create, and drop collections within a pool, so that I can manage the pool's data structure.

#### Acceptance Criteria

1. WHEN a pool node is expanded in the navigation tree, THE NavigationTree SHALL list the pool's collections as child nodes by calling `Pool_Data_Adapter.listCollections`.
2. WHEN a user right-clicks a pool node in the navigation tree, THE NavigationTree SHALL display a context menu with "Create Collection" and (for Admin/System users) "Delete Pool" options.
3. WHEN a user selects "Create Collection", THE NavigationTree SHALL display an inline input for the collection name; WHEN the user confirms, THE NavigationTree SHALL call `Pool_Data_Adapter.createCollection` and refresh the collection list.
4. WHEN a user right-clicks a collection node, THE NavigationTree SHALL display a context menu with "Drop Collection" option.
5. WHEN a user selects "Drop Collection", THE NavigationTree SHALL display a confirmation dialog; WHEN the user confirms, THE NavigationTree SHALL call `Pool_Data_Adapter.dropCollection` and remove the collection node.
6. IF `createCollection` or `dropCollection` returns an error, THEN THE NavigationTree SHALL display the error in a snackbar and leave the tree unchanged.
7. THE collection name input SHALL validate that the name is non-empty and contains only alphanumeric characters, underscores, and hyphens before enabling confirmation.

### Requirement 8: Pool Management

**User Story:** As an Admin user, I want to create and delete pools and manage their ACLs, so that I can administer the BrightChain node's data organization.

#### Acceptance Criteria

1. WHERE the current user's MemberType is Admin or System, THE PoolManagementView SHALL be accessible from the navigation tree.
2. WHEN an Admin user clicks "Create Pool", THE PoolManagementView SHALL display a form for pool name, encryption setting, and initial ACL entries.
3. WHEN an Admin user submits the create pool form with valid inputs, THE PoolManagementView SHALL call `Pool_Management_Adapter.createPool` and, on success, add the new pool to the navigation tree.
4. WHEN an Admin user selects "Delete Pool" from the pool context menu, THE PoolManagementView SHALL display a confirmation dialog; WHEN the user confirms, THE PoolManagementView SHALL call `Pool_Management_Adapter.deletePool` and remove the pool from the navigation tree.
5. WHEN an Admin user opens the ACL panel for a pool, THE PoolManagementView SHALL call `Pool_Management_Adapter.getAcl` and display the current ACL entries.
6. WHEN an Admin user adds, modifies, or removes an ACL entry, THE PoolManagementView SHALL call the corresponding `addAclEntry`, `updateAclEntry`, or `removeAclEntry` method and refresh the ACL display.
7. IF any pool management operation returns an error, THEN THE PoolManagementView SHALL display the error message and leave the current state unchanged.
8. WHERE the current user's MemberType is User, THE PoolManagementView SHALL NOT be accessible and pool management context menu items SHALL be hidden.

### Requirement 9: Navigation Tree Integration

**User Story:** As a user, I want pool collections to appear as child nodes in the navigation tree, so that I can navigate directly to a collection's query view.

#### Acceptance Criteria

1. WHEN a pool node is expanded and collections are loaded, THE NavigationTree SHALL render one child node per collection under the pool node.
2. WHEN a user clicks a collection node, THE AppShell SHALL navigate to the PoolQueryView for that pool and collection, using the route pattern `pool:connId:poolId:collectionName`.
3. WHEN the PoolQueryView is mounted with a `poolId` and `collectionName`, THE PoolQueryView SHALL automatically execute a default query (`{}` filter, limit 20, skip 0) and display the results.
4. WHEN collections are loading, THE NavigationTree SHALL display a loading indicator in place of the collection list.
5. IF collection loading fails, THE NavigationTree SHALL display an error indicator on the pool node with the error message in a tooltip.

### Requirement 10: Mock Adapter Fidelity

**User Story:** As a developer, I want the mock adapters to faithfully simulate the real backend behavior, so that UI development and testing can proceed without a live server.

#### Acceptance Criteria

1. THE MockPoolDataAdapter SHALL support `FilterQuery` with `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, and `$and`/`$or` operators applied in memory.
2. WHEN `findDocuments` is called on the MockPoolDataAdapter with a `limit` and `skip`, THE MockPoolDataAdapter SHALL return at most `limit` documents starting from offset `skip`.
3. WHEN `insertOne` is called on the MockPoolDataAdapter, THE MockPoolDataAdapter SHALL assign a unique `_id` to the document if none is provided, add it to the in-memory store, and return the inserted document.
4. WHEN `deleteOne` is called on the MockPoolDataAdapter for a document that does not exist, THE MockPoolDataAdapter SHALL return a result indicating zero documents deleted.
5. WHEN `countDocuments` is called on the MockPoolDataAdapter, THE MockPoolDataAdapter SHALL return the count of documents matching the provided `FilterQuery`.
6. FOR ALL valid `FilterQuery` objects, the count returned by `countDocuments` on the MockPoolDataAdapter SHALL equal the length of the array returned by `findDocuments` with the same filter and no limit/skip (consistency property).

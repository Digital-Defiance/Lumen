# Requirements Document

## Introduction

The Lumen GUI client was developed against mocked data and needs an end-to-end wiring audit against the BrightChain node protocol specification. This audit covers every service layer (ConnectionTester, URL Builder, AuthService, IntrospectionClient, WebSocketManager), error handling, access control gating, and TLS support to ensure the client correctly implements the protocol defined in LUMEN-PROTOCOL.md and lumen-client-protocol.md.

## Glossary

- **Lumen_Client**: The React+TypeScript+MUI GUI application that connects to a BrightChain node
- **BrightChain_Node**: The backend API server that Lumen connects to, serving REST and WebSocket endpoints
- **Protocol_Spec**: The authoritative protocol documents (LUMEN-PROTOCOL.md and lumen-client-protocol.md)
- **Connection_Tester**: The service (`connectionTester.ts`) that verifies reachability of a BrightChain node
- **URL_Builder**: The service (`urlBuilder.ts`) that constructs REST and WebSocket URLs
- **Auth_Service**: The service (`authService.ts`) that handles login, registration, token storage, and refresh
- **Introspection_Client**: The service (`introspectionClient.ts`) that calls `/api/introspection/*` REST endpoints
- **WebSocket_Manager**: The service (`webSocketManager.ts`) that manages the real-time event channel
- **API_Envelope**: The standard `{ success, message, data }` response wrapper used by all introspection endpoints
- **JWT**: JSON Web Token used for authentication, containing memberId, username, type, iat, and exp fields
- **Member_Type**: One of "User", "Admin", or "System", determining access tier
- **Navigation_Tree**: The sidebar component that gates admin-only views based on Member_Type

## Requirements

### Requirement 1: Connection Tester Protocol Compliance

**User Story:** As a user, I want the connection tester to verify node reachability using a valid protocol endpoint, so that connection tests work against real BrightChain nodes.

#### Acceptance Criteria

1. WHEN the Connection_Tester tests a node, THE Connection_Tester SHALL send a GET request to `/api/introspection/status` with a Bearer JWT authorization header instead of `/api/health` with Basic auth
2. WHEN the Connection_Tester receives a response with `{ success: true }` in the API_Envelope, THE Connection_Tester SHALL report a successful connection with the measured response time
3. IF the Connection_Tester receives a 401 status code, THEN THE Connection_Tester SHALL report an authentication failure with errorCategory "auth"
4. IF the Connection_Tester request times out after 10 seconds, THEN THE Connection_Tester SHALL report a timeout error with errorCategory "timeout"
5. IF the Connection_Tester cannot reach the host, THEN THE Connection_Tester SHALL report an unreachable error with errorCategory "unreachable"

### Requirement 2: URL Builder TLS Support

**User Story:** As a developer deploying Lumen in production, I want the URL builder to support configurable TLS, so that connections use https/wss when TLS is enabled.

#### Acceptance Criteria

1. WHEN TLS is disabled, THE URL_Builder SHALL construct base URLs using the `http` scheme
2. WHEN TLS is enabled, THE URL_Builder SHALL construct base URLs using the `https` scheme
3. WHEN TLS is disabled, THE URL_Builder SHALL construct WebSocket URLs using the `ws` scheme
4. WHEN TLS is enabled, THE URL_Builder SHALL construct WebSocket URLs using the `wss` scheme
5. THE URL_Builder SHALL construct introspection URLs by appending `/api/introspection` to the base URL
6. THE URL_Builder SHALL construct WebSocket URLs with path `/ws/client` and query parameter `token` set to the provided JWT
7. THE URL_Builder SHALL construct auth URLs by appending `/api/user/login` or `/api/user/register` to the base URL

### Requirement 3: Auth Flow Protocol Compliance

**User Story:** As a user, I want the authentication flow to match the BrightChain protocol exactly, so that login and registration work against real nodes.

#### Acceptance Criteria

1. WHEN a user registers, THE Auth_Service SHALL POST to `/api/user/register` with a JSON body containing username, email, and password fields
2. WHEN a user logs in, THE Auth_Service SHALL POST to `/api/user/login` with a JSON body containing username and password fields
3. WHEN the auth endpoint returns 200, THE Auth_Service SHALL parse the response directly as `{ token, memberId, energyBalance }` without expecting an API_Envelope wrapper
4. WHEN the auth endpoint returns 400, THE Auth_Service SHALL throw a ValidationError
5. WHEN the auth endpoint returns 401, THE Auth_Service SHALL throw an AuthError
6. WHEN the auth endpoint returns 409, THE Auth_Service SHALL throw a ConflictError
7. WHEN a JWT is received, THE Auth_Service SHALL decode the payload to extract the Member_Type from the `type` field
8. WHEN a REST call returns 401, THE Auth_Service SHALL attempt to re-login using stored credentials and retry the original request
9. WHEN the WebSocket_Manager receives an `auth:token_expiring` event, THE Auth_Service SHALL re-login to obtain a fresh token

### Requirement 4: Introspection Client Endpoint Compliance

**User Story:** As a developer, I want the introspection client to call the correct endpoints with proper methods and parse responses correctly, so that all node data is accurately retrieved.

#### Acceptance Criteria

1. THE Introspection_Client SHALL send GET requests to `/api/introspection/status` and parse the response data as INodeStatus from the API_Envelope
2. THE Introspection_Client SHALL send GET requests to `/api/introspection/peers` and parse the response data as INetworkTopology from the API_Envelope
3. THE Introspection_Client SHALL send GET requests to `/api/introspection/pools` and parse the response data as IPoolInfo[] from the API_Envelope
4. THE Introspection_Client SHALL send GET requests to `/api/introspection/pools/:poolId` and parse the response data as IPoolDetail from the API_Envelope
5. THE Introspection_Client SHALL send GET requests to `/api/introspection/stats` and parse the response data as IBlockStoreStats from the API_Envelope
6. THE Introspection_Client SHALL send GET requests to `/api/introspection/energy` and parse the response data as IEnergyAccountStatus from the API_Envelope
7. THE Introspection_Client SHALL send GET requests to `/api/introspection/energy/:memberId` and parse the response data as IEnergyAccountStatus from the API_Envelope
8. THE Introspection_Client SHALL send POST requests to `/api/introspection/discover-pools` with an empty body and parse the response data as IPoolDiscoveryResult from the API_Envelope
9. THE Introspection_Client SHALL attach the JWT as a Bearer token in the Authorization header on every request
10. WHEN a request returns 401, THE Introspection_Client SHALL attempt token refresh via the Auth_Service and retry the request once

### Requirement 5: WebSocket Manager Protocol Compliance

**User Story:** As a user, I want real-time events to work correctly, so that the GUI updates live when the node state changes.

#### Acceptance Criteria

1. THE WebSocket_Manager SHALL connect to `ws://{host}:{port}/ws/client?token={jwt}` (or `wss://` when TLS is enabled)
2. WHEN subscribing to events, THE WebSocket_Manager SHALL send a JSON message with `{ action: "subscribe", eventTypes: [...] }`
3. WHEN unsubscribing from events, THE WebSocket_Manager SHALL send a JSON message with `{ action: "unsubscribe", eventTypes: [...] }`
4. WHEN a message is received, THE WebSocket_Manager SHALL parse the event envelope containing eventType, accessTier, payload, timestamp, and correlationId fields
5. WHEN a message contains an unrecognized eventType, THE WebSocket_Manager SHALL silently discard the message
6. WHEN the connection closes with code 1000, THE WebSocket_Manager SHALL take no reconnection action
7. WHEN the connection closes with code 1001, THE WebSocket_Manager SHALL schedule a reconnection with exponential backoff
8. WHEN the connection closes with code 4001, THE WebSocket_Manager SHALL re-authenticate via the Auth_Service before reconnecting
9. WHEN the connection closes with code 4002, THE WebSocket_Manager SHALL re-authenticate via the Auth_Service before reconnecting
10. WHEN an `auth:token_expiring` event is received, THE WebSocket_Manager SHALL trigger token refresh via the Auth_Service
11. THE WebSocket_Manager SHALL implement exponential backoff for reconnection attempts, capped at 30 seconds

### Requirement 6: Error Handling Compliance

**User Story:** As a developer, I want HTTP error codes to map to the correct error classes, so that error handling is consistent and predictable.

#### Acceptance Criteria

1. WHEN a response has status 400, THE API_Envelope parser SHALL throw a ValidationError
2. WHEN a response has status 401, THE API_Envelope parser SHALL throw an AuthError
3. WHEN a response has status 403, THE API_Envelope parser SHALL throw a ForbiddenError
4. WHEN a response has status 404, THE API_Envelope parser SHALL throw a NotFoundError
5. WHEN a response has status 500, THE API_Envelope parser SHALL throw a ServerError
6. WHEN a response has a non-success status not in {400, 401, 403, 404, 500}, THE API_Envelope parser SHALL throw a generic ApiError with the status code

### Requirement 7: Access Control Gating

**User Story:** As a user, I want the navigation to show only the views I have permission to access, so that I am not presented with options that will fail.

#### Acceptance Criteria

1. WHILE the Member_Type is "User", THE Navigation_Tree SHALL hide the Peers view, Storage Stats view, and Discover Pools view
2. WHILE the Member_Type is "Admin" or "System", THE Navigation_Tree SHALL display the Peers view, Storage Stats view, and Discover Pools view
3. THE Navigation_Tree SHALL display the Status view, Energy view, Pools view, and Events view for all authenticated members regardless of Member_Type
4. WHILE the user is not authenticated, THE Navigation_Tree SHALL hide all Lumen navigation items and show only the connection list

### Requirement 8: Connection Form to Auth Flow Wiring

**User Story:** As a user, I want the connection form host/port to be used by the auth flow, so that I can connect to any BrightChain node and authenticate against it.

#### Acceptance Criteria

1. WHEN a connection is saved and selected, THE Lumen_Client SHALL use that connection's host and port values for all Auth_Service calls
2. WHEN no connection is selected, THE Lumen_Client SHALL use default values of localhost and port 3000 for Auth_Service calls
3. WHEN the active connection changes, THE Lumen_Client SHALL recreate the Introspection_Client with the new host and port
4. WHEN the active connection changes and the user is authenticated, THE Lumen_Client SHALL reconnect the WebSocket_Manager to the new host and port

### Requirement 9: Connection Config Cleanup

**User Story:** As a developer, I want the ConnectionConfig type to reflect the JWT-based auth model, so that the codebase does not carry unused Basic auth fields.

#### Acceptance Criteria

1. THE ConnectionConfig type SHALL include host, port, displayName, id, createdAt, and modifiedAt fields
2. THE ConnectionConfig type SHALL treat username and password fields as optional since authentication is handled by the Auth_Service via JWT
3. WHEN the Connection_Tester tests a node, THE Connection_Tester SHALL use JWT Bearer auth from the Auth_Service instead of Basic auth derived from ConnectionConfig credentials

# Design Document: Lumen Wiring Audit

## Overview

This design addresses the end-to-end wiring audit between the Lumen GUI client and the BrightChain backend API. The client's service layers were built against mocked data and contain several mismatches with the real protocol specification. This audit identifies each mismatch and specifies the exact changes needed to bring every service into compliance with LUMEN-PROTOCOL.md and lumen-client-protocol.md.

The changes fall into these categories:
1. **ConnectionTester** — switch from `/api/health` + Basic auth to `/api/introspection/status` + Bearer auth
2. **URL Builder** — add TLS toggle so URLs use `https`/`wss` when configured
3. **Auth flow** — already mostly correct; verify response parsing and error mapping
4. **IntrospectionClient** — already correct; verify endpoint paths and envelope parsing
5. **WebSocket Manager** — already correct; verify TLS-aware URL construction
6. **Error handling** — already correct; verify completeness
7. **Access control** — already correct in NavigationTree; verify gating logic
8. **Connection form wiring** — verify host/port flow from saved connection to services
9. **ConnectionConfig cleanup** — remove Basic auth vestiges

## Architecture

```mermaid
graph TD
    subgraph Lumen Client
        CF[ConnectionFormView] -->|saves host/port| AS[AppShell]
        AS -->|host, port| AUTH[AuthService]
        AS -->|host, port, token| IC[IntrospectionClient]
        AS -->|host, port, token| WSM[WebSocketManager]
        AUTH -->|JWT| IC
        AUTH -->|JWT| WSM
        AUTH -->|refreshToken| WSM
        IC -->|fetch + Bearer| UB[URL Builder]
        WSM -->|ws URL| UB
        CT[ConnectionTester] -->|fetch + Bearer| UB
        UB -->|http/https, ws/wss| NODE[BrightChain Node]
        IC -->|parseEnvelope| AE[API Envelope Parser]
        AE -->|error mapping| ERR[API Error Classes]
    end

    subgraph BrightChain Node
        REST["/api/introspection/*"]
        WSEP["/ws/client"]
        USERAPI["/api/user/*"]
    end

    IC --> REST
    WSM --> WSEP
    AUTH --> USERAPI
    CT --> REST
```

## Components and Interfaces

### 1. URL Builder (`src/services/urlBuilder.ts`)

**Current state:** Hardcodes `http://` and `ws://` schemes.

**Required changes:** Add a `tls` boolean parameter to all builder functions.

```typescript
// Updated signatures
function buildBaseUrl(host: string, port: number, tls?: boolean): string;
function buildIntrospectionUrl(host: string, port: number, tls?: boolean): string;
function buildWsUrl(host: string, port: number, token: string, tls?: boolean): string;
function buildAuthUrl(host: string, port: number, path: string, tls?: boolean): string;
```

- `tls = true` → `https://` and `wss://`
- `tls = false` or omitted → `http://` and `ws://` (backward compatible)
- `buildAuthUrl` is a new convenience function for `/api/user/login` and `/api/user/register`

### 2. ConnectionTester (`src/services/connectionTester.ts`)

**Current state:** Hits `/api/health` with Basic auth from `config.username`/`config.password`.

**Required changes:**
- Change endpoint to `/api/introspection/status`
- Switch from Basic auth to Bearer JWT auth via `IAuthService`
- Parse the response as an API envelope (`{ success, message, data }`)
- Accept a `tls` option for URL construction

```typescript
interface IConnectionTester {
  test(config: ConnectionConfig, authService: IAuthService, tls?: boolean): Promise<ConnectionTestResult>;
}
```

The tester needs the `IAuthService` to get the current JWT. If no token is available (user not yet logged in), the tester should attempt the request without auth and handle the 401 as an expected "auth required" result rather than a connection failure — the node is reachable but requires authentication.

### 3. AuthService (`src/services/authService.ts`)

**Current state:** Already mostly correct. Posts to `/api/user/login` and `/api/user/register`, parses response directly (not envelope-wrapped), maps 400/401/409 errors correctly.

**Required changes:**
- Accept `tls` parameter and use `buildBaseUrl(host, port, tls)` for URL construction
- The `parseAuthResponse` function already correctly parses the direct JSON response (not envelope-wrapped), which matches the protocol

**Verification points (no changes needed):**
- ✅ POST `/api/user/register` with `{ username, email, password }`
- ✅ POST `/api/user/login` with `{ username, password }`
- ✅ Response parsed as `{ token, memberId, energyBalance }` directly
- ✅ 400 → ValidationError, 401 → AuthError, 409 → ConflictError
- ✅ JWT decoded to extract `type` field as MemberType
- ✅ Token refresh re-logins with stored credentials
- ✅ `onTokenRefreshed` callback mechanism for WebSocket reconnection

### 4. IntrospectionClient (`src/services/introspectionClient.ts`)

**Current state:** Already correct. Uses `buildIntrospectionUrl`, Bearer auth, `parseEnvelope`, and 401 retry.

**Required changes:**
- Accept `tls` parameter and pass through to `buildIntrospectionUrl`

**Verification points (no changes needed):**
- ✅ GET `/api/introspection/status` → `INodeStatus`
- ✅ GET `/api/introspection/peers` → `INetworkTopology`
- ✅ GET `/api/introspection/pools` → `IPoolInfo[]`
- ✅ GET `/api/introspection/pools/:poolId` → `IPoolDetail`
- ✅ GET `/api/introspection/stats` → `IBlockStoreStats`
- ✅ GET `/api/introspection/energy` → `IEnergyAccountStatus`
- ✅ GET `/api/introspection/energy/:memberId` → `IEnergyAccountStatus`
- ✅ POST `/api/introspection/discover-pools` → `IPoolDiscoveryResult`
- ✅ Bearer token in Authorization header
- ✅ 401 → refresh token → retry once

### 5. WebSocketManager (`src/services/webSocketManager.ts`)

**Current state:** Already correct for connection, subscription, event parsing, close code handling, and backoff.

**Required changes:**
- Accept `tls` parameter and pass through to `buildWsUrl`

**Verification points (no changes needed):**
- ✅ Connects to `ws://{host}:{port}/ws/client?token={jwt}`
- ✅ Subscribe: `{ action: "subscribe", eventTypes: [...] }`
- ✅ Unsubscribe: `{ action: "unsubscribe", eventTypes: [...] }`
- ✅ Event envelope parsed with eventType, accessTier, payload, timestamp, correlationId
- ✅ Unknown eventType → silently discarded (branded enum validation)
- ✅ Close 1000 → no action
- ✅ Close 1001 → exponential backoff reconnect
- ✅ Close 4001 → re-auth then reconnect
- ✅ Close 4002 → re-auth then reconnect
- ✅ `auth:token_expiring` → triggers `refreshToken()`
- ✅ Exponential backoff capped at 30s

### 6. API Envelope Parser (`src/services/apiEnvelope.ts`)

**Current state:** Already correct.

**Verification points (no changes needed):**
- ✅ 400 → ValidationError
- ✅ 401 → AuthError
- ✅ 403 → ForbiddenError
- ✅ 404 → NotFoundError
- ✅ 500 → ServerError
- ✅ Other → ApiError with status code

### 7. API Error Classes (`src/services/apiErrors.ts`)

**Current state:** Already correct and complete.

**Verification points (no changes needed):**
- ✅ ApiError base class with statusCode
- ✅ ValidationError (400)
- ✅ AuthError (401)
- ✅ ForbiddenError (403)
- ✅ ConflictError (409)
- ✅ NotFoundError (404)
- ✅ ServerError (500)

### 8. NavigationTree Access Control (`src/components/NavigationTree.tsx`)

**Current state:** Already correct.

**Verification points (no changes needed):**
- ✅ `isAdmin = memberType === 'Admin' || memberType === 'System'`
- ✅ Peers, Storage Stats, Discover Pools → only shown when `isAdmin`
- ✅ Status, Energy, Pools, Events → shown for all authenticated users
- ✅ All Lumen nav items hidden when not authenticated

### 9. AppShell Connection Wiring (`src/components/AppShell.tsx`)

**Current state:** Already correct.

**Verification points (no changes needed):**
- ✅ Derives host/port from active connection, defaults to localhost:3000
- ✅ Memoizes IntrospectionClient on host/port/authService changes
- ✅ Connects/disconnects WebSocket based on auth state
- ✅ Subscribes to appropriate events based on memberType

### 10. ConnectionConfig Type (`src/types/connection.ts`)

**Current state:** Has `username?` and `password?` fields that are vestiges of the Basic auth approach.

**Required changes:** The fields can remain optional since they're used by the ConnectionFormView for the login flow (user enters credentials in the form, which are passed to AuthService). However, they should NOT be used for Basic auth in any service. The ConnectionTester is the only service that was using them for Basic auth, and that will be fixed.

## Data Models

### ConnectionConfig (unchanged)
```typescript
interface ConnectionConfig {
  id: string;
  displayName: string;
  host: string;
  port: number;
  username?: string;  // Used for login form pre-fill, NOT for Basic auth
  password?: string;  // Used for login form pre-fill, NOT for Basic auth
  tls?: boolean;      // NEW: enables https/wss
  createdAt: string;
  modifiedAt: string;
}
```

### URL Builder Output Patterns
| Function | TLS=false | TLS=true |
|----------|-----------|----------|
| `buildBaseUrl` | `http://host:port` | `https://host:port` |
| `buildIntrospectionUrl` | `http://host:port/api/introspection` | `https://host:port/api/introspection` |
| `buildWsUrl` | `ws://host:port/ws/client?token=jwt` | `wss://host:port/ws/client?token=jwt` |
| `buildAuthUrl` (login) | `http://host:port/api/user/login` | `https://host:port/api/user/login` |



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: URL scheme selection based on TLS flag

*For any* valid host, port, and TLS boolean, when TLS is false or omitted the URL_Builder SHALL produce URLs with `http://` or `ws://` schemes, and when TLS is true the URL_Builder SHALL produce URLs with `https://` or `wss://` schemes.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

### Property 2: URL path construction

*For any* valid host, port, TLS flag, and token, the introspection URL SHALL equal the base URL plus `/api/introspection`, the WebSocket URL SHALL contain `/ws/client?token={jwt}`, and the auth URL SHALL equal the base URL plus the given path (e.g. `/api/user/login`).

**Validates: Requirements 2.5, 2.6, 2.7**

### Property 3: ConnectionTester endpoint and auth compliance

*For any* host, port, and JWT token, the ConnectionTester SHALL construct a request to `/api/introspection/status` with an `Authorization: Bearer {token}` header, and when the response contains `{ success: true }` in the API envelope, the result SHALL report success with a non-negative responseTime.

**Validates: Requirements 1.1, 1.2**

### Property 4: Auth request construction

*For any* valid username, email, and password, the AuthService SHALL POST to `/api/user/register` with body `{ username, email, password }`, and for any valid username and password, SHALL POST to `/api/user/login` with body `{ username, password }`.

**Validates: Requirements 3.1, 3.2**

### Property 5: Auth response direct parsing (no envelope)

*For any* valid auth response containing `{ token, memberId, energyBalance }`, the `parseAuthResponse` function SHALL return an object with those exact fields without expecting an API envelope wrapper.

**Validates: Requirements 3.3**

### Property 6: JWT payload decoding extracts MemberType

*For any* valid JWT whose payload contains a `type` field with value "User", "Admin", or "System", the AuthService SHALL decode the payload and store the correct MemberType.

**Validates: Requirements 3.7**

### Property 7: 401 retry with token refresh

*For any* introspection request that receives a 401 response, the IntrospectionClient SHALL call `authService.refreshToken()` and retry the request exactly once. If the retry also returns 401, it SHALL throw an AuthError.

**Validates: Requirements 3.8, 4.10**

### Property 8: Introspection endpoint path and method compliance

*For any* introspection method call (getStatus, getPeers, getPools, getPoolDetail, getStats, getEnergy, getEnergyForMember, discoverPools), the IntrospectionClient SHALL use the correct HTTP method (GET or POST) and the correct path under `/api/introspection/`.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8**

### Property 9: Bearer auth on all introspection requests

*For any* introspection request, the IntrospectionClient SHALL include an `Authorization: Bearer {token}` header where the token comes from `authService.getToken()`.

**Validates: Requirements 4.9**

### Property 10: Subscription message format

*For any* list of event type strings and action ("subscribe" or "unsubscribe"), the WebSocketManager SHALL send a JSON message with exactly `{ action, eventTypes }` structure.

**Validates: Requirements 5.2, 5.3**

### Property 11: Exponential backoff calculation

*For any* non-negative integer attempt number, the backoff delay SHALL equal `min(2^attempt * 1000, 30000)` milliseconds.

**Validates: Requirements 5.11**

### Property 12: Event envelope parsing and branded enum validation

*For any* incoming WebSocket message, if the eventType is a valid ClientEventType branded enum value, the event SHALL be dispatched to all registered listeners. If the eventType is not a valid branded enum value, the message SHALL be silently discarded.

**Validates: Requirements 5.4, 5.5**

### Property 13: Error status code mapping

*For any* HTTP response with a non-success status code, the API envelope parser SHALL throw: ValidationError for 400, AuthError for 401, ForbiddenError for 403, NotFoundError for 404, ServerError for 500, and a generic ApiError with the status code for any other non-success status.

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6**

### Property 14: Navigation visibility by member type

*For any* authenticated member, the NavigationTree SHALL display Status, Energy, Pools, and Events views. When the member type is "Admin" or "System", it SHALL additionally display Peers, Storage Stats, and Discover Pools. When the member type is "User", those admin views SHALL be hidden.

**Validates: Requirements 7.1, 7.2, 7.3**

## Error Handling

Error handling follows a layered approach:

1. **Network layer**: `fetch` failures (timeout, unreachable) are caught and mapped to `ConnectionTestResult` error categories in the ConnectionTester, or propagated as exceptions in other services.

2. **HTTP layer**: The `parseEnvelope` function in `apiEnvelope.ts` maps HTTP status codes to typed error classes:
   - 400 → `ValidationError`
   - 401 → `AuthError` (triggers retry in IntrospectionClient)
   - 403 → `ForbiddenError`
   - 404 → `NotFoundError`
   - 500 → `ServerError`
   - Other → `ApiError(statusCode, message)`

3. **Auth layer**: The `parseAuthResponse` function handles auth-specific errors (400, 401, 409) since auth endpoints return direct JSON, not envelope-wrapped responses.

4. **WebSocket layer**: Close codes trigger specific behaviors:
   - 1000 → no action
   - 1001 → exponential backoff reconnect
   - 4001/4002 → re-auth then reconnect
   - Malformed messages → silently dropped
   - Unknown eventTypes → silently dropped (branded enum validation)

5. **Token expiration**: The `auth:token_expiring` WebSocket event triggers proactive token refresh. If a REST call gets 401, the IntrospectionClient retries once after refreshing.

## Testing Strategy

### Testing Framework

- **Unit tests**: Vitest
- **Property-based tests**: fast-check (already used in the project)
- **Minimum iterations**: 100 per property test

### Dual Testing Approach

**Property-based tests** verify universal properties across generated inputs:
- URL construction with random hosts, ports, tokens, and TLS flags
- Error code mapping across all HTTP status codes
- Backoff calculation across all attempt numbers
- Event type validation across all possible strings
- Navigation visibility across all member types

**Unit tests** verify specific examples and edge cases:
- ConnectionTester timeout behavior
- ConnectionTester unreachable host behavior
- Close code 1000/1001/4001/4002 specific behaviors
- Unauthenticated navigation state
- Default host/port fallback
- Auth response parsing with missing fields

### Property Test Tagging

Each property test must include a comment referencing the design property:

```typescript
// Feature: lumen-wiring-audit, Property 1: URL scheme selection based on TLS flag
// Validates: Requirements 2.1, 2.2, 2.3, 2.4
```

### Test File Organization

- `src/services/__tests__/urlBuilder.property.test.ts` — Properties 1, 2
- `src/services/__tests__/connectionTester.test.ts` — Property 3 + edge case unit tests
- `src/services/__tests__/authService.property.test.ts` — Properties 4, 5, 6
- `src/services/__tests__/introspectionClient.property.test.ts` — Properties 7, 8, 9
- `src/services/__tests__/webSocketManager.property.test.ts` — Properties 10, 11, 12
- `src/services/__tests__/apiEnvelope.property.test.ts` — Property 13
- `src/components/__tests__/navigationTree.property.test.ts` — Property 14

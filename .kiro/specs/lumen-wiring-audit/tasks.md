# Implementation Plan: Lumen Wiring Audit

## Overview

Audit and fix the end-to-end wiring between the Lumen GUI client and the BrightChain backend API. The changes are incremental: update the URL builder first (foundation), then fix the ConnectionTester, thread TLS support through remaining services, and update tests throughout.

## Tasks

- [x] 1. Update URL Builder with TLS support
  - [x] 1.1 Add `tls` parameter to `buildBaseUrl`, `buildIntrospectionUrl`, and `buildWsUrl` in `src/services/urlBuilder.ts`
    - `tls = true` → `https://` / `wss://`, `tls = false` or omitted → `http://` / `ws://`
    - Add new `buildAuthUrl(host, port, path, tls?)` function for `/api/user/login` and `/api/user/register`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
  - [x]* 1.2 Write property tests for TLS-aware URL construction
    - **Property 1: URL scheme selection based on TLS flag**
    - **Property 2: URL path construction**
    - Update existing `src/services/__tests__/urlBuilder.property.test.ts` to cover TLS=true and TLS=false cases
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7**

- [x] 2. Fix ConnectionTester to use protocol-compliant endpoint and auth
  - [x] 2.1 Rewrite `ConnectionTester.test()` in `src/services/connectionTester.ts`
    - Change endpoint from `/api/health` to `/api/introspection/status`
    - Replace Basic auth with Bearer JWT auth via `IAuthService`
    - Accept `tls` parameter and use `buildIntrospectionUrl(host, port, tls)`
    - Parse response as API envelope `{ success, message, data }`
    - Handle case where no token is available (report auth-required, not connection failure)
    - Update `IConnectionTester` interface to accept `authService` and `tls` parameters
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 9.3_
  - [x]* 2.2 Write property test for ConnectionTester endpoint and auth compliance
    - **Property 3: ConnectionTester endpoint and auth compliance**
    - **Validates: Requirements 1.1, 1.2**
  - [x]* 2.3 Write unit tests for ConnectionTester edge cases
    - Test 401 → errorCategory "auth"
    - Test timeout → errorCategory "timeout"
    - Test unreachable → errorCategory "unreachable"
    - Test no-token scenario
    - _Requirements: 1.3, 1.4, 1.5_

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Add TLS parameter to ConnectionConfig type
  - [x] 4.1 Add optional `tls?: boolean` field to `ConnectionConfig` in `src/types/connection.ts`
    - _Requirements: 9.1, 9.2_
  - [x] 4.2 Add TLS toggle to `ConnectionFormView` in `src/components/ConnectionFormView.tsx`
    - Add a checkbox or switch for TLS
    - Include the `tls` value in the saved `ConnectionConfig`
    - _Requirements: 9.1_

- [x] 5. Thread TLS support through AuthService
  - [x] 5.1 Update `AuthService.register()` and `AuthService.login()` to accept and use `tls` parameter
    - Use `buildBaseUrl(host, port, tls)` for URL construction
    - Update `IAuthService` interface signatures
    - _Requirements: 3.1, 3.2_
  - [x] 5.2 Write property tests for auth request construction
    - **Property 4: Auth request construction**
    - **Property 5: Auth response direct parsing (no envelope)**
    - **Property 6: JWT payload decoding extracts MemberType**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.7**

- [x] 6. Thread TLS support through IntrospectionClient
  - [x] 6.1 Update `IntrospectionClient` constructor to accept and pass `tls` parameter to `buildIntrospectionUrl`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9_
  - [x] 6.2 Write property tests for IntrospectionClient
    - **Property 7: 401 retry with token refresh**
    - **Property 8: Introspection endpoint path and method compliance**
    - **Property 9: Bearer auth on all introspection requests**
    - **Validates: Requirements 3.8, 4.1–4.10**

- [x] 7. Thread TLS support through WebSocketManager
  - [x] 7.1 Update `WebSocketManager.connect()` to accept and pass `tls` parameter to `buildWsUrl`
    - Update `IWebSocketManager` interface
    - Update reconnection logic to preserve TLS setting
    - _Requirements: 5.1_
  - [x] 7.2 Write property tests for WebSocketManager
    - **Property 10: Subscription message format**
    - **Property 11: Exponential backoff calculation**
    - **Property 12: Event envelope parsing and branded enum validation**
    - **Validates: Requirements 5.2, 5.3, 5.4, 5.5, 5.11**

- [x] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Wire TLS through AppShell and update callers
  - [x] 9.1 Update `AppShell` to read `tls` from the active connection and pass it to `IntrospectionClient`, `WebSocketManager.connect()`, and auth calls
    - Update the `useMemo` for `IntrospectionClient` to include `tls`
    - Update the `useEffect` for WebSocket connection to include `tls`
    - _Requirements: 8.1, 8.2, 8.3, 8.4_
  - [x] 9.2 Update `ConnectionFormView` to pass `tls` to `ConnectionTester.test()`
    - Pass `authService` from AuthContext to the tester
    - _Requirements: 8.1, 9.3_

- [x] 10. Verify error handling and access control (existing code audit)
  - [x] 10.1 Write property test for error status code mapping
    - **Property 13: Error status code mapping**
    - Create `src/services/__tests__/apiEnvelope.property.test.ts`
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6**
  - [x] 10.2 Write property test for navigation visibility by member type
    - **Property 14: Navigation visibility by member type**
    - Update `src/components/__tests__/navigationTree.property.test.ts`
    - **Validates: Requirements 7.1, 7.2, 7.3**

- [x] 11. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties using fast-check with minimum 100 iterations
- Unit tests validate specific examples and edge cases
- The URL Builder changes are the foundation — all other services depend on it
- Most services (AuthService, IntrospectionClient, WebSocketManager, API Envelope, Error Classes) are already protocol-compliant; the main fixes are ConnectionTester and TLS support

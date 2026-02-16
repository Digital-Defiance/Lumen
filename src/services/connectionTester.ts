import { ConnectionConfig, ConnectionTestResult } from '../types/connection';
import { buildIntrospectionUrl } from './urlBuilder';
import { IAuthService } from './authService';

export interface IConnectionTester {
  test(config: ConnectionConfig, authService: IAuthService, tls?: boolean): Promise<ConnectionTestResult>;
}

const TIMEOUT_MS = 10_000;

export class ConnectionTester implements IConnectionTester {
  async test(config: ConnectionConfig, authService: IAuthService, tls?: boolean): Promise<ConnectionTestResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const start = performance.now();

    try {
      const url = `${buildIntrospectionUrl(config.host, config.port, tls)}/status`;
      const headers: Record<string, string> = { Accept: 'application/json' };

      const token = authService.getToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      const responseTime = Math.round(performance.now() - start);

      if (response.status === 401 || response.status === 403) {
        // If no token was available, this is an expected "auth required" — node is reachable
        if (!token) {
          return {
            success: false,
            error: 'Authentication required',
            errorCategory: 'auth',
          };
        }
        return {
          success: false,
          error: 'Authentication failed',
          errorCategory: 'auth',
        };
      }

      if (!response.ok) {
        return {
          success: false,
          error: `Server returned ${response.status}`,
          errorCategory: 'unknown',
        };
      }

      // Parse response as API envelope { success, message, data }
      const body = await response.json();
      if (body.success !== true) {
        return {
          success: false,
          error: body.message || 'Server reported failure',
          errorCategory: 'unknown',
        };
      }

      return { success: true, responseTime };
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {
          success: false,
          error: 'Connection timed out after 10 seconds',
          errorCategory: 'timeout',
        };
      }

      if (err instanceof TypeError) {
        return {
          success: false,
          error: 'Host unreachable',
          errorCategory: 'unreachable',
        };
      }

      const message = err instanceof Error ? err.message : String(err);
      return {
        success: false,
        error: `Unknown error: ${message}`,
        errorCategory: 'unknown',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

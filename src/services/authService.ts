import type {
  MemberType,
  AuthResult,
  IAuthResponse,
  ITokenPayload,
} from '../types/lumen';
import { ApiError, AuthError, ConflictError, ValidationError } from './apiErrors';
import { validateResponse } from './apiEnvelope';
import { BrandedAuthResponse } from '../types/brandedInterfaces';
import { buildBaseUrl } from './urlBuilder';

const TIMEOUT_MS = 10_000;

export interface IAuthService {
  register(
    host: string,
    port: number,
    username: string,
    email: string,
    password: string,
    tls?: boolean,
  ): Promise<AuthResult>;
  login(
    host: string,
    port: number,
    username: string,
    password: string,
    tls?: boolean,
  ): Promise<AuthResult>;
  logout(): void;
  getToken(): string | null;
  getMemberId(): string | null;
  getMemberType(): MemberType | null;
  onTokenRefreshed(callback: (token: string) => void): () => void;
  refreshToken(): Promise<boolean>;
}

/** Decode the payload section of a JWT (header.payload.signature). */
function decodeTokenPayload(token: string): ITokenPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid JWT format');
  }
  const payload = parts[1];
  const json = atob(payload);
  return JSON.parse(json) as ITokenPayload;
}

/** Parse an auth endpoint response directly as IAuthResponse (no envelope). */
export async function parseAuthResponse(response: Response): Promise<IAuthResponse> {
  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: response.statusText }));
    const message = body.message || response.statusText;
    switch (response.status) {
      case 400: throw new ValidationError(message);
      case 401: throw new AuthError(message);
      case 409: throw new ConflictError(message);
      default: throw new ApiError(response.status, message);
    }
  }
  const json = await response.json();
  return validateResponse(json, BrandedAuthResponse) as unknown as IAuthResponse;
}


export class AuthService implements IAuthService {
  private token: string | null = null;
  private memberId: string | null = null;
  private memberType: MemberType | null = null;

  // Stored credentials for re-authentication
  private storedHost: string | null = null;
  private storedPort: number | null = null;
  private storedUsername: string | null = null;
  private storedPassword: string | null = null;
  private storedTls: boolean | undefined = undefined;

  private tokenRefreshedCallbacks = new Set<(token: string) => void>();

  async register(
    host: string,
    port: number,
    username: string,
    email: string,
    password: string,
    tls?: boolean,
  ): Promise<AuthResult> {
    const url = `${buildBaseUrl(host, port, tls)}/api/user/register`;
    const body = { username, email, password };
    const response = await this.postWithTimeout(url, body);
    const data = await parseAuthResponse(response);
    this.storeAuthState(data.token, data.memberId, host, port, username, password, tls);
    return { token: data.token, memberId: data.memberId, energyBalance: data.energyBalance };
  }

  async login(
    host: string,
    port: number,
    username: string,
    password: string,
    tls?: boolean,
  ): Promise<AuthResult> {
    const url = `${buildBaseUrl(host, port, tls)}/api/user/login`;
    const body = { username, password };
    const response = await this.postWithTimeout(url, body);
    const data = await parseAuthResponse(response);
    this.storeAuthState(data.token, data.memberId, host, port, username, password, tls);
    return { token: data.token, memberId: data.memberId, energyBalance: data.energyBalance };
  }

  logout(): void {
    this.token = null;
    this.memberId = null;
    this.memberType = null;
    this.storedHost = null;
    this.storedPort = null;
    this.storedUsername = null;
    this.storedPassword = null;
    this.storedTls = undefined;
  }

  getToken(): string | null {
    return this.token;
  }

  getMemberId(): string | null {
    return this.memberId;
  }

  getMemberType(): MemberType | null {
    return this.memberType;
  }

  onTokenRefreshed(callback: (token: string) => void): () => void {
    this.tokenRefreshedCallbacks.add(callback);
    return () => {
      this.tokenRefreshedCallbacks.delete(callback);
    };
  }

  async refreshToken(): Promise<boolean> {
    if (!this.storedHost || !this.storedPort || !this.storedUsername || !this.storedPassword) {
      this.logout();
      return false;
    }

    try {
      await this.login(
        this.storedHost,
        this.storedPort,
        this.storedUsername,
        this.storedPassword,
        this.storedTls,
      );
      // Notify all registered callbacks
      if (this.token) {
        for (const cb of this.tokenRefreshedCallbacks) {
          cb(this.token);
        }
      }
      return true;
    } catch {
      this.logout();
      return false;
    }
  }

  private storeAuthState(
    token: string,
    memberId: string,
    host: string,
    port: number,
    username: string,
    password: string,
    tls?: boolean,
  ): void {
    this.token = token;
    this.memberId = memberId;
    this.memberType = decodeTokenPayload(token).type;
    this.storedHost = host;
    this.storedPort = port;
    this.storedUsername = username;
    this.storedPassword = password;
    this.storedTls = tls;
  }

  private async postWithTimeout(
    url: string,
    body: unknown,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}

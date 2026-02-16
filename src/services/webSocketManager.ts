import type { IClientEvent, ISubscriptionMessage } from '../types/lumen';
import { ClientEventType } from '../types/lumen';
import { isFromEnum } from '@digitaldefiance/branded-enum';
import type { IAuthService } from './authService';
import { buildWsUrl } from './urlBuilder';

export interface IWebSocketManager {
  connect(host: string, port: number, token: string, tls?: boolean): void;
  disconnect(): void;
  subscribe(eventTypes: string[]): void;
  unsubscribe(eventTypes: string[]): void;
  onEvent(callback: (event: IClientEvent) => void): () => void;
  isConnected(): boolean;
}

/** Exported for independent testing (Property 11). */
export function calculateBackoff(attempt: number): number {
  return Math.min(Math.pow(2, attempt) * 1000, 30000);
}

export class WebSocketManager implements IWebSocketManager {
  private ws: WebSocket | null = null;
  private connected = false;
  private listeners = new Set<(event: IClientEvent) => void>();
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  // Store connection params for reconnection
  private host: string | null = null;
  private port: number | null = null;
  private tls: boolean | undefined = undefined;

  constructor(private authService: IAuthService) {}

  connect(host: string, port: number, token: string, tls?: boolean): void {
    this.host = host;
    this.port = port;
    this.tls = tls;
    this.cleanupSocket();
    this.openSocket(buildWsUrl(host, port, token, tls));
  }

  disconnect(): void {
    this.clearReconnectTimer();
    if (this.ws) {
      this.ws.close(1000);
      this.cleanupSocket();
    }
  }

  subscribe(eventTypes: string[]): void {
    this.sendMessage({ action: 'subscribe', eventTypes });
  }

  unsubscribe(eventTypes: string[]): void {
    this.sendMessage({ action: 'unsubscribe', eventTypes });
  }

  onEvent(callback: (event: IClientEvent) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  isConnected(): boolean {
    return this.connected;
  }

  // -- internal helpers --

  private openSocket(url: string): void {
    const ws = new WebSocket(url);

    ws.onopen = () => {
      this.connected = true;
      this.reconnectAttempt = 0;
    };

    ws.onmessage = (event: MessageEvent) => {
      this.handleMessage(event.data as string);
    };

    ws.onclose = (event: CloseEvent) => {
      this.connected = false;
      this.ws = null;
      this.handleClose(event.code);
    };

    this.ws = ws;
  }

  private handleMessage(data: string): void {
    let parsed: IClientEvent;
    try {
      parsed = JSON.parse(data) as IClientEvent;
    } catch {
      return; // ignore malformed messages
    }

    // Validate eventType against the branded enum; drop unknown event types
    if (!isFromEnum(parsed.eventType, ClientEventType)) {
      return;
    }

    // Proactive re-auth on token_expiring
    if (parsed.eventType === ClientEventType.AuthTokenExpiring) {
      void this.authService.refreshToken();
    }

    for (const cb of this.listeners) {
      cb(parsed);
    }
  }

  private handleClose(code: number): void {
    if (code === 1000) {
      // Normal close — do nothing
      return;
    }

    if (code === 4001 || code === 4002) {
      // Auth failure — re-auth then reconnect
      void this.reauthAndReconnect();
      return;
    }

    // All other codes — exponential backoff reconnect
    this.scheduleReconnect();
  }

  private async reauthAndReconnect(): Promise<void> {
    const ok = await this.authService.refreshToken();
    if (!ok || !this.host || !this.port) return;
    const newToken = this.authService.getToken();
    if (!newToken) return;
    this.openSocket(buildWsUrl(this.host, this.port, newToken, this.tls));
  }

  private scheduleReconnect(): void {
    if (!this.host || !this.port) return;
    const delay = calculateBackoff(this.reconnectAttempt);
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => {
      const token = this.authService.getToken();
      if (!token || !this.host || !this.port) return;
      this.openSocket(buildWsUrl(this.host, this.port, token, this.tls));
    }, delay);
  }

  private sendMessage(msg: ISubscriptionMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private cleanupSocket(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws = null;
    }
    this.connected = false;
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

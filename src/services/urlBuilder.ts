export function buildBaseUrl(host: string, port: number, tls?: boolean): string {
  const scheme = tls ? 'https' : 'http';
  return `${scheme}://${host}:${port}`;
}

export function buildIntrospectionUrl(host: string, port: number, tls?: boolean): string {
  return `${buildBaseUrl(host, port, tls)}/api/introspection`;
}

export function buildWsUrl(host: string, port: number, token: string, tls?: boolean): string {
  const scheme = tls ? 'wss' : 'ws';
  return `${scheme}://${host}:${port}/ws/client?token=${token}`;
}

export function buildAuthUrl(host: string, port: number, path: string, tls?: boolean): string {
  return `${buildBaseUrl(host, port, tls)}${path}`;
}

export function buildPoolDataUrl(host: string, port: number, poolId: string, tls?: boolean): string {
  return `${buildBaseUrl(host, port, tls)}/api/db/${poolId}`;
}

export function buildPoolManagementUrl(host: string, port: number, tls?: boolean): string {
  return `${buildBaseUrl(host, port, tls)}/api/pools`;
}

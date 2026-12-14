import { LanServer } from './lan-server';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

export { LanServer };

export default {
  async fetch(request: Request, env: any, ctx: any): Promise<Response> {
    const url = new URL(request.url);

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // WebSocket upgrade — route to Durable Object
    if (
      url.pathname === '/ws' &&
      request.headers.get('upgrade') === 'websocket'
    ) {
      const id = env.LAN_SERVER.idFromName('main');
      const stub = env.LAN_SERVER.get(id);
      return stub.webSocketAccept(request);
    }

    // HTTP API — route to Durable Object
    if (url.pathname.startsWith('/api/')) {
      const id = env.LAN_SERVER.idFromName('main');
      const stub = env.LAN_SERVER.get(id);
      const response = await stub.fetch(request);
      // Add CORS headers to API responses
      const headers = new Headers(response.headers);
      Object.entries(CORS_HEADERS).forEach(([key, value]) => {
        headers.set(key, value);
      });
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }

    return new Response('JUPITER 2011 LAN Server — WebSocket endpoint at /ws', {
      status: 200,
      headers: CORS_HEADERS,
    });
  },
};

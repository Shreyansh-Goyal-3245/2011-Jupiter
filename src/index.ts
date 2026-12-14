import { LanServer } from './lan-server';

export { LanServer };

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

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
      return stub.fetch(request);
    }

    return new Response('JUPITER 2011 LAN Server — WebSocket endpoint at /ws', { status: 200 });
  },
} satisfies ExportedHandler<any>;

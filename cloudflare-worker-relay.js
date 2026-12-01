// Бесплатный WebSocket Relay для MarcishkaBoard (Cloudflare Workers + Durable Objects)
// Инструкция (занимает 2 минуты, бесплатно на 100 000 сообщений/день):
// 1. Зарегистрируйтесь на dash.cloudflare.com -> Workers & Pages -> Create Worker
// 2. Вставьте этот код, нажмите Deploy и скопируйте URL (wss://ваш-воркер.workers.dev)
// 3. Вставьте этот URL в MarcishkaBoard -> Совместно -> "Настройки сети (интернет без VPN)"

export class BoardRoom {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('MarcishkaBoard Relay OK', { status: 200 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    for (const peer of this.state.getWebSockets()) {
      if (peer !== ws) {
        try {
          peer.send(message);
        } catch {
          try { peer.close(); } catch {}
        }
      }
    }
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch {}
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const room = url.searchParams.get('room') || 'default';
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('MarcishkaBoard Relay Ready', { status: 200 });
    }
    const id = env.BOARD_ROOM.idFromName(room);
    return env.BOARD_ROOM.get(id).fetch(request);
  }
};

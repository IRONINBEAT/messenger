export type ServerEvent =
  | { type: "message:new"; chatId: string; message: import("./types").Message }
  | { type: "presence"; userId: string; online: boolean; lastSeenAt: string }
  | { type: "chat:read"; chatId: string; userId: string; lastReadAt: string }
  | { type: "chat:new"; chat: { id: string }; memberIds: string[] }
  | { type: "typing"; chatId: string; userId: string };

type Listener = (event: ServerEvent) => void;

class WsClient {
  private socket: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private token: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  connect(token: string) {
    this.token = token;
    this.open();
  }

  private open() {
    if (!this.token) return;
    const protocol = location.protocol === "https:" ? "wss" : "ws";
    const url = `${protocol}://${location.host}/ws?token=${encodeURIComponent(this.token)}`;
    this.socket = new WebSocket(url);

    this.socket.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data) as ServerEvent;
        for (const listener of this.listeners) listener(data);
      } catch {
        // ignore malformed payloads
      }
    };

    this.socket.onclose = () => {
      this.reconnectTimer = setTimeout(() => this.open(), 2000);
    };
  }

  disconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.socket?.close();
    this.socket = null;
    this.token = null;
  }

  send(data: Record<string, unknown>) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(data));
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const wsClient = new WsClient();

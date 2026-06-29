import type { WebSocket } from "ws";
import { WebSocketServer } from "ws";
import type { Server } from "node:http";
import { verifyToken } from "./auth.js";
import { prisma } from "./db.js";

interface ConnInfo {
  userId: string;
  username: string;
}

const connections = new Map<WebSocket, ConnInfo>();
const userSockets = new Map<string, Set<WebSocket>>();

export type ServerEvent =
  | { type: "message:new"; chatId: string; message: unknown }
  | { type: "presence"; userId: string; online: boolean; lastSeenAt: string }
  | { type: "chat:read"; chatId: string; userId: string; lastReadAt: string }
  | { type: "chat:new"; chat: unknown; memberIds: string[] }
  | { type: "typing"; chatId: string; userId: string };

function send(ws: WebSocket, event: ServerEvent) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(event));
}

export function broadcastToUsers(userIds: string[], event: ServerEvent) {
  for (const userId of userIds) {
    const sockets = userSockets.get(userId);
    if (!sockets) continue;
    for (const ws of sockets) send(ws, event);
  }
}

export function isOnline(userId: string): boolean {
  const sockets = userSockets.get(userId);
  return !!sockets && sockets.size > 0;
}

export function setupWebSocket(httpServer: Server) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws, req) => {
    const url = new URL(req.url ?? "", "http://localhost");
    const token = url.searchParams.get("token");
    if (!token) {
      ws.close(4001, "Missing token");
      return;
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      ws.close(4002, "Invalid token");
      return;
    }

    const info: ConnInfo = { userId: payload.userId, username: payload.username };
    connections.set(ws, info);
    if (!userSockets.has(info.userId)) userSockets.set(info.userId, new Set());
    userSockets.get(info.userId)!.add(ws);

    notifyPresence(info.userId, true).catch(() => {});

    ws.on("close", () => {
      connections.delete(ws);
      const set = userSockets.get(info.userId);
      set?.delete(ws);
      if (set && set.size === 0) {
        userSockets.delete(info.userId);
        notifyPresence(info.userId, false).catch(() => {});
      }
    });

    ws.on("message", (raw) => {
      void handleClientMessage(info, raw.toString());
    });
  });

  return wss;
}

async function notifyPresence(userId: string, online: boolean) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { lastSeenAt: new Date() },
  });

  const memberships = await prisma.chatMember.findMany({
    where: { chatId: { in: await chatIdsFor(userId) } },
    select: { userId: true },
  });
  const peerIds = [...new Set(memberships.map((m) => m.userId))].filter((id) => id !== userId);

  broadcastToUsers(peerIds, {
    type: "presence",
    userId,
    online,
    lastSeenAt: user.lastSeenAt.toISOString(),
  });
}

async function chatIdsFor(userId: string): Promise<string[]> {
  const rows = await prisma.chatMember.findMany({
    where: { userId },
    select: { chatId: true },
  });
  return rows.map((r) => r.chatId);
}

async function handleClientMessage(info: ConnInfo, raw: string) {
  let parsed: { type?: string; chatId?: string };
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }

  if (parsed.type === "typing" && parsed.chatId) {
    const members = await prisma.chatMember.findMany({
      where: { chatId: parsed.chatId },
      select: { userId: true },
    });
    const peerIds = members.map((m) => m.userId).filter((id) => id !== info.userId);
    broadcastToUsers(peerIds, {
      type: "typing",
      chatId: parsed.chatId,
      userId: info.userId,
    });
  }
}

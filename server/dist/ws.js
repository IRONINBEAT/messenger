import { WebSocketServer } from "ws";
import { verifyToken } from "./auth.js";
import { prisma } from "./db.js";
const connections = new Map();
const userSockets = new Map();
function send(ws, event) {
    if (ws.readyState === ws.OPEN)
        ws.send(JSON.stringify(event));
}
export function broadcastToUsers(userIds, event) {
    for (const userId of userIds) {
        const sockets = userSockets.get(userId);
        if (!sockets)
            continue;
        for (const ws of sockets)
            send(ws, event);
    }
}
export function isOnline(userId) {
    const sockets = userSockets.get(userId);
    return !!sockets && sockets.size > 0;
}
export function setupWebSocket(httpServer) {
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
        }
        catch {
            ws.close(4002, "Invalid token");
            return;
        }
        const info = { userId: payload.userId, username: payload.username };
        connections.set(ws, info);
        if (!userSockets.has(info.userId))
            userSockets.set(info.userId, new Set());
        userSockets.get(info.userId).add(ws);
        notifyPresence(info.userId, true).catch(() => { });
        ws.on("close", () => {
            connections.delete(ws);
            const set = userSockets.get(info.userId);
            set?.delete(ws);
            if (set && set.size === 0) {
                userSockets.delete(info.userId);
                notifyPresence(info.userId, false).catch(() => { });
            }
        });
        ws.on("message", (raw) => {
            void handleClientMessage(info, raw.toString());
        });
    });
    return wss;
}
async function notifyPresence(userId, online) {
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
async function chatIdsFor(userId) {
    const rows = await prisma.chatMember.findMany({
        where: { userId },
        select: { chatId: true },
    });
    return rows.map((r) => r.chatId);
}
async function handleClientMessage(info, raw) {
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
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

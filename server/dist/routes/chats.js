import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../auth.js";
import { broadcastToUsers, isOnline } from "../ws.js";
const createChatSchema = z.object({
    memberIds: z.array(z.string()).min(1),
    isGroup: z.boolean().optional(),
    name: z.string().min(1).max(64).optional(),
});
export default async function chatRoutes(app) {
    app.get("/chats", { preHandler: requireAuth }, async (req, reply) => {
        const userId = req.user.userId;
        const memberships = await prisma.chatMember.findMany({
            where: { userId },
            include: {
                chat: {
                    include: {
                        members: { include: { user: true } },
                        messages: { orderBy: { createdAt: "desc" }, take: 1 },
                    },
                },
            },
        });
        const chats = memberships.map((m) => {
            const chat = m.chat;
            const lastMessage = chat.messages[0] ?? null;
            const peers = chat.members.filter((mem) => mem.userId !== userId);
            const unreadCount = lastMessage && lastMessage.createdAt > m.lastReadAt ? 1 : 0;
            return {
                id: chat.id,
                isGroup: chat.isGroup,
                name: chat.isGroup ? chat.name : peers[0]?.user.displayName ?? "Unknown",
                members: chat.members.map((mem) => ({
                    id: mem.user.id,
                    username: mem.user.username,
                    displayName: mem.user.displayName,
                    online: isOnline(mem.user.id),
                })),
                lastMessage: lastMessage
                    ? {
                        id: lastMessage.id,
                        content: lastMessage.content,
                        senderId: lastMessage.senderId,
                        createdAt: lastMessage.createdAt.toISOString(),
                    }
                    : null,
                unread: unreadCount > 0,
                lastReadAt: m.lastReadAt.toISOString(),
            };
        });
        chats.sort((a, b) => {
            const at = a.lastMessage?.createdAt ?? "";
            const bt = b.lastMessage?.createdAt ?? "";
            return bt.localeCompare(at);
        });
        return reply.send({ chats });
    });
    app.post("/chats", { preHandler: requireAuth }, async (req, reply) => {
        const parsed = createChatSchema.safeParse(req.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: parsed.error.flatten() });
        }
        const userId = req.user.userId;
        const { memberIds, name } = parsed.data;
        const isGroup = parsed.data.isGroup ?? memberIds.length > 1;
        const allMemberIds = [...new Set([userId, ...memberIds])];
        if (!isGroup && allMemberIds.length === 2) {
            const existing = await prisma.chat.findFirst({
                where: {
                    isGroup: false,
                    members: { every: { userId: { in: allMemberIds } } },
                    AND: [
                        { members: { some: { userId: allMemberIds[0] } } },
                        { members: { some: { userId: allMemberIds[1] } } },
                    ],
                },
                include: { members: true },
            });
            if (existing && existing.members.length === 2) {
                return reply.send({ chat: { id: existing.id } });
            }
        }
        const chat = await prisma.chat.create({
            data: {
                isGroup,
                name: isGroup ? (name ?? "New group") : null,
                members: {
                    create: allMemberIds.map((id) => ({ userId: id, isAdmin: id === userId })),
                },
            },
            include: { members: { include: { user: true } } },
        });
        broadcastToUsers(allMemberIds.filter((id) => id !== userId), { type: "chat:new", chat: { id: chat.id }, memberIds: allMemberIds });
        return reply.send({ chat: { id: chat.id } });
    });
    app.post("/chats/:chatId/read", { preHandler: requireAuth }, async (req, reply) => {
        const userId = req.user.userId;
        const { chatId } = req.params;
        const membership = await prisma.chatMember.findUnique({
            where: { chatId_userId: { chatId, userId } },
        });
        if (!membership)
            return reply.code(404).send({ error: "Not a member" });
        const updated = await prisma.chatMember.update({
            where: { id: membership.id },
            data: { lastReadAt: new Date() },
        });
        const members = await prisma.chatMember.findMany({ where: { chatId } });
        broadcastToUsers(members.map((m) => m.userId).filter((id) => id !== userId), { type: "chat:read", chatId, userId, lastReadAt: updated.lastReadAt.toISOString() });
        return reply.send({ ok: true });
    });
}

import { z } from "zod";
import { prisma } from "../db.js";
import { requireAuth } from "../auth.js";
import { broadcastToUsers } from "../ws.js";
const sendMessageSchema = z.object({
    content: z.string().min(1).max(4000),
});
async function assertMember(chatId, userId) {
    return prisma.chatMember.findUnique({ where: { chatId_userId: { chatId, userId } } });
}
export default async function messageRoutes(app) {
    app.get("/chats/:chatId/messages", { preHandler: requireAuth }, async (req, reply) => {
        const userId = req.user.userId;
        const { chatId } = req.params;
        const { before, limit } = req.query;
        const membership = await assertMember(chatId, userId);
        if (!membership)
            return reply.code(403).send({ error: "Not a member" });
        const take = Math.min(Number(limit) || 50, 100);
        const messages = await prisma.message.findMany({
            where: {
                chatId,
                ...(before ? { createdAt: { lt: new Date(before) } } : {}),
            },
            orderBy: { createdAt: "desc" },
            take,
            include: { sender: { select: { id: true, username: true, displayName: true } } },
        });
        return reply.send({
            messages: messages
                .map((m) => ({
                id: m.id,
                chatId: m.chatId,
                content: m.content,
                createdAt: m.createdAt.toISOString(),
                sender: m.sender,
            }))
                .reverse(),
        });
    });
    app.post("/chats/:chatId/messages", { preHandler: requireAuth }, async (req, reply) => {
        const userId = req.user.userId;
        const { chatId } = req.params;
        const parsed = sendMessageSchema.safeParse(req.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: parsed.error.flatten() });
        }
        const membership = await assertMember(chatId, userId);
        if (!membership)
            return reply.code(403).send({ error: "Not a member" });
        const message = await prisma.message.create({
            data: { chatId, senderId: userId, content: parsed.data.content },
            include: { sender: { select: { id: true, username: true, displayName: true } } },
        });
        await prisma.chatMember.update({
            where: { id: membership.id },
            data: { lastReadAt: message.createdAt },
        });
        const members = await prisma.chatMember.findMany({ where: { chatId } });
        const payload = {
            id: message.id,
            chatId: message.chatId,
            content: message.content,
            createdAt: message.createdAt.toISOString(),
            sender: message.sender,
        };
        broadcastToUsers(members.map((m) => m.userId), { type: "message:new", chatId, message: payload });
        return reply.send({ message: payload });
    });
}

import { prisma } from "../db.js";
import { requireAuth } from "../auth.js";
import { isOnline } from "../ws.js";
export default async function userRoutes(app) {
    app.get("/users/search", { preHandler: requireAuth }, async (req, reply) => {
        const q = req.query.q?.trim() ?? "";
        if (q.length === 0)
            return reply.send({ users: [] });
        const users = await prisma.user.findMany({
            where: {
                username: { contains: q },
                id: { not: req.user.userId },
            },
            take: 20,
            select: { id: true, username: true, displayName: true, lastSeenAt: true },
        });
        return reply.send({
            users: users.map((u) => ({ ...u, online: isOnline(u.id) })),
        });
    });
    app.get("/users/me", { preHandler: requireAuth }, async (req, reply) => {
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (!user)
            return reply.code(404).send({ error: "Not found" });
        return reply.send({
            user: { id: user.id, username: user.username, displayName: user.displayName },
        });
    });
}

import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../db.js";
import { signToken } from "../auth.js";
const credentialsSchema = z.object({
    username: z.string().min(3).max(32),
    password: z.string().min(6).max(128),
    displayName: z.string().min(1).max(64).optional(),
});
export default async function authRoutes(app) {
    app.post("/auth/register", async (req, reply) => {
        const parsed = credentialsSchema.safeParse(req.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: parsed.error.flatten() });
        }
        const { username, password, displayName } = parsed.data;
        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing) {
            return reply.code(409).send({ error: "Username already taken" });
        }
        const passwordHash = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { username, passwordHash, displayName: displayName ?? username },
        });
        const token = signToken({ userId: user.id, username: user.username });
        return reply.send({
            token,
            user: { id: user.id, username: user.username, displayName: user.displayName },
        });
    });
    app.post("/auth/login", async (req, reply) => {
        const parsed = credentialsSchema.pick({ username: true, password: true }).safeParse(req.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: parsed.error.flatten() });
        }
        const { username, password } = parsed.data;
        const user = await prisma.user.findUnique({ where: { username } });
        if (!user) {
            return reply.code(401).send({ error: "Invalid credentials" });
        }
        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
            return reply.code(401).send({ error: "Invalid credentials" });
        }
        const token = signToken({ userId: user.id, username: user.username });
        return reply.send({
            token,
            user: { id: user.id, username: user.username, displayName: user.displayName },
        });
    });
}

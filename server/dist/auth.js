import jwt from "jsonwebtoken";
const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-me";
export function signToken(payload) {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: "30d" });
}
export function verifyToken(token) {
    return jwt.verify(token, JWT_SECRET);
}
export async function requireAuth(req, reply) {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token) {
        return reply.code(401).send({ error: "Missing token" });
    }
    try {
        req.user = verifyToken(token);
    }
    catch {
        return reply.code(401).send({ error: "Invalid token" });
    }
}

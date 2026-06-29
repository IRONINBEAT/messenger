import jwt from "jsonwebtoken";
import type { FastifyRequest, FastifyReply } from "fastify";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-me";

export interface TokenPayload {
  userId: string;
  username: string;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "30d" });
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET) as TokenPayload;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: TokenPayload;
  }
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) {
    return reply.code(401).send({ error: "Missing token" });
  }
  try {
    req.user = verifyToken(token);
  } catch {
    return reply.code(401).send({ error: "Invalid token" });
  }
}

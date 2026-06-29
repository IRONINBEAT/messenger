import Fastify from "fastify";
import cors from "@fastify/cors";
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import chatRoutes from "./routes/chats.js";
import messageRoutes from "./routes/messages.js";
import { setupWebSocket } from "./ws.js";

const app = Fastify({ logger: true });

const corsOrigin = process.env.CORS_ORIGIN ?? true;
await app.register(cors, { origin: corsOrigin });
await app.register(authRoutes);
await app.register(userRoutes);
await app.register(chatRoutes);
await app.register(messageRoutes);

app.get("/health", async () => ({ ok: true }));

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST ?? "127.0.0.1";
await app.listen({ port, host });

setupWebSocket(app.server);

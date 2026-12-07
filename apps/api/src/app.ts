import Fastify, { type FastifyInstance } from "fastify";
import { formatCents } from "@fha/engines";
import { prisma } from "./db";
import { authRoutes } from "./auth/routes";

export async function buildApp(opts: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? true });

  app.get("/health", async () => {
    const ping = await prisma.ping.create({ data: {} });
    const totalPings = await prisma.ping.count();
    return {
      status: "ok",
      service: "fha-api",
      enginesCheck: formatCents(12345),
      db: { latestPingId: ping.id, totalPings },
      timestamp: new Date().toISOString(),
    };
  });

  await app.register(authRoutes);
  return app;
}

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { prisma } from "../db";
import { hashPassword, passwordPolicyError, verifyPassword } from "./password";
import { createSession, revokeSession, validateSession } from "./session";

type CredentialsBody = { email?: unknown; password?: unknown };

function parseCredentials(body: CredentialsBody): { email: string; password: string } | null {
  if (!body || typeof body.email !== "string" || typeof body.password !== "string") return null;
  const email = body.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { email, password: body.password };
}

function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length).trim() || null;
}

function publicUser(user: { id: number; email: string }) {
  // Step 6 computes hasPasskey from stored passkey credentials; until then it is always false.
  return { id: user.id, email: user.email, hasPasskey: false };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: CredentialsBody }>("/auth/signup", async (request, reply: FastifyReply) => {
    const creds = parseCredentials(request.body ?? {});
    if (!creds) return reply.code(400).send({ error: "invalid_input", message: "A valid email and a password are required." });
    const policyError = passwordPolicyError(creds.password);
    if (policyError) return reply.code(400).send({ error: "weak_password", message: policyError });
    const existing = await prisma.user.findUnique({ where: { email: creds.email } });
    if (existing) return reply.code(409).send({ error: "email_in_use", message: "An account with this email already exists." });
    const user = await prisma.user.create({
      data: { email: creds.email, passwordHash: await hashPassword(creds.password) },
    });
    const token = await createSession(user.id);
    return reply.code(201).send({ token, user: publicUser(user) });
  });

  app.post<{ Body: CredentialsBody }>("/auth/login", async (request, reply: FastifyReply) => {
    const creds = parseCredentials(request.body ?? {});
    if (!creds) return reply.code(400).send({ error: "invalid_input", message: "A valid email and a password are required." });
    const user = await prisma.user.findUnique({ where: { email: creds.email } });
    if (!user || !(await verifyPassword(user.passwordHash, creds.password))) {
      return reply.code(401).send({ error: "invalid_credentials", message: "Email or password is incorrect." });
    }
    const token = await createSession(user.id);
    return reply.code(200).send({ token, user: publicUser(user) });
  });

  app.post("/auth/logout", async (request, reply: FastifyReply) => {
    const token = bearerToken(request);
    if (token) await revokeSession(token);
    return reply.code(204).send();
  });

  app.get("/auth/me", async (request, reply: FastifyReply) => {
    const token = bearerToken(request);
    const user = token ? await validateSession(token) : null;
    if (!user) return reply.code(401).send({ error: "unauthorized", message: "Session is missing, invalid, or expired." });
    return reply.code(200).send({ user: publicUser(user) });
  });
}

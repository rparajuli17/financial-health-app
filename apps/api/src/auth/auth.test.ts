import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../app";
import { prisma } from "../db";

const GOOD_PASSWORD = "correct horse battery";
let app: FastifyInstance;

function testEmail(): string {
  return `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.example.com`;
}

async function signup(email: string, password: string) {
  return app.inject({ method: "POST", url: "/auth/signup", payload: { email, password } });
}

async function login(email: string, password: string) {
  return app.inject({ method: "POST", url: "/auth/login", payload: { email, password } });
}

function me(token: string) {
  return app.inject({ method: "GET", url: "/auth/me", headers: { authorization: `Bearer ${token}` } });
}

beforeAll(async () => {
  app = await buildApp({ logger: false });
  await app.ready();
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { endsWith: "@test.example.com" } } });
  await app.close();
  await prisma.$disconnect();
});

describe("auth", () => {
  it("signs up a new user and stores only a hashed password", async () => {
    const email = testEmail();
    const res = await signup(email, GOOD_PASSWORD);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.token).toBeTypeOf("string");
    expect(body.user).toMatchObject({ email, hasPasskey: false });
    const row = await prisma.user.findUnique({ where: { email } });
    expect(row).not.toBeNull();
    expect(row!.passwordHash).not.toBe(GOOD_PASSWORD);
    expect(row!.passwordHash.startsWith("$argon2")).toBe(true);
  });

  it("rejects a duplicate email", async () => {
    const email = testEmail();
    await signup(email, GOOD_PASSWORD);
    const res = await signup(email, GOOD_PASSWORD);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("email_in_use");
  });

  it("rejects a weak password", async () => {
    const res = await signup(testEmail(), "short");
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("weak_password");
  });

  it("rejects malformed input", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/auth/signup",
      payload: { email: "not-an-email", password: GOOD_PASSWORD },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("invalid_input");
  });

  it("rejects a wrong password at login", async () => {
    const email = testEmail();
    await signup(email, GOOD_PASSWORD);
    const res = await login(email, "wrong wrong wrong");
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe("invalid_credentials");
  });

  it("logs in and the issued session validates via /auth/me", async () => {
    const email = testEmail();
    await signup(email, GOOD_PASSWORD);
    const res = await login(email, GOOD_PASSWORD);
    expect(res.statusCode).toBe(200);
    const { token } = res.json();
    const meRes = await me(token);
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.email).toBe(email);
  });

  it("rejects a bad token", async () => {
    const res = await me("not-a-real-token");
    expect(res.statusCode).toBe(401);
  });

  it("rejects an expired token", async () => {
    const email = testEmail();
    await signup(email, GOOD_PASSWORD);
    const loginRes = await login(email, GOOD_PASSWORD);
    const { token } = loginRes.json();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.session.update({
      where: { tokenHash },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await me(token);
    expect(res.statusCode).toBe(401);
  });

  it("logout revokes the session", async () => {
    const email = testEmail();
    await signup(email, GOOD_PASSWORD);
    const loginRes = await login(email, GOOD_PASSWORD);
    const { token } = loginRes.json();
    const out = await app.inject({
      method: "POST",
      url: "/auth/logout",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(out.statusCode).toBe(204);
    const res = await me(token);
    expect(res.statusCode).toBe(401);
  });
});

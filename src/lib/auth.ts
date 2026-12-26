import "server-only";

import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const SESSION_COOKIE = "reqwise_session";

function sessionKey() {
  const value = process.env.SESSION_SECRET?.trim() || "";
  if (Buffer.byteLength(value, "utf8") < 32 || /^(reqwise-development-|replace-with-)/i.test(value)) {
    throw new Error("Configure SESSION_SECRET with at least 32 random bytes.");
  }
  return new TextEncoder().encode(value);
}

export type SessionUser = { id: string; email: string; name: string };

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(user: SessionUser) {
  const token = await new SignJWT({ email: user.email, name: user.name })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(sessionKey());

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSession() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function getSession(): Promise<SessionUser | null> {
  const secret = sessionKey();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret);
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.name !== "string") return null;
    return { id: payload.sub, email: payload.email, name: payload.name };
  } catch {
    return null;
  }
}

export function requireUser(): Promise<SessionUser>;
export function requireUser(context: "api"): Promise<SessionUser | Response>;
export async function requireUser(context?: "api"): Promise<SessionUser | Response> {
  const user = await getSession();
  if (!user && context === "api") {
    return Response.json({ code: "SESSION_EXPIRED", error: "Your session has expired. Sign in again." }, {status:401});
  }
  if (!user) redirect("/login");
  return user;
}

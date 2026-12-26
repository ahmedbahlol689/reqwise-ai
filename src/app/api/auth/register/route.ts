import { NextResponse } from "next/server";
import { createSession, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { registerSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid registration details." }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });

  const [user] = await prisma.user.createManyAndReturn({
    skipDuplicates: true,
    data: { name: parsed.data.name, email, passwordHash: await hashPassword(parsed.data.password) },
    select: { id: true, name: true, email: true },
  });
  if (!user) return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  await createSession(user);
  return NextResponse.json({ user }, { status: 201 });
}

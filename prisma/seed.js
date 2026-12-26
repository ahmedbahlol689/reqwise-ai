const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Use a local demo database only.");
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 16) throw new Error("Provide a local DEMO_PASSWORD with at least 16 characters.");
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({
    where: { email: "demo@example.invalid" },
    update: { name: "Demo Analyst", passwordHash },
    create: { name: "Demo Analyst", email: "demo@example.invalid", passwordHash },
  });
  await prisma.project.deleteMany({ where: { ownerId: user.id, name: "Campus Support Portal" } });
  const project = await prisma.project.create({
    data: {
      ownerId: user.id,
      name: "Campus Support Portal",
      description: "A web platform where university students submit support requests, follow their status, and receive responses from support staff.",
      objectives: "Centralize student support and improve response visibility.",
      scope: "Student request submission, staff response workflows, and status tracking.",
      targetUsers: "Students and support staff",
      domain: "Education",
      status: "ACTIVE",
      requirements: { create: [
        { identifier: "FR-001", type: "FUNCTIONAL", title: "Submit support request", description: "The system shall allow authenticated students to submit a categorized support request with a description and optional attachment reference.", category: "Request management", priority: "HIGH", acceptanceCriteria: ["A student can choose a category and submit a description.", "The system assigns a unique request reference."], isApproved: true },
        { identifier: "NFR-001", type: "NON_FUNCTIONAL", title: "Protect student data", description: "The system shall restrict each request to its submitting student and authorized support staff.", category: "Security", priority: "HIGH", acceptanceCriteria: ["An unauthorized user receives no request data.", "Passwords are never stored in plaintext."], isApproved: true },
      ] },
      actors: { create: [{ name: "Student", responsibility: "Submits and monitors support requests.", isPrimary: true }, { name: "Support staff", responsibility: "Reviews and responds to requests.", isPrimary: true }] },
    },
  });
  console.log(`Seeded ${project.name}. Sign in with demo@example.invalid`);
}

main().catch((error) => { console.error(error); process.exit(1); }).finally(() => prisma.$disconnect());

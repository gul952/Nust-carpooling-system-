import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEPARTMENTS, PLACES } from "./seed-data";

async function main() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url)
    throw new Error("DIRECT_URL or DATABASE_URL must be set to seed the database.");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    for (const d of DEPARTMENTS) {
      await prisma.department.upsert({
        where: { code: d.code },
        update: { name: d.name },
        create: d,
      });
    }
    for (const p of PLACES) {
      await prisma.place.upsert({
        where: { code: p.code },
        update: { kind: p.kind, name: p.name, lat: p.lat, lng: p.lng },
        create: p,
      });
    }
    const [departments, places] = await Promise.all([
      prisma.department.count(),
      prisma.place.count(),
    ]);
    console.log(`Seed complete: ${departments} departments, ${places} places.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

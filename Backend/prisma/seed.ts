// prisma/seed.ts
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

async function main() {
  // Seed supported languages
  const languages = [
    { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
    { code: "en", name: "English", nativeName: "English" },
    { code: "bn", name: "Bengali", nativeName: "বাংলা" },
    { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
    { code: "te", name: "Telugu", nativeName: "తెలుగు" },
    { code: "mr", name: "Marathi", nativeName: "मराठी" },
    { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
    { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
    { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
    { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
    { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
    { code: "as", name: "Assamese", nativeName: "অসমীয়া" },
    { code: "ur", name: "Urdu", nativeName: "اردو" },
  ];
  for (const lang of languages) {
    await prisma.language.upsert({
      where: { code: lang.code },
      update: { name: lang.name, nativeName: lang.nativeName, isActive: true },
      create: { ...lang, isActive: true },
    });
  }

  // Seed preset_avatars from uploads/presets/ if table is empty
  const existingAvatarsCount = await prisma.presetAvatar.count();
  if (existingAvatarsCount === 0) {
    const presetsDir = path.resolve(process.cwd(), "uploads", "presets");
    if (fs.existsSync(presetsDir)) {
      const allowed = new Set([".png", ".jpg", ".jpeg", ".webp"]);
      const files = fs
        .readdirSync(presetsDir)
        .filter((f) => allowed.has(path.extname(f).toLowerCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      for (let i = 0; i < files.length; i++) {
        const filename = files[i];
        const base = path.parse(filename).name;
        const label = `Avatar ${base}`;
        await prisma.presetAvatar.create({
          data: {
            label,
            gender: "all",
            filename,
            relativePath: `/uploads/presets/${encodeURIComponent(filename)}`,
            sortOrder: i + 1,
            isActive: true,
          },
        });
      }
      console.log(`[prisma:seed] Seeded ${files.length} preset avatars from uploads/presets`);
    }
  }

  // Ensure user_id_sequence row exists
  await prisma.userIdSequence.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, nextNumber: 1 },
  });

  const email = (
    getArg("--email") ||
    process.env.SEED_ADMIN_EMAIL ||
    "admin@connect24x.com"
  )
    .trim()
    .toLowerCase();

  const password =
    getArg("--password") || process.env.SEED_ADMIN_PASSWORD || "Admin@123456";

  const role = (
    getArg("--role") ||
    process.env.SEED_ADMIN_ROLE ||
    "super_admin"
  ).trim();

  if (!email.includes("@")) throw new Error("Invalid admin email.");
  if (password.length < 8) {
    throw new Error("Admin password must be at least 8 characters.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.admin.upsert({
    where: { email },
    update: { passwordHash, role, isActive: true },
    create: {
      uuid: uuidv4(),
      email,
      passwordHash,
      role,
      isActive: true,
    },
  });

  console.log(
    `[prisma:seed] Admin ready: #${admin.id} (${admin.email}) role=${admin.role}`,
  );
}

main()
  .catch((err) => {
    console.error("[prisma:seed] Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

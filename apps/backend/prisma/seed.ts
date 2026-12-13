import { LeadSourceType, PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('[Seed] Seeding ClientPilot AI development reference data...');

  await prisma.systemMetadata.upsert({
    where: { key: 'schema_version' },
    update: { value: '0001_init' },
    create: { key: 'schema_version', value: '0001_init' },
  });

  await prisma.user.upsert({
    where: { email: 'dev@clientpilot.local' },
    update: {},
    create: {
      email: 'dev@clientpilot.local',
      displayName: 'Dev Workspace Admin',
      passwordHash: '$2b$12$placeholderDevHashOnlyForLocalSeed000000000000000000000',
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
  });

  const referenceSources: Array<{
    code: string;
    name: string;
    sourceType: LeadSourceType;
    baseUrl?: string;
  }> = [
    {
      code: 'web_search',
      name: 'Global Web Search',
      sourceType: LeadSourceType.WEB_SEARCH,
    },
    {
      code: 'business_directory',
      name: 'Business Directory',
      sourceType: LeadSourceType.DIRECTORY,
    },
    {
      code: 'maps_discovery',
      name: 'Maps Discovery',
      sourceType: LeadSourceType.MAPS,
    },
    {
      code: 'ai_agent_research',
      name: 'AI Research Agent',
      sourceType: LeadSourceType.AI_AGENT,
    },
    {
      code: 'manual_import',
      name: 'Manual Import',
      sourceType: LeadSourceType.MANUAL_IMPORT,
    },
  ];

  for (const src of referenceSources) {
    await prisma.leadSource.upsert({
      where: { code: src.code },
      update: { name: src.name, sourceType: src.sourceType, isActive: true },
      create: {
        code: src.code,
        name: src.name,
        sourceType: src.sourceType,
        baseUrl: src.baseUrl,
        isActive: true,
      },
    });
  }

  console.log('[Seed] Development reference data seeded successfully.');
}

main()
  .catch((err) => {
    console.error('[Seed] Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

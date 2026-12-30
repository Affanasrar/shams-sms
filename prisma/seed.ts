// prisma/seed.ts
// Placeholder seed template — do NOT commit real student PII, phone numbers,
// addresses, or production record UUIDs to source control.
import prisma from '../lib/prisma'

async function main() {
  console.log('Seed script ready. Add anonymized local development fixtures here if needed.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

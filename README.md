## Pairwise Ranker MVP (Next.js + Prisma + Supabase Postgres)

### Requirements
- Node.js 20+
- npm

### Setup
```bash
npm install
cp .env.example .env
## fill in DATABASE_URL and DIRECT_URL in .env
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```

App runs at `http://localhost:3000`.

### Exact Prisma Init + Migrate + Seed Commands
Use these commands in this repo:
```bash
npm install
cp .env.example .env
npx prisma migrate dev --name init
npx prisma db seed
```

`DATABASE_URL` should use Supabase pooler (`:6543`) and `DIRECT_URL` should use direct Postgres (`:5432`).

### Add Images
Put your files in:
```text
public/images
```

Seeded items point to:
- `/images/image_01.jpg`
- `/images/image_02.jpg`
- `/images/image_03.jpg`
- `/images/image_04.jpg`
- `/images/image_05.jpg`
- `/images/image_06.jpg`
- `/images/image_07.jpg`
- `/images/image_08.jpg`
- `/images/image_09.jpg`
- `/images/image_10.jpg`
- `/images/image_11.jpg`
- `/images/image_12.jpg`

If files are missing, UI still renders and does not crash.

### Reset Database
```bash
npx prisma migrate reset --force
```

Then reseed:
```bash
npx prisma db seed
```

Use reset only on a non-production/testing database.

### Project Structure
```text
app/
  api/
    choice/route.ts
    next-pair/route.ts
  globals.css
  layout.tsx
  page.tsx
lib/
  db.ts
  game.ts
prisma/
  schema.prisma
  seed.ts
public/
  images/
```

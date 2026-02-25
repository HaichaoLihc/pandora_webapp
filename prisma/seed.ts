import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const baseItems = [
  { slug: "image_01", imagePath: "/images/image_01.jpg", tags: "bright, geometric" },
  { slug: "image_02", imagePath: "/images/image_02.jpg", tags: "warm, minimal" },
  { slug: "image_03", imagePath: "/images/image_03.jpg", tags: "high contrast, bold" },
  { slug: "image_04", imagePath: "/images/image_04.jpg", tags: "soft tones, balanced" },
  { slug: "image_05", imagePath: "/images/image_05.jpg", tags: "conceptual, abstract" },
  { slug: "image_06", imagePath: "/images/image_06.jpg", tags: "muted, focused" },
  { slug: "image_07", imagePath: "/images/image_07.jpg", tags: "playful, saturated" },
  { slug: "image_08", imagePath: "/images/image_08.jpg", tags: "clean lines, modern" },
  { slug: "image_09", imagePath: "/images/image_09.jpg", tags: "organic, natural" },
  { slug: "image_10", imagePath: "/images/image_10.jpg", tags: "editorial, rich" },
  { slug: "image_11", imagePath: "/images/image_11.jpg", tags: "airy, calm" },
  { slug: "image_12", imagePath: "/images/image_12.jpg", tags: "texture, depth" },
];

async function main() {
  for (const item of baseItems) {
    await prisma.item.upsert({
      where: { slug: item.slug },
      update: {
        imagePath: item.imagePath,
        tags: item.tags,
      },
      create: item,
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const baseItems = [
  { id: "image_01", name: "IMAGE 01", imagePath: "/images/image_01.jpg", category: "seed", price: "$0.00" },
  { id: "image_02", name: "IMAGE 02", imagePath: "/images/image_02.jpg", category: "seed", price: "$0.00" },
  { id: "image_03", name: "IMAGE 03", imagePath: "/images/image_03.jpg", category: "seed", price: "$0.00" },
  { id: "image_04", name: "IMAGE 04", imagePath: "/images/image_04.jpg", category: "seed", price: "$0.00" },
  { id: "image_05", name: "IMAGE 05", imagePath: "/images/image_05.jpg", category: "seed", price: "$0.00" },
  { id: "image_06", name: "IMAGE 06", imagePath: "/images/image_06.jpg", category: "seed", price: "$0.00" },
  { id: "image_07", name: "IMAGE 07", imagePath: "/images/image_07.jpg", category: "seed", price: "$0.00" },
  { id: "image_08", name: "IMAGE 08", imagePath: "/images/image_08.jpg", category: "seed", price: "$0.00" },
  { id: "image_09", name: "IMAGE 09", imagePath: "/images/image_09.jpg", category: "seed", price: "$0.00" },
  { id: "image_10", name: "IMAGE 10", imagePath: "/images/image_10.jpg", category: "seed", price: "$0.00" },
  { id: "image_11", name: "IMAGE 11", imagePath: "/images/image_11.jpg", category: "seed", price: "$0.00" },
  { id: "image_12", name: "IMAGE 12", imagePath: "/images/image_12.jpg", category: "seed", price: "$0.00" },
];

async function main() {
  for (const item of baseItems) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {
        category: item.category,
        name: item.name,
        price: item.price,
        imagePaths: [item.imagePath],
      },
      create: {
        id: item.id,
        category: item.category,
        name: item.name,
        price: item.price,
        imagePaths: [item.imagePath],
      },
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

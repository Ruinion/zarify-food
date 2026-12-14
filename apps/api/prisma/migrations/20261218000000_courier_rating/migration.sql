-- AlterTable
ALTER TABLE "Courier" ADD COLUMN     "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "ratingCount" INTEGER NOT NULL DEFAULT 0;


-- Backfill from the ratings customers already gave.
UPDATE "Courier" c
SET "rating" = ROUND(s.avg::numeric, 1)::double precision, "ratingCount" = s.n
FROM (
  SELECT o."courierId" AS id, AVG(r."courier") AS avg, COUNT(*)::int AS n
  FROM "Rating" r JOIN "Order" o ON o."id" = r."orderId"
  WHERE r."courier" IS NOT NULL AND o."courierId" IS NOT NULL
  GROUP BY o."courierId"
) s
WHERE c."userId" = s.id;

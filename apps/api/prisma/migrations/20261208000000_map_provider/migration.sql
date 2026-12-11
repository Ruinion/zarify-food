-- CreateEnum
CREATE TYPE "MapProvider" AS ENUM ('osm', 'yandex');

-- AlterTable
ALTER TABLE "City" ADD COLUMN     "mapProvider" "MapProvider" NOT NULL DEFAULT 'osm';

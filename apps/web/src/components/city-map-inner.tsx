"use client";

import "leaflet/dist/leaflet.css";
import { MapView } from "@zarify/maps/react";
import { useI18n } from "@/lib/i18n";
import type { MapProps } from "./city-map";

export default function CityMapInner({ height = 480, edit, ...props }: MapProps) {
  const { locale, t } = useI18n();
  return <MapView {...props} edit={edit} locale={locale} labels={{ zoomIn: t("map.zoomIn"), zoomOut: t("map.zoomOut") }} zoomControl="topleft" className={`osm-map${edit ? " editing" : ""}`} style={{ height }} />;
}

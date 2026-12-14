"use client";

import "leaflet/dist/leaflet.css";
import { Icon } from "@zarify/icons/web";
import { MapView } from "@zarify/maps/react";
import { useI18n } from "@/lib/i18n";
import type { MapProps } from "./city-map";

export default function CityMapInner({ height = 480, edit, picker, ...props }: MapProps) {
  const { locale, t } = useI18n();
  const map = (
    <MapView
      {...props}
      edit={edit}
      picker={picker}
      locale={locale}
      labels={{ zoomIn: t("map.zoomIn"), zoomOut: t("map.zoomOut") }}
      zoomControl="topleft"
      className={`osm-map${edit ? " editing" : ""}`}
      style={{ height }}
    />
  );
  if (!picker) return map;
  return (
    <div className="map-picker">
      {map}
      <span className="map-picker-pin" aria-hidden>
        <Icon name="map-pin" weight="fill" size={44} />
      </span>
    </div>
  );
}

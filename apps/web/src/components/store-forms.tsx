"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { emptyDraft, fromDraft, LocalizedFields, toDraft } from "@/components/localized";
import { PointPicker } from "@/components/point-picker";
import { Button, Dialog, Field } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCities, usePartners } from "@/lib/queries";
import { useToast } from "@/lib/toast";
import type { AdminStore } from "@/lib/types";

/** The typed coordinates as a point, or null while they are empty or not numbers. */
const typedPoint = (lat: string, lng: string) => {
  const p = { lat: Number(lat.replace(",", ".")), lng: Number(lng.replace(",", ".")) };
  return lat.trim() && lng.trim() && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? p : null;
};
const pointText = (x: number) => String(Math.round(x * 1e6) / 1e6);

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** A new venue: closed and without a menu until its staff fill it in. */
export function NewStoreDialog({ onClose }: { onClose: () => void }) {
  const { t, error, loc } = useI18n();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const cities = useCities();
  const partners = usePartners();
  const [texts, setTexts] = useState({ cuisine: emptyDraft(), address: emptyDraft() });
  const [f, setF] = useState({
    name: "",
    slug: "",
    slugTouched: false,
    cityId: "",
    partnerId: "" as string,
    partnerName: "",
    partnerType: "restaurant" as "restaurant" | "shop",
    commissionPercent: 15 as number | "",
    lat: "",
    lng: "",
    ownerPhone: "",
    ownerName: "",
  });
  const cityId = f.cityId || cities.data?.find((c) => c.active)?.id || "";
  const city = cities.data?.find((c) => c.id === cityId);
  const create = useMutation({
    mutationFn: () =>
      api<{ id: string }>("/admin/stores", {
        body: {
          name: f.name.trim(),
          slug: f.slug,
          cityId,
          cuisine: fromDraft(texts.cuisine),
          address: fromDraft(texts.address),
          lat: Number(f.lat.replace(",", ".")),
          lng: Number(f.lng.replace(",", ".")),
          ...(f.partnerId ? { partnerId: f.partnerId } : { partner: { name: f.partnerName.trim() || f.name.trim(), type: f.partnerType, commissionPercent: f.commissionPercent || 0 } }),
          ...(f.ownerPhone.trim() ? { owner: { phone: f.ownerPhone.replace(/[\s()-]/g, ""), name: f.ownerName.trim() || f.name.trim() } } : {}),
        },
      }),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast(t("stores.created"));
      router.push(`/admin/stores/${s.id}`);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <Dialog open onClose={onClose} className="wide" title={t("stores.add")}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <Field label={t("stores.name")}>
            <input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, slug: f.slugTouched ? f.slug : slugify(e.target.value) })} />
          </Field>
          <Field label={t("stores.slug")} hint={t("stores.slugHint")}>
            <input dir="ltr" required pattern="[a-z0-9]+(-[a-z0-9]+)*" minLength={2} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase(), slugTouched: true })} />
          </Field>
        </div>
        <div className="form-row">
          <Field label={t("stores.city")}>
            <select required value={cityId} onChange={(e) => setF({ ...f, cityId: e.target.value })}>
              {cities.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {loc(c.name)} · {c.currency}
                  {c.active ? "" : ` (${t("cities.inactive")})`}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("stores.partner")}>
            <select value={f.partnerId} onChange={(e) => setF({ ...f, partnerId: e.target.value })}>
              <option value="">{t("stores.newPartner")}</option>
              {partners.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.commissionPercent}%
                </option>
              ))}
            </select>
          </Field>
        </div>
        {!f.partnerId && (
          <div className="form-row">
            <Field label={t("stores.partnerName")} hint={t("stores.partnerNameHint")}>
              <input value={f.partnerName} placeholder={f.name} onChange={(e) => setF({ ...f, partnerName: e.target.value })} />
            </Field>
            <Field label={t("stores.kind")}>
              <select value={f.partnerType} onChange={(e) => setF({ ...f, partnerType: e.target.value as typeof f.partnerType })}>
                <option value="restaurant">{t("stores.type.restaurant")}</option>
                <option value="shop">{t("stores.type.shop")}</option>
              </select>
            </Field>
            <Field label={t("stores.commission")}>
              <input
                type="number"
                dir="ltr"
                min={0}
                max={100}
                value={f.commissionPercent}
                onChange={(e) => setF({ ...f, commissionPercent: e.target.value === "" ? "" : Math.round(Number(e.target.value)) })}
              />
            </Field>
          </div>
        )}
        <LocalizedFields
          values={texts}
          onChange={(k, v) => setTexts((x) => ({ ...x, [k]: v }))}
          fields={[
            { key: "cuisine", label: t("stores.cuisine"), required: true },
            { key: "address", label: t("stores.address"), required: true },
          ]}
        />
        <div className="form-row">
          <Field label={t("cities.lat")}>
            <input dir="ltr" required inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} />
          </Field>
          <Field label={t("cities.lng")}>
            <input dir="ltr" required inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} />
          </Field>
        </div>
        {city && (
          <Field label={t("stores.point")} hint={t("stores.pointHint")}>
            <PointPicker config={city.map} value={typedPoint(f.lat, f.lng)} fallback={{ lat: city.lat, lng: city.lng }} height={260} onChange={(p) => setF((x) => ({ ...x, lat: pointText(p.lat), lng: pointText(p.lng) }))} />
          </Field>
        )}
        <p className="muted small" style={{ margin: 0 }}>
          {t("stores.ownerHint")}
        </p>
        <div className="form-row">
          <Field label={t("stores.ownerPhone")}>
            <input dir="ltr" type="tel" pattern="\+?[0-9\s\(\)\-]{8,20}" value={f.ownerPhone} placeholder="+998901234567" onChange={(e) => setF({ ...f, ownerPhone: e.target.value })} />
          </Field>
          <Field label={t("stores.ownerName")}>
            <input value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} />
          </Field>
        </div>
        {create.error && <p className="form-error">{error(create.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={create.isPending} disabled={!cityId}>
            {t("stores.create")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** What customers see in the app: name, picture, texts, location, badges. */
export function ProfileDialog({ store, onClose }: { store: AdminStore; onClose: () => void }) {
  const { t, error } = useI18n();
  const qc = useQueryClient();
  const toast = useToast();
  const city = useCities().data?.find((c) => c.id === store.cityId);
  const [texts, setTexts] = useState({ cuisine: toDraft(store.cuisine), address: toDraft(store.address), promoText: toDraft(store.promoText) });
  const [f, setF] = useState({
    name: store.name,
    imageUrl: store.imageUrl,
    lat: String(store.lat),
    lng: String(store.lng),
    priceLevel: store.priceLevel,
    freeDelivery: store.freeDelivery,
    discountPercent: store.discountPercent as number | "",
    halal: store.halal,
    halalCertUntil: store.halalCertUntil?.slice(0, 10) ?? "",
  });
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("file", file);
      return api<{ url: string }>(`/partner/stores/${store.id}/uploads`, { body });
    },
    onSuccess: ({ url }) => setF((x) => ({ ...x, imageUrl: url })),
  });
  const save = useMutation({
    mutationFn: () =>
      api(`/admin/stores/${store.id}/profile`, {
        method: "PATCH",
        body: {
          name: f.name.trim(),
          imageUrl: f.imageUrl.trim(),
          lat: Number(f.lat.replace(",", ".")),
          lng: Number(f.lng.replace(",", ".")),
          priceLevel: f.priceLevel,
          freeDelivery: f.freeDelivery,
          discountPercent: f.discountPercent || 0,
          halal: f.halal,
          halalCertUntil: f.halal && f.halalCertUntil ? f.halalCertUntil : null,
          cuisine: fromDraft(texts.cuisine),
          address: fromDraft(texts.address),
          promoText: fromDraft(texts.promoText),
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
      toast(t("app.saved"));
      onClose();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <Dialog open onClose={onClose} className="wide" title={`${t("stores.profile")}: ${store.name}`}>
      <form className="form" onSubmit={submit}>
        <Field label={t("stores.name")}>
          <input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <LocalizedFields
          values={texts}
          onChange={(k, v) => setTexts((x) => ({ ...x, [k]: v }))}
          fields={[
            { key: "cuisine", label: t("stores.cuisine"), required: true },
            { key: "address", label: t("stores.address"), required: true },
            { key: "promoText", label: t("stores.promoText"), hint: t("stores.promoTextHint") },
          ]}
        />
        <Field label={t("stores.image")} hint={t("partner.menu.imageHint")}>
          <div className="row" style={{ gap: 8 }}>
            {f.imageUrl && <span className="thumb" style={{ backgroundImage: `url("${f.imageUrl}")` }} aria-hidden />}
            <input className="grow" type="url" dir="ltr" value={f.imageUrl} onChange={(e) => setF({ ...f, imageUrl: e.target.value })} />
            <label className={`btn btn-secondary ${upload.isPending ? "is-busy" : ""}`} aria-busy={upload.isPending || undefined}>
              {upload.isPending ? t("partner.menu.uploading") : t("partner.menu.upload")}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                disabled={upload.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) upload.mutate(file);
                }}
              />
            </label>
          </div>
          {upload.error && <p className="form-error">{error(upload.error)}</p>}
        </Field>
        <div className="form-row">
          <Field label={t("cities.lat")}>
            <input dir="ltr" required inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} />
          </Field>
          <Field label={t("cities.lng")}>
            <input dir="ltr" required inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} />
          </Field>
        </div>
        {city && (
          <Field label={t("stores.point")} hint={t("stores.pointHint")}>
            <PointPicker config={city.map} value={typedPoint(f.lat, f.lng)} fallback={{ lat: city.lat, lng: city.lng }} height={260} onChange={(p) => setF((x) => ({ ...x, lat: pointText(p.lat), lng: pointText(p.lng) }))} />
          </Field>
        )}
        <div className="form-row">
          <Field label={t("stores.priceLevel")}>
            <select value={f.priceLevel} onChange={(e) => setF({ ...f, priceLevel: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {"$".repeat(n)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("stores.discount")} hint={t("stores.discountHint")}>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={90}
              value={f.discountPercent}
              onChange={(e) => setF({ ...f, discountPercent: e.target.value === "" ? "" : Math.round(Number(e.target.value)) })}
            />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.freeDelivery} onChange={(e) => setF({ ...f, freeDelivery: e.target.checked })} />
          {t("stores.freeDelivery")}
        </label>
        <label className="check">
          <input type="checkbox" checked={f.halal} onChange={(e) => setF({ ...f, halal: e.target.checked })} />
          {t("stores.halal")}
        </label>
        {f.halal && (
          <Field label={t("stores.halalCertUntil")} hint={t("stores.halalCertHint")}>
            <input type="date" dir="ltr" value={f.halalCertUntil} onChange={(e) => setF({ ...f, halalCertUntil: e.target.value })} />
          </Field>
        )}
        {save.error && <p className="form-error">{error(save.error)}</p>}
        <div className="dialog-foot">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("app.cancel")}
          </Button>
          <Button type="submit" busy={save.isPending}>
            {t("app.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

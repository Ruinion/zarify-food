"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Icon } from "@zarify/icons/web";
import { emptyDraft, fromDraft, LocalizedFields, toDraft, type LocalizedDraft } from "@/components/localized";
import { OptionsDialog } from "@/components/menu-options";
import { Button, Card, Dialog, Empty, ErrorBox, Field, Loading, MoneyInput, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCurrentStore } from "@/lib/partner";
import { useToast } from "@/lib/toast";
import type { MenuCategory, MenuItem } from "@/lib/types";

export default function MenuPage() {
  const { t, loc } = useI18n();
  const { store, canManage } = useCurrentStore();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["partner", "menu", store.id];
  const menu = useQuery({ queryKey: key, queryFn: () => api<MenuCategory[]>(`/partner/stores/${store.id}/menu`) });
  const [q, setQ] = useState("");
  const [itemDialog, setItemDialog] = useState<{ item: MenuItem | null; categoryId: string } | null>(null);
  const [catDialog, setCatDialog] = useState<MenuCategory | "new" | null>(null);
  const [optionsDialog, setOptionsDialog] = useState<MenuItem | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  // Stop-list switch: every staff member, updated on screen at once.
  const toggle = useMutation({
    mutationFn: (i: MenuItem) => api(`/partner/stores/${store.id}/items/${i.id}`, { method: "PATCH", body: { available: !i.available } }),
    onMutate: async (i) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<MenuCategory[]>(key, (old) => old?.map((c) => ({ ...c, items: c.items.map((x) => (x.id === i.id ? { ...x, available: !i.available } : x)) })));
    },
    onSettled: refresh,
  });
  const move = useMutation({
    mutationFn: async (v: { kind: "item" | "category"; list: { id: string }[]; from: number; to: number }) => {
      const a = v.list[v.from]!;
      const b = v.list[v.to]!;
      const path = v.kind === "item" ? "items" : "categories";
      const method = v.kind === "item" ? "PUT" : "PATCH";
      await Promise.all([
        api(`/partner/stores/${store.id}/${path}/${a.id}`, { method, body: { sort: v.to } }),
        api(`/partner/stores/${store.id}/${path}/${b.id}`, { method, body: { sort: v.from } }),
      ]);
      // Positions are renumbered from 0 so earlier duplicates in `sort` sort out too.
      await Promise.all(
        v.list.map((x, i) => (i === v.from || i === v.to ? null : api(`/partner/stores/${store.id}/${path}/${x.id}`, { method, body: { sort: i } }))),
      );
    },
    onSettled: refresh,
  });

  const needle = q.trim().toLowerCase();
  const match = (i: MenuItem) => !needle || Object.values(i.name).some((n) => n?.toLowerCase().includes(needle));

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("partner.nav.menu")}</h1>
        <input type="search" aria-label={t("partner.menu.search")} placeholder={t("partner.menu.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        {canManage && <Button onClick={() => setCatDialog("new")}>{t("partner.menu.addCategory")}</Button>}
      </div>
      {!canManage && <p className="muted" style={{ margin: 0 }}>{t("partner.readOnly")}</p>}
      {(toggle.error || move.error) && <ErrorBox error={toggle.error ?? move.error} />}

      {menu.error ? (
        <ErrorBox error={menu.error} onRetry={() => menu.refetch()} />
      ) : !menu.data ? (
        <Loading />
      ) : !menu.data.length ? (
        <Empty>{t("partner.menu.empty")}</Empty>
      ) : (
        menu.data.map((c, ci) => {
          const items = c.items.filter(match);
          if (needle && !items.length) return null;
          return (
            <Card
              key={c.id}
              title={loc(c.name)}
              actions={
                canManage && (
                  <>
                    <button type="button" className="icon-btn" aria-label={`${loc(c.name)}: ${t("partner.menu.moveUp")}`} disabled={ci === 0 || move.isPending} onClick={() => move.mutate({ kind: "category", list: menu.data!, from: ci, to: ci - 1 })}>
                      <Icon name="arrow-up" />
                    </button>
                    <button type="button" className="icon-btn" aria-label={`${loc(c.name)}: ${t("partner.menu.moveDown")}`} disabled={ci === menu.data!.length - 1 || move.isPending} onClick={() => move.mutate({ kind: "category", list: menu.data!, from: ci, to: ci + 1 })}>
                      <Icon name="arrow-down" />
                    </button>
                    <Button variant="ghost" onClick={() => setCatDialog(c)}>
                      {t("partner.menu.renameCategory")}
                    </Button>
                    <Button variant="secondary" onClick={() => setItemDialog({ item: null, categoryId: c.id })}>
                      + {t("partner.menu.addItem")}
                    </Button>
                  </>
                )
              }
            >
              {!items.length ? (
                <p className="muted" style={{ margin: 0 }}>
                  {t("partner.menu.emptyCategory")}
                </p>
              ) : (
                items.map((i) => {
                  const ii = c.items.indexOf(i);
                  return (
                    <div key={i.id} className={`menu-item ${i.available ? "" : "off"}`}>
                      <div className="thumb" style={i.imageUrl ? { backgroundImage: `url("${i.imageUrl}")` } : undefined} aria-hidden>
                        {!i.imageUrl && (i.emoji || <Icon name="fork-knife" />)}
                      </div>
                      <div className="grow">
                        <div>{loc(i.name)}</div>
                        <div className="small muted">
                          {[loc(i.weightLabel), i.unit === "kg" ? t("partner.menu.units.kg") : ""].filter(Boolean).join(" · ")}
                        </div>
                        {!!i.optionGroups?.length && (
                          <div className="small muted">
                            {t("partner.menu.options.title")}: {i.optionGroups.map((g) => loc(g.name)).join(", ")}
                          </div>
                        )}
                      </div>
                      <PriceCell item={i} />
                      <Switch label={`${loc(i.name)}: ${t("partner.menu.available")}`} checked={i.available} onChange={() => toggle.mutate(i)} />
                      {canManage && (
                        <span className="menu-actions">
                          {!needle && (
                            <>
                              <button type="button" className="icon-btn" aria-label={`${loc(i.name)}: ${t("partner.menu.moveUp")}`} disabled={ii === 0 || move.isPending} onClick={() => move.mutate({ kind: "item", list: c.items, from: ii, to: ii - 1 })}>
                                <Icon name="arrow-up" />
                              </button>
                              <button type="button" className="icon-btn" aria-label={`${loc(i.name)}: ${t("partner.menu.moveDown")}`} disabled={ii === c.items.length - 1 || move.isPending} onClick={() => move.mutate({ kind: "item", list: c.items, from: ii, to: ii + 1 })}>
                                <Icon name="arrow-down" />
                              </button>
                            </>
                          )}
                          {i.unit === "pcs" && (
                            <Button variant="ghost" aria-label={`${loc(i.name)}: ${t("partner.menu.options.edit")}`} onClick={() => setOptionsDialog(i)}>
                              {t("partner.menu.options.edit")}
                            </Button>
                          )}
                          <Button variant="ghost" aria-label={`${loc(i.name)}: ${t("app.edit")}`} onClick={() => setItemDialog({ item: i, categoryId: c.id })}>
                            {t("app.edit")}
                          </Button>
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </Card>
          );
        })
      )}

      {itemDialog && menu.data && (
        <ItemDialog
          {...itemDialog}
          categories={menu.data}
          onClose={() => setItemDialog(null)}
          onDone={(msg) => {
            refresh();
            toast(msg);
            setItemDialog(null);
          }}
        />
      )}
      {optionsDialog && (
        <OptionsDialog
          item={optionsDialog}
          onClose={() => setOptionsDialog(null)}
          onDone={(msg) => {
            refresh();
            toast(msg);
            setOptionsDialog(null);
          }}
        />
      )}
      {catDialog && (
        <CategoryDialog
          category={catDialog === "new" ? null : catDialog}
          onClose={() => setCatDialog(null)}
          onDone={(msg) => {
            refresh();
            toast(msg);
            setCatDialog(null);
          }}
        />
      )}
    </div>
  );
}

function PriceCell({ item }: { item: MenuItem }) {
  const { money } = useI18n();
  const { store } = useCurrentStore();
  return <span className="num">{money(item.price, store.currency)}</span>;
}

function ItemDialog({ item, categoryId, categories, onClose, onDone }: { item: MenuItem | null; categoryId: string; categories: MenuCategory[]; onClose: () => void; onDone: (msg: string) => void }) {
  const { t, error, loc } = useI18n();
  const { store } = useCurrentStore();
  const [texts, setTexts] = useState<Record<string, LocalizedDraft>>({
    name: toDraft(item?.name),
    description: toDraft(item?.description),
    weightLabel: toDraft(item?.weightLabel),
  });
  const [f, setF] = useState({
    categoryId: item?.categoryId ?? categoryId,
    price: (item?.price ?? "") as number | "",
    unit: item?.unit ?? ("pcs" as MenuItem["unit"]),
    imageUrl: item?.imageUrl ?? "",
    emoji: item?.emoji ?? "",
    available: item?.available ?? true,
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("file", file);
      return api<{ url: string }>(`/partner/stores/${store.id}/uploads`, { body });
    },
    onSuccess: ({ url }) => setF((x) => ({ ...x, imageUrl: url })),
  });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, name: fromDraft(texts.name!), description: fromDraft(texts.description!), weightLabel: fromDraft(texts.weightLabel!), imageUrl: f.imageUrl.trim() };
      return item ? api(`/partner/stores/${store.id}/items/${item.id}`, { method: "PUT", body }) : api(`/partner/stores/${store.id}/items`, { body });
    },
    onSuccess: () => onDone(t("partner.menu.saved")),
  });
  const remove = useMutation({
    mutationFn: () => api(`/partner/stores/${store.id}/items/${item!.id}`, { method: "DELETE" }),
    onSuccess: () => onDone(t("partner.menu.deleted")),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <Dialog open onClose={onClose} className="wide" title={item ? `${t("partner.menu.editItem")}: ${loc(item.name)}` : t("partner.menu.newItem")}>
      <form className="form" onSubmit={submit}>
        <LocalizedFields
          values={texts}
          onChange={(k, v) => setTexts((x) => ({ ...x, [k]: v }))}
          fields={[
            { key: "name", label: t("partner.menu.name"), required: true },
            { key: "description", label: t("partner.menu.description"), multiline: true },
            { key: "weightLabel", label: t("partner.menu.weight"), hint: t("partner.menu.weightHint") },
          ]}
        />
        <div className="form-row">
          <Field label={`${t("partner.menu.price")}, ${store.currency}`}>
            <MoneyInput required value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          </Field>
          <Field label={t("partner.menu.unit")}>
            <select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value as MenuItem["unit"] })}>
              <option value="pcs">{t("partner.menu.units.pcs")}</option>
              <option value="kg">{t("partner.menu.units.kg")}</option>
            </select>
            {f.unit === "kg" && !!item?.optionGroups?.length && <span className="field-hint">{t("partner.menu.options.weightNote")}</span>}
          </Field>
        </div>
        <div className="form-row">
          <Field label={t("partner.menu.category")}>
            <select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {loc(c.name)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("partner.menu.emoji")}>
            <input value={f.emoji} maxLength={8} onChange={(e) => setF({ ...f, emoji: e.target.value })} />
          </Field>
        </div>
        <Field label={t("partner.menu.image")} hint={t("partner.menu.imageHint")}>
          <div className="row wrap gap-8">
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
        <label className="check">
          <input type="checkbox" checked={f.available} onChange={(e) => setF({ ...f, available: e.target.checked })} />
          {t("partner.menu.available")}
        </label>
        {(save.error || remove.error) && <p className="form-error">{error(save.error ?? remove.error)}</p>}
        <div className="dialog-foot">
          {item &&
            (confirmDelete ? (
              <Button type="button" variant="danger" busy={remove.isPending} onClick={() => remove.mutate()}>
                {t("partner.menu.deleteItemConfirm", { name: loc(item.name) })}
              </Button>
            ) : (
              <Button type="button" variant="danger" onClick={() => setConfirmDelete(true)}>
                {t("partner.menu.deleteItem")}
              </Button>
            ))}
          <span className="grow" />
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

function CategoryDialog({ category, onClose, onDone }: { category: MenuCategory | null; onClose: () => void; onDone: (msg: string) => void }) {
  const { t, error, loc } = useI18n();
  const { store } = useCurrentStore();
  const [name, setName] = useState<LocalizedDraft>(category ? toDraft(category.name) : emptyDraft());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      category
        ? api(`/partner/stores/${store.id}/categories/${category.id}`, { method: "PATCH", body: { name: fromDraft(name) } })
        : api(`/partner/stores/${store.id}/categories`, { body: { name: fromDraft(name) } }),
    onSuccess: () => onDone(t("partner.menu.saved")),
  });
  const remove = useMutation({
    mutationFn: () => api(`/partner/stores/${store.id}/categories/${category!.id}`, { method: "DELETE" }),
    onSuccess: () => onDone(t("partner.menu.deleted")),
  });
  return (
    <Dialog open onClose={onClose} title={category ? loc(category.name) : t("partner.menu.addCategory")}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <LocalizedFields values={{ name }} onChange={(_, v) => setName(v)} fields={[{ key: "name", label: t("partner.menu.category"), required: true }]} />
        {(save.error || remove.error) && <p className="form-error">{error(save.error ?? remove.error)}</p>}
        <div className="dialog-foot">
          {category &&
            (confirmDelete ? (
              <Button type="button" variant="danger" busy={remove.isPending} onClick={() => remove.mutate()}>
                {t("partner.menu.deleteCategoryConfirm", { name: loc(category.name) })}
              </Button>
            ) : (
              <Button type="button" variant="danger" onClick={() => setConfirmDelete(true)}>
                {t("partner.menu.deleteCategory")}
              </Button>
            ))}
          <span className="grow" />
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

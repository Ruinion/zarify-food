"use client";

import { Icon } from "@zarify/icons/web";
import { pollMs } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Dialog, Empty, ErrorBox, Field, Loading } from "@/components/ui";
import { api, API_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { useInbox } from "@/lib/queries";
import type { AdminUser, CannedReply, ChatMessage, Page, SupportThread } from "@/lib/types";

const useReplies = () => useQuery({ queryKey: ["admin", "support", "replies"], queryFn: () => api<CannedReply[]>("/admin/support/replies") });
const useAgents = () => useQuery({ queryKey: ["admin", "users", "agents"], queryFn: () => api<Page<AdminUser>>("/admin/users?role=admin"), staleTime: 300_000 });
const FILTERS = ["all", "mine", "unassigned"] as const;

/** Support inbox: one thread per user; reading a thread marks it read, replies reach the user's phone. */
export default function SupportPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const inbox = useInbox();
  const [openId, setOpenId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const current = inbox.data?.find((x) => x.id === openId) ?? null;
  const shown = (inbox.data ?? []).filter((x) => filter === "all" || (filter === "mine" ? x.assignee?.id === user?.id : !x.assignee));

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("support.title")}</h1>
        <Button variant="secondary" onClick={() => setManaging(true)}>
          {t("support.replies")}
        </Button>
      </div>
      {managing && <RepliesDialog onClose={() => setManaging(false)} />}
      {inbox.error ? (
        <ErrorBox error={inbox.error} onRetry={() => inbox.refetch()} />
      ) : !inbox.data ? (
        <Loading />
      ) : !inbox.data.length ? (
        <Empty>{t("support.empty")}</Empty>
      ) : (
        <div className={`inbox ${current ? "reading" : ""}`}>
          <div className="stack threads-col">
            <div className="tabs" role="group" aria-label={t("support.filter")}>
              {FILTERS.map((f) => (
                <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {t(`support.filters.${f}`)}
                </button>
              ))}
            </div>
            {shown.length ? (
              <ul className="threads card" aria-label={t("support.threads")}>
                {shown.map((x) => (
                  <ThreadRow key={x.id} thread={x} active={x.id === openId} onOpen={() => setOpenId(x.id)} />
                ))}
              </ul>
            ) : (
              <p className="muted pad center card">{t("support.noneHere")}</p>
            )}
          </div>
          {current ? <Conversation key={current.id} thread={current} onBack={() => setOpenId(null)} /> : <p className="muted pad center card inbox-pick">{t("support.pick")}</p>}
        </div>
      )}
    </div>
  );
}

function ThreadRow({ thread: x, active, onOpen }: { thread: SupportThread; active: boolean; onOpen: () => void }) {
  const { t, date } = useI18n();
  return (
    <li>
      <button type="button" className="thread" aria-current={active ? "true" : undefined} onClick={onOpen}>
        <span className="row">
          <strong className="grow">{x.user.name || <span className="ltr">{x.user.phone}</span>}</strong>
          {x.unread > 0 && <span className="count num">{x.unread}</span>}
        </span>
        <span className="small muted row">
          <Badge tone={x.user.role === "courier" ? "info" : "neutral"}>{t(`support.roles.${x.user.role === "courier" ? "courier" : x.user.role === "store_staff" ? "staff" : "customer"}`)}</Badge>
          <span className="grow ellipsis">{x.last?.body || (x.last?.image ? <><Icon name="camera" /> {t("support.photo")}</> : "")}</span>
          <span className="num">{date(x.lastMessageAt)}</span>
        </span>
        {x.assignee && <span className="small muted ellipsis"><Icon name="user" /> {x.assignee.name || <span className="ltr">{x.assignee.phone}</span>}</span>}
      </button>
    </li>
  );
}

/** Who handles the conversation: take it, hand it to another admin, or release it. */
function Assignee({ thread }: { thread: SupportThread }) {
  const { t, error } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const agents = useAgents();
  const assign = useMutation({
    mutationFn: (assigneeId: string | null) => api(`/admin/support/${thread.id}`, { method: "PATCH", body: { assigneeId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "support"], exact: true }),
  });
  const options = [...(agents.data?.rows ?? [])];
  if (thread.assignee && !options.some((a) => a.id === thread.assignee!.id)) options.push({ ...thread.assignee } as AdminUser);
  return (
    <span className="row gap-8">
      {thread.assignee?.id !== user?.id && (
        <Button variant="secondary" busy={assign.isPending && assign.variables === user?.id} onClick={() => user && assign.mutate(user.id)}>
          {t("support.take")}
        </Button>
      )}
      <select aria-label={t("support.assignee")} value={thread.assignee?.id ?? ""} disabled={assign.isPending} onChange={(e) => assign.mutate(e.target.value || null)}>
        <option value="">{t("support.nobody")}</option>
        {options.map((a) => (
          <option key={a.id} value={a.id}>
            {a.id === user?.id ? t("support.me", { name: a.name || a.phone }) : a.name || a.phone}
          </option>
        ))}
      </select>
      {assign.error && <span className="form-error">{error(assign.error)}</span>}
    </span>
  );
}

function Conversation({ thread, onBack }: { thread: SupportThread; /** Back to the list, on a phone. */ onBack: () => void }) {
  const { t, date, error } = useI18n();
  const qc = useQueryClient();
  const key = ["admin", "support", thread.id];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<{ messages: ChatMessage[] }>(`/admin/support/${thread.id}`),
    refetchInterval: () => pollMs(10_000),
  });
  const [text, setText] = useState("");
  const replies = useReplies();
  const send = useMutation({
    mutationFn: async ({ body, file }: { body: string; file?: File }) => {
      let image: string | null = null;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        image = (await api<{ name: string }>("/chat/uploads", { body: form })).name;
      }
      return api(`/admin/support/${thread.id}`, { body: { body, image } });
    },
    onSuccess: () => {
      setText("");
      qc.invalidateQueries({ queryKey: ["admin", "support"] });
    },
  });
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
    // Opening a thread marks it read: refresh the counters.
    qc.invalidateQueries({ queryKey: ["admin", "support"], exact: true });
  }, [q.data?.messages.length, qc]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send.mutate({ body: text.trim() });
  };

  return (
    <section className="card conversation" aria-label={thread.user.name || thread.user.phone}>
      <header className="row wrap gap-8">
        <button type="button" className="icon-btn inbox-back" aria-label={t("app.back")} onClick={onBack}>
          <Icon name="arrow-left" />
        </button>
        <strong className="grow">{thread.user.name || "—"}</strong>
        <a className="ltr num" href={`tel:${thread.user.phone}`}>
          {thread.user.phone}
        </a>
        <Assignee thread={thread} />
      </header>
      <div className="messages">
        {q.error ? (
          <ErrorBox error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data ? (
          <Loading />
        ) : (
          q.data.messages.map((m) => (
            <div key={m.id} className={`bubble ${m.side === "support" ? "mine" : ""}`}>
              {m.image && (
                <a href={`${API_URL}/files/${m.image}`} target="_blank" rel="noreferrer" className="chat-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${API_URL}/files/${m.image}`} alt={t("support.photo")} />
                </a>
              )}
              {m.body && <div>{m.body}</div>}
              <div className="small muted num">{date(m.createdAt, true)}</div>
            </div>
          ))
        )}
        <div ref={end} />
      </div>
      {send.error && <p className="form-error">{error(send.error)}</p>}
      {!!replies.data?.length && (
        <div className="canned" role="group" aria-label={t("support.replies")}>
          {replies.data.map((r) => (
            <button key={r.id} type="button" className="chip" title={r.body} onClick={() => setText((x) => (x.trim() ? `${x.trimEnd()}\n${r.body}` : r.body))}>
              {r.title}
            </button>
          ))}
        </div>
      )}
      <form className="reply" onSubmit={submit}>
        <textarea
          aria-label={t("support.reply")}
          placeholder={t("support.reply")}
          value={text}
          maxLength={1000}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(e);
          }}
        />
        <label className={`btn btn-secondary ${send.isPending ? "is-busy" : ""}`} title={t("support.attach")}>
          <Icon name="camera" size="1.3em" />
          <span className="sr-only">{t("support.attach")}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={send.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) send.mutate({ body: text.trim(), file });
            }}
          />
        </label>
        <Button type="submit" disabled={!text.trim()} busy={send.isPending}>
          {t("support.send")}
        </Button>
      </form>
    </section>
  );
}

function RepliesDialog({ onClose }: { onClose: () => void }) {
  const { t, error } = useI18n();
  const qc = useQueryClient();
  const replies = useReplies();
  const [f, setF] = useState({ title: "", body: "" });
  const done = () => qc.invalidateQueries({ queryKey: ["admin", "support", "replies"] });
  const add = useMutation({
    mutationFn: () => api("/admin/support/replies", { body: { title: f.title.trim(), body: f.body.trim() } }),
    onSuccess: () => {
      setF({ title: "", body: "" });
      void done();
    },
  });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/support/replies/${id}`, { method: "DELETE" }), onSuccess: done });

  return (
    <Dialog open onClose={onClose} className="wide" title={t("support.replies")}>
      <div className="stack">
        <p className="muted small" style={{ margin: 0 }}>
          {t("support.repliesHint")}
        </p>
        {replies.error ? (
          <ErrorBox error={replies.error} onRetry={() => replies.refetch()} />
        ) : !replies.data ? (
          <Loading />
        ) : !replies.data.length ? (
          <Empty>{t("support.noReplies")}</Empty>
        ) : (
          <ul className="replies-list">
            {replies.data.map((r) => (
              <li key={r.id} className="row gap-12">
                <div className="grow">
                  <strong>{r.title}</strong>
                  <div className="muted small">{r.body}</div>
                </div>
                <Button variant="ghost" busy={remove.isPending && remove.variables === r.id} onClick={() => remove.mutate(r.id)}>
                  {t("support.deleteReply")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {remove.error && <p className="form-error">{error(remove.error)}</p>}
        <form
          className="form"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <Field label={t("support.replyTitle")}>
            <input required maxLength={60} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </Field>
          <Field label={t("support.replyBody")}>
            <textarea required maxLength={1000} rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
          </Field>
          {add.error && <p className="form-error">{error(add.error)}</p>}
          <div className="dialog-foot">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t("app.close")}
            </Button>
            <Button type="submit" busy={add.isPending}>
              {t("support.addReply")}
            </Button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}

"use client";

import { pollMs } from "@zarify/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Empty, ErrorBox, Loading } from "@/components/ui";
import { api, API_URL } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useInbox } from "@/lib/queries";
import type { ChatMessage, SupportThread } from "@/lib/types";

/** Support inbox: one thread per user; reading a thread marks it read, replies reach the user's phone. */
export default function SupportPage() {
  const { t } = useI18n();
  const inbox = useInbox();
  const [openId, setOpenId] = useState<string | null>(null);
  const current = inbox.data?.find((x) => x.id === openId) ?? null;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t("support.title")}</h1>
      </div>
      {inbox.error ? (
        <ErrorBox error={inbox.error} onRetry={() => inbox.refetch()} />
      ) : !inbox.data ? (
        <Loading />
      ) : !inbox.data.length ? (
        <Empty>{t("support.empty")}</Empty>
      ) : (
        <div className="inbox">
          <ul className="threads card" aria-label={t("support.threads")}>
            {inbox.data.map((x) => (
              <ThreadRow key={x.id} thread={x} active={x.id === openId} onOpen={() => setOpenId(x.id)} />
            ))}
          </ul>
          {current ? <Conversation key={current.id} thread={current} /> : <p className="muted pad center card">{t("support.pick")}</p>}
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
          <span className="grow ellipsis">{x.last?.body || (x.last?.image ? `📷 ${t("support.photo")}` : "")}</span>
          <span className="num">{date(x.lastMessageAt)}</span>
        </span>
      </button>
    </li>
  );
}

function Conversation({ thread }: { thread: SupportThread }) {
  const { t, date, error } = useI18n();
  const qc = useQueryClient();
  const key = ["admin", "support", thread.id];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<{ messages: ChatMessage[] }>(`/admin/support/${thread.id}`),
    refetchInterval: () => pollMs(10_000),
  });
  const [text, setText] = useState("");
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
      <header className="row">
        <strong className="grow">{thread.user.name || "—"}</strong>
        <a className="ltr num" href={`tel:${thread.user.phone}`}>
          {thread.user.phone}
        </a>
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
      {send.error && <p className="error small">{error(send.error)}</p>}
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
          📷<span className="sr-only">{t("support.attach")}</span>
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

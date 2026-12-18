"use client";
import {Link,useRouter} from "@/i18n/navigation";
import {useSearchParams} from "next/navigation";
import { useEffect, useState, useRef } from "react";
import {
  RefreshCw,
  Star,
  Paperclip,
  MailPlus,
  ArrowLeft,
  Settings,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { useAdminCapabilities } from "./adminCapabilities";
import MailAccounts from "./MailAccounts";

export type Account = {
  id: string;
  address: string;
  name: string;
  signature: string;
  quota: number;
  enabled: boolean;
  canSend: boolean;
  aliases: string[];
  grants: { user: string; send: boolean; name?: string; email?: string }[];
  forward?: string;
  rotate?: boolean;
};
type Attachment = { Name: string; Data: string };
type Msg = {
  Account: string;
  Folder: string;
  UID: number;
  Validity: number;
  Address: string;
  From: string;
  To: string;
  Cc: string;
  Subject: string;
  Body: string;
  HTML: string;
  Files: Attachment[];
  Date: string;
  Seen: boolean;
  Starred: boolean;
  Important: boolean;
  Thread: string;
  MessageID: string;
  Bcc?: string;
};
type List = { messages: Msg[]; more: boolean; unread: Record<string, number> };
const url = "/api/v1/admin/mail/";
const ref = (m: Msg) => ({
  Account: m.Account,
  Folder: m.Folder,
  UID: m.UID,
  Validity: m.Validity,
});
const key = (m: Msg) => JSON.stringify(ref(m));
const select =
  "min-h-11 max-w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground";
function requestID() {
  const v = crypto.getRandomValues(new Uint8Array(16));
  v[6] = (v[6] & 15) | 64;
  v[8] = (v[8] & 63) | 128;
  return Array.from(
    v,
    (x, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + ("0" + x.toString(16)).slice(-2),
  ).join("");
}
function fileData(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () =>
      resolve({ Name: file.name, Data: String(reader.result).split(",")[1] });
    reader.readAsDataURL(file);
  });
}
function download(file: Attachment) {
  const bytes = Uint8Array.from(atob(file.Data), (s) => s.charCodeAt(0));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([bytes], { type: "application/octet-stream" }),
  );
  a.download = file.Name.replace(/[\\/\x00-\x1f]/g, "_");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export default function MailCenter({ locale }: { locale: string }) {
 const params=useSearchParams();
 return <MailboxView key={params.toString()} locale={locale}/>;
}
function MailboxView({locale}:{locale:string}) {
  const fa = locale === "fa",
    t = (en: string, ir: string) => (fa ? ir : en);
  const caps = useAdminCapabilities();
  const router=useRouter();
  const params=useSearchParams();const unreadOnly=params.get("unread")==="1"; const [accounts, setAccounts] = useState<Account[]>([]),
    [account, pick] = useState(""),
    [folder, choose] = useState("INBOX"),
    [view, show] = useState(params.get("manage")==="1"&&caps.includes("mail_manage")?"manage":"list");
  const [result, setResult] = useState<List>(),
    [message, read] = useState<Msg>(),
    [selection, check] = useState<Msg[]>([]);
  const [page, go] = useState(0),
    [version, refresh] = useState(0),
    [filter, search] = useState({ query: "", since: "", before: "" });
  const [busy, wait] = useState(false),
    [error, failed] = useState(false),
    [notice, setNotice] = useState("");
  const [draft, edit] = useState({
    Account: "",
    To: "",
    Cc: "",
    Bcc: "",
    Subject: "",
    Body: "",
    Rich: false,
    Files: [] as Attachment[],
    Reply: undefined as ReturnType<typeof ref> | undefined,
    RequestID: "",
  });
  const body = useRef<HTMLTextAreaElement>(null);
  const senders = accounts.filter((a) => a.canSend);
  const folders: Record<string, string> = {
    INBOX: t("Inbox", "دریافتی"),
    Sent: t("Sent", "ارسالی"),
    Drafts: t("Drafts", "پیش‌نویس"),
    Archive: t("Archive", "بایگانی"),
    Spam: t("Spam", "هرزنامه"),
    Trash: t("Trash", "زباله‌دان"),
  };
  // Follow parent IDs within this page only. Never combine different mailboxes.
  const groups = new Map<string, Msg[]>();
  for (const m of result?.messages || []) {
    let id = m.Thread || key(m);
    const seen = new Set<string>();
    while (!seen.has(id)) {
      seen.add(id);
      const parent = result?.messages.find(
        (x) => x.Account === m.Account && x.MessageID === id,
      );
      if (!parent?.Thread || parent.Thread === id) break;
      id = parent.Thread;
    }
    const k = m.Account + ":" + id;
    const items = groups.get(k) || [];
    items.push(m);
    groups.set(k, items);
  }
  function reset() {
    check([]);
    go(0);
    setResult(undefined);
    refresh((x) => x + 1);
    read(undefined);
    show("list");
  }
  useEffect(() => {
    if (view !== "list") return;
    let active = true,
      loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const [a, b] = await Promise.all([
          apiClient.get<Account[]>(url + "accounts"),
          apiClient.post<List>(url + "messages", {
            account,
            folder,
            page,
            ...filter,unread:unreadOnly&&folder==="INBOX",
          }),
        ]);
        if (active) {
          setAccounts(a.data);
          setResult(b.data);
          failed(false);
        }
      } catch {
        if (active) {
          failed(true);
          setResult(undefined);
        }
      } finally {
        loading = false;
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [view, version, page, account, folder, filter,unreadOnly]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    failed(false);
    setNotice("");
    try {
      await fn();
    } catch {
      failed(true);
    } finally {
      wait(false);
    }
  }
  function act(items: Msg[], action: string) {
    return run(async () => {
      for (const m of items)
        await apiClient.post(url + "action", { ...ref(m), action });
      reset();
    });
  }
  function compose(m?: Msg, mode = "") {
    const reply = mode === "reply" || mode === "all",
      forward = mode === "forward",
      resume = mode === "resume";
    const sender =
      m && !forward
        ? m.Account
        : senders.find((a) => a.id === account)?.id || senders[0]?.id || "";
    const others = m
      ? [m.To, m.Cc]
          .join(",")
          .split(",")
          .map((x) => x.trim())
          .filter((x) => x && x !== m.Address && x !== m.From)
      : [];
    edit({
      Account: sender,
      To: resume ? m!.To : reply ? m!.From : "",
      Cc: resume ? m!.Cc : mode === "all" ? others.join(", ") : "",
      Bcc: resume ? m?.Bcc || "" : "",
      Subject: m ? (resume ? "" : forward ? "Fwd: " : "Re: ") + m.Subject : "",
      Body: m
        ? resume
          ? m.Body || m.HTML
          : "\n\n— " +
            m.From +
            "\n" +
            (m.Body ||
              new DOMParser().parseFromString(m.HTML, "text/html").body
                .textContent)
        : "",
      Files: ((resume || forward) && m?.Files) || [],
      Rich: !!(resume && m?.HTML && !m.Body),
      Reply: reply && m ? ref(m) : undefined,
      RequestID: requestID(),
    });
    show("compose");
  }
  function submit(save: boolean) {
    return run(async () => {
      const { data } = await apiClient.post(
        url + (save ? "draft" : "send"),
        draft,
        { timeout: 60000 },
      );
      if (data.status === "uncertain" || data.status === "pending") {
        setNotice(
          t(
            "Delivery uncertain. Check the queue before resending.",
            "وضعیت ارسال نامشخص است. صف را بررسی کنید.",
          ),
        );
        return;
      }
      setNotice(
        save
          ? t("Draft saved", "ذخیره شد")
          : data.status === "accepted"
            ? t("Accepted by mail server", "سرور پیام را پذیرفت")
            : t("Accepted, Sent copy failed", "ارسال شد اما ذخیره نشد"),
      );
      reset();
    });
  }
  const moves = (items: Msg[]) => (
    <select
      className={select}
      disabled={busy}
      value=""
      aria-label={t("Actions", "عملیات")}
      onChange={(e) => void act(items, e.target.value)}
    >
      <option value="">{t("Actions", "عملیات")}</option>
      {Object.entries({
        ...folders,
        read: t("Mark read", "خوانده شد"),
        unread: t("Mark unread", "خوانده نشده"),
        important: t("Important", "مهم"),
        normal: t("Normal", "عادی"),
      }).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
  return (
    <main
      className="mail-center wraplink-connection mx-auto min-h-screen min-w-0 max-w-7xl space-y-4 bg-background p-3 text-foreground sm:p-6"
      style={fa ? { fontFamily: "var(--font-persian)" } : undefined}
    >
      <header className="flex flex-wrap items-center gap-3">
        {view !== "list" && (
          <Button variant="outline" onClick={view === "manage" ? () => router.push("/admin/mail") : reset}>
            <ArrowLeft className="rtl:rotate-180" />
            {t("Back", "بازگشت")}
          </Button>
        )}
        <h1 className="grow text-2xl font-bold">
          {view === "manage"
            ? t("Mail accounts", "حساب‌ها")
            : view === "compose"
              ? t("Compose", "نوشتن پیام")
              : t("Mail Center", "مرکز ایمیل")}
        </h1>
        {view === "list" && caps.includes("mail_manage") && (
          <Button variant="outline" onClick={() => router.push("/admin/mail?manage=1")}>
            <Settings />
            {t("Accounts", "حساب‌ها")}
          </Button>
        )}
        {view === "list" && (
          <Button disabled={!senders.length} onClick={() => compose()}>
            <MailPlus />
            {t("Compose", "نوشتن پیام")}
          </Button>
        )}
      </header>
      {error && (
        <p role="alert">
          {t("Mail operation failed.", "عملیات ناموفق بود.")}{" "}
          {view === "list" && (
            <Button onClick={reset}>{t("Retry", "تلاش دوباره")}</Button>
          )}
        </p>
      )}
      {unreadOnly&&folder==="INBOX"&&<Link href="/admin/mail">{t("Unread only · Show all","فقط خوانده‌نشده · نمایش همه")}</Link>}
      {notice && <p role="status">{notice}</p>}
      {view === "manage" && <MailAccounts fa={fa} />}
      {view === "list" && (
        <>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              search({
                query: String(data.get("q")),
                since: String(data.get("since")),
                before: String(data.get("before")),
              });
              reset();
            }}
          >
            <select
              className={select}
              aria-label={t("Mailbox", "صندوق")}
              value={account}
              onChange={(e) => {
                pick(e.target.value);
                reset();
              }}
            >
              <option value="">{t("All inboxes", "همهٔ صندوق‌ها")}</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.address} {result?.unread[a.id]}
                </option>
              ))}
            </select>
            <Input
              name="q"
              defaultValue={filter.query}
              placeholder={t("Search messages", "جستجوی پیام")}
              className="min-w-36 flex-1"
            />
            <details>
              <summary>{t("Dates", "تاریخ")}</summary>
              <label>
                {t("From", "از")}
                <Input type="date" name="since" defaultValue={filter.since} />
              </label>
              <label>
                {t("Before", "تا")}
                <Input type="date" name="before" defaultValue={filter.before} />
              </label>
            </details>
            <Button type="submit">{t("Search", "جستجو")}</Button>
            <Button
              type="button"
              variant="outline"
              onClick={reset}
              aria-label={t("Refresh", "بازخوانی")}
            >
              <RefreshCw />
            </Button>
          </form>
          <nav className="flex flex-wrap gap-1">
            {Object.entries(folders).map(([k, v]) => (
              <Button
                key={k}
                variant={folder === k ? "secondary" : "ghost"}
                onClick={() => {
                  choose(k);
                  reset();
                }}
              >
                {v}{" "}
                {folder === k &&
                  result &&
                  Object.values(result.unread).reduce((x, y) => x + y, 0)}
              </Button>
            ))}
            {selection.length > 0 && moves(selection)}
          </nav>
          {!result && !error && (
            <p role="status">{t("Loading…", "در حال بارگذاری…")}</p>
          )}
          {result && (
            <Card className="gap-0 divide-y divide-border py-0">
              {!result.messages.length && (
                <p className="p-6">{t("No messages", "پیامی یافت نشد")}</p>
              )}
              {Array.from(groups.entries()).map(([group, items]) => {
                const rows = items.map((m) => (
                  <div
                    key={key(m)}
                    className="flex items-center gap-2 p-3 hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      aria-label={m.Subject}
                      checked={selection.some((x) => key(x) === key(m))}
                      onChange={(e) =>
                        check(
                          e.target.checked
                            ? [...selection, m]
                            : selection.filter((x) => key(x) !== key(m)),
                        )
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("Star", "ستاره")}
                      onClick={() =>
                        void act([m], m.Starred ? "unstar" : "star")
                      }
                    >
                      <Star fill={m.Starred ? "currentColor" : "none"} />
                    </Button>
                    <button
                      className="grid min-w-0 flex-1 gap-1 text-start lg:grid-cols-4"
                      onClick={() =>
                        void run(async () => {
                          const { data } = await apiClient.post<Msg>(
                            url + "read",
                            ref(m),
                          );
                          read(data);
                          show("read");
                          if (!m.Seen)
                            await apiClient.post(url + "action", {
                              ...ref(m),
                              action: "read",
                            });
                        })
                      }
                    >
                      <bdi className="truncate">
                        {folder === "Sent" || folder === "Drafts"
                          ? m.To
                          : m.From}
                      </bdi>
                      <span
                        className={m.Seen ? "truncate" : "truncate font-bold"}
                      >
                        {m.Important && "❗"}
                        {m.Thread &&
                          result.messages.filter(
                            (x) =>
                              x.Account === m.Account && x.Thread === m.Thread,
                          ).length > 1 &&
                          "↳ "}
                        {m.Subject || t("(No subject)", "بدون موضوع")}
                      </span>
                      <bdi className="truncate text-[var(--connection-cyan)]">
                        {m.Address}
                      </bdi>
                      <time className="text-xs text-muted-foreground">
                        {new Date(m.Date).toLocaleString(locale)}
                      </time>
                    </button>
                  </div>
                ));
                return items.length === 1 ? (
                  rows
                ) : (
                  <details key={group}>
                    <summary className="cursor-pointer p-3 font-semibold">
                      {items[0].Subject} · {items.length} ·{" "}
                      <bdi>{items[0].Address}</bdi>
                    </summary>
                    {rows}
                  </details>
                );
              })}
            </Card>
          )}
          <footer className="flex items-center justify-center gap-3">
            <Button
              variant="outline"
              disabled={!page}
              onClick={() => {
                check([]);
                go(page - 1);
              }}
            >
              {t("Previous", "قبلی")}
            </Button>
            {page + 1}
            <Button
              variant="outline"
              disabled={!result?.more}
              onClick={() => {
                check([]);
                go(page + 1);
              }}
            >
              {t("Next", "بعدی")}
            </Button>
          </footer>
        </>
      )}
      {view === "read" && message && (
        <Card>
          <CardContent className="space-y-4 break-words">
            <h2 className="text-xl font-bold" dir="auto">
              {message.Subject}
            </h2>
            <p>
              <bdi>{message.From}</bdi> → <bdi>{message.Address}</bdi> ·{" "}
              {new Date(message.Date).toLocaleString(locale)}
            </p>
            {message.HTML ? (
              <div
                dir="auto"
                className="overflow-auto"
                dangerouslySetInnerHTML={{ __html: message.HTML }}
              />
            ) : (
              <p dir="auto" className="whitespace-pre-wrap">
                {message.Body}
              </p>
            )}
            {message.Files?.map((f, i) => (
              <Button key={i} variant="outline" onClick={() => download(f)}>
                <Paperclip />
                {f.Name}
              </Button>
            ))}
            <div className="flex flex-wrap gap-2">
              {senders.some((a) => a.id === message.Account) &&
                (folder === "Drafts" ? (
                  <Button onClick={() => compose(message, "resume")}>
                    {t("Edit draft", "ویرایش پیش‌نویس")}
                  </Button>
                ) : (
                  <>
                    <Button onClick={() => compose(message, "reply")}>
                      {t("Reply", "پاسخ")}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => compose(message, "all")}
                    >
                      {t("Reply all", "پاسخ به همه")}
                    </Button>
                  </>
                ))}
              <Button
                disabled={!senders.length}
                variant="outline"
                onClick={() => compose(message, "forward")}
              >
                {t("Forward", "بازارسال")}
              </Button>
              {moves([message])}
              {folder === "Trash" && caps.includes("mail_delete") && (
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        t(
                          "Permanently delete this message? This cannot be undone.",
                          "این پیام برای همیشه حذف شود؟ این کار برگشت‌پذیر نیست.",
                        ),
                      )
                    )
                      void run(async () => {
                        await apiClient.post(url + "purge", {
                          ...ref(message),
                          confirm: true,
                        });
                        reset();
                      });
                  }}
                >
                  {t("Delete permanently", "حذف دائمی")}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      {view === "compose" && (
        <Card>
          <CardContent className="space-y-3">
            <label>
              {t("From", "از")}{" "}
              <select
                disabled={!!draft.Reply}
                className={select}
                value={draft.Account}
                onChange={(e) => edit({ ...draft, Account: e.target.value })}
              >
                {senders.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.address}
                  </option>
                ))}
              </select>
            </label>
            {(["To", "Cc", "Bcc", "Subject"] as const).map((k, i) => (
              <label key={k} className="block">
                {fa ? ["به", "رونوشت", "رونوشت مخفی", "موضوع"][i] : k}
                <Input
                  dir="auto"
                  value={draft[k]}
                  onChange={(e) => edit({ ...draft, [k]: e.target.value })}
                />
              </label>
            ))}
            <div className="flex flex-wrap gap-2">
              {["b", "i", "u"].map((tag) => (
                <Button
                  key={tag}
                  variant="outline"
                  onClick={() => {
                    const el = body.current!;
                    const start = el.selectionStart,
                      end = el.selectionEnd;
                    edit({
                      ...draft,
                      Rich: true,
                      Body:
                        draft.Body.slice(0, start) +
                        "<" +
                        tag +
                        ">" +
                        draft.Body.slice(start, end) +
                        "</" +
                        tag +
                        ">" +
                        draft.Body.slice(end),
                    });
                  }}
                >
                  {tag.toUpperCase()}
                </Button>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={draft.Rich}
                  onChange={(e) => edit({ ...draft, Rich: e.target.checked })}
                />{" "}
                HTML
              </label>
            </div>
            <Textarea
              ref={body}
              rows={10}
              dir="auto"
              aria-label={t("Body", "متن")}
              value={draft.Body}
              onChange={(e) => edit({ ...draft, Body: e.target.value })}
            />
            <p className="whitespace-pre-wrap text-muted-foreground">
              {senders.find((a) => a.id === draft.Account)?.signature}
            </p>
            <Input
              type="file"
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                void run(async () => {
                  if (files.reduce((n, f) => n + f.size, 0) > 6 * 1024 * 1024)
                    throw Error();
                  const Files = await Promise.all(files.map(fileData));
                  edit((x) => ({ ...x, Files }));
                });
              }}
            />
            <div className="flex flex-wrap gap-2">
              {draft.Files.map((f, i) => (
                <Button
                  variant="outline"
                  key={i}
                  onClick={() =>
                    edit({
                      ...draft,
                      Files: draft.Files.filter((_, j) => i !== j),
                    })
                  }
                >
                  {f.Name} ×
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => void submit(false)}>
                {t("Send", "ارسال")}
              </Button>
              <Button
                disabled={busy}
                variant="outline"
                onClick={() => void submit(true)}
              >
                {t("Save draft", "ذخیره پیش‌نویس")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </main>
  );
}

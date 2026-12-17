"use client";

// 프로젝트 문서 탭 — 위키 작업 페이지, 조사 리포트, 요강 원문(PDF) 등을 포털에서 바로 읽는다.
// 위계는 세 단계: 먼저 볼 문서(핵심) → 스터디 → 원자료(접힘). 분류·순서·설명은 scripts/seal.mjs 가 정해서 넘긴다.
import { ChevronDown, ChevronRight, Download, File as FileIcon, FileImage, FileText, ListTree, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtDay } from "@/lib/format";
import { renderObsidian } from "@/lib/markdown-view";
import { loadDoc, type DocMeta } from "@/lib/private";
import { inputCls } from "@/components/overlay";
import { Badge, Card, Empty } from "@/components/ui";

const GROUPS = ["프로젝트", "요강·지침", "대지·현장", "사람·맥락", "심사위원", "사례", "설계", "회의", "기타"];
const KIND_LABEL: Record<DocMeta["kind"], string> = { md: "문서", pdf: "PDF", html: "HTML", img: "이미지", file: "파일" };
const KIND_ICON = { md: FileText, pdf: FileText, html: FileText, img: FileImage, file: FileIcon } as const;
const MIME: Record<string, string> = {
  md: "text/markdown;charset=utf-8",
  pdf: "application/pdf",
  html: "text/html;charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const ext = (d: DocMeta) => d.path.split(".").pop()?.toLowerCase() ?? "";
const fileName = (d: DocMeta) => d.path.split("/").pop() ?? d.title;
const size = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

interface Loaded {
  id: string;
  text?: string;
  url?: string;
  error?: string;
}

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  return <Badge tone={status === "확정" ? "ok" : status === "초안" ? "warn" : "neutral"}>{status}</Badge>;
}

function NavItem({ d, on, onOpen, compact }: { d: DocMeta; on: boolean; onOpen: (id: string) => void; compact?: boolean }) {
  const Icon = KIND_ICON[d.kind];
  return (
    <button
      type="button"
      onClick={() => onOpen(d.id)}
      title={d.path}
      aria-current={on ? "page" : undefined}
      className={`flex w-full items-start gap-2 border-b border-line px-3 text-left last:border-b-0 ${compact ? "py-1.5" : "py-2"} ${on ? "bg-ink text-paper" : "hover:bg-surface"}`}
    >
      <Icon size={14} className={`mt-0.5 shrink-0 ${on ? "" : "text-mute"}`} />
      <span className="min-w-0 flex-1">
        <span className={`block leading-snug ${compact ? "text-xs" : "text-sm"}`}>{d.title}</span>
        {!compact && d.summary && <span className={`mt-0.5 line-clamp-2 block text-[11px] leading-snug ${on ? "text-stone" : "text-mute"}`}>{d.summary}</span>}
        {!compact && (
          <span className="mt-0.5 block text-[11px] text-stone tabular-nums">
            {KIND_LABEL[d.kind]} · {fmtDay(d.updated)}
            {d.status && ` · ${d.status}`}
          </span>
        )}
      </span>
    </button>
  );
}

function GroupedList({ docs, sel, onOpen, compact }: { docs: DocMeta[]; sel?: string; onOpen: (id: string) => void; compact?: boolean }) {
  return (
    <>
      {GROUPS.map((g) => {
        const list = docs.filter((d) => d.group === g);
        if (!list.length) return null;
        return (
          <div key={g}>
            <div className="flex items-baseline justify-between border-b border-line px-3 pt-2.5 pb-1 text-[11px] font-semibold text-mute">
              {g} <span className="font-normal text-stone tabular-nums">{list.length}</span>
            </div>
            {list.map((d) => (
              <NavItem key={d.id} d={d} on={d.id === sel} onOpen={onOpen} compact={compact} />
            ))}
          </div>
        );
      })}
    </>
  );
}

export default function ProjectDocs({ docs, docsKey, selected, onSelect }: { docs: DocMeta[]; docsKey: string; selected?: string; onSelect?: (id: string) => void }) {
  const core = docs.filter((d) => d.tier === "핵심");
  const study = docs.filter((d) => d.tier === "스터디");
  const raw = docs.filter((d) => d.tier === "원자료");
  const [own, setOwn] = useState(core[0]?.id ?? docs[0]?.id);
  const sel = selected ?? own;
  const [q, setQ] = useState("");
  const [rawOpen, setRawOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const viewerTop = useRef<HTMLDivElement>(null);
  const doc = docs.find((d) => d.id === sel);

  const byName = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of docs) {
      m.set(d.alias.toLowerCase(), d.id);
      m.set(d.title.toLowerCase(), d.id);
    }
    return m;
  }, [docs]);

  useEffect(() => {
    if (!doc) return;
    let alive = true;
    let url: string | undefined;
    setLoaded({ id: doc.id });
    loadDoc(doc, docsKey)
      .then((bytes) => {
        if (!alive) return;
        if (doc.kind === "md") setLoaded({ id: doc.id, text: new TextDecoder().decode(bytes) });
        else {
          url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME[ext(doc)] ?? "application/octet-stream" }));
          setLoaded({ id: doc.id, url });
        }
      })
      .catch((e: Error) => alive && setLoaded({ id: doc.id, error: e.message || "문서를 열지 못했습니다" }));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc, docsKey]);

  const view = useMemo(
    () => (loaded?.text !== undefined ? renderObsidian(loaded.text, (name) => byName.get(name.toLowerCase()) ?? null) : null),
    [loaded, byName],
  );

  const open = (id: string) => {
    setOwn(id);
    onSelect?.(id);
    if (docs.find((d) => d.id === id)?.tier === "원자료") setRawOpen(true);
    if (viewerTop.current && viewerTop.current.getBoundingClientRect().top < 0) viewerTop.current.scrollIntoView({ block: "start" });
  };

  const download = () => {
    if (!doc || !loaded) return;
    const href = loaded.url ?? (loaded.text !== undefined ? URL.createObjectURL(new Blob([loaded.text], { type: MIME.md })) : null);
    if (!href) return;
    const a = document.createElement("a");
    a.href = href;
    a.download = fileName(doc);
    a.click();
    if (!loaded.url) setTimeout(() => URL.revokeObjectURL(href), 1000);
  };

  const s = q.trim().toLowerCase();
  const hits = s ? docs.filter((d) => [d.title, d.path, d.summary ?? ""].some((x) => x.toLowerCase().includes(s))) : [];
  const outline = view?.headings.filter((h) => h.depth === 2) ?? [];

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="먼저 볼 문서">
        <h3 className="mb-2 text-xs font-semibold text-mute">먼저 볼 문서</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {core.map((d, i) => {
            const on = d.id === sel;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => open(d.id)}
                className={`flex flex-col gap-1.5 border p-4 text-left transition-colors ${on ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:border-ink"}`}
              >
                <span className="flex items-baseline gap-2.5">
                  <span className="text-2xl leading-none font-semibold tabular-nums">{i + 1}</span>
                  <span className="text-sm leading-snug font-semibold">{d.title}</span>
                </span>
                {d.summary && <span className={`text-xs leading-relaxed ${on ? "text-stone" : "text-mute"}`}>{d.summary}</span>}
                <span className={`mt-auto pt-1 text-[11px] tabular-nums ${on ? "text-stone" : "text-stone"}`}>
                  {d.status ? `${d.status} · ` : ""}수정 {fmtDay(d.updated)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div ref={viewerTop} className="grid scroll-mt-20 grid-cols-1 gap-5 xl:grid-cols-[19rem_1fr]">
        <Card className="h-fit xl:sticky xl:top-20">
          <div className="relative border-b border-line p-2">
            <Search size={14} className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-stone" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="문서 이름·설명·경로" className={`${inputCls} pl-8`} />
          </div>
          <nav className="max-h-[calc(100vh-11rem)] overflow-y-auto" aria-label="문서">
            {s ? (
              hits.length ? (
                hits.map((d) => <NavItem key={d.id} d={d} on={d.id === sel} onOpen={open} />)
              ) : (
                <Empty>&lsquo;{q}&rsquo; 문서 없음</Empty>
              )
            ) : (
              <>
                <div className="border-b border-line bg-surface px-3 py-1.5 text-xs font-semibold">
                  스터디 <span className="font-normal text-stone tabular-nums">{study.length}</span>
                </div>
                <GroupedList docs={study} sel={sel} onOpen={open} />
                <button
                  type="button"
                  onClick={() => setRawOpen((o) => !o)}
                  aria-expanded={rawOpen}
                  className="flex w-full items-center gap-1.5 border-y border-line bg-surface px-3 py-1.5 text-left text-xs font-semibold hover:bg-line/50"
                >
                  {rawOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  원자료 <span className="font-normal text-stone tabular-nums">{raw.length}</span>
                  <span className="ml-auto font-normal text-stone">요강 원문·노트·전사·스캔</span>
                </button>
                {rawOpen && <GroupedList docs={raw} sel={sel} onOpen={open} compact />}
              </>
            )}
          </nav>
        </Card>

        <Card className="min-w-0">
          {doc ? (
            <>
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">{doc.title}</h2>
                    <Badge tone={doc.tier === "핵심" ? "dark" : "neutral"}>{doc.tier === "핵심" ? "먼저 볼 문서" : doc.tier}</Badge>
                    <Badge>{doc.group}</Badge>
                    <StatusBadge status={doc.status} />
                  </div>
                  <p className="mt-0.5 text-xs break-all text-mute">
                    {doc.path} · {size(doc.size)} · 수정 {fmtDay(doc.updated)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {outline.length > 2 && (
                    <details className="relative">
                      <summary className="flex h-7 cursor-pointer list-none items-center gap-1 border border-line px-2.5 text-xs hover:border-ink">
                        <ListTree size={13} /> 목차
                      </summary>
                      <ol className="absolute right-0 z-20 mt-1 max-h-96 w-72 overflow-y-auto border border-ink bg-paper py-1 shadow-lg">
                        {outline.map((h) => (
                          <li key={h.id}>
                            <button
                              type="button"
                              onClick={() => document.getElementById(h.id)?.scrollIntoView({ block: "start" })}
                              className="block w-full px-3 py-1.5 text-left text-xs hover:bg-surface"
                            >
                              {h.text}
                            </button>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  <button
                    type="button"
                    onClick={download}
                    disabled={!loaded?.url && loaded?.text === undefined}
                    className="flex h-7 items-center gap-1 border border-line px-2.5 text-xs hover:border-ink disabled:opacity-40"
                  >
                    <Download size={13} /> 내려받기
                  </button>
                </div>
              </header>

              <div className="px-5 py-5">
                {!loaded || loaded.id !== doc.id || (loaded.text === undefined && !loaded.url && !loaded.error) ? (
                  <p className="py-16 text-center text-sm text-mute">여는 중</p>
                ) : loaded.error ? (
                  <p className="py-16 text-center text-sm text-bad">{loaded.error}</p>
                ) : view ? (
                  <>
                    {view.props.length > 0 && (
                      <details className="mb-4 border border-line bg-surface px-3 py-2 text-xs text-mute">
                        <summary className="cursor-pointer">속성 {view.props.length}개</summary>
                        <dl className="mt-2 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1">
                          {view.props.map(([k, v]) => (
                            <div key={k} className="contents">
                              <dt>{k}</dt>
                              <dd className="break-all text-ink">{v}</dd>
                            </div>
                          ))}
                        </dl>
                      </details>
                    )}
                    <article
                      className="md"
                      onClick={(e) => {
                        const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-doc]");
                        if (a) {
                          e.preventDefault();
                          open(a.dataset.doc!);
                        }
                      }}
                      dangerouslySetInnerHTML={{ __html: view.html }}
                    />
                  </>
                ) : doc.kind === "pdf" ? (
                  <iframe src={loaded.url} title={doc.title} className="h-[calc(100vh-14rem)] min-h-[600px] w-full border border-line" />
                ) : doc.kind === "html" ? (
                  // 사내 HTML 스터디 — 스크립트는 돌리되 포털(같은 출처)에는 손대지 못하게 막는다
                  <iframe src={loaded.url} title={doc.title} sandbox="allow-scripts" className="h-[calc(100vh-14rem)] min-h-[600px] w-full border border-line bg-white" />
                ) : doc.kind === "img" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={loaded.url} alt={doc.title} className="mx-auto max-w-full border border-line" />
                ) : (
                  <div className="py-16 text-center text-sm text-mute">브라우저에서 열 수 없는 파일입니다 — 내려받아 여세요</div>
                )}
              </div>
            </>
          ) : (
            <Empty>문서를 고르세요</Empty>
          )}
        </Card>
      </div>
    </div>
  );
}

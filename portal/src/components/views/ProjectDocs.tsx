"use client";

// 프로젝트 문서 탭 — 위키 작업 페이지, 조사 리포트, 요강 원문(PDF) 등을 포털에서 바로 읽는다.
// 분류·순서는 scripts/seal.mjs 가 위치와 tags 로 정해서 넘긴다.
import { Download, File as FileIcon, FileImage, FileText, ListTree, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtDay } from "@/lib/format";
import { renderObsidian } from "@/lib/markdown-view";
import { loadDoc, type DocMeta } from "@/lib/private";
import { inputCls } from "@/components/overlay";
import { Badge, Card, Empty } from "@/components/ui";

const GROUPS = ["프로젝트", "요강·지침", "현장", "조사·사례", "설계", "회의", "기타"];
const KIND_LABEL: Record<DocMeta["kind"], string> = { md: "문서", pdf: "PDF", img: "이미지", file: "파일" };
const KIND_ICON = { md: FileText, pdf: FileText, img: FileImage, file: FileIcon } as const;
const MIME: Record<string, string> = {
  md: "text/markdown;charset=utf-8",
  pdf: "application/pdf",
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

export default function ProjectDocs({ docs, docsKey }: { docs: DocMeta[]; docsKey: string }) {
  const [sel, setSel] = useState(docs[0]?.id);
  const [q, setQ] = useState("");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const top = useRef<HTMLDivElement>(null);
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
    setSel(id);
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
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
  const shown = s ? docs.filter((d) => [d.title, d.path].some((x) => x.toLowerCase().includes(s))) : docs;
  const outline = view?.headings.filter((h) => h.depth === 2) ?? [];

  return (
    <div ref={top} className="grid scroll-mt-20 grid-cols-1 gap-5 xl:grid-cols-[18rem_1fr]">
      <Card className="h-fit xl:sticky xl:top-20">
        <div className="relative border-b border-line p-2">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-stone" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="문서 이름·경로" className={`${inputCls} pl-8`} />
        </div>
        <nav className="max-h-[calc(100vh-11rem)] overflow-y-auto" aria-label="문서">
          {GROUPS.map((g) => {
            const list = shown.filter((d) => d.group === g);
            if (!list.length) return null;
            return (
              <div key={g}>
                <div className="sticky top-0 flex items-baseline justify-between border-b border-line bg-surface px-3 py-1.5 text-xs font-semibold">
                  {g} <span className="font-normal text-stone tabular-nums">{list.length}</span>
                </div>
                {list.map((d) => {
                  const Icon = KIND_ICON[d.kind];
                  const on = d.id === sel;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => open(d.id)}
                      title={d.path}
                      aria-current={on ? "page" : undefined}
                      className={`flex w-full items-start gap-2 border-b border-line px-3 py-2 text-left text-sm last:border-b-0 ${on ? "bg-ink text-paper" : "hover:bg-surface"}`}
                    >
                      <Icon size={14} className={`mt-0.5 shrink-0 ${on ? "" : "text-mute"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block leading-snug">{d.title}</span>
                        <span className={`block text-[11px] tabular-nums ${on ? "text-stone" : "text-stone"}`}>
                          {KIND_LABEL[d.kind]} · {fmtDay(d.updated)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!shown.length && <Empty>&lsquo;{q}&rsquo; 문서 없음</Empty>}
        </nav>
      </Card>

      <Card className="min-w-0">
        {doc ? (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{doc.title}</h2>
                  <Badge>{doc.group}</Badge>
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
              ) : doc.kind === "img" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={loaded.url} alt={doc.title} className="mx-auto max-w-full border border-line" />
              ) : (
                <div className="py-16 text-center text-sm text-mute">
                  브라우저에서 열 수 없는 파일입니다 — 내려받아 여세요
                </div>
              )}
            </div>
          </>
        ) : (
          <Empty>문서를 고르세요</Empty>
        )}
      </Card>
    </div>
  );
}

"use client";

// 실제 프로젝트 데이터 — 저장소·번들에는 암호문(src/data/sealed.json)만 있다.
// 평문은 portal/private/(git 제외)에 두고 `npm run seal` 로 접속 코드로 잠근다.
// 접속 코드를 넣으면 브라우저에서 풀어 메모리에만 둔다. 서버 인증이 아니라 NAS 전까지 쓰는 최소 잠금.
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Project } from "@/data/projects";
import type { Event } from "@/data/schedule";
import sealed from "@/data/sealed.json";
import { withBase } from "@/lib/base";

export interface Phase {
  id: string;
  name: string;
  start: string;
  end: string;
  note?: string;
}

export interface Task {
  id: string;
  phase: string;
  title: string;
  owners: string[];
  due: string;
  done?: boolean;
  note?: string;
}

/** 팀원이 이 프로젝트를 못 보는 날 — 연차, 다른 프로젝트 미팅·자료 */
export interface Away {
  who: string;
  start: string;
  end: string;
  why: string;
}

/** 공휴일 — 사람 줄이 아니라 간트 날짜 칸에 표시 */
export interface Holiday {
  start: string;
  end: string;
  name: string;
}

export interface Schedule {
  updated: string;
  team: { name: string; role: string }[];
  away?: Away[];
  holidays?: Holiday[];
  phases: Phase[];
  tasks: Task[];
}

/** 프로젝트 문서 — 내용은 public/sealed/<file> 에 문서 키로 잠겨 있고 열 때 받아서 푼다 */
export interface DocMeta {
  id: string;
  file: string;
  title: string;
  /** 주제 — 위치와 tags 로 정해진다 (scripts/seal.mjs GROUPS) */
  group: string;
  /** 핵심(먼저 볼 문서) · 스터디 · 원자료 */
  tier: "핵심" | "스터디" | "원자료";
  /** 목록에 보이는 한 줄 설명 */
  summary?: string;
  /** 위키 frontmatter status — 초안·진행·확정 */
  status?: string;
  order?: number;
  kind: "md" | "pdf" | "html" | "img" | "file";
  /** "위키/…" 또는 "프로젝트 폴더/…" */
  path: string;
  /** 파일명(확장자 뺀 것) — [[위키 링크]] 를 찾을 때 쓴다 */
  alias: string;
  updated: string;
  size: number;
}

export interface PrivateData {
  projects: Project[];
  events: Event[];
  schedules: Record<string, Schedule>;
  docs?: Record<string, DocMeta[]>;
  docsKey?: string;
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const docCache = new Map<string, Promise<Uint8Array>>();

/** 문서 하나를 받아서 푼다 — 한 번 연 문서는 이 탭에서 다시 받지 않는다 */
export function loadDoc(meta: DocMeta, docsKey: string): Promise<Uint8Array> {
  let p = docCache.get(meta.file);
  if (!p) {
    p = (async () => {
      const key = await crypto.subtle.importKey("raw", b64(docsKey), "AES-GCM", false, ["decrypt"]);
      const res = await fetch(withBase(`/sealed/${meta.file}`));
      if (!res.ok) throw new Error(`문서를 받지 못했습니다 (${res.status})`);
      const buf = new Uint8Array(await res.arrayBuffer());
      return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, key, buf.subarray(12)));
    })();
    p.catch(() => docCache.delete(meta.file));
    docCache.set(meta.file, p);
  }
  return p;
}

/** scripts/seal.mjs 와 같은 규칙 — 대소문자·공백·하이픈 무시 */
const normalize = (s: string) => s.trim().toUpperCase().replace(/[\s-]/g, "");

async function openSealed(code: string): Promise<PrivateData> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalize(code)), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: b64(sealed.salt), iterations: sealed.iter, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"],
  );
  // 코드가 틀리면 인증 태그가 맞지 않아 여기서 실패한다
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(sealed.iv) }, key, b64(sealed.ct));
  return JSON.parse(new TextDecoder().decode(plain));
}

const CODE_KEY = "akj-portal-code";

interface PrivateState {
  status: "checking" | "locked" | "open";
  data: PrivateData | null;
  /** 맞으면 true. remember 면 이 기기(localStorage), 아니면 이 탭(sessionStorage)에만 기억 */
  unlock: (code: string, remember: boolean) => Promise<boolean>;
  /** 기억해 둔 코드로 다시 연다 — 다시 잠근 뒤라 안 맞으면 지운다 */
  restore: () => Promise<void>;
  lock: () => void;
}

export const usePrivate = create<PrivateState>()((set) => ({
  status: "checking",
  data: null,
  unlock: async (code, remember) => {
    try {
      const data = await openSealed(code);
      (remember ? localStorage : sessionStorage).setItem(CODE_KEY, normalize(code));
      set({ status: "open", data });
      return true;
    } catch {
      return false;
    }
  },
  restore: async () => {
    const saved = sessionStorage.getItem(CODE_KEY) ?? localStorage.getItem(CODE_KEY);
    if (saved) {
      try {
        set({ status: "open", data: await openSealed(saved) });
        return;
      } catch {
        sessionStorage.removeItem(CODE_KEY);
        localStorage.removeItem(CODE_KEY);
      }
    }
    set({ status: "locked" });
  },
  lock: () => {
    sessionStorage.removeItem(CODE_KEY);
    localStorage.removeItem(CODE_KEY);
    set({ status: "locked", data: null });
  },
}));

/** 할 일 완료 체크 — 이 브라우저에만 저장. 확정된 완료는 private/data.json 의 done 에 옮기고 다시 잠근다 */
interface TaskDoneState {
  done: Record<string, boolean>;
  toggle: (id: string, base: boolean) => void;
}

export const useTaskDone = create<TaskDoneState>()(
  persist(
    (set) => ({
      done: {},
      toggle: (id, base) => set((s) => ({ done: { ...s.done, [id]: !(s.done[id] ?? base) } })),
    }),
    { name: "akj-portal-tasks-v1", storage: createJSONStorage(() => localStorage), skipHydration: true },
  ),
);

export const isTaskDone = (t: Task, done: Record<string, boolean>) => done[t.id] ?? !!t.done;

/** 풀린 실제 프로젝트 — 진행률은 할 일 완료 비율 */
export function usePrivateProjects(): Project[] {
  const data = usePrivate((s) => s.data);
  const done = useTaskDone((s) => s.done);
  return useMemo(
    () =>
      (data?.projects ?? []).map((p) => {
        const tasks = data?.schedules[p.code]?.tasks;
        if (!tasks?.length) return p;
        return { ...p, progress: Math.round((tasks.filter((t) => isTaskDone(t, done)).length / tasks.length) * 100) };
      }),
    [data, done],
  );
}

const NO_EVENTS: Event[] = [];
export const usePrivateEvents = () => usePrivate((s) => s.data?.events ?? NO_EVENTS);

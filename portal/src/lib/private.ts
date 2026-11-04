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

export interface Schedule {
  updated: string;
  team: { name: string; role: string }[];
  away?: Away[];
  phases: Phase[];
  tasks: Task[];
}

export interface PrivateData {
  projects: Project[];
  events: Event[];
  schedules: Record<string, Schedule>;
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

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

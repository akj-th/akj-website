"use client";

// 접속 코드 입장 화면 — 코드가 맞으면 실제 프로젝트 암호문이 풀리고 포털이 열린다.
// 서버 인증이 아니다(정적 웹). 실제 데이터는 암호문이라 코드 없이는 못 읽는다.
import { useEffect, useState } from "react";
import { usePrivate, useTaskDone } from "@/lib/private";
import Logo from "./Logo";
import { inputCls } from "./overlay";
import { Button } from "./ui";

export default function Gate({ children }: { children: React.ReactNode }) {
  const status = usePrivate((s) => s.status);
  const restore = usePrivate((s) => s.restore);
  const unlock = usePrivate((s) => s.unlock);
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  useEffect(() => {
    useTaskDone.persist.rehydrate();
    restore();
  }, [restore]);

  if (status === "open") return <>{children}</>;
  if (status === "checking") return <div className="min-h-screen flex-1 bg-ink" />;

  return (
    <div className="grid min-h-screen flex-1 place-items-center bg-ink px-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setWrong(false);
          const ok = await unlock(code, remember);
          setBusy(false);
          if (!ok) setWrong(true);
        }}
        className="anim-toast flex w-full max-w-xs flex-col gap-5 bg-paper p-6"
      >
        <span className="flex items-center gap-2.5">
          <Logo className="h-7 w-7 fill-ink" />
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold tracking-tight">ATELIER KJ</span>
            <span className="text-[11px] text-mute">사내 포털</span>
          </span>
        </span>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs font-medium text-mute">접속 코드</span>
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={code}
            onChange={(e) => (setCode(e.target.value), setWrong(false))}
            className={`${inputCls} tracking-widest`}
            aria-invalid={wrong}
          />
          {wrong && <span className="text-xs text-bad">코드가 맞지 않습니다</span>}
        </label>
        <label className="flex items-center gap-2 text-xs text-mute">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-ink" />이 기기에서 기억
        </label>
        <Button type="submit" variant="primary" disabled={!code.trim() || busy}>
          {busy ? "확인 중" : "입장"}
        </Button>
      </form>
    </div>
  );
}

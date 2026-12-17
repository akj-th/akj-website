"use client";

// 실제 프로젝트 일정 탭 — 단계 막대(간트), 회의·마감 표시, 단계별 할 일
import { Check } from "lucide-react";
import { Fragment, useState } from "react";
import type { Event } from "@/data/schedule";
import { fmtDay, fmtTime } from "@/lib/format";
import { isTaskDone, useTaskDone, type Schedule, type Task } from "@/lib/private";
import { Dday } from "@/lib/project-ui";
import { Avatar, Badge, Card, CardHeader, type Tone } from "@/components/ui";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dow = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`).getDay();

function dayList(a: string, b: string) {
  const out: string[] = [];
  for (let d = new Date(`${a}T00:00:00`); iso(d) <= b; d.setDate(d.getDate() + 1)) out.push(iso(d));
  return out;
}

const KIND: Record<Event["kind"], { label: string; tone: Tone; mark: string }> = {
  meeting: { label: "회의", tone: "dark", mark: "bg-ink" },
  deadline: { label: "마감", tone: "bad", mark: "bg-bad" },
  site: { label: "현장", tone: "info", mark: "bg-info" },
};

export function TaskRow({ t, today }: { t: Task; today: string }) {
  const done = useTaskDone((s) => s.done);
  const toggle = useTaskDone((s) => s.toggle);
  const d = isTaskDone(t, done);
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <button
        type="button"
        aria-pressed={d}
        aria-label="완료 표시"
        onClick={() => toggle(t.id, !!t.done)}
        className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center border ${d ? "border-ink bg-ink text-paper" : "border-stone hover:border-ink"}`}
      >
        {d && <Check size={11} strokeWidth={3} />}
      </button>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${d ? "text-stone line-through" : ""}`}>{t.title}</span>
        {t.note && <span className="block text-xs text-mute">{t.note}</span>}
      </span>
      <span className="flex shrink-0 -space-x-1.5">
        {t.owners.map((o) => (
          <span key={o} className="rounded-full ring-2 ring-paper">
            <Avatar name={o} size={22} />
          </span>
        ))}
      </span>
      <span className="w-16 shrink-0 text-right text-xs text-mute tabular-nums">{fmtDay(t.due)}</span>
      <span className="w-12 shrink-0 text-right">{d ? <Badge tone="ok">완료</Badge> : <Dday date={t.due} today={today} />}</span>
    </li>
  );
}

/** 마우스를 올리면 뜨는 설명 — 막대 글자가 잘려도 전체를 본다. up: 위로, right: 오른쪽 끝에 맞춤 */
function Tip({ text, up, right }: { text: string; up?: boolean; right?: boolean }) {
  return (
    <span
      role="tooltip"
      className={`pointer-events-none absolute z-30 hidden w-max max-w-[26rem] bg-ink px-2 py-1.5 text-left text-[11px] leading-snug font-normal whitespace-pre-line text-paper shadow-lg group-hover:block ${
        up ? "bottom-full mb-1" : "top-full mt-1"
      } ${right ? "right-0" : "left-0"}`}
    >
      {text}
    </span>
  );
}

const span = (a: string, b: string) => `${fmtDay(a)}${b !== a ? ` – ${fmtDay(b)}` : ""}`;

function Gantt({ s, events, today }: { s: Schedule; events: Event[]; today: string }) {
  const done = useTaskDone((x) => x.done);
  const start = s.phases.reduce((m, p) => (p.start < m ? p.start : m), s.phases[0].start);
  const end = s.phases.reduce((m, p) => (p.end > m ? p.end : m), s.phases[0].end);
  const days = dayList(start, end);
  const at = (d: string) => days.indexOf(d.slice(0, 10)) + 1;
  const late = (d: string) => at(d) > days.length * 0.6;
  const cols = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };
  const holiday = (d: string) => s.holidays?.find((h) => h.start <= d && d <= h.end);
  const people = [...new Set((s.away ?? []).map((a) => a.who))];

  // 주말·공휴일·오늘 바탕 칸 — 행마다 깐다
  const backdrop = days.map((d, i) => (
    <span
      key={d}
      style={{ gridColumn: i + 1, gridRow: 1 }}
      className={`border-l border-line/60 ${d === today ? "bg-ink/10" : holiday(d) ? "bg-bad/10" : dow(d) === 0 || dow(d) === 6 ? "bg-surface" : ""}`}
    />
  ));

  const bar = "group relative z-10 mx-0.5 flex items-center px-1.5 text-[11px] hover:z-30";

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[860px] grid-cols-[10rem_1fr] text-xs">
        <div className="border-b border-line px-4 py-2 text-mute">단계</div>
        <div className="grid border-b border-line" style={cols}>
          {days.map((d) => {
            const h = holiday(d);
            return (
              <span
                key={d}
                className={`group relative flex flex-col items-center py-1 tabular-nums ${
                  d === today ? "bg-ink font-semibold text-paper" : h || dow(d) === 0 ? "text-bad" : dow(d) === 6 ? "text-info" : ""
                } ${h && d !== today ? "bg-bad/10" : ""}`}
              >
                <span className="text-[10px] opacity-70">{DOW[dow(d)]}</span>
                {Number(d.slice(8))}
                {h && <Tip text={`${h.name} ${span(h.start, h.end)}`} right={late(d)} />}
              </span>
            );
          })}
        </div>

        {s.phases.map((ph) => {
          const tasks = s.tasks.filter((t) => t.phase === ph.id);
          const k = tasks.filter((t) => isTaskDone(t, done)).length;
          const state = ph.end < today ? "past" : ph.start > today ? "next" : "now";
          return (
            <Fragment key={ph.id}>
              <div className="border-b border-line px-4 py-2">
                <div className={`font-medium ${state === "now" ? "text-ink" : "text-mute"}`}>{ph.name}</div>
                <div className="text-[11px] text-stone tabular-nums">
                  할 일 {k}/{tasks.length}
                </div>
              </div>
              <div className="grid border-b border-line" style={cols}>
                {backdrop}
                <span
                  style={{ gridColumn: `${at(ph.start)} / ${at(ph.end) + 1}`, gridRow: 1 }}
                  className={`${bar} my-2 ${state === "now" ? "bg-ink text-paper" : state === "past" ? "bg-stone text-paper" : "border border-ink bg-paper"}`}
                >
                  <span className="min-w-0 truncate">{ph.note}</span>
                  <Tip text={`${ph.name} · ${span(ph.start, ph.end)}${ph.note ? `\n${ph.note}` : ""}`} right={late(ph.start)} />
                </span>
              </div>
            </Fragment>
          );
        })}

        {people.map((who, i) => (
          <Fragment key={`away-${who}`}>
            <div className="border-b border-line px-4 py-1.5">
              {i === 0 && <div className="text-[11px] text-stone">다른 일정</div>}
              <div className="text-mute">{who}</div>
            </div>
            <div className="grid border-b border-line" style={cols}>
              {backdrop}
              {s.away!
                .filter((a) => a.who === who && a.end >= start && a.start <= end)
                .map((a) => (
                  <span
                    key={`${a.start}-${a.why}`}
                    style={{ gridColumn: `${at(a.start < start ? start : a.start)} / ${at(a.end > end ? end : a.end) + 1}`, gridRow: 1 }}
                    className={`${bar} my-1.5 border border-dashed border-stone bg-paper text-mute`}
                  >
                    <span className="min-w-0 truncate">{a.why}</span>
                    <Tip text={`${who} ${a.why}\n${span(a.start, a.end)}`} up right={late(a.start)} />
                  </span>
                ))}
            </div>
          </Fragment>
        ))}

        <div className="px-4 py-2 text-mute">회의·마감</div>
        <div className="grid" style={cols}>
          {backdrop}
          {days.map((d, i) => {
            const list = events.filter((e) => e.date.slice(0, 10) === d);
            if (!list.length) return null;
            return (
              <span key={d} style={{ gridColumn: i + 1, gridRow: 1 }} className="group relative z-10 flex flex-col items-center justify-center gap-1 py-2 hover:z-30">
                {list.map((e) => (
                  <span key={e.id} className={`h-2.5 w-2.5 rotate-45 ${KIND[e.kind].mark}`} />
                ))}
                <Tip text={`${fmtDay(d)}\n${list.map((e) => `${e.allDay ? "" : `${fmtTime(e.date)} `}${e.title}`).join("\n")}`} up right={late(d)} />
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function ProjectSchedule({ s, events, today }: { s: Schedule; events: Event[]; today: string }) {
  const done = useTaskDone((x) => x.done);
  const [who, setWho] = useState("전체");
  const tasks = who === "전체" ? s.tasks : s.tasks.filter((t) => t.owners.includes(who));
  const open = tasks.filter((t) => !isTaskDone(t, done)).length;
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader title="단계" sub={`${fmtDay(s.phases[0].start)} – ${fmtDay(s.phases[s.phases.length - 1].end)} · 갱신 ${fmtDay(s.updated)}`} />
        <Gantt s={s} events={events} today={today} />
      </Card>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="할 일" sub={`남은 ${open}건 / ${tasks.length}건`} />
          <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-2.5" role="group" aria-label="담당">
            {["전체", ...s.team.map((m) => m.name)].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={who === n}
                onClick={() => setWho(n)}
                className={`border px-2.5 py-1 text-xs ${who === n ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"}`}
              >
                {n}
              </button>
            ))}
          </div>
          {s.phases.map((ph) => {
            const list = tasks.filter((t) => t.phase === ph.id);
            if (!list.length) return null;
            return (
              <div key={ph.id}>
                <div className="flex items-baseline gap-2 border-b border-line bg-surface px-4 py-1.5 text-xs">
                  <span className="font-semibold">{ph.name}</span>
                  <span className="text-mute tabular-nums">
                    {fmtDay(ph.start)}
                    {ph.end !== ph.start && ` – ${fmtDay(ph.end)}`}
                  </span>
                </div>
                <ul className="divide-y divide-line">
                  {list.map((t) => (
                    <TaskRow key={t.id} t={t} today={today} />
                  ))}
                </ul>
              </div>
            );
          })}
          <p className="border-t border-line px-4 py-2.5 text-xs text-stone">체크는 이 브라우저에만 저장된다. 확정된 완료·일정 변경은 원본 데이터에 반영해 다시 올린다.</p>
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="팀" />
            <ul className="divide-y divide-line">
              {s.team.map((m) => (
                <li key={m.name} className="flex items-start gap-3 px-4 py-2.5">
                  <Avatar name={m.name} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{m.name}</span>
                    <span className="block text-xs text-mute">{m.role}</span>
                    {s.away
                      ?.filter((a) => a.who === m.name)
                      .map((a) => (
                        <span key={`${a.start}-${a.why}`} className="mt-1 block text-xs text-stone tabular-nums">
                          {fmtDay(a.start)}
                          {a.end !== a.start && ` – ${fmtDay(a.end)}`} {a.why}
                        </span>
                      ))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="회의·마감" sub="발표까지" />
            <ul className="divide-y divide-line">
              {sorted.map((e) => {
                const past = e.date.slice(0, 10) < today;
                return (
                  <li key={e.id} className={`flex items-start gap-3 px-4 py-2 ${past ? "opacity-50" : ""}`}>
                    <span className="w-16 shrink-0 text-xs text-mute tabular-nums">
                      {fmtDay(e.date.slice(0, 10))}
                      {!e.allDay && (
                        <>
                          <br />
                          {fmtTime(e.date)}
                        </>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col items-start gap-1 text-sm">
                      <Badge tone={KIND[e.kind].tone}>{KIND[e.kind].label}</Badge>
                      {e.title}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

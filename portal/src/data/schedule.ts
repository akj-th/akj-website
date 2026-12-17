// 데모 데이터 — 지어낸 일정.

export interface Event {
  id: string;
  date: string;
  end?: string;
  title: string;
  project?: string;
  kind: "meeting" | "deadline" | "site";
  /** 시각 없이 날짜만 정한 일정 */
  allDay?: boolean;
}

// 데모 일정은 데모 프로젝트와 같이 비웠다 — 실제 일정은 sealed.json
export const EVENTS: Event[] = [];

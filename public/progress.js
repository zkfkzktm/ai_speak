// 날짜별 학습 기록. kid.log = { '2026-12-22': { sec, say, read, steps: { 수업 id: 끝낸 활동 수 } } }
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function today(kid, now = new Date()) {
  kid.log ??= {};
  return (kid.log[dayKey(now)] ??= { sec: 0, say: 0, read: 0, steps: {} });
}

export function finishStep(kid, id, count, now) {
  const { steps } = today(kid, now);
  steps[id] = Math.max(steps[id] ?? 0, count);
}

// 한 수업의 상태. date는 처음 끝낸 날. 날짜 기록이 생기기 전에 끝낸 수업은 date 없음
export function lessonStatus(kid, lesson) {
  const total = lesson.steps.length;
  let steps = 0;
  let date = null;
  for (const [day, entry] of Object.entries(kid.log ?? {}).sort()) {
    const n = entry.steps[lesson.id] ?? 0;
    steps = Math.max(steps, n);
    if (n >= total) date ??= day;
  }
  const done = kid.done.includes(lesson.id) || steps >= total;
  return { done, date, steps: done ? total : steps, total };
}

export function monthSummary(kid, year, month) {
  const prefix = dayKey(new Date(year, month, 1)).slice(0, 8);
  const days = Object.entries(kid.log ?? {}).filter(([day]) => day.startsWith(prefix)).map(([, entry]) => entry);
  return { days: days.length, sec: days.reduce((sum, d) => sum + d.sec, 0) };
}

export const minutes = (sec) => (sec > 0 && sec < 60 ? '1분 미만' : `${Math.round(sec / 60)}분`);

// 가족 진도 저장소(Durable Object, SQLite). 기기별로 따로 저장해 합칠 때 중복 없음
// 저장 항목: 별명, 끝낸 수업, 날짜별 시간과 횟수. 대화 내용은 받지 않음
import { BadRequest } from './tutor.js';

const isCount = (n) => Number.isInteger(n) && n >= 0 && n <= 100000;
const isId = (s) => typeof s === 'string' && /^[a-z0-9]{1,12}$/.test(s);

export function cleanSync({ device, kids } = {}) {
  if (typeof device !== 'string' || !/^[a-z0-9-]{8,40}$/.test(device)) throw new BadRequest('bad device');
  if (!Array.isArray(kids) || kids.length > 10) throw new BadRequest('bad kids');
  return { device, kids: kids.map((k) => {
    const name = typeof k?.name === 'string' ? k.name.trim() : '';
    if (!name || name.length > 12 || !Array.isArray(k.done) || k.done.length > 500 || !k.done.every(isId)) throw new BadRequest('bad kid');
    const days = Object.entries(k.log ?? {});
    if (days.length > 1000) throw new BadRequest('too many days');
    const log = days.map(([day, e]) => {
      const steps = Object.entries(e?.steps ?? {});
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || ![e?.sec, e?.say, e?.read].every(isCount) || steps.length > 100 || !steps.every(([id, n]) => isId(id) && isCount(n))) throw new BadRequest('bad day');
      return [day, { sec: e.sec, say: e.say, read: e.read, steps: Object.fromEntries(steps) }];
    });
    return { name, done: k.done, log };
  }) };
}

export class Family {
  constructor(ctx) {
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS kids (name TEXT PRIMARY KEY)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS done (name TEXT, id TEXT, PRIMARY KEY (name, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (name TEXT, device TEXT, day TEXT, data TEXT, PRIMARY KEY (name, device, day))');
  }

  // 받은 기록을 저장하고 가족 전체 기록 반환
  async fetch(request) {
    const { device, kids } = await request.json();
    for (const { name, done, log } of kids) {
      this.sql.exec('INSERT OR IGNORE INTO kids VALUES (?)', name);
      for (const id of done) this.sql.exec('INSERT OR IGNORE INTO done VALUES (?, ?)', name, id);
      for (const [day, data] of log) this.sql.exec('INSERT OR REPLACE INTO days VALUES (?, ?, ?, ?)', name, device, day, JSON.stringify(data));
    }
    const all = new Map(this.sql.exec('SELECT name FROM kids ORDER BY rowid').toArray().map(({ name }) => [name, { name, done: [], logs: {} }]));
    for (const { name, id } of this.sql.exec('SELECT name, id FROM done').toArray()) all.get(name).done.push(id);
    for (const row of this.sql.exec('SELECT * FROM days').toArray()) (all.get(row.name).logs[row.device] ??= {})[row.day] = JSON.parse(row.data);
    return Response.json({ kids: [...all.values()] });
  }
}

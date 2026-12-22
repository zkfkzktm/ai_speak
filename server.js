// 웹 서버: 화면 파일 제공, Ollama 키 보호, 하루 사용량 제한
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { askTutor, BadRequest } from './tutor.js';

const FILES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/curriculum.js': ['curriculum.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
};
const MAX_BODY = 32 * 1024;

const hash = (s) => createHash('sha256').update(String(s)).digest();
const today = () => new Date().toLocaleDateString('sv', { timeZone: 'Asia/Seoul' });

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new BadRequest('body too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {}; } catch { throw new BadRequest('invalid json'); }
}

export function createApp({ apiKey, model = 'gemma4:31b', baseUrl = 'https://ollama.com', familyCode = '', dailyLimit = 600 }) {
  let usage = { day: today(), count: 0 };

  return createServer(async (req, res) => {
    const json = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    try {
      const path = req.url.split('?')[0];
      if (req.method === 'GET' && FILES[path]) {
        const [name, type] = FILES[path];
        const data = await readFile(new URL(`./public/${name}`, import.meta.url));
        res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' });
        return res.end(data);
      }
      if (req.method !== 'POST' || path !== '/api/chat') return json(404, { error: 'not_found' });

      const code = decodeURIComponent(req.headers['x-family-code'] ?? '');
      if (familyCode && !timingSafeEqual(hash(code), hash(familyCode))) return json(401, { error: 'family_code' });
      if (!apiKey) return json(503, { error: 'no_api_key' });
      const body = await readJson(req);
      if (usage.day !== today()) usage = { day: today(), count: 0 };
      if (usage.count >= dailyLimit) return json(429, { error: 'daily_limit' });
      usage.count++;
      return json(200, await askTutor(body, { apiKey, model, baseUrl }));
    } catch (err) {
      if (err instanceof BadRequest || err instanceof URIError) return json(400, { error: 'bad_request' });
      console.error(err.message);
      return json(502, { error: 'ai_failed' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const port = Number(env.PORT) || 3000;
  createApp({
    apiKey: env.OLLAMA_API_KEY,
    model: env.OLLAMA_MODEL || undefined,
    baseUrl: env.OLLAMA_BASE_URL || undefined,
    familyCode: env.FAMILY_CODE,
    dailyLimit: Number(env.DAILY_LIMIT) || undefined,
  }).listen(port, () => {
    console.log(`http://localhost:${port}`);
    if (!env.OLLAMA_API_KEY) console.warn('OLLAMA_API_KEY 없음: AI 대화 불가 (.env 확인)');
    if (!env.FAMILY_CODE) console.warn('FAMILY_CODE 없음: 주소를 아는 누구나 사용 가능');
  });
}

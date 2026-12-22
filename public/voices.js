// 목소리 비교 페이지. 소리를 미리 받아 두고 누르면 바로 재생
const NAMES = ['지금 AI 음성', '1번 하트 (여자)', '2번 벨라 (여자)', '3번 퍽 (남자)', '4번 에마 (영국 여자)', '5번 탈리아 (여자)', '6번 코라 (여자)', '7번 딜리아 (여자)', '1번 하트, 천천히'];
const player = new Audio();
const status = document.getElementById('status');
let current = null;
const reset = () => { if (current) current.classList.remove('picked'); current = null; };
player.onended = reset;

NAMES.forEach(async (name, i) => {
  const btn = Object.assign(document.createElement('button'), { className: 'lesson', textContent: `⏳ ${name}`, disabled: true });
  document.getElementById('list').append(btn);
  try {
    const res = await fetch(`audio/sample-${i}.mp3`);
    if (!res.ok) throw new Error(res.status);
    const url = URL.createObjectURL(await res.blob());
    btn.textContent = `▶️ ${name}`;
    btn.disabled = false;
    btn.onclick = () => {
      reset();
      current = btn;
      btn.classList.add('picked');
      status.textContent = '';
      player.src = url;
      player.play().catch((err) => { reset(); status.textContent = `재생이 안 돼요 (${err.name})`; });
    };
  } catch {
    btn.textContent = `⚠️ ${name}: 불러오지 못했어요`;
  }
});

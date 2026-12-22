# AI Speak

초등학생용 영어회화 태블릿 웹앱. 화면, 대화(Gemma 4), 음성 인식(Whisper) 모두 Cloudflare 사용. 현재 1주차 수업 제공.

## 기능

| 기능 | 내용 |
|---|---|
| 듣고 따라 말하기 | 문장 듣기, 따라 읽기, 들린 단어 색 표시 |
| 이야기 | 듣기 → 소리 내어 읽기 → 이야기로 AI와 대화 |
| 그림책 | 12권, 쪽마다 듣기·읽기 후 책 이야기로 AI와 대화 |
| 진도 | 아이별 완료 현황, 달력에서 날짜별 공부 시간·활동·말한 횟수 확인. 여러 기기 기록 합산 |
| 자동 대화 | 버튼 없이 말을 멈추면 AI가 대답. 기다리는 시간 1.5·2·3초 선택 |
| 눌러서 끝내기 | 시끄러운 곳용. 다 말한 뒤 큰 버튼을 누르면 대답 |
| 한국말로 말하기 | 언어 자동 구분, 영어로 번역해 보여주고 대화 계속 |
| 조용할 때 | 9초 뒤 힌트 → 격려 → 자동 멈춤 |
| 내 표현 | 한국말로 말했던 문장을 저장, 5일차 복습에 사용 |
| 목소리 | 태블릿 기본(처음 설정), 태블릿에 설치된 영어 음성, AI 음성 5가지 중 선택 |

## 1주차

| 일차 | 수업 |
|---|---|
| 1 | 표현 익히기 + 로봇 친구 만나기 |
| 2 | 이야기 듣고 읽기 + 이야기 나누기 |
| 3 | 표현 익히기 + 생일 파티 역할놀이 |
| 4 | 이야기 다시 읽기 + 새로운 결말 만들기 |
| 5 | 복습 + 기자 미션 |

## 올리기

| 순서 | 명령 | 내용 |
|---|---|---|
| 1 | `npm install` | 배포 도구 설치 |
| 2 | `npx wrangler login` | Cloudflare 로그인 |
| 3 | `npx wrangler secret put FAMILY_CODE` | 가족 암호 설정. 없으면 AI 기능 차단 |
| 4 | `npm run deploy` | 배포 후 `https://ai-speak.….workers.dev` 접속 |

- 내 컴퓨터에서 실행: `.dev.vars.example`을 `.dev.vars`로 복사, 암호 입력 후 `npm run dev`
- 테스트: `npm test`

## 비용

- Workers 무료 요금제: 하루 10,000 neurons까지 무료, 넘으면 다음 날까지 AI 중지
- 대화 한 번에 약 10~20 neurons, 새 AI 음성은 한 문장에 약 60 neurons
- AI 음성은 태블릿당 하루 2,500자까지, 이후 태블릿 기본 음성 사용

## 대화 제한

| 단계 | 내용 |
|---|---|
| AI에 보내기 전 | 욕설, 성적 표현, 전화번호 등은 전송하지 않고 정해진 답변 |
| AI 판단 | 문맥상 부적절, 개인정보, 위험 신호 구분 |
| AI 답변 검사 | 금지 표현이나 링크가 있으면 정해진 답변으로 교체 |

- 제한 후 하던 질문으로 복귀, 3번 연속이면 대화 멈춤
- 위험 신호는 바로 멈추고 어른에게 말하도록 안내
- 금지 표현 추가: `src/safety.js`의 `RULES`

## 파일

| 파일 | 역할 |
|---|---|
| `public/curriculum.js` | 수업, 이야기, 역할놀이 내용 |
| `public/books.js`, `public/books/` | 그림책 글, 한국어 뜻, 그림 |
| `public/progress.js` | 날짜별 학습 기록 계산 |
| `src/worker.js` | 화면 제공, 접속 암호 확인, 요청 제한 |
| `scripts/bundle.js` | 화면 파일을 배포용으로 묶기 |
| `src/family.js` | 가족 진도 저장 |
| `src/tutor.js` | AI 선생님 지시문, Gemma 호출 |
| `src/safety.js` | 금지 표현, 제한 시 답변 |
| `src/stt.js` | Whisper 호출, 잘못 들은 문장 제거 |
| `public/app.js` | 화면, 자동 대화 흐름, 읽어주기 |
| `public/mic.js`, `mic-worklet.js` | 마이크 녹음, WAV 변환 |
| `src/tts.js`, `public/voice.js` | AI 음성 만들기, 저장, 재생 |
| `public/vad.js` | 말의 시작과 끝 감지 |

## 개인정보

| 데이터 | 가는 곳 |
|---|---|
| 별명, 끝낸 수업, 날짜별 시간과 횟수 | 태블릿과 내 Cloudflare 계정(Durable Object). 가족 암호로 접속한 기기에서 함께 표시 |
| 내 표현 전체 | 태블릿에만 저장 |
| 대화 글, 최근 내 표현 5개 | Cloudflare Workers AI |
| 목소리 | 말한 부분만 Cloudflare Workers AI로 전송. 이 앱은 저장하지 않음 |

## 그림책 출처

[African Storybook](https://www.africanstorybook.org) 작품, [CC BY](https://creativecommons.org/licenses/by/4.0/). 원문 일부 수정, 한국어 뜻 추가, 그림 크기 축소.
원본: [글](https://github.com/global-asp/asp-source), [그림](https://github.com/global-asp/asp-imagebank)

| 번호 | 제목 | 글 | 그림 |
|---|---|---|---|
| 0008 | What are you doing? | Nina Orange | Wiehan de Jager |
| 0143 | My red ball | Marion Drew | Marion Drew |
| 0087 | I like to read! | Letta Machoga | Wiehan de Jager |
| 0316 | I enjoy doing | Ursula Nafula | Wiehan de Jager |
| 0360 | Counting cats | Nina Orange | Jesse Breytenbach |
| 0245 | Our day at the zoo | Zimbili Dlamini, Hlengiwe Zondi | Melany Pietersen |
| 0327 | Counting animals | Zanele Buthelezi, Thembani Dladla, Clare Verbeek | Rob Owen |
| 0356 | Where is my bat? | Meera Tendolkar, Madhav Chavan | Rijuta Ghate |
| 0106 | Namukuru's bicycle | Munanga ASP teachers | Wiehan de Jager |
| 0174 | Who is big? | Sara Saunders | Wiehan de Jager, blackmoondev.com, Karen Lilje |
| 0350 | A house for Mouse | Michele Fry | Amy Uzzell |
| 0001 | A very tall man | Cornelius Gulere | Catherine Groenewald |

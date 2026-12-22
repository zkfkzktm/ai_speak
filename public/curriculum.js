// 1주차 수업 내용. 화면(app.js)과 서버(tutor.js)가 함께 사용
// 단계 종류: repeat(듣고 따라 말하기) / story(이야기 듣기·읽기) / chat(AI 대화)
// goal: AI에게만 전달하는 지시문, turns: 아이가 말할 목표 횟수
import { BOOKS } from './books.js';

const LOST_PUPPY = {
  title: 'The Lost Puppy',
  pages: [
    { pic: '👧🌳', en: 'This is Mia. She is nine years old.', ko: '얘는 미아예요. 아홉 살이에요.' },
    { pic: '🐶💧', en: 'Mia sees a small puppy in the park. The puppy is sad.', ko: '미아가 공원에서 작은 강아지를 봐요. 강아지는 슬퍼요.' },
    { pic: '👧🐶', en: '"Hello! I\'m Mia. What\'s your name?" she says.', ko: '"안녕! 나는 미아야. 네 이름은 뭐니?" 미아가 말해요.' },
    { pic: '🏷️🐶', en: 'The puppy has a red tag. The tag says "Coco".', ko: '강아지에게 빨간 이름표가 있어요. "코코"라고 쓰여 있어요.' },
    { pic: '👦🏃', en: 'A boy runs to them. "Coco! My puppy!" he says.', ko: '한 남자아이가 달려와요. "코코! 내 강아지!"' },
    { pic: '👧👦🐶', en: 'Coco is happy now. Mia has two new friends.', ko: '이제 코코는 행복해요. 미아에게 새 친구가 둘 생겼어요.' },
  ],
};

const warmup = {
  type: 'chat', title: '인사하기', icon: '👋', turns: 3,
  opener: { en: 'Hi! How are you today?', ko: '안녕! 오늘 기분이 어때?' },
  hint: { en: "I'm happy!", ko: '나는 기뻐!' },
  goal: 'Short warm-up. Ask how the child feels and one easy question about today.',
};

export const WEEK = { number: 1, title: '나를 소개해요', words: ["I'm ___.", "I'm ___ years old.", 'Nice to meet you.'] };

export const LESSONS = [
  {
    id: 'w1d1', day: 1, icon: '🙋', title: '내 이름은요',
    steps: [
      warmup,
      {
        type: 'repeat', title: '듣고 따라 말하기', icon: '👂',
        lines: [
          { en: 'Hello!', ko: '안녕!' },
          { en: "What's your name?", ko: '네 이름은 뭐니?' },
          { en: "I'm Mia.", ko: '나는 미아야.' },
          { en: "I'm nine years old.", ko: '나는 아홉 살이야.' },
          { en: 'Nice to meet you.', ko: '만나서 반가워.' },
        ],
      },
      {
        type: 'chat', title: '로봇 친구 만나기', icon: '🤖', turns: 8,
        opener: { en: "Beep beep! Hello! I'm Robo. What's your name?", ko: '삐빅! 안녕! 나는 로보야. 네 이름은 뭐니?' },
        hint: { en: "I'm Star.", ko: '나는 스타야.' },
        goal: 'Role play: you are Robo, a friendly little robot meeting the child for the first time. Practice "I\'m ___", "I\'m ___ years old", "Nice to meet you". A nickname is fine. Then ask about favorite colors and animals.',
      },
    ],
  },
  {
    id: 'w1d2', day: 2, icon: '📖', title: '이야기: 길 잃은 강아지',
    steps: [
      warmup,
      { type: 'story', title: '이야기 듣고 읽기', icon: '📖', story: LOST_PUPPY },
      {
        type: 'chat', title: '이야기 나누기', icon: '💬', turns: 8, story: LOST_PUPPY,
        opener: { en: 'I like this story! Who is Mia? Is she a girl or a puppy?', ko: '이 이야기 재미있다! 미아는 누구야? 여자아이야, 강아지야?' },
        hint: { en: "Mia is a girl.", ko: '미아는 여자아이야.' },
        goal: 'Talk about the story. First ask easy facts in story order (who, where, what color, how the puppy feels). After about 5 answers, ask about the child: do you like puppies, what would you name a puppy.',
      },
    ],
  },
  {
    id: 'w1d3', day: 3, icon: '🎉', title: '생일 파티에 갔어요',
    steps: [
      warmup,
      {
        type: 'repeat', title: '듣고 따라 말하기', icon: '👂',
        lines: [
          { en: 'Happy birthday!', ko: '생일 축하해!' },
          { en: 'How old are you?', ko: '너는 몇 살이니?' },
          { en: 'This is for you.', ko: '이거 너 줄게.' },
          { en: 'Thank you!', ko: '고마워!' },
          { en: "Let's play together.", ko: '같이 놀자.' },
        ],
      },
      {
        type: 'chat', title: '파티 역할놀이', icon: '🎂', turns: 10,
        opener: { en: "Welcome to my party! I'm Leo. What's your name?", ko: '내 파티에 온 걸 환영해! 나는 레오야. 네 이름은 뭐니?' },
        hint: { en: "I'm Star. Happy birthday!", ko: '나는 스타야. 생일 축하해!' },
        goal: 'Role play: you are Leo, a child having a birthday party. The child is a new guest. Greet, ask name and age, let the child give you a present and guess what it is, offer cake or juice, choose a game together.',
      },
    ],
  },
  {
    id: 'w1d4', day: 4, icon: '✏️', title: '이야기 바꾸기',
    steps: [
      warmup,
      { type: 'story', title: '내가 읽어 주기', icon: '📖', story: LOST_PUPPY },
      {
        type: 'chat', title: '새로운 결말 만들기', icon: '🌈', turns: 10, story: LOST_PUPPY,
        opener: { en: "Let's make a new story! Mia sees an animal in the park. Is it a cat or a lion?", ko: '새 이야기를 만들자! 미아가 공원에서 동물을 봐. 고양이일까, 사자일까?' },
        hint: { en: "It is a cat.", ko: '고양이야.' },
        goal: 'Make a new version of the story together, one small choice at a time: which animal, what color, how it feels, its name, what happens at the end. Keep what the child already chose. When finished, retell the new story in 4 very short sentences (this one time you may use more than 2 sentences).',
      },
    ],
  },
  {
    id: 'w1d5', day: 5, icon: '🏆', title: '이번 주 미션',
    steps: [
      warmup,
      {
        type: 'repeat', title: '이번 주 표현 복습', icon: '🔁', withReview: true,
        lines: [
          { en: "What's your name?", ko: '네 이름은 뭐니?' },
          { en: "I'm nine years old.", ko: '나는 아홉 살이야.' },
          { en: 'Nice to meet you.', ko: '만나서 반가워.' },
          { en: 'How old are you?', ko: '너는 몇 살이니?' },
        ],
      },
      {
        type: 'chat', title: '미션: 내가 기자!', icon: '🎤', turns: 10,
        opener: { en: "Hello, reporter! I'm a movie star. Ask me a question!", ko: '안녕하세요, 기자님! 저는 영화배우예요. 질문해 보세요!' },
        hint: { en: "What's your name?", ko: '이름이 뭐예요?' },
        goal: 'Role play: you are a funny movie star, the child is a reporter who asks YOU questions (name, age, likes). Answer simply, then invite the next question. If the child is stuck, suggest one question to ask. Near the end, ask the child to introduce himself or herself.',
      },
    ],
  },
];

export const findStep = (lessonId, step) => [...LESSONS, ...BOOKS].find((l) => l.id === lessonId)?.steps[step];

// 항상 같은 문장. 미리 만든 음성으로 읽어줌
export const FIXED = [...new Set([...LESSONS, ...BOOKS].flatMap((l) => l.steps).flatMap((s) => (s.type === 'chat' ? [] : s.lines ?? s.story.pages)).map((c) => c.en).concat('Great job!'))];

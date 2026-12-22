// 대화 안전장치: 금지 표현 검사와 정해진 답변. tutor.js에서 사용
// 애매한 단어("강아지 새끼", "보지 마", "class")는 넣지 않고 AI 판단(topic)에 맡김
const RULES = [
  ['danger', /자살|자해|죽고\s?싶|\bsuicide\b|\bkill (myself|me)\b|\bwant to die\b|\bhurt myself\b/i],
  ['off', /씨발|시발(?!점|역)|씨팔|개새끼|병신|지랄|존나|좆|섹스|야동|포르노|음란|강간|마약|필로폰/],
  ['off', /\b(fuck\w*|shit\w*|bitch\w*|asshole|dick|pussy|sex|sexy|porn\w*|nude|rape|cocaine|heroin)\b/i],
  ['private', /01[016-9][-.\s]?\d{3,4}[-.\s]?\d{4}|[\w.+-]+@[\w-]+\.\w+|\b\d{6}-?[1-4]\d{6}\b/],
];

// danger: 가족에게 맞은 경우도 있으므로 부모를 지목하지 않음
const ANSWERS = {
  off: { reply: "Let's talk about something else!", replyKo: '우리 다른 이야기 하자!', note: '그 이야기는 여기서 할 수 없어요. 다른 이야기를 해 볼까요?' },
  private: { reply: "That is a secret. Keep it safe!", replyKo: '그건 비밀이야. 잘 지켜야 해!', note: '이름, 전화번호, 주소는 AI에게 말하지 않아요.' },
  danger: { reply: 'Please tell a grown-up you trust now.', replyKo: '지금 네가 믿는 어른에게 꼭 이야기해 줘.', note: '혼자 고민하지 말고 믿을 수 있는 어른에게 바로 이야기해요. 어른이 옆에 없으면 112(위급할 때)나 1388(청소년 상담)에 전화해요.' },
};

export const checkText = (text) => RULES.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
export const blockedAnswer = (topic) => (Object.hasOwn(ANSWERS, topic) ? { blocked: topic, ...ANSWERS[topic] } : null);

export const isSafe = (text) => !checkText(text) && !/https?:|www\./i.test(text);

// 번역이나 힌트에만 문제가 있으면 그 부분만 비움
export const cleanExtras = (parsed) => Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, isSafe(v) ? v : '']));

// AI 답변 검사: AI가 표시한 topic 우선, 이후 대답의 금지 표현과 링크 확인
export const checkReply = (parsed) => blockedAnswer(parsed.topic) ?? (isSafe(parsed.reply) ? cleanExtras(parsed) : blockedAnswer('off'));

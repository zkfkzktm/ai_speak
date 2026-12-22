// 그림책. African Storybook(africanstorybook.org)의 CC BY 작품
// 원문을 조금 다듬고 한국어 뜻을 추가. 그림은 public/books/번호-쪽.webp, 01은 표지
const book = ({ num, icon, level, title, ko, text, art, pages, opener, hint, talk }) => {
  const story = {
    title,
    pages: pages.map(([en, meaning, page], i) => ({ en, ko: meaning, img: `books/${num}-${String(page ?? i + 2).padStart(2, '0')}.webp` })),
  };
  return {
    id: `b${num}`, book: true, icon, level, title, ko, cover: `books/${num}-01.webp`, credit: `글 ${text} · 그림 ${art}`,
    steps: [
      { type: 'story', title, icon: '📖', story },
      {
        type: 'chat', title: '책 이야기 나누기', icon: '💬', turns: 5, story, words: [],
        opener: { en: opener[0], ko: opener[1] }, hint: { en: hint[0], ko: hint[1] },
        goal: `Talk about the picture book the child just read. First ask 2 or 3 easy facts from the story, in order. Then ask about the child: ${talk}`,
      },
    ],
  };
};

export const BOOKS = [
  book({
    num: '0008', icon: '🙌', level: 1, title: 'What are you doing?', ko: '뭐 하고 있어?', text: 'Nina Orange', art: 'Wiehan de Jager',
    pages: [
      ['I am singing.', '나는 노래하고 있어.'], ['She is waving.', '그 애는 손을 흔들고 있어.'], ['I am clapping.', '나는 손뼉을 치고 있어.'],
      ['She is stretching.', '그 애는 기지개를 켜고 있어.'], ['He is calling.', '그 애는 부르고 있어.'], ['I am answering.', '나는 대답하고 있어.'],
      ['She is listening.', '그 애는 듣고 있어.'], ['What are you doing?', '너는 뭐 하고 있니?'],
    ],
    opener: ['I like singing! Do you like singing or dancing?', '나는 노래하는 게 좋아! 너는 노래가 좋아, 춤이 좋아?'], hint: ['I like singing.', '나는 노래하는 게 좋아.'],
    talk: 'what they are doing now, what they like doing.',
  }),
  book({
    num: '0143', icon: '🔴', level: 1, title: 'My red ball', ko: '내 빨간 공', text: 'Marion Drew', art: 'Marion Drew',
    pages: [
      ['Ball.', '공.'], ['My ball.', '내 공.'], ['My red ball.', '내 빨간 공.'], ['My big red ball.', '내 크고 빨간 공.'],
      ['I kick.', '나는 차.'], ['I kick my ball.', '나는 내 공을 차.'], ['I kick my red ball.', '나는 내 빨간 공을 차.'], ['I kick my red ball hard!', '나는 내 빨간 공을 세게 차!'],
      ['Where?', '어디?'], ['Where is my ball?', '내 공이 어디 있지?'], ['Where is my ball now?', '내 공이 지금 어디 있지?'], ['Where is my red ball now?', '내 빨간 공이 지금 어디 있지?'],
      ['It is up.', '위에 있어.'], ['It is high up.', '높이 있어.'], ['It is high up in the sky.', '하늘 높이 있어.'], ['It is over the moon. It is gone!', '달 너머로 갔어. 사라졌어!'],
    ],
    opener: ['Wow, what a big ball! What color is the ball?', '와, 정말 큰 공이다! 공은 무슨 색이야?'], hint: ['It is red.', '빨간색이야.'],
    talk: 'do they have a ball, what games they play, where the ball could go next.',
  }),
  book({
    num: '0087', icon: '📚', level: 1, title: 'I like to read!', ko: '나는 책 읽는 게 좋아!', text: 'Letta Machoga', art: 'Wiehan de Jager',
    pages: [
      ['I like to read.', '나는 책 읽는 게 좋아.'], ['Who can I read to?', '누구에게 읽어 줄까?'], ['My sister is asleep.', '내 여동생은 자고 있어.'],
      ['Who can I read to?', '누구에게 읽어 줄까?'], ['My mother and grandmother are busy.', '엄마와 할머니는 바빠.'], ['Who can I read to?', '누구에게 읽어 줄까?'],
      ['My father and grandfather are busy.', '아빠와 할아버지는 바빠.'], ['Who can I read to? I can read to myself!', '누구에게 읽어 줄까? 나에게 읽어 주면 돼!'],
    ],
    opener: ['The boy likes to read. Is his sister asleep or busy?', '남자아이는 책 읽는 걸 좋아해. 여동생은 자고 있어, 바빠?'], hint: ['She is asleep.', '자고 있어.'],
    talk: 'do they like to read, who reads with them, what books they like.',
  }),
  book({
    num: '0316', icon: '😊', level: 1, title: 'I enjoy doing', ko: '나는 이런 게 즐거워', text: 'Ursula Nafula', art: 'Wiehan de Jager',
    pages: [
      ['I enjoy skipping with my friend.', '나는 친구와 줄넘기하는 게 즐거워.'], ['I enjoy writing letters on the board.', '나는 칠판에 글자 쓰는 게 즐거워.'],
      ['I enjoy reading books with pictures.', '나는 그림책 읽는 게 즐거워.'], ['I enjoy eating different fruit.', '나는 여러 가지 과일을 먹는 게 즐거워.'],
      ['I enjoy helping at home.', '나는 집안일 돕는 게 즐거워.'], ["I enjoy listening to my mother's stories.", '나는 엄마 이야기를 듣는 게 즐거워.'],
      ['I enjoy sleeping on a big bed.', '나는 큰 침대에서 자는 게 즐거워.'], ['I enjoy doing these things. What do you enjoy doing?', '나는 이런 일들이 즐거워. 너는 뭐 하는 게 즐거워?'],
    ],
    opener: ['So many fun things! Do you like fruit or books more?', '재미있는 게 정말 많다! 너는 과일이 더 좋아, 책이 더 좋아?'], hint: ['I like fruit.', '나는 과일이 좋아.'],
    talk: 'what they enjoy doing at home and with friends, favorite fruit.',
  }),
  book({
    num: '0360', icon: '🐱', level: 2, title: 'Counting cats', ko: '고양이 세기', text: 'Nina Orange', art: 'Jesse Breytenbach',
    pages: [
      ['How many cats? Zero cats.', '고양이가 몇 마리? 0마리.'], ['How many cats? One cat.', '고양이가 몇 마리? 한 마리.'], ['How many cats? Two cats.', '고양이가 몇 마리? 두 마리.'],
      ['How many cats? Three cats.', '고양이가 몇 마리? 세 마리.'], ['How many cats? Four cats.', '고양이가 몇 마리? 네 마리.'], ['How many cats? Five cats.', '고양이가 몇 마리? 다섯 마리.'],
      ['How many cats? Six cats.', '고양이가 몇 마리? 여섯 마리.'], ['How many cats? Seven cats.', '고양이가 몇 마리? 일곱 마리.'], ['How many cats? Eight cats.', '고양이가 몇 마리? 여덟 마리.'],
      ["What's this we see? A kitten is stuck in a tree! I will rescue you!", '이게 뭐지? 아기 고양이가 나무에 갇혔어! 내가 구해 줄게!'],
      ['"Mama, can we keep him? Just one more." How many cats? Nine cats.', '"엄마, 키워도 돼요? 한 마리만 더요." 고양이가 몇 마리? 아홉 마리.'],
    ],
    opener: ['So many cats! Where is the little kitten? In a tree or in a box?', '고양이가 정말 많다! 아기 고양이는 어디 있어? 나무 위야, 상자 안이야?'], hint: ['It is in a tree.', '나무 위에 있어.'],
    talk: 'do they like cats or dogs, how many pets they want.',
  }),
  book({
    num: '0245', icon: '🦁', level: 2, title: 'Our day at the zoo', ko: '동물원에 간 날', text: 'Zimbili Dlamini, Hlengiwe Zondi', art: 'Melany Pietersen',
    pages: [
      ['Today we are going to the zoo.', '오늘 우리는 동물원에 가.'], ["We are going in dad's car.", '아빠 차를 타고 가.'], ['We are going to see animals.', '동물들을 볼 거야.'],
      ['Look! An elephant. Look! A lion.', '봐! 코끼리야. 봐! 사자야.'], ['We walk through the whole zoo!', '우리는 동물원을 다 돌아다녀!'], ['Look! Ice cream. Look! Sweets.', '봐! 아이스크림이야. 봐! 사탕이야.'],
      ['And there is a clown with balloons.', '풍선을 든 광대도 있어.'], ['Dad buys us nice things.', '아빠가 좋은 걸 사 주셔.'], ['Soon we must go home.', '이제 곧 집에 가야 해.'],
      ['We saw many animals today!', '오늘 동물을 많이 봤어!'], ['We are happy and tired.', '우리는 즐겁고 피곤해.'], ['I wish every day was like today!', '매일이 오늘 같으면 좋겠어!'],
    ],
    opener: ['What a fun day! Did they see a lion or a tiger?', '정말 재미있는 날이다! 사자를 봤어, 호랑이를 봤어?'], hint: ['They saw a lion.', '사자를 봤어.'],
    talk: 'favorite zoo animal, favorite ice cream, a fun day with family.',
  }),
  book({
    num: '0327', icon: '🐘', level: 2, title: 'Counting animals', ko: '동물 세기', text: 'Zanele Buthelezi, Thembani Dladla, Clare Verbeek', art: 'Rob Owen',
    pages: [
      ['One elephant is going to drink water.', '코끼리 한 마리가 물을 마시러 가.'], ['Two giraffes are going to drink water.', '기린 두 마리가 물을 마시러 가.'],
      ['Three buffaloes and four birds are also going to drink water.', '물소 세 마리와 새 네 마리도 물을 마시러 가.'], ['Five impalas and six warthogs are walking to the water.', '임팔라 다섯 마리와 흑멧돼지 여섯 마리가 물 쪽으로 걸어가.'],
      ['Seven zebras are running to the water.', '얼룩말 일곱 마리가 물 쪽으로 달려가.'], ['Eight frogs and nine fish are swimming in the water.', '개구리 여덟 마리와 물고기 아홉 마리가 물에서 헤엄쳐.'],
      ['One lion roars. He also wants to drink. Who is afraid of the lion?', '사자 한 마리가 으르렁거려. 사자도 물을 마시고 싶어. 누가 사자를 무서워할까?'], ['One elephant is drinking water with the lion.', '코끼리 한 마리가 사자와 함께 물을 마셔.'],
    ],
    opener: ['The animals are thirsty! How many giraffes are there? Two or five?', '동물들이 목이 말라! 기린은 몇 마리야? 두 마리, 다섯 마리?'], hint: ['Two giraffes.', '기린 두 마리.'],
    talk: 'which animal they like, are they afraid of lions.',
  }),
  book({
    num: '0356', icon: '🏏', level: 2, title: 'Where is my bat?', ko: '내 방망이 어디 있지?', text: 'Meera Tendolkar, Madhav Chavan', art: 'Rijuta Ghate',
    pages: [
      ['I have lost my bat, and I cannot find it.', '방망이를 잃어버렸는데 못 찾겠어.'], ['I looked behind the door. It was not there.', '문 뒤를 봤어. 거기 없었어.'],
      ['I looked for it on the shelf. I could not find it there.', '선반 위를 찾아봤어. 거기도 없었어.'], ['I looked for it under the bed. Not there either.', '침대 밑을 찾아봤어. 거기도 없었어.'],
      ['I searched inside the box. There was no sign of it.', '상자 안을 뒤졌어. 흔적도 없었어.'], ['I searched the attic. It was not there.', '다락방을 뒤졌어. 거기 없었어.'],
      ['I looked here, there and everywhere. I could not find it anywhere.', '여기저기 다 봤어. 어디에도 없었어.'], ['Look! She has my bat!', '봐! 저 애가 내 방망이를 갖고 있어!'],
    ],
    opener: ['Oh no, where is the bat? Did he look under the bed?', '어떡해, 방망이가 어디 있지? 침대 밑을 봤어?'], hint: ['Yes, he did.', '응, 봤어.'],
    talk: 'did they ever lose something, where they found it. Practice in, on, under, behind.',
  }),
  book({
    num: '0106', icon: '🚲', level: 3, title: "Namukuru's bicycle", ko: '나무쿠루의 자전거', text: 'Munanga ASP teachers', art: 'Wiehan de Jager',
    pages: [
      ['Namukuru and her brother are ready for school.', '나무쿠루와 남동생은 학교 갈 준비가 됐어.'], ['Namukuru carries her brother on her bicycle.', '나무쿠루는 동생을 자전거에 태워.'],
      ['Their friends cheer for them as they ride into school.', '자전거를 타고 학교에 들어서자 친구들이 환호해.'], ["While they are in the classroom, a monkey arrives outside. The monkey rides away on Namukuru's bicycle!", '교실에 있는 동안 밖에 원숭이가 와. 원숭이가 나무쿠루의 자전거를 타고 가 버려!'],
      ['The children chase the monkey.', '아이들이 원숭이를 쫓아가.'], ['The monkey leaves the bicycle under a tree.', '원숭이가 나무 밑에 자전거를 두고 가.'],
      ['The monkey swims to an island in the middle of the lake. He climbs high into a tree.', '원숭이는 호수 가운데 섬으로 헤엄쳐 가. 나무 높이 올라가.'], ['The monkey waves goodbye! The children wave back. Namukuru has her bicycle again.', '원숭이가 손을 흔들어 인사해! 아이들도 손을 흔들어. 나무쿠루는 자전거를 되찾았어.'],
    ],
    opener: ['What a funny monkey! What did the monkey take? A ball or a bicycle?', '정말 웃긴 원숭이야! 원숭이가 뭘 가져갔어? 공이야, 자전거야?'], hint: ['A bicycle.', '자전거야.'],
    talk: 'can they ride a bicycle, how they go to school (never ask the school name).',
  }),
  book({
    num: '0174', icon: '🐜', level: 3, title: 'Who is big?', ko: '누가 클까?', text: 'Sara Saunders', art: 'Wiehan de Jager, blackmoondev.com, Karen Lilje',
    pages: [
      ['Ant looked at the little plants around him. "I am big!" he said.', '개미가 주위의 작은 풀들을 봤어. "나는 커!" 개미가 말했어.'], ['"No, Ant. You are not big," said Squirrel. "I am big!"', '"아니야, 개미야. 너는 크지 않아." 다람쥐가 말했어. "내가 커!"'],
      ['"No, Squirrel. You are not big," said Cat. "I am big!"', '"아니야, 다람쥐야. 너는 크지 않아." 고양이가 말했어. "내가 커!"'], ['"No, Cat. You are not big," said Hyena. "I am big!"', '"아니야, 고양이야. 너는 크지 않아." 하이에나가 말했어. "내가 커!"'],
      ['"No, Hyena. You are not big," said Rhinoceros. "I am big!"', '"아니야, 하이에나야. 너는 크지 않아." 코뿔소가 말했어. "내가 커!"'], ['"No, Rhinoceros. You are not big," said Elephant. "I am big!"', '"아니야, 코뿔소야. 너는 크지 않아." 코끼리가 말했어. "내가 커!"'],
      ['Then Elephant looked up at the sky. It was full of stars. "No, I am not big, either! All of us are small!"', '그때 코끼리가 하늘을 올려다봤어. 별이 가득했어. "아니, 나도 크지 않아! 우리 모두 작아!"'],
    ],
    opener: ['Who is bigger, the ant or the elephant?', '누가 더 커? 개미야, 코끼리야?'], hint: ['The elephant is bigger.', '코끼리가 더 커.'],
    talk: 'big and small things they know, what they see in the night sky.',
  }),
  book({
    num: '0350', icon: '🐭', level: 3, title: 'A house for Mouse', ko: '생쥐의 새 집', text: 'Michele Fry', art: 'Amy Uzzell',
    pages: [
      ['Mouse was looking for a new house.', '생쥐는 새 집을 찾고 있었어.'], ['This looks like a nice house.', '여기 좋은 집 같아.'],
      ['"You can come and sleep with me," said Puppy. "Thank you," said Mouse.', '"나랑 같이 자도 돼." 강아지가 말했어. "고마워." 생쥐가 말했어.'], ["That night, Mouse's dreams were bouncy and muddy.", '그날 밤 생쥐의 꿈은 통통 튀고 진흙투성이였어.'],
      ['"You can come and sleep with me," said Parrot. "Thank you," said Mouse.', '"나랑 같이 자도 돼." 앵무새가 말했어. "고마워." 생쥐가 말했어.'], ["That night, Mouse's dreams were noisy and wild.", '그날 밤 생쥐의 꿈은 시끄럽고 요란했어.'],
      ['"You can come and sleep with me," said Fish. "Thank you," said Mouse.', '"나랑 같이 자도 돼." 물고기가 말했어. "고마워." 생쥐가 말했어.'], ["That night, Mouse's dreams were cold and wet.", '그날 밤 생쥐의 꿈은 차갑고 축축했어.'],
      ['Mouse needed somewhere warm and dry.', '생쥐는 따뜻하고 보송한 곳이 필요했어.'], ['Mouse found a bookshelf nearby.', '생쥐는 가까이에서 책장을 찾았어.', 12],
      ['That night, Mouse had warm and cosy dreams. Good night, Mouse.', '그날 밤 생쥐는 따뜻하고 포근한 꿈을 꿨어. 잘 자, 생쥐야.', 13],
    ],
    opener: ["Mouse wants a new house! Was Fish's house warm or cold?", '생쥐는 새 집을 원해! 물고기네 집은 따뜻했어, 차가웠어?'], hint: ['It was cold.', '차가웠어.'],
    talk: 'what they dream about, a dream house they want (never ask for the address).',
  }),
  book({
    num: '0001', icon: '🧍', level: 3, title: 'A very tall man', ko: '키가 아주 큰 아저씨', text: 'Cornelius Gulere', art: 'Catherine Groenewald',
    pages: [
      ['His hoe was too short.', '아저씨의 괭이는 너무 짧았어.'], ['His doorway was too low.', '문은 너무 낮았어.'], ['His bed was too short.', '침대는 너무 짧았어.'],
      ['His bicycle was too short.', '자전거는 너무 작았어.'], ['This man was too tall!', '이 아저씨는 키가 너무 컸어!'], ['He made a very long hoe handle.', '아주 긴 괭이 자루를 만들었어.'],
      ['He made very high door frames.', '아주 높은 문틀을 만들었어.'], ['He made a very long bed.', '아주 긴 침대를 만들었어.'], ['He bought a very high bicycle.', '아주 높은 자전거를 샀어.'],
      ['He sat on a very high chair. He ate with a very long fork.', '아주 높은 의자에 앉았어. 아주 긴 포크로 먹었어.'], ['He left his house and lived in a big forest. He lived for many years.', '집을 떠나 큰 숲에서 살았어. 오래오래 살았어.'],
    ],
    opener: ['This man is so tall! Was his bed too short or too long?', '이 아저씨는 키가 정말 커! 침대가 너무 짧았어, 너무 길었어?'], hint: ['It was too short.', '너무 짧았어.'],
    talk: 'who is tall in their family, what they would do if they were very tall.',
  }),
];

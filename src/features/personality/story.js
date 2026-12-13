// "Halo's lost light": a short story the visitor plays through. Every choice nudges the
// Big Five traits a little; between scenes Halo asks quick "how much is this you?" items.
//
// Traits: O openness · C conscientiousness · E extraversion · A agreeableness ·
//         N emotional sensitivity (neuroticism)
//
// The quick items are from the International Personality Item Pool (ipip.ori.org), which
// is in the public domain: two per trait, one of them reverse-keyed (r: true). The Arabic
// versions are our own informal translations, so treat Arabic results as playful.
//
// This is for fun and self-reflection, not a psychological or hiring assessment.

export const TRAITS = ['O', 'C', 'E', 'A', 'N'];

export const TRAIT_NAMES = {
  en: { O: 'Openness', C: 'Conscientiousness', E: 'Extraversion', A: 'Agreeableness', N: 'Emotional sensitivity' },
  ar: { O: 'الانفتاح', C: 'الالتزام والتنظيم', E: 'الانبساط', A: 'الطيبة والتعاون', N: 'الحساسية العاطفية' },
};

// What the two ends of each bar mean.
export const TRAIT_ENDS = {
  en: {
    O: ['Practical', 'Imaginative'],
    C: ['Spontaneous', 'Organised'],
    E: ['Reserved', 'Outgoing'],
    A: ['Direct', 'Warm'],
    N: ['Calm', 'Sensitive'],
  },
  ar: {
    O: ['عملي', 'خيالي'],
    C: ['تلقائي', 'منظّم'],
    E: ['هادي', 'اجتماعي'],
    A: ['صريح', 'حنيّن'],
    N: ['رايق', 'حساس'],
  },
};

export const ITEMS = [
  { t: 'E', r: false, en: 'I am the life of the party.', ar: 'أنا اللي بعمل الجو في أي قعدة.' },
  { t: 'A', r: false, en: 'I sympathize with others’ feelings.', ar: 'بحس بمشاعر الناس اللي حواليا.' },
  { t: 'C', r: false, en: 'I get chores done right away.', ar: 'بخلّص المهام أول بأول.' },
  { t: 'N', r: false, en: 'I have frequent mood swings.', ar: 'مودي بيتقلب كتير.' },
  { t: 'O', r: false, en: 'I have a vivid imagination.', ar: 'خيالي واسع جدًا.' },
  { t: 'E', r: true, en: 'I don’t talk a lot.', ar: 'مش بتكلم كتير.' },
  { t: 'A', r: true, en: 'I am not interested in other people’s problems.', ar: 'مشاكل الناس مش بتفرق معايا.' },
  { t: 'C', r: true, en: 'I often forget to put things back in their proper place.', ar: 'كتير بنسى أرجّع الحاجات مكانها.' },
  { t: 'N', r: true, en: 'I am relaxed most of the time.', ar: 'أغلب الوقت ببقى رايق.' },
  { t: 'O', r: true, en: 'I am not interested in abstract ideas.', ar: 'الأفكار النظرية والمجردة مش بتشدني.' },
];

export const SCALE = {
  en: ['Not me', 'A little', 'Sort of', 'Mostly', 'So me'],
  ar: ['مش أنا خالص', 'شوية', 'نص نص', 'غالبًا', 'أنا بالظبط'],
};

// Each scene: Halo's mood, the text, choices with trait nudges (-1..1), and which quick
// items come after it (indexes into ITEMS).
export const SCENES = [
  {
    mood: 'curious',
    en: {
      title: 'The glowing door',
      text: 'My light got scattered across the Dark Forest, and I can’t find it alone. First stop: a door glowing in the middle of nowhere. The sign says “Nobody has ever opened this.”',
      ask: 'What do we do?',
    },
    ar: {
      title: 'الباب المنوّر',
      text: 'النور بتاعي اتفرتك في الغابة الضلمة، ومش هعرف ألاقيه لوحدي. أول محطة: باب منوّر في نص اللاشيء، ومكتوب عليه «محدش فتحني قبل كده».',
      ask: 'نعمل إيه؟',
    },
    choices: [
      { d: { O: 1, E: 0.4 }, en: 'Open it. Now.', ar: 'نفتحه. حالًا.' },
      { d: { C: 0.7, O: 0.4 }, en: 'Read the carvings around it first.', ar: 'نقرا النقوش اللي حواليه الأول.' },
      { d: { O: -0.8, C: 0.3 }, en: 'Take the path we know instead.', ar: 'ناخد الطريق اللي نعرفه أحسن.' },
      { d: { A: 0.5, N: 0.4 }, en: 'Ask you what you think.', ar: 'أسألك إنت رأيك إيه.' },
    ],
    after: [0, 1],
  },
  {
    mood: 'happy',
    en: {
      title: 'The firefly party',
      text: 'Behind the door: a hundred fireflies throwing a very loud party. One of them is holding a bit of my light. They wave us over.',
      ask: 'How do you get it back?',
    },
    ar: {
      title: 'حفلة اليراعات',
      text: 'ورا الباب: مية يراعة عاملين حفلة صوتها عالي جدًا، وواحدة منهم ماسكة حتة من نوري. بيشاوروا لنا ندخل.',
      ask: 'هترجّع النور إزاي؟',
    },
    choices: [
      { d: { E: 1, O: 0.3 }, en: 'Dance in and make friends with everyone.', ar: 'أدخل أرقص وأصاحب الكل.' },
      { d: { E: -0.5, A: 0.6 }, en: 'Find that one firefly and have a quiet chat.', ar: 'أدوّر على اليراعة دي وأتكلم معاها على جنب.' },
      { d: { E: -0.8 }, en: 'Watch from the edge until the moment is right.', ar: 'أتفرج من بعيد لحد ما ألاقي الوقت المناسب.' },
      { d: { C: 0.8, E: -0.3 }, en: 'Politely ask for it and keep moving. We have a mission.', ar: 'أطلبها بأدب ونكمّل. ورانا مهمة.' },
    ],
    after: [2, 3],
  },
  {
    mood: 'thinking',
    en: {
      title: 'The broken bridge',
      text: 'Next: a bridge over a deep ravine, with half its planks missing. My light is glowing on the other side.',
      ask: 'How do we cross?',
    },
    ar: {
      title: 'الكوبري المكسور',
      text: 'بعدها: كوبري فوق وادي عميق، ونص الألواح بتاعته واقعة. ونوري منوّر على الناحية التانية.',
      ask: 'هنعدّي إزاي؟',
    },
    choices: [
      { d: { C: 1, N: 0.2 }, en: 'Test every plank and plan each step.', ar: 'أجرّب كل لوح وأخطط كل خطوة.' },
      { d: { C: -0.7, N: -0.6, O: 0.3 }, en: 'Take a run-up and jump the gaps.', ar: 'آخد جري وأنط فوق الفراغات.' },
      { d: { O: 0.9 }, en: 'Build something new from the vines around us.', ar: 'نعمل حاجة جديدة من النباتات اللي حوالينا.' },
      { d: { A: 0.6, C: -0.3 }, en: 'Call out until someone comes to help.', ar: 'ننادي لحد ما حد ييجي يساعدنا.' },
    ],
    after: [4, 5],
  },
  {
    mood: 'curious',
    en: {
      title: 'The grumpy troll',
      text: 'A grumpy troll blocks the path. “Nobody passes without paying,” he growls, sitting on a pile of my light.',
      ask: 'Your move.',
    },
    ar: {
      title: 'الغول الزعلان',
      text: 'غول مكشّر قافل الطريق، وقاعد على كومة من نوري. بيزعق: «محدش هيعدّي من غير ما يدفع».',
      ask: 'هتعمل إيه؟',
    },
    choices: [
      { d: { A: 1 }, en: 'Share my snacks with him.', ar: 'أقسم معاه الأكل اللي معايا.' },
      { d: { A: -0.7, E: 0.5 }, en: 'Negotiate. Hard.', ar: 'أفاصل معاه. جامد.' },
      { d: { A: -0.6, O: 0.6 }, en: 'Outsmart him with a riddle.', ar: 'أغلبه بفزورة.' },
      { d: { A: 0.7, O: 0.4 }, en: 'Ask him why he’s so grumpy.', ar: 'أسأله ماله زعلان كده.' },
    ],
    after: [6, 7],
  },
  {
    mood: 'surprised',
    en: {
      title: 'The storm',
      text: 'Thunder. The sky turns black, the wind howls, and my fur stands on end. “I’m scared,” I whisper.',
      ask: 'What do you do?',
    },
    ar: {
      title: 'العاصفة',
      text: 'رعد. السما بقت سودا، والهوا بيصفّر، وفروي كله وقف. وطّيت صوتي وقلت: «أنا خايف».',
      ask: 'هتعمل إيه؟',
    },
    choices: [
      { d: { N: -1, E: 0.4 }, en: 'Crack a joke. It’s just weather.', ar: 'أقول نكتة. دي مجرد شتوية.' },
      { d: { N: 0.7, C: 0.5 }, en: 'Worry too, but keep us moving.', ar: 'أقلق أنا كمان، بس نكمّل مشي.' },
      { d: { A: 0.8, N: 0.4 }, en: 'Hug you and wait it out together.', ar: 'أحضنك ونستنى سوا لحد ما تعدّي.' },
      { d: { C: 0.6, O: 0.4, N: -0.5 }, en: 'Read the clouds to guess where it’s heading.', ar: 'أقرا السحاب وأخمّن هي رايحة فين.' },
    ],
    after: [8, 9],
  },
  {
    mood: 'happy',
    en: {
      title: 'The light comes home',
      text: 'We did it. All my light is back, brighter than before. And there’s some left over.',
      ask: 'What should I do with the extra light?',
    },
    ar: {
      title: 'النور رجع',
      text: 'عملناها! نوري كله رجع، وأقوى من الأول كمان. وفاضل منه حتة زيادة.',
      ask: 'أعمل إيه بالنور الزيادة؟',
    },
    choices: [
      { d: { E: 0.7, O: 0.5 }, en: 'Light up the whole forest. Party!', ar: 'ننوّر الغابة كلها. حفلة!' },
      { d: { A: 1 }, en: 'Give it to the fireflies and the troll.', ar: 'نديه لليراعات والغول.' },
      { d: { C: 0.7, N: 0.3 }, en: 'Keep it safe in a jar, just in case.', ar: 'نحطه في برطمان ونحافظ عليه، احتياطي.' },
      { d: { O: 1 }, en: 'Make something nobody has seen before.', ar: 'نعمل بيه حاجة محدش شافها قبل كده.' },
    ],
    after: [],
  },
];

// Free-text moments (optional): the AI reads these to explain the result in the visitor's
// own words. Shown after scenes 1 and 4 (indexes), and at the very end.
export const PROMPTS = {
  1: {
    en: 'Optional: what would you actually say to that firefly?',
    ar: 'اختياري: كنت هتقول إيه للّيراعة دي بجد؟',
  },
  4: {
    en: 'Optional: what usually calms you down when things get stormy?',
    ar: 'اختياري: إيه اللي بيهدّيك لما الدنيا تتلخبط؟',
  },
  5: {
    en: 'Last one, optional: one thing your friends always say about you?',
    ar: 'آخر سؤال، اختياري: إيه الحاجة اللي صحابك دايمًا بيقولوها عليك؟',
  },
};

export const UI = {
  en: {
    intro: 'Help Halo find its lost light. Six short scenes, a few quick questions, about 3 minutes. At the end you get your own Halo, shaped by your personality.',
    start: 'Start the quest',
    lang: 'Language',
    quick: 'Quick one · how much is this you?',
    skip: 'Skip',
    next: 'Next',
    write: 'Type your answer (or skip)…',
    reading: 'Reading your path…',
    yourHalo: 'Your Halo',
    teammate: 'As a teammate',
    strengths: 'Strengths',
    worksBest: 'You work best when',
    collaborate: 'Working with you',
    withNehal: 'You and Nehal',
    card: 'Get my Halo card',
    again: 'Play again',
    download: 'Download',
    share: 'Share',
    note: 'For fun and self-reflection, not a psychological or hiring assessment. Based on public-domain IPIP items and your choices; your answers are sent to the AI to write this, and nothing is stored.',
    error: 'Halo couldn’t read your path just now. Your scores are below; try again in a minute for the full write-up.',
    step: (i, n) => `Scene ${i} of ${n}`,
  },
  ar: {
    intro: 'ساعد Halo يلاقي نوره اللي ضاع. ست مشاهد قصيرة وكام سؤال سريع، حوالي ٣ دقايق. وفي الآخر هتاخد Halo بتاعك، متشكّل على شخصيتك.',
    start: 'يلا نبدأ',
    lang: 'اللغة',
    quick: 'سؤال سريع · ده شبهك قد إيه؟',
    skip: 'تخطّي',
    next: 'التالي',
    write: 'اكتب إجابتك (أو اتخطاها)…',
    reading: 'بقرا رحلتك…',
    yourHalo: 'الـ Halo بتاعك',
    teammate: 'وإنت في فريق',
    strengths: 'نقط قوتك',
    worksBest: 'بتشتغل أحسن لما',
    collaborate: 'إزاي تشتغل معاك',
    withNehal: 'إنت ونهال',
    card: 'هات كارت الـ Halo بتاعي',
    again: 'العب تاني',
    download: 'تحميل',
    share: 'شارك',
    note: 'للمتعة ومعرفة نفسك، مش تقييم نفسي ولا تقييم للتوظيف. معتمد على أسئلة IPIP المجانية واختياراتك؛ إجاباتك بتتبعت للـ AI عشان يكتب النتيجة، ومفيش حاجة بتتحفظ.',
    error: 'Halo مقدرش يقرا رحلتك دلوقتي. الأرقام بتاعتك تحت؛ جرّب تاني كمان دقيقة عشان تاخد الوصف كامل.',
    step: (i, n) => `مشهد ${i} من ${n}`,
  },
};

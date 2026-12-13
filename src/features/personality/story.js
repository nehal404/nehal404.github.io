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
  ar: { O: 'الخيال والفضول', C: 'التنظيم', E: 'الاجتماعية', A: 'الطيبة', N: 'الحساسية' },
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
    C: ['على راحته', 'منظّم'],
    E: ['بيحب الهدوء', 'اجتماعي'],
    A: ['دُغري', 'حنيّن'],
    N: ['رايق', 'حسّاس'],
  },
};

export const ITEMS = [
  { t: 'E', r: false, en: 'I am the life of the party.', ar: 'أنا اللي بعمل الجو في أي قعدة.' },
  { t: 'A', r: false, en: 'I sympathize with others’ feelings.', ar: 'بحس بالناس اللي حواليا بسرعة.' },
  { t: 'C', r: false, en: 'I get chores done right away.', ar: 'بخلّص اللي ورايا أول بأول.' },
  { t: 'N', r: false, en: 'I have frequent mood swings.', ar: 'مودي بيتقلب كتير.' },
  { t: 'O', r: false, en: 'I have a vivid imagination.', ar: 'خيالي واسع جدًا.' },
  { t: 'E', r: true, en: 'I don’t talk a lot.', ar: 'أنا مش بتاع كلام كتير.' },
  { t: 'A', r: true, en: 'I am not interested in other people’s problems.', ar: 'مشاكل الناس مش بتفرق معايا قوي.' },
  { t: 'C', r: true, en: 'I often forget to put things back in their proper place.', ar: 'ساعات كتير بنسى أرجّع الحاجة مكانها.' },
  { t: 'N', r: true, en: 'I am relaxed most of the time.', ar: 'أغلب الوقت بكون رايق ومروّق.' },
  { t: 'O', r: true, en: 'I am not interested in abstract ideas.', ar: 'الكلام الفلسفي والأفكار النظري مش بيشدّني.' },
];

export const SCALE = {
  en: ['Not me', 'A little', 'Sort of', 'Mostly', 'So me'],
  ar: ['لأ خالص', 'شوية', 'نص نص', 'آه غالبًا', 'ده أنا بالظبط'],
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
      text: 'يا لهوي… نوري اتبعتر في الغابة الضلمة، ومش هعرف ألمّه لوحدي. بُص هناك! باب منوّر واقف في حتة فاضية، ومكتوب عليه: «محدش فتحني قبل كده».',
      ask: 'هنعمل إيه بقى؟',
    },
    choices: [
      { d: { O: 1, E: 0.4 }, en: 'Open it. Now.', ar: 'نفتحه علطول، يلا.' },
      { d: { C: 0.7, O: 0.4 }, en: 'Read the carvings around it first.', ar: 'استنى، نقرا الكلام اللي محفور عليه الأول.' },
      { d: { O: -0.8, C: 0.3 }, en: 'Take the path we know instead.', ar: 'لأ يا عم، خلّينا في الطريق اللي نعرفه.' },
      { d: { A: 0.5, N: 0.4 }, en: 'Ask you what you think.', ar: 'أسألك إنت: شايف إيه؟' },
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
      text: 'ورا الباب لقينا ميت يراعة عاملين حفلة والدوشة واصلة للسما. وواحدة فيهم ماسكة حتة من نوري! وكلهم بيشاورولنا: تعالوا… تعالوا.',
      ask: 'هنرجّع النور إزاي؟',
    },
    choices: [
      { d: { E: 1, O: 0.3 }, en: 'Dance in and make friends with everyone.', ar: 'أدخل أرقص وأتصاحب على الكل.' },
      { d: { E: -0.5, A: 0.6 }, en: 'Find that one firefly and have a quiet chat.', ar: 'أدوّر على اليراعة دي وأدردش معاها على جنب.' },
      { d: { E: -0.8 }, en: 'Watch from the edge until the moment is right.', ar: 'أقف على جنب لحد ما ألاقي اللحظة المناسبة.' },
      { d: { C: 0.8, E: -0.3 }, en: 'Politely ask for it and keep moving. We have a mission.', ar: 'أطلبه منها بذوق ونمشي، ورانا مشوار.' },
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
      text: 'بعدها وصلنا لكوبري فوق وادي عميق، ونص خشبه واقع. ونوري بيلمع على الناحية التانية.',
      ask: 'هنعدّي إزاي؟',
    },
    choices: [
      { d: { C: 1, N: 0.2 }, en: 'Test every plank and plan each step.', ar: 'أجرّب كل خشبة قبل ما أدوس عليها، خطوة خطوة.' },
      { d: { C: -0.7, N: -0.6, O: 0.3 }, en: 'Take a run-up and jump the gaps.', ar: 'آخد جري وأنط، وربنا يستر.' },
      { d: { O: 0.9 }, en: 'Build something new from the vines around us.', ar: 'نعمل حاجة جديدة من الحشايش اللي حوالينا.' },
      { d: { A: 0.6, C: -0.3 }, en: 'Call out until someone comes to help.', ar: 'نزعّق لحد ما حد ييجي يلحقنا.' },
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
      title: 'الغول المكشّر',
      text: 'غول مكشّر قاعد على كومة من نوري وقافل الطريق، وبيزعق: «محدش هيعدّي غير لما يدفع!»',
      ask: 'هتتصرف إزاي؟',
    },
    choices: [
      { d: { A: 1 }, en: 'Share my snacks with him.', ar: 'أقسم معاه الساندوتشات اللي معايا.' },
      { d: { A: -0.7, E: 0.5 }, en: 'Negotiate. Hard.', ar: 'أفاصل معاه لحد آخر قرش.' },
      { d: { A: -0.6, O: 0.6 }, en: 'Outsmart him with a riddle.', ar: 'أغلبه بفزّورة.' },
      { d: { A: 0.7, O: 0.4 }, en: 'Ask him why he’s so grumpy.', ar: 'أسأله: مالك يا عم، زعلان ليه كده؟' },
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
      text: 'فجأة الدنيا رعدت، والسما بقت سودا، والهوا بيصفّر، وفروي كله وقف. قلتلك بصوت واطي: «أنا خايف».',
      ask: 'هتعمل إيه؟',
    },
    choices: [
      { d: { N: -1, E: 0.4 }, en: 'Crack a joke. It’s just weather.', ar: 'أهزّر شوية، دي حبة مطرة.' },
      { d: { N: 0.7, C: 0.5 }, en: 'Worry too, but keep us moving.', ar: 'أقلق أنا كمان، بس نكمّل ماشيين.' },
      { d: { A: 0.8, N: 0.4 }, en: 'Hug you and wait it out together.', ar: 'أحضنك ونستنى سوا لحد ما تعدّي.' },
      { d: { C: 0.6, O: 0.4, N: -0.5 }, en: 'Read the clouds to guess where it’s heading.', ar: 'أبص للسحاب وأحاول أعرف هي رايحة على فين.' },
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
      text: 'عملناها! نوري رجع كله، وأحلى من الأول كمان. وفاضل منه حتة زيادة.',
      ask: 'أعمل إيه في الحتة الزيادة دي؟',
    },
    choices: [
      { d: { E: 0.7, O: 0.5 }, en: 'Light up the whole forest. Party!', ar: 'ننوّر الغابة كلها ونقلبها فرح!' },
      { d: { A: 1 }, en: 'Give it to the fireflies and the troll.', ar: 'نديها لليراعات وللغول.' },
      { d: { C: 0.7, N: 0.3 }, en: 'Keep it safe in a jar, just in case.', ar: 'نشيلها في برطمان، يمكن نحتاجها.' },
      { d: { O: 1 }, en: 'Make something nobody has seen before.', ar: 'نعمل بيها حاجة محدش شافها قبل كده.' },
    ],
    after: [],
  },
];

// Free-text moments (optional): the AI reads these to explain the result in the visitor's
// own words. Shown after scenes 1 and 4 (indexes), and at the very end.
export const PROMPTS = {
  1: {
    en: 'Optional: what would you actually say to that firefly?',
    ar: 'لو حابب: كنت هتقولها إيه بجد؟',
  },
  4: {
    en: 'Optional: what usually calms you down when things get stormy?',
    ar: 'لو حابب: إيه اللي بيهدّيك لما الدنيا تتقلب عليك؟',
  },
  5: {
    en: 'Last one, optional: one thing your friends always say about you?',
    ar: 'آخر سؤال، ولو حابب: صحابك دايمًا بيقولوا عليك إيه؟',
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
    intro: 'Halo نوره ضاع ومحتاجك تساعده يلاقيه. ست مشاهد قصيرة وكام سؤال على السريع، حوالي ٣ دقايق. وفي الآخر هيطلعلك Halo شبهك إنت بالظبط.',
    start: 'يلا بينا',
    lang: 'اللغة',
    quick: 'سؤال على السريع · ده شبهك؟',
    skip: 'عدّي',
    next: 'كمّل',
    write: 'اكتب اللي في بالك (أو عدّي)…',
    reading: 'Halo بيقرا رحلتك…',
    yourHalo: 'الـ Halo بتاعك',
    teammate: 'وإنت شغّال في فريق',
    strengths: 'إيه اللي بيميّزك',
    worksBest: 'بتطلّع أحسن ما عندك لما',
    collaborate: 'إزاي الناس تشتغل معاك',
    withNehal: 'إنت ونهال',
    card: 'هات الكارت بتاعي',
    again: 'ألعب تاني',
    download: 'نزّله',
    share: 'شيّره',
    note: 'دي لعبة للتسلية وعشان تعرف نفسك أكتر، مش اختبار نفسي ولا تقييم للشغل. معمولة بأسئلة IPIP المفتوحة للكل واختياراتك في القصة. إجاباتك بتروح للـ AI عشان يكتب النتيجة بس، ومش بنحتفظ بأي حاجة.',
    error: 'Halo معرفش يقرا رحلتك دلوقتي. النتايج بتاعتك تحت، جرّب كمان دقيقة عشان تاخد الوصف كامل.',
    step: (i, n) => `مشهد ${i} من ${n}`,
  },
};

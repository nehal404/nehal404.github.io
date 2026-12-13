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

// What happens after each choice: REACTIONS[scene][choice]. The 3D world plays a different
// animation for every one (world3d.js), Halo reacts with `mood` and a body move (`halo`), and the
// outcome is told in the caption before the visitor presses Next.
export const REACTIONS = [
  [
    { mood: 'happy', halo: 'hop', en: 'You yank the door open and light pours out like a wave! I tumble through after you, giggling.', ar: 'شدّيت الباب مرة واحدة، والنور طلع زي الموج! وأنا اتكعبلت وراك وأنا بضحك.' },
    { mood: 'thinking', halo: 'lean', en: 'We trace the carvings together. They light up one by one… it’s a riddle, and you solve it. The door opens all by itself.', ar: 'قعدنا نقرا النقش حرف حرف، وكل حرف بينوّر لوحده… طلعت فزّورة وإنت حليتها، والباب اتفتح لوحده.' },
    { mood: 'shy', halo: 'turn', en: 'We turn back to the old path. Behind us the door sighs… and rolls a little piece of my light out from under it, just for us.', ar: 'رجعنا للطريق القديم. والباب ورانا اتنهّد… وزقّلنا حتة نور صغيرة من تحته، علشاننا إحنا بس.' },
    { mood: 'thinking', halo: 'hesitate', en: 'Me? Hmm… I float closer, back away, peek… okay, okay. I knock very gently, and it creaks open.', ar: 'أنا؟ امم… قرّبت، ورجعت، وبصّيت… خلاص ماشي. خبّطت خبطة صغيرة خالص، والباب زيّق واتفتح.' },
  ],
  [
    { mood: 'happy', halo: 'bounce', en: 'You dive in and the whole party cheers! The fireflies spin around you into a ring of light and drop my piece right in your hands.', ar: 'نزلت ترقص والحفلة كلها هلّلت! اليراعات لفّت حواليك لحد ما عملت دايرة نور، ورمت حتتي في إيدك.' },
    { mood: 'shy', halo: 'lean', en: 'You find her by the mushrooms. She’s shy too. You talk for a while, and she gives my light back with a tiny bow.', ar: 'لقيتها قاعدة جنب عيش الغراب، وطلعت مكسوفة زيك. دردشتوا شوية، ورجّعتلنا النور وهي بتنحني انحناءة صغيرة.' },
    { mood: 'curious', halo: 'peek', en: 'We wait in the shadows. When the music slows down, the firefly drifts over on her own. Patience pays.', ar: 'استنينا في الضلمة. ولما المزيكا هديت، اليراعة جت لوحدها. الصبر حلو برضه.' },
    { mood: 'happy', halo: 'nod', en: 'You ask nicely, she hands it over, and we’re out before the next song. Efficient!', ar: 'طلبتها بذوق، اديتهالك، وخرجنا قبل الأغنية اللي بعدها. سريع ومحترم!' },
  ],
  [
    { mood: 'thinking', halo: 'tiptoe', en: 'Step… tap… step. You test every plank, and the safe ones glow under your feet. We cross without a wobble.', ar: 'خطوة… خبطة… خطوة. جرّبت كل خشبة، واللي سليمة كانت بتنوّر تحت رجلك. وعدّينا من غير ما نتهز.' },
    { mood: 'surprised', halo: 'jump', en: 'Three, two, one… JUMP! We fly over the gaps (I screamed a little) and land in a heap on the other side.', ar: 'تلاتة، اتنين، واحد… نط! طرنا فوق الفراغات (أنا صرخت شوية) ووقعنا فوق بعض على الناحية التانية.' },
    { mood: 'happy', halo: 'swing', en: 'You weave the vines into a glowing rope swing. Wheee! We swing straight across.', ar: 'ضفّرت الحشايش وعملت منها مرجيحة منوّرة. ويييي! اتمرجحنا لحد الناحية التانية.' },
    { mood: 'surprised', halo: 'hop', en: 'You shout for help, and an owl swoops down. “Hop on,” it hoots, and flies us over.', ar: 'زعّقت، وبومة نزلت من فوق: «اركبوا»، وطارت بينا للناحية التانية.' },
  ],
  [
    { mood: 'happy', halo: 'bounce', en: 'He sniffs the sandwich… takes a bite… and smiles for the first time in a hundred years. He gives us the whole pile.', ar: 'شمّ الساندوتش… قضم حتة… وضحك لأول مرة من مية سنة. وادّانا الكومة كلها.' },
    { mood: 'curious', halo: 'nod', en: 'You haggle like a pro. He grumbles, he sighs… then laughs: “Fine! Half now, half when you visit again.”', ar: 'فاصلت معاه فصال محترفين. اتنرفز، واتنهّد… وبعدين ضحك: «خلاص! نص دلوقتي، والنص لما تيجي تزورني تاني».' },
    { mood: 'thinking', halo: 'lean', en: '“What has roots nobody sees?” He scratches his head… and his head… and gives up. The light is ours.', ar: '«إيه اللي ليه جدور ومحدش شايفها؟» هرش في دماغه… وهرش تاني… واستسلم. النور بقى بتاعنا.' },
    { mood: 'shy', halo: 'squeeze', en: 'His lip wobbles. “Nobody ever asks.” He’s been lonely. You listen, and he hands over the light with a huge hug.', ar: 'شفايفه ارتعشت: «محدش بيسأل عليا». طلع وحيد. سمعته للآخر، وادّالنا النور مع حضن كبير.' },
  ],
  [
    { mood: 'happy', halo: 'bounce', en: 'You tell a terrible joke. I laugh so hard my fur glows, the clouds glow too… and the rain stops.', ar: 'قلت نكتة بايخة جدًا. ضحكت لحد ما فروي نوّر، والسحاب كمان نوّر… والمطر وقف.' },
    { mood: 'thinking', halo: 'tiptoe', en: 'We hold hands and keep walking through the rain, one step at a time, until we find a dry cave with light inside.', ar: 'مسكنا إيدين بعض وكمّلنا تحت المطر، خطوة خطوة، لحد ما لقينا كهف ناشف وجواه نور.' },
    { mood: 'shy', halo: 'squeeze', en: 'You hug me tight. The thunder gets quieter and quieter… and when we look up, the stars are back.', ar: 'حضنتني جامد. والرعد بقى يوطى ويوطى… ولما بصّينا فوق، النجوم كانت رجعت.' },
    { mood: 'curious', halo: 'peek', en: 'You watch the clouds and point: “It’s heading east.” We step west, and the storm rolls right past us.', ar: 'بصّيت للسحاب وشاورت: «رايحة ناحية الشرق». مشينا ناحية الغرب، والعاصفة عدّت من جنبنا.' },
  ],
  [
    { mood: 'happy', halo: 'bounce', en: 'We throw the light into the sky and it bursts into fireworks over the whole forest!', ar: 'رمينا النور في السما واتفرقع صواريخ فوق الغابة كلها!' },
    { mood: 'shy', halo: 'nod', en: 'A bit for the fireflies, a bit for the troll. The whole forest glows a little warmer.', ar: 'حتة لليراعات، وحتة للغول. والغابة كلها بقت أدفى شوية.' },
    { mood: 'happy', halo: 'squeeze', en: 'We tuck it into a little jar. It hums softly next to me, like a night light.', ar: 'حطيناها في برطمان صغير. وبقت بتزنّ بهدوء جنبي، زي لمبة النوم.' },
    { mood: 'surprised', halo: 'jump', en: 'You shape it into a brand-new star and hang it in the sky. It never existed before. Now it’s ours.', ar: 'شكّلتها نجمة جديدة خالص وعلّقتها في السما. عمرها ما كانت موجودة. ودلوقتي بقت بتاعتنا.' },
  ],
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

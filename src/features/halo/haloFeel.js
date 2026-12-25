/**
 * What Halo feels about what is being said in the chat, in English and Egyptian Arabic. Plain
 * word matching: it costs nothing and only picks a face and a passing thought, never an answer.
 *
 * feelMessage(text) → { mood, line, gesture } | null    for what the visitor sends
 * feelAnswer(text)  → mood | null                       for what Halo has just said
 */
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const isArabic = (s) => /[\u0600-\u06ff]/.test(s);
// Arabic spelled many ways: alef and yeh forms are folded before matching.
const fold = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064b-\u0652]/g, '');

// The first one that matches wins, so the more specific feelings come first.
const FEELINGS = [
  {
    when: /\b(you('re| are|r)? (so |really |very |just )?(stupid|dumb|useless|ugly|annoying|bad|boring|trash)|hate you|shut up|you suck|idiot)\b|غبي|حمار|اسكت|بكرهك|انت (وحش|زفت|رخم|ممل)/,
    mood: 'sad',
    en: ['Ouch. Right in the fur.', 'I’m going to pretend I didn’t read that.', '…okay. That one hurt.'],
    ar: ['آه. في الفرو على طول.', 'هعمل نفسي ماشفتش دي.', '…ماشي. دي وجعت.'],
  },
  {
    when: /\b(sorry|my bad|apologi[sz]e)\b|(^|\s)(اسف|اسفه|معلش|سوري|حقك عليا)/,
    mood: 'plead',
    en: ['Okay. We’re good.', 'Forgiven. Mostly.'],
    ar: ['خلاص، صافي يا لبن.', 'مسامحك. تقريبًا.'],
  },
  {
    when: /\b(love (you|u|this|it|halo)|you('re| are) (so |really |very )?(cute|adorable|amazing|awesome|sweet|the best|funny|smart|great|cool)|so cute|adorable)\b|بحبك|انت (قمر|عسل|جميل|تحفه|لذيذ|شاطر|حلو)|كيوت|يا قمر|يا عسل/,
    mood: 'love',
    en: ['Stop it. (Don’t stop it.)', 'I’m going to need a minute.', 'Saying that to a ball of light? Bold. Keep going.'],
    ar: ['بس بقى. (لأ كمّل.)', 'استنى آخد نفسي.', 'كلامك بيخلي الفرو ينوّر.'],
  },
  {
    when: /\b(ha(ha)+h?|lol|lmao|rofl)\b|😂|🤣|ه{3,}/,
    mood: 'joy',
    en: ['Hahaha! Wait, what are we laughing at?', 'You’re trouble. I like it.'],
    ar: ['ههههه! استنى، بنضحك على إيه؟', 'إنت مصيبة. عجبتني.'],
  },
  {
    when: /\b(joke|make me laugh|something funny)\b|نكته|ضحكني/,
    mood: 'giggle',
    en: ['Oh, I’ve been waiting for this.'],
    ar: ['أيوه بقى. مستني السؤال ده من زمان.'],
  },
  {
    when: /\b(i'?m (so |very |really )?(sad|tired|exhausted|stressed|depressed|lonely)|bad day|rough day)\b|زعلان|تعبان|مخنوق|يوم (وحش|صعب)|مضايق/,
    mood: 'plead',
    en: ['Oh no. Come here. Pet me, it helps.', 'Rough day? I’ll be extra fluffy.'],
    ar: ['لأ لأ. تعالى، حسّس على الفرو، بيريّح.', 'يوم صعب؟ هبقى فلافي زيادة عشانك.'],
  },
  {
    when: /\b(salary|how much does she (make|earn)|phone number|her (age|birthday|address|number)|how old is (she|nehal)|is she (single|married))\b|مرتب|رقم(ها| تليفون)|عندها كام سنه|متجوزه|عنوانها|عيد ميلادها/,
    mood: 'shush',
    en: ['Shh. That one’s hers to tell.', 'My lips are zipped. I drew them that way.'],
    ar: ['ششش. دي هي اللي تقولها.', 'بقي مقفول بسوستة.'],
  },
  {
    when: /\b(we('re| are) hiring|i('m| am) hiring|hire (her|nehal)|job (offer|description)|vacancy|recruit(er|ing)|open position|looking for (a|an) .{0,40}(engineer|developer))\b|عايز(ين)? (نشغل|اوظف|نوظف)|وظيفه|عندنا شغل|فرصه عمل/,
    mood: 'starstruck',
    en: ['A job?! For Nehal?! Let me fix my fur.', 'Say no more. Actually, say more.'],
    ar: ['شغل؟! لنهال؟! استنى أظبط الفرو.', 'متكملش. لأ كمّل كمّل.'],
  },
  {
    when: /\b(interview me|mock interview)\b|اعملي? انترفيو|مقابله تجريبيه/,
    mood: 'salute',
    en: ['Yes, sir. Interview mode.'],
    ar: ['تمام يا فندم. وضع الانترفيو.'],
  },
  {
    when: /\b(are you (real|human|alive|a (bot|robot|person)|an ai|ai)|who are you|what are you)\b|انت (حقيقي|بني ادم|روبوت|بوت|مين|ايه)/,
    mood: 'flushed',
    en: ['Me? You’re asking about ME?', 'Oh! Nobody ever asks about me.'],
    ar: ['أنا؟ بتسأل عني أنا؟', 'يااه! محدش بيسأل عليّا.'],
  },
  {
    when: /\b(thanks|thank you|thx|appreciate it)\b|شكرا|متشكر|تسلم|ميرسي/,
    mood: 'wink',
    en: ['Anytime. I live here.', 'My pleasure. Literally, I glow.'],
    ar: ['في أي وقت. أنا ساكن هنا.', 'العفو. ده أنا بنوّر لوحدي.'],
  },
  {
    when: /\b(good ?bye|bye|see (you|ya)|good night|gotta go)\b|(^|\s)(باي|مع السلامه|تصبح علي خير|سلام)(\s|$|[.!])/,
    mood: 'worried',
    gesture: 'wave',
    en: ['Already? Okay. I’ll keep the light on.', 'Bye! Tell your friends I’m fluffy.'],
    ar: ['بدري كده؟ ماشي. هسيب النور والع.', 'سلام! قول لصحابك إني فلافي.'],
  },
  {
    when: /^\s*(hi+|hey+|hello+|yo|good (morning|evening|afternoon))\b|السلام عليكم|(^|\s)(اهلا|هاي|ازيك|عامل ايه|صباح الخير|مساء الخير)/,
    mood: 'happy',
    gesture: 'wave',
    en: ['Oh! A person! Hi!', 'Hello hello!'],
    ar: ['إيه ده! حد جه! أهلًا!', 'أهلًا أهلًا!'],
  },
  {
    when: /\b(wow|omg|no way|incredible|mind ?blown)\b|يا نهار|مش معقول|واو/,
    mood: 'mindblown',
    en: ['I KNOW, right?'],
    ar: ['شفت بقى؟!'],
  },
  {
    when: /\b(boring|whatever|meh)\b|ممل/,
    mood: 'eyeroll',
    en: ['Tough crowd.'],
    ar: ['جمهور صعب.'],
  },
];

export function feelMessage(text) {
  const t = fold(String(text || '').slice(0, 600));
  const f = FEELINGS.find((x) => x.when.test(t));
  return f ? { mood: f.mood, gesture: f.gesture, line: pick(isArabic(t) ? f.ar : f.en) } : null;
}

const TOPICS = [
  [/don't know|do not know|not sure|can't (say|share)|isn't something|مش عارف|معنديش (معلومه|تفاصيل)/, 'worried'],
  [/prime minister|1st place|first place|won|award|gold|رئيس الوزراء|المركز الاول|جايزه|جوايز|كسبت/, 'proud'],
  [/algae|oxygreen|طحالب/, 'love'],
  [/accuracy|model|yolo|pytorch|tensorflow|dataset|algorithm|دقه|موديل|خوارزم/, 'nerd'],
  [/automat|workflow|n8n|اوتوميشن/, 'sly'],
  [/hahaha|joke|نكته|ههه/, 'laugh'],
];
export function feelAnswer(text) {
  const t = fold(String(text || ''));
  return TOPICS.find(([re]) => re.test(t))?.[1] || null;
}

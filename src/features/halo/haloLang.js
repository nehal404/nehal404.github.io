/**
 * The language Halo speaks: English, or Egyptian Arabic. He asks once; whoever doesn't answer
 * gets English. Writing to him in the other language in the chat switches him over. The page
 * itself stays in English.
 *
 *   lang()          'en' | 'ar'
 *   setLang(l)      remembers it and tells everyone (onLang)
 *   t(text)         his fixed sentences in the current language
 */
import { count } from '../../shared/visits.js';
const KEY = 'halo-lang';
let current = null;
try {
  current = localStorage.getItem(KEY);
} catch { /* storage blocked: it lasts for this page */ }
const chosen = () => current === 'ar' || current === 'en';
const watchers = new Set();

export const lang = () => (current === 'ar' ? 'ar' : 'en');
export const langChosen = chosen;
export function setLang(l) {
  if (l === current) return;
  current = l === 'ar' ? 'ar' : 'en';
  try {
    localStorage.setItem(KEY, current);
  } catch { /* see above */ }
  count('halo_language', { halo_language: current === 'ar' ? 'Arabic' : 'English' });
  watchers.forEach((fn) => fn(current));
}
export function onLang(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}
/** The language something was written in, or null when it can't tell ("ok", "😂", "123"). */
export function langOf(text) {
  if (/[\u0621-\u064a]{2}/.test(text)) return 'ar';
  return (text.match(/[a-z]{2,}/gi) || []).length >= 2 || /^\s*(hi|hello|hey|thanks)\b/i.test(text) ? 'en' : null;
}
export const t = (text) => (lang() === 'ar' && AR[text]) || text;

const AR = {
  // ---- the guide ----
  'That’s Nehal. Nine awards, 451K records processed, and a lot of automations.': 'دي نهال. 9 جوايز، و451 ألف سجل اتعالجوا، وأوتوميشن كتير.',
  'Every project here has a live demo. Open one and play!': 'كل مشروع هنا فيه ديمو شغال. افتح واحد والعب!',
  'She was on national TV! Want to see?': 'طلعت في التليفزيون! تحب تشوف؟',
  'She was on national TV! Hold on, I’ll turn it on for you.': 'طلعت في التليفزيون! استنى، هشغّلهولك.',
  'Hold on, I’ll turn it on for you.': 'استنى، أنا هشغّلهولك.',
  'Look at this one. It prints MEAT!': 'بص دي. دي بتطبع لحمة!',
  'Press the TV!': 'دوس على التليفزيون!',
  'It prints meat!': 'دي بتطبع لحمة!',
  Print: 'اطبع',
  'Scroll slowly: the light follows her path from the lab to automation.': 'انزل بالراحة: النور ماشي على طريقها من المعمل للأوتوميشن.',
  'Click any light on the lake to see which projects used that tool.': 'دوس على أي نور في البحيرة وشوف استخدمت الأداة دي فين.',
  'Her day job! Run the demo and watch a workflow go step by step.': 'ده شغلها اليومي! شغّل الديمو واتفرج على الخطوات واحدة واحدة.',
  'Meta! Type a word into the demo and it turns into particles.': 'الموقع جوه الموقع! اكتب كلمة في الديمو وهتبقى نقط نور.',
  'Score the candidates yourself, or switch to “Get interviewed” and let me interview you!': 'قيّم المتقدمين بنفسك، أو روح على “Get interviewed” وأنا أعملك الانترفيو!',
  'This is Nehal: an AI Automation Engineer who started out in biotech labs.': 'دي نهال: مهندسة AI Automation، وبدأت من معامل البيوتكنولوجي.',
  'Her automation studio: tell me a task you do by hand and I’ll draw its automation on this chalkboard. Try it after the tour!': 'استوديو الأوتوميشن: قولّي على حاجة بتعملها بإيدك وأنا أرسملك الأوتوميشن بتاعها على السبورة. جرّبه بعد الجولة!',
  'Her current work: automations and AI agents that take whole processes off people’s hands.': 'شغلها دلوقتي: أوتوميشن وAI agents بيشيلوا شغل كامل من على الناس.',
  'A hiring platform she built: it reads CVs, scores them with an explainable formula and interviews candidates.': 'منصة توظيف عملتها: بتقرا الـCV، وتقيّمه بطريقة واضحة، وتعمل انترفيو للمتقدمين.',
  'Her cabinet. Flip… hello, Prime Minister!': 'الكابينت بتاعتها. نقلب… أهلًا يا سيادة رئيس الوزراء!',
  'Her path: MSA & Greenwich, an AI diploma at Zewail City, now a master’s at AUC.': 'طريقها: MSA وجرينتش، ودبلومة AI في زويل، ودلوقتي ماجستير في الـAUC.',
  '38 tools, from n8n and LangChain to YOLO11. Each light links to where she used it.': '38 أداة، من n8n وLangChain لحد YOLO11. كل نور بيوريك استخدمتها فين.',
  'Pick up where we left off?': 'نكمّل من مكان ما وقفنا؟',
  'Resume tour': 'كمّل الجولة',
  'End it': 'كفاية كده',
  'What can I do for you?': 'أقدر أعملك إيه؟',
  'Hi! What can I do for you?': 'أهلًا! أقدر أعملك إيه؟',
  'You rang?': 'ناديت عليّا؟',
  'Hello hello!': 'أهلًا أهلًا!',
  'Tour again': 'الجولة تاني',
  'Quick tour': 'جولة سريعة',
  'Ask me something': 'اسألني حاجة',
  'Automate my task': 'أتمت شغلانة ليّا',
  'Interview me': 'اعملي انترفيو',
  'One-page summary': 'ملخص في صفحة',
  'Halo stickers': 'ستيكرز هالو',
  Hide: 'استخبى',
  'Say cheese! Drawing my best faces…': 'اضحك للصورة! برسم أحلى وشوشي…',
  Finish: 'خلصنا',
  Next: 'اللي بعده',
  Stop: 'كفاية',
  Tour: 'الجولة',
  'Okay, you drive! Boop me to pick the tour back up.': 'ماشي، سوق إنت! دوس عليّا لو عايز نكمّل الجولة.',
  'No problem. I’m right here if you need me.': 'ولا يهمك. أنا هنا لو احتجتني.',
  'That’s the tour! Want to see how she fits your role, or let me interview you?': 'خلصت الجولة! تحب تشوف هي مناسبة لوظيفة عندك، ولا أعملك انترفيو؟',
  'Check a role': 'شوف وظيفة',
  'Is Nehal a fit for this role? ': 'نهال مناسبة للوظيفة دي؟ ',
  'Keep exploring': 'هكمّل لوحدي',
  'Want a quick tour of Nehal’s work?': 'تاخد جولة سريعة في شغل نهال؟',
  'Show me': 'وريني',
  'I’ll explore': 'هتفرج لوحدي',
  'Have fun! Boop me anytime.': 'انبسط! دوس عليّا في أي وقت.',
  'Welcome back!': 'نوّرت تاني!',
  'Welcome back! Boop me if you want anything.': 'نوّرت تاني! دوس عليّا لو عايز حاجة.',
  'Ta-da! I’m Halo, made of Nehal’s light. Want a quick tour of her best work?': 'تاااا! أنا هالو، معمول من نور نهال. تاخد جولة سريعة في أحلى شغلها؟',
  'Hi, I’m Halo! Want a quick tour of Nehal’s best work?': 'أهلًا، أنا هالو! تاخد جولة سريعة في أحلى شغل نهال؟',
  'Evaluating Nehal? I can put her on one page for you, tailored to your role if you like.': 'بتفكر في نهال لوظيفة؟ أقدر أحطهالك في صفحة واحدة، وعلى مقاس الوظيفة لو تحب.',
  'Not now': 'مش دلوقتي',
  'Still exploring? I can show you the highlights.': 'لسه بتتفرج؟ أقدر أوريك أهم الحاجات.',
  'Say hi to her on LinkedIn!': 'سلّم عليها على LinkedIn!',
  'Her code lives there. Go peek!': 'الكود بتاعها ساكن هناك. بص عليه!',
  'Write to her. She reads every email.': 'ابعتلها. بتقرا كل إيميل.',
  'Boo!': 'بخ!',
  'Hi!': 'أهلًا!',
  'Found me!': 'لقيتني!',
  'Peekaboo!': 'بيكابوو!',
  'Shh, I’m hiding.': 'ششش، مستخبي.',
  'I’m getting dusty… Blow it off?': 'التراب غطّاني… تنفخه؟',
  'Blow (uses your mic)': 'انفخ (بالمايك)',
  'Pet it off': 'امسحه بإيدك',
  'Shake it off': 'نفّضه',
  'Stroke my fur!': 'حسّس على الفرو!',
  'Wiggle your cursor over me, fast!': 'حرّك الماوس عليّا بسرعة!',
  'Blow on your microphone!': 'انفخ في المايك!',
  'Couldn’t hear you. Wiggle your cursor over me instead!': 'ماسمعتكش. حرّك الماوس عليّا بداله!',
  'Couldn’t hear you. Stroke my fur instead!': 'ماسمعتكش. حسّس على الفرو بداله!',
  'ACHOO! …Thanks, much better.': 'هاااتشي! …تسلم، كده أحسن.',
  'Ah… ah… CHOO! Squeaky clean.': 'ها… ها… هاتشي! بقيت بلمع.',
  // ---- seasons ----
  'Ramadan Kareem! I brought a lantern.': 'رمضان كريم! جبت الفانوس معايا.',
  'Eid Mubarak! I dressed up.': 'كل سنة وإنت طيب! لبست للعيد.',
  'Happy New Year! Party hat: on.': 'سنة سعيدة! ولبست الطرطور.',
  'Brr. Like my scarf?': 'بررر. عجبتك الكوفية؟',
  'Spring! I found a flower.': 'الربيع جه! لقيت وردة.',
  'Summer mode: on.': 'وضع الصيف: شغال.',
  'A leaf got stuck in my fur. I’m keeping it.': 'ورقة شجر علقت في الفرو. هسيبها.',
  // ---- in the cabinet: one word ----
  Touch: 'المسه', Tap: 'دوس', Turn: 'لفّه', Flip: 'اقلبه', Play: 'شغّله', Scroll: 'انزل', 'Look!': 'بص!', 'This one!': 'ده!',
  // ---- the chat ----
  'Too shy? That’s okay.': 'مكسوف؟ عادي.',
  'No? Fine. I’ll just float here.': 'لأ؟ ماشي. هطير هنا لوحدي.',
  'Pet me? Slide your finger over my fur.': 'تحسّس عليّا؟ مشّي صباعك على الفرو.',
  'Pet me! Move your cursor back and forth through my fur.': 'حسّس عليّا! حرّك الماوس رايح جاي على الفرو.',
  'Mmm. You’re hired.': 'الله. إنت اتعيّنت.',
  'Hehe, perfect. Again tomorrow?': 'هههه، تمام. تاني بكرة؟',
  'Grab my fur and stretch it a little. Gently!': 'امسك الفرو وشدّه سِنّة. بالراحة!',
  'Ahh, that’s the spot.': 'آااه، هي دي الحتة.',
  'Good stretch. Very professional.': 'شدّة محترمة. شغل محترفين.',
  'I SAID GENTLY!': 'قلت بالراحة!',
  'That was NOT gentle!': 'دي ماكانتش بالراحة خالص!',
  'Boop my nose. Just once.': 'دوس على مناخيري. مرة واحدة بس.',
  'Perfect boop. 10/10.': 'دوسة ممتازة. 10 على 10.',
  'Textbook boop.': 'دوسة نموذجية.',
  'I said ONCE.': 'قلت مرة واحدة.',
  'Hold your finger on me. I could use a hug.': 'سيب صباعك عليّا شوية. محتاج حضن.',
  'Hold the click on me. I could use a hug.': 'دوس عليّا وماتسيبش. محتاج حضن.',
  'Aww. Okay, I’m blushing.': 'يا سلام. وشي احمر خلاص.',
  'Bet you can’t make me dizzy. Circle your cursor around me.': 'مش هتعرف تدوّخني. لف الماوس حواليّا.',
  'Wheee… okay, you win.': 'ويييي… خلاص، كسبت.',
  'Whoa, two of you now.': 'إيه ده، بقيتوا اتنين.',
  'Let’s play hide and seek. Move your cursor off the page.': 'نلعب استغماية؟ طلّع الماوس بره الصفحة.',
  'Found you!': 'لقيتك!',
  'Ha! Found you.': 'هاه! لقيتك.',
  'There you are!': 'أهو إنت!',
  '…wondering what you’re hiring for.': '…يا ترى بتدوّر على مين توظّفه.',
  'Hiring? Paste a job description and I’ll check how she fits.': 'بتوظّف؟ حط وصف الوظيفة وأنا أشوفلك هي مناسبة ولا لأ.',
  'Does she fit this role? ': 'هي مناسبة للوظيفة دي؟ ',
  'I can interview you too. Fair warning: I ask follow-ups.': 'أقدر أعملك انترفيو كمان. بس خد بالك: بسأل ورا كل إجابة.',
  'Ask me how her algae purifier ended up in front of Egypt’s Prime Minister.': 'اسألني إزاي جهاز الطحالب بتاعها وصل لرئيس الوزراء.',
  'Tell me': 'احكيلي',
  'How did Oxygreen end up in front of the Prime Minister?': 'إزاي OxyGreen وصل لرئيس الوزراء؟',
  'Want to see her best automation work? I’ll open it for you.': 'تحب تشوف أحلى شغل أوتوميشن ليها؟ أفتحهولك.',
  'Show me her best automation work': 'وريني أحلى شغل أوتوميشن ليها',
  'Leave her a message? I’ll draft it, you send it.': 'تسيبلها رسالة؟ أنا أكتبها وإنت تبعتها.',
  'Write one': 'اكتب واحدة',
  'I’d like to leave Nehal a message: ': 'عايز أسيب رسالة لنهال: ',
  '…wondering what you’re building.': '…يا ترى بتعمل إيه دلوقتي.',
  'Huh! I’m awake, I’m awake.': 'هه! صاحي، صاحي.',
  'Oh! You’re back.': 'إيه ده! رجعت.',
  'Mm? Was I snoring?': 'هممم؟ كنت بشخّر؟',
  'zz z…': 'خخخ…',
  'Don’t boop me, I’m mad at you.': 'ماتدوسش عليّا، أنا زعلان منك.',
  'Hmph.': 'هممف.',
  'Whoa… the room is spinning.': 'يااه… الأوضة بتلف.',
  'Too… many… boops.': 'دوسات… كتير… أوي.',
  'Okay, okay! I’m awake!': 'خلاص خلاص! صحيت!',
  'Double boop! Bold move.': 'دوستين! جريء.',
  'Boop-boop. Respect.': 'بيب بيب. احترامي.',
  '…okay. Apology accepted.': '…ماشي. قبلت الاعتذار.',
  'STOP. That’s attached to me!': 'بس! ده لازق فيّا!',
  'Too far, TOO FAR!': 'كتير كده! كتير!',
  'Let. Go. Of. My. Fur.': 'سيب. الفرو. بتاعي.',
  'Hey… what are you doing?': 'إيه… بتعمل إيه؟',
  'Uh. Hello?': 'احم. أهلًا؟',
  'Hmph. Don’t do that again.': 'هممف. ماتعملهاش تاني.',
  'My poor fur…': 'يا عيني على الفرو…',
  'Phew. Boing.': 'أوف. رجع مكانه.',
  '…boing!': '…بوينج!',
  'Oh? Hello there.': 'إيه ده؟ أهلًا.',
  'Hmm? Need something?': 'هممم؟ محتاج حاجة؟',
  'Where’d you go…?': 'رحت فين…؟',
  'That’s a long one. I’ll read every word.': 'دي طويلة. هقراها كلمة كلمة.',
  'Ooh, a role? Paste the whole description if you have it.': 'وظيفة؟ حط الوصف كله لو معاك.',
  'An interview? I’m ready when you are.': 'انترفيو؟ أنا جاهز لما تجهز.',
  'Hmm, that one’s for Nehal herself.': 'هممم، دي تسأل فيها نهال نفسها.',
  'Hmph. …Fine. Apology accepted.': 'هممف. …ماشي. قبلت الاعتذار.',
  'Hi! Ask me anything.': 'أهلًا! اسألني أي حاجة.',
  'Whoa, fast typist.': 'إيه السرعة دي!',
  'Up late? Me too.': 'سهران؟ أنا كمان.',
  'Good morning!': 'صباح الخير!',
  'Good afternoon!': 'مساء الخير!',
  'Good evening!': 'مساء النور!',
  'I’m Halo. Ask me anything about Nehal, or poke me.': 'أنا هالو. اسألني أي حاجة عن نهال، أو العب معايا.',
  'Hmm…': 'هممم…',
  'Checking her CV…': 'ببص في الـCV…',
  'Looking through her projects…': 'بدوّر في مشاريعها…',
  'Connecting the dots…': 'بربط الكلام ببعضه…',
  'Almost there…': 'خلاص قرّبت…',
  'You came back!': 'رجعت!',
  'Oh, hi again!': 'أهلًا تاني!',
  'Opened it for you. Have a look!': 'فتحتهولك. بص عليه!',
  'There’s the fit card. Honest gaps included.': 'الكارت أهو. وفيه النواقص بصراحة.',
  'Drafted! You just hit send.': 'كتبتها! إنت بس ابعت.',
  'Interview mode. Deep breath, you’ve got this.': 'وضع الانترفيو. خد نفس، إنت قدها.',
  'To the chalkboard! Watch me draw it.': 'على السبورة! اتفرج وأنا برسمها.',
  'Ouch, something got tangled. Try again?': 'آخ، حاجة اتلخبطت. نجرب تاني؟',
  'Hmm, my signal dropped. One more time?': 'هممم، الإشارة قطعت. مرة كمان؟',
  'Ask anything about Nehal…': 'اسأل أي حاجة عن نهال…',
  'Does she fit my role?': 'هي مناسبة للوظيفة اللي عندي؟',
  'Leave Nehal a message': 'سيب رسالة لنهال',
  'Automate a task of mine': 'أتمت شغلانة ليّا',
  'Hi, I’m Halo, Nehal’s agent. I don’t just answer: I can open any of her projects for you, draw an automation for a task you do by hand, check how she fits a role you’re hiring for, pass her a message, or interview you. I only use what she’s told me.':
    'أهلًا، أنا هالو، الـagent بتاع نهال. أنا مش بجاوب وبس: أقدر أفتحلك أي مشروع من مشاريعها، أو أرسملك أوتوميشن لحاجة بتعملها بإيدك، أو أشوف هي مناسبة لوظيفة عندك، أو أوصّلها رسالة، أو أعملك انترفيو. وبقول بس اللي هي قالتهولي.',
  'Halo is an AI and can make mistakes. Chats may be reviewed to improve him.': 'هالو AI وممكن يغلط. المحادثات ممكن تتراجع عشان نحسّنه.',
};
export const HAS_ARABIC = (text) => text in AR;

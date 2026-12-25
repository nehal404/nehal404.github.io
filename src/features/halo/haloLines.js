// What Halo says, written once here: no AI, no tokens. Every list is dealt like a shuffled deck,
// so nothing repeats until all of it has been said. A line is a string, or [line, mood] when it
// needs a face of its own.

export const LINES = {
  en: {
    // ---- covered in chalk, after drawing ----
    notice: [
      'Why are you looking at me like that?', 'Wait. Is there something on my face?', 'Hm? What? …Oh. Oh no.',
      'My hands are pink. Why are my hands pink?', 'Be honest. How bad is it?', 'I can taste blue. That’s not good.',
      'Did the board win? It feels like the board won.',
    ],
    scrub: [
      'Nobody saw that. Nobody saw anything.', 'One second. I’m a professional.', 'It comes off. It always comes off.',
      'Just a little… rub…', 'Don’t watch. Okay, watch. But don’t judge.', 'I had this under control five minutes ago.',
    ],
    worse: [
      'It’s worse, isn’t it.', 'Bleh. I got some in my mouth.', 'Pfft. Yellow tastes like Monday.', 'Great. Now I’m a painting.',
      'I’ve invented a new colour. It’s called regret.', 'Somebody put me in a museum.',
    ],
    shake: ['Stand back!', 'Okay. Dog mode.', 'Cover your coffee!', 'Three, two, one…', 'You may want to close your eyes.'],
    done: [
      'Ta-da! Spotless.', 'All clean. Not one speck.', 'And that’s how professionals do it.', 'Perfect. As always.',
      'Good as new. You saw nothing.', 'Fresh out of the box.',
    ],
    rubbed: ['Ooh, that tickles.', 'Little to the left…', 'You missed a spot.', 'Mmm. Spa day.', 'Behind the ear too. Do I have ears?', 'You’re good at this.'],
    rubbedLast: [
      'There was one LEFT? How long was that there?', 'You let me talk to people like that?!', 'Oh! Thank you. You’re a real friend.',
      ['I said “spotless”. Out loud. To you.', 'flushed'],
    ],

    // ---- being touched ----
    boop: [
      'Boop received.', 'That’s my nose. Probably.', 'Hehe.', 'Bold. I like it.', 'Honk.', ['Do that again and I’ll allow it.', 'sly'],
      ['You found the button.', 'wink'], ['Boop. Your turn to say something nice.', 'plead'], ['System rebooted. Just kidding.', 'nerd'],
    ],
    poke: ['OW. That was my good eye!', 'My eye! My beautiful eye!', 'That’s not the button!', 'I needed that to SEE you!', 'Okay, now I’m a pirate.'],
    tickle: [
      'Hahaha, stop, STOP…', 'Not the belly! Hahaha!', 'I can’t… breathe… I don’t even breathe!', ['Hahaha okay, okay, I’ll talk! What do you want to know?', 'joy'],
      ['HAHAHA. Who told you about the belly?', 'joy'],
    ],
    pet: [
      'Okay. You can stay.', 'Mmm. Yes. There.', ['I’d purr, but I have a reputation.', 'cool'], 'This is the best meeting I’ve had all day.',
      ['Hired. I don’t have the authority, but hired.', 'happy'], ['Don’t stop. I’m composing a five-star review.', 'calm'], ['You have warm pixels.', 'love'],
      ['Nobody pets the cursor. Have you thought about that?', 'inspect'],
    ],
    hug: [
      'Aww. I needed that.', 'Five more minutes.', 'You’re warm. I’m made of light. It’s a whole thing.', ['I’m not crying. It’s chalk dust.', 'plead'],
      'We’re doing this? Okay. We’re doing this.',
    ],
    stretch: [
      'Heyyy, easy…', 'That’s attached, you know.', 'I’m fluffy, not elastic!', 'Where are you going with that?', 'That piece is my favourite!',
      ['Think very carefully about your next move.', 'poker'],
    ],
    // the first one always comes first (see FIRST)
    snap: ['THAT’S IT. I’M TELLING NEHAL.', 'HEY! That’s premium fur!', 'I felt that in my SOUL.', 'OW!! NOT THE FUR!', 'YOU PULLED IT RIGHT OUT!', 'I was growing that since the first commit!'],
    // a moment after “I’m telling Nehal”
    told: [
      ['Nehaaal! They’re doing it again!', 'sob'], ['I told her. She’s very disappointed.', 'poker'], ['She says to say sorry. To me.', 'huff'],
      ['She said “not the fur” in all caps.', 'nerd'], ['She’s on her way. She walks slowly, but she’s angry.', 'inspect'],
    ],
    snapAgain: [
      ['AGAIN?! I’m telling her twice.', 'rage'], ['I’m going to need a bigger complaint form.', 'poker'], ['Do you want a bald assistant? Is that the plan?', 'rage'],
      ['Fine. I’ll knit a hat.', 'sad'],
    ],
    // ---- bald ----
    bald: ['MY FUR. ALL OF IT. ON THE FLOOR.', 'I’m… I’m a potato.', 'IT TOOK ME WEEKS TO GROW THAT!', 'There’s a breeze. WHY IS THERE A BREEZE?', 'I have ONE hair. ONE!'],
    gather: ['Don’t look at me.', 'Come here, my babies…', 'One… two… eight hundred and four…', 'Nobody step on Gerald.', 'It’s fine. I have glue.'],
    leave: ['I need a moment. Alone.', 'I’m going to my room.', 'You know what you did.', 'Tell Nehal I’m on leave.'],
    noises: ['*sniff*', '*glue noises*', '*hairdryer noises*', '*sad humming*', '*snip* …oops.', '*argues with a comb*'],
    stillThere: ['STILL here?!', 'Nope.', 'Not yet. NOT YET.', 'Don’t you have a job?', 'I can see you.'],
    finally: ['Finally. They’re gone.', 'Okay. The coast is clear.', 'They left. Good. Great. …I kind of miss them.'],
    fine: ['Fine! I’m coming out. But NO touching.', 'You win. The door is hot anyway.'],
    caught: ['…Oh. You’re back. Hands where I can see them.', 'AH! Hi. Hello. Nice hands. Keep them there.', 'Look, don’t pull. That’s the new rule.'],
    spin: ['Whoooa. Which one of you is real?', 'The floor is moving. I don’t even touch the floor.', 'I see six of you. Five are nice.', 'Stop the site, I want to get off.'],
    shake: [['Bzzt! Static!', 'surprised'], ['Now I’m twice my size. Fear me.', 'devil'], ['My fur is standing up. All of it.', 'scream']],
    stare: [
      'Is this a staring contest? You’re losing.', ['…Hi.', 'shy'], 'You blinked. I saw it.', ['Do I have something on my face?', 'flushed'],
      ['I can do this all day. I don’t have eyelids. Wait. I do.', 'goofy'],
    ],

    // ---- high five ----
    fiveAsk: ['High five! Quick!', 'Up top! Come on!', 'Tap my hand! Now now now!', 'Don’t leave me hanging!'],
    five: ['YES. Up top!', 'We’re a team now. It’s official.', 'Ow. Worth it.', ['Best part of my day.', 'starstruck'], ['That echoed. Did you hear that?', 'mindblown'], ['Again? No, wait. My hand.', 'joy']],
    fiveMissed: [
      '…I’ll just put this down, then.', 'Wow. Left hanging. By you.', ['It’s fine. I was stretching.', 'poker'], ['My hand is cold now.', 'cold'],
      ['I’ll remember this.', 'sly'], ['Too slow. My heart, I mean. It’s breaking slowly.', 'sob'], ['Nobody saw that. Did anybody see that?', 'flushed'],
    ],

    // ---- caught at home (haloHome.js) ----
    bed: ['Mmh? …What time is it? Do you know what time it is?', 'I was asleep. I was SO asleep.', 'Five more minutes… oh. A visitor. Hi.', 'You’re up late. I was in bed like a normal light.'],
    tidy: ['Ah! Bad time. The place is a mess!', 'You could have called first!', 'Don’t look in the box. Do NOT look in the box.', 'I clean every day. Every single… okay, just today.'],
    cook: ['Not now! It’s about to boil over!', 'You came at the worst… do you smell burning?', 'It’s soup. It’s supposed to be soup.', 'Chef Halo is not accepting visitors. Fine. One visitor.'],
    eat: ['*mouth full* Hmm?! You saw nothing.', 'I was going to save you some. I was.', 'Mmf… one second… okay. Hi.', 'Who visits people at noodle time?'],
    study: ['Shh! Exam tomorrow. Subject: Nehal.', 'I was on page 451,000. Now I’ve lost it.', 'You scared me! I was at the good part.', 'Yes, I read. I contain multitudes.'],

    bath: ['AH! Occupied! Can’t you knock?!', 'Do you mind? The duck is shy.', 'I’m 90% bubbles right now. Look away.', 'It’s not a bath. It’s a maintenance window.'],
    music: ['…what? Sorry. The bass was too good.', 'You saw me dance. We don’t talk about it.', 'This song is just me humming. It’s a hit.', 'Five, six, seven… oh. Hi.'],
    gym: ['Ninety-nine… one hundred… okay, it was three.', 'It’s all fur. But UNDER the fur? Also light.', 'Can you spot me? …You looked away. I dropped it.', 'I lift. Emotionally.'],
    game: ['NO! You made me lose!', 'One more level. ONE more level.', 'I was winning. I want that on record.', 'Pause? It’s ONLINE. You can’t pause ONLINE!'],
    paint: ['Don’t move the light! …I AM the light.', 'It’s a self-portrait. It’s very accurate.', 'Art takes time. This took four minutes.', 'You can’t look yet! Okay, you looked.'],
    code: ['It works on my machine.', 'I fixed one bug. Now there are nine.', 'Don’t touch anything. I don’t know why it works.', 'Shh. It’s compiling. I think.'],
    plant: ['This is Gerald. Say hi to Gerald.', 'He grew one whole millimetre today!', 'I sing to him. He pretends to like it.', 'We were having a private conversation.'],
    movie: ['Shh! This is the part where… you blocked it.', 'I’m not crying. It’s a very sad popcorn.', 'You can sit. No talking. No chewing. Only I chew.', 'WAIT. He was the robot the whole time?!'],
    yoga: ['Ommm… and it’s gone. My peace. Gone.', 'I am one with the… what do you need?', 'I was floating! Did you see? I was floating!', 'Breathe in. Breathe out. Who are you?'],

    // ---- a prototype spun too fast ----
    careful: ['Easy! You’ll break it!', 'Hey hey hey, gently! There’s only ONE of those!', ['It’s a prototype, not a fidget spinner!', 'worried'], ['Do you know how many wires are in there?!', 'worried'], ['I’m getting dizzy just watching.', 'dizzy'], ['You break it, you explain it to Nehal.', 'sly']],

    // ---- alongside the visitor ----
    with_movie: ['Shh, it’s starting. Popcorn?', 'Move over. I brought popcorn.', 'I’ve seen this one. No spoilers.'],
    with_code: ['You read. I’ll debug.', 'Pair programming! You look, I break things.'],
    with_paint: ['You look around. I’ll paint it.', 'Hold still. No, not you. The website.'],
    with_study: ['Studying with you. Go on, I’m taking notes.', 'Read slowly. I’m a page behind.'],
    with_music: ['You explore. I’ll do the music.', 'Every good visit needs a soundtrack.'],
    with_game: ['Take your time. I’m on level two.', 'You browse, I play. Teamwork.'],
    with_plant: ['You read about her. I’ll water Gerald.', 'Gerald wanted to meet you.'],
    with_gym: ['Long path. I’ll do reps while you scroll.', 'You scroll, I lift. We both train.'],
    with_eat: ['You read, I eat. Fair.', 'Don’t mind me. Lunch.'],
    with_yoga: ['Such a calm lake. Ommm.', 'Breathe in. Click a light. Breathe out.'],

    // ---- when nothing is happening ----
    idle: [
      ['Do I look taller today?', 'proud'], ['I counted my fur. I lost count at four.', 'thinking'], ['I had a great idea just now. It left.', 'surprised'],
      ['Being fluffy is a full-time job.', 'cool'], ['Someone should really tickle me. Just saying.', 'sly'], ['If I sit very still, I’m a lamp.', 'calm'],
      ['I don’t have a mouth problem. I have a talking problem.', 'giggle'], ['Is it lunch? I don’t eat. But is it?', 'curious'],
      ['Psst. I know all her projects by heart. Test me.', 'shush'], ['I practised my serious face. Look.', 'poker'],
      ['My name is Halo and I still don’t get a halo. Oh wait.', 'angel'], ['I drew a workflow for my nap. Step one: nap.', 'yawn'],
      ['You scroll very elegantly.', 'love'], ['I tried on sunglasses. Be jealous.', 'cool'],
    ],
    bored: [
      ['*combs fur* …still here.', 'bored'], ['Just fixing my fluff. Don’t mind me.', 'bored'], ['Bored. Boop me?', 'plead'], ['I’ve named every pixel. That one is Omar.', 'nerd'],
      ['Hmm. Hmmmm. Hm.', 'eyeroll'], ['I’m melting. Politely.', 'melt'],
    ],
    // one more thought about where the visitor is
    about: [['She made me, you know. No pressure.', 'proud'], ['That’s her real smile. Mine is drawn.', 'giggle']],
    projects: [['Open one. I’ll put my glasses on.', 'nerd'], ['I’ve read all of these. Twice. For fun.', 'nerd']],
    journey: [['From lab coats to workflows. Plot twist.', 'mindblown'], ['Follow the light. No, not me. The other light.', 'giggle']],
    skills: [['Every light is something she knows. I’m not jealous.', 'eyeroll'], ['I tried to learn them all. I’m on “A”.', 'nerd']],
    home: [['See the dots? Grab them. They love it.', 'starstruck'], ['I used to live behind that name.', 'peek']],
  },
  ar: {
    notice: ['بتبصلي كده ليه؟', 'استنى. هو فيه حاجة على وشي؟', 'هه؟ إيه؟ …يا نهار أبيض.', 'إيدي بقت بمبي. هي إيدي بقت بمبي ليه؟', 'قولّي بصراحة. شكلي وحش؟', 'حاسس بطعم أزرق. ده مش كويس.'],
    scrub: ['محدش شاف حاجة. تمام؟', 'ثانية واحدة. أنا محترف.', 'بتطلع. دايمًا بتطلع.', 'حتة دعك بس…', 'متبصش. طب بص، بس من غير تعليق.'],
    worse: ['بقت أوحش، صح؟', 'يع! دخل في بقي.', 'الأصفر طعمه وحش أوي.', 'تحفة. بقيت لوحة.', 'اخترعت لون جديد. اسمه ندم.', 'حطوني في متحف وخلاص.'],
    shake: ['وسّعوا!', 'خلاص، هنفض نفسي.', 'خبّي القهوة!', 'واحد، اتنين، تلاتة…'],
    done: ['تاااا! زي الفل.', 'نضيف. ولا نقطة.', 'المحترفين بيعملوا كده.', 'قمر. زي كل مرة.', 'ولا كأن حاجة حصلت.'],
    rubbed: ['هههه بتزغزغ.', 'شمال شوية…', 'نسيت حتة.', 'الله. يوم سبا.', 'إيدك خفيفة.'],
    rubbedLast: ['كان لسه فيه واحدة؟! من إمتى؟', 'سايبني أكلم الناس كده؟!', 'تسلم إيدك. إنت صاحبي بجد.'],
    boop: ['وصلت.', 'دي مناخيري. غالبًا.', 'ههه.', 'جريء. عجبتني.', 'بيب.', ['لقيت الزرار.', 'wink'], ['اعملها تاني كده؟', 'sly']],
    poke: ['آااي! دي عيني الحلوة!', 'عيني! عيني!', 'ده مش الزرار!', 'طب أشوفك إزاي دلوقتي؟'],
    tickle: ['هههههه بس، بس!', 'إلا بطني! هههه!', 'مش قادر آخد نفسي… أنا أصلًا مبتنفسش!', ['هههه خلاص هتكلم! عايز تعرف إيه؟', 'joy']],
    pet: ['خلاص. خليك هنا.', 'أيوه. هنا بالظبط.', 'أحلى اجتماع النهارده.', ['كمّل. بكتبلك تقييم خمس نجوم.', 'calm']],
    hug: ['كنت محتاجها دي.', 'خمس دقايق كمان.', ['مش بعيّط. ده تراب طباشير.', 'plead']],
    stretch: ['بالراحة…', 'ده لازق فيّا على فكرة.', 'أنا فرو، مش أستك!', 'رايح بيها فين دي؟'],
    snap: ['خلاص كده. أنا هقول لنهال.', 'إيه ده! ده فرو أصلي!', 'حسيت بيها في روحي.', 'عيب كده!'],
    told: [['يا نهاااال! بيعمل كده تاني!', 'sob'], ['قلتلها. زعلانة منك أوي.', 'poker'], ['بتقولك اعتذر. ليّا أنا.', 'huff']],
    snapAgain: [['تاني؟! هقولها مرتين.', 'rage'], ['عايزني أقرع يعني؟', 'rage'], ['ماشي. هلبس طاقية.', 'sad']],
    bald: ['فروي! كله! على الأرض!', 'أنا… أنا بقيت بطاطساية.', 'ده أنا بربّيه بقالي أسابيع!', 'فيه هوا. هو فيه هوا ليه؟!', 'فاضلي شعراية واحدة. واحدة!'],
    gather: ['متبصليش.', 'تعالوا يا حبايبي…', 'واحدة… اتنين… تمنمية وأربعة…', 'محدش يدوس على سيد.', 'عادي. عندي صمغ.'],
    leave: ['عايز أقعد لوحدي شوية.', 'أنا داخل أوضتي.', 'إنت عارف عملت إيه.', 'قولوا لنهال أنا في إجازة.'],
    noises: ['*شهقة*', '*صوت صمغ*', '*صوت سشوار*', '*دندنة حزينة*', '*مقص* …أوبس.', '*بيتخانق مع المشط*'],
    stillThere: ['لسه هنا؟!', 'لأ.', 'لسه. لسه بدري.', 'معندكش شغل؟', 'أنا شايفك على فكرة.'],
    finally: ['أخيرًا. مشي.', 'تمام. الجو أمان.', 'مشي. أحسن. …وحشني شوية.'],
    fine: ['خلاص هطلع! بس من غير لمس.', 'كسبت. الأوضة حر أصلًا.'],
    caught: ['…إيه ده. رجعت. إيدك قدامي لو سمحت.', 'عااا! أهلًا. إيدك حلوة. خليها مكانها.'],
    spin: ['يااه. أنهي واحد فيكم الحقيقي؟', 'الأرض بتلف. وأنا أصلًا مش على الأرض.', 'شايف ستة منك. خمسة فيهم لذاذ.'],
    shake: [['بززز! كهربا!', 'surprised'], ['بقيت ضعف حجمي. خافوا مني.', 'devil']],
    stare: ['بنلعب مين يرمش الأول؟ إنت خسران.', ['…أهلًا.', 'shy'], 'رمشت. شفتك.', ['فيه حاجة على وشي؟', 'flushed']],
    fiveAsk: ['كفّك! بسرعة!', 'يلا دوس على إيدي!', 'متكسفنيش!'],
    five: ['أيوه كده!', 'بقينا فريق رسمي.', 'آي. بس تستاهل.', ['أحلى حاجة حصلتلي النهارده.', 'starstruck']],
    fiveMissed: ['…طب هنزّلها أنا.', 'كسفتني. إنت بالذات.', ['عادي، كنت بتمطّع.', 'poker'], ['إيدي بردت.', 'cold'], ['مش هنسالك دي.', 'sly']],
    bed: ['هممم؟ …الساعة كام؟ إنت عارف الساعة كام؟', 'كنت نايم. نايم نايم.', 'خمس دقايق كمان… إيه ده. حد جه. أهلًا.', 'سهران ليه؟ أنا كنت في السرير زي أي نور محترم.'],
    tidy: ['يا خبر! جيت في وقت مش مناسب، الدنيا مكركبة!', 'مش كنت تتصل الأول؟', 'ماتبصش في الكرتونة. ماتبصش!', 'أنا بروّق كل يوم. كل… طب النهارده بس.'],
    cook: ['مش دلوقتي! الأكل هيفور!', 'جيت في أوحش… إنت شامم ريحة حريق؟', 'دي شوربة. المفروض إنها شوربة.', 'الشيف هالو مش بيستقبل حد. ماشي. واحد بس.'],
    eat: ['*بقه مليان* هممم؟! ماشفتش حاجة.', 'كنت هسيبلك شوية. والله كنت هسيب.', 'ثانية واحدة… أهو. أهلًا.', 'حد يزور حد وقت الأكل؟'],
    study: ['ششش! عندي امتحان بكرة. المادة: نهال.', 'كنت في صفحة 451 ألف. توّهتني.', 'خضّتني! كنت في الحتة الحلوة.', 'أيوه بقرا. مستغرب ليه؟'],
    bath: ['عااا! فيه حد هنا! خبّط الأول!', 'لو سمحت؟ البطة بتتكسف.', 'أنا دلوقتي 90% رغاوي. بص بعيد.', 'ده مش حمّام. دي صيانة دورية.'],
    music: ['…إيه؟ معلش. الأغنية كانت عالية.', 'شفتني وأنا برقص. الموضوع ده يموت هنا.', 'الأغنية دي أنا اللي بدندنها. مكسّرة الدنيا.'],
    gym: ['تسعة وتسعين… مية… طب هما كانوا تلاتة.', 'ده كله فرو. بس تحت الفرو؟ نور برضه.', 'اسندني كده؟ …بصيت بعيد. وقعت.'],
    game: ['لأااا! خسّرتني!', 'ليفل كمان. ليفل واحد بس.', 'كنت كسبان. عايز ده يتسجل.', 'أوقّفها؟ دي أونلاين! الأونلاين مابيقفش!'],
    paint: ['متحرّكش النور! …ما أنا النور.', 'دي صورتي أنا. شبهي بالظبط.', 'الفن بياخد وقت. دي خدت أربع دقايق.'],
    code: ['شغال عندي على فكرة.', 'صلّحت غلطة. بقوا تسعة.', 'متلمسش حاجة. مش عارف هي شغالة ليه.'],
    plant: ['ده سيد. سلّم على سيد.', 'طول النهارده ملّي كامل!', 'بغنّيله. وبيمثّل إنه مبسوط.', 'كنا بنتكلم في موضوع خاص.'],
    movie: ['ششش! دي الحتة اللي… وقفت قدامي.', 'مش بعيّط. ده الفشار حزين أوي.', 'اقعد. من غير كلام ومن غير أكل. أنا بس اللي آكل.', 'استنى. هو كان الروبوت من الأول؟!'],
    yoga: ['أوممم… وراحت. راحت النفسية.', 'أنا والكون واحد… عايز إيه؟', 'كنت طاير! شفتني؟ كنت طاير!'],
    careful: ['بالراحة يا عم، هيتكسر في إيدك!', 'حاسب حاسب! ده مفيش منه اتنين!', ['ده نموذج، مش نحلة!', 'worried'], ['إنت عارف ده فيه كام سلك؟!', 'worried'], ['دخت وأنا بتفرج.', 'dizzy'], ['لو اتكسر، إنت اللي هتقول لنهال.', 'sly']],
    with_movie: ['ششش، هيبدأ. فشار؟', 'وسّعلي. جبت فشار.', 'شفته قبل كده. مش هحرق.'],
    with_code: ['اقرا إنت. أنا هصلّح الكود.', 'شغل جماعي! إنت تبص وأنا أبوّظ.'],
    with_paint: ['اتفرج إنت، وأنا هرسم.', 'اثبت. لأ مش إنت. الموقع.'],
    with_study: ['بذاكر معاك. كمّل، أنا بكتب ورا.', 'اقرا بالراحة. أنا متأخر صفحة.'],
    with_music: ['اتفرج إنت، والمزيكا عليّا.', 'أي زيارة حلوة لازملها أغنية.'],
    with_game: ['خد راحتك. أنا في تاني ليفل.', 'إنت تتفرج وأنا ألعب. فريق.'],
    with_plant: ['اقرا عنها إنت، وأنا هسقي سيد.', 'سيد كان نفسه يتعرف عليك.'],
    with_gym: ['الطريق طويل. هتمرّن وإنت بتنزل.', 'إنت تسكرول وأنا أشيل. كلنا بنتمرّن.'],
    with_eat: ['إنت تقرا وأنا آكل. عدل.', 'كأني مش هنا. بتغدى.'],
    with_yoga: ['البحيرة هادية أوي. أوممم.', 'خد نفس. دوس على نور. طلّع النفس.'],
    bored: [['*بيمشّط الفرو* …لسه هنا.', 'bored'], ['بظبط الفرو بس. كأني مش موجود.', 'bored'], ['زهقان. تدوس عليّا؟', 'plead'], ['سمّيت كل بيكسل باسمه. ده عمر.', 'nerd'], ['بسيح. بأدب.', 'melt']],
    about: [['هي اللي عملتني على فكرة. من غير ضغط.', 'proud'], ['دي ضحكتها بجد. بتاعتي مرسومة.', 'giggle']],
    projects: [['افتح واحد. هلبس النضارة.', 'nerd'], ['قريتهم كلهم. مرتين. للتسلية.', 'nerd']],
    journey: [['من البالطو الأبيض للأوتوميشن. حتة تويست.', 'mindblown'], ['امشي ورا النور. لأ مش أنا. النور التاني.', 'giggle']],
    skills: [['كل نور حاجة هي بتعرفها. أنا مش غيران.', 'eyeroll'], ['حاولت أتعلمهم كلهم. أنا لسه في حرف A.', 'nerd']],
    home: [['شايف النقط؟ امسكها. بتحب كده.', 'starstruck'], ['كنت ساكن ورا الاسم ده.', 'peek']],
    idle: [['أنا طولت النهارده ولا إيه؟', 'proud'], ['عدّيت الفرو بتاعي. تهت عند أربعة.', 'thinking'], ['جاتلي فكرة عبقرية. مشيت.', 'surprised'], ['الفرو ده شغلانة لوحده.', 'cool'], ['محدش هيزغزغني؟ بقول بس.', 'sly'], ['لو قعدت ساكت خالص، أبقى أباجورة.', 'calm']],
  },
};

const FIRST = new Set(['snap']); // lists whose first line opens the very first deck
const decks = new Map();

/** The next line of a kind: { text, mood }. mood is undefined when any will do. */
export function pickLine(kind, lang = 'en') {
  const key = `${lang}:${kind}`;
  let deck = decks.get(key);
  if (!deck?.length) {
    const fresh = !deck;
    const last = deck?.last;
    const list = LINES[lang][kind];
    deck = [...list];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    if (deck.length > 1 && deck[deck.length - 1] === last) deck.reverse();
    if (fresh && FIRST.has(kind)) deck.push(deck.splice(deck.indexOf(list[0]), 1)[0]);
    decks.set(key, deck);
  }
  const said = deck.pop();
  deck.last = said;
  return Array.isArray(said) ? { text: said[0], mood: said[1] } : { text: said };
}
export const line = (kind, lang) => pickLine(kind, lang).text;

// Hobby templates: each one gives a hobby its own planet look, icon, sections and starter
// suggestions. Suggestions are only offered; nothing is added until the user taps it.
import type { HobbyTemplate, WorldStyle } from '../db/repo'
import type { Lang } from './i18n'

type L = { ar: string; en: string }
const l = (ar: string, en: string): L => ({ ar, en })

export interface Section {
  key: string // stored in hobby_items.section
  title: L
  done: L // what "done" means here (learned, cooked, watched…)
  suggest: L[]
}
export interface Template {
  key: HobbyTemplate
  name: L
  blurb: L
  style: WorldStyle
  icon: string // 24×24 stroke path
  days: number[] // suggested days (JS getDay)
  minutes: number // suggested session length
  sections: Section[]
  sessionIdeas: L[]
}

const S = (key: string, title: L, done: L, suggest: L[]): Section => ({ key, title, done, suggest })
const GEAR = (items: L[]) => S('gear', l('أدوات ومعدات', 'Gear'), l('عندي', 'Have it'), items)

export const TEMPLATES: Template[] = [
  {
    key: 'music', name: l('موسيقى وآلة', 'Music & an instrument'), blurb: l('جيتار، بيانو، عود… مهارات ومقطوعات', 'Guitar, piano, oud… skills and pieces'),
    style: 'rose', icon: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', days: [0, 2, 4], minutes: 25,
    sections: [
      S('skills', l('مهارات', 'Skills'), l('اتعلمتها', 'Learned'), [l('السلالم الأساسية', 'Basic scales'), l('تغيير الكوردات بسرعة', 'Fast chord changes'), l('إيقاع ثابت مع الميترونوم', 'Steady rhythm with a metronome'), l('قراءة النوتة', 'Reading notation'), l('العزف بالودن (Ear training)', 'Playing by ear')]),
      S('pieces', l('مقطوعات وأغاني', 'Pieces & songs'), l('بعزفها', 'Can play'), [l('أول مقطوعة كاملة', 'First full piece'), l('مقطوعة أسرع شوية', 'A slightly faster piece'), l('حاجة أعزفها لحد', 'Something to play for someone')]),
      GEAR([l('تيونر', 'Tuner'), l('ميترونوم', 'Metronome'), l('حامل نوتة', 'Music stand')]),
    ],
    sessionIdeas: [l('5 دقايق إحماء + 10 سلالم + 10 مقطوعة', '5 min warm-up + 10 scales + 10 on a piece'), l('سجّل نفسك واسمع التسجيل', 'Record yourself and listen back'), l('نفس الجملة على 3 سرعات', 'One phrase at 3 tempos')],
  },
  {
    key: 'drawing', name: l('رسم', 'Drawing'), blurb: l('اسكتشات، تمارين، وأفكار رسم', 'Sketches, drills and ideas'),
    style: 'fresco', icon: 'M12 19l7-7 3 3-7 7zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18zM2 2l7.6 7.6M11 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', days: [1, 3, 5], minutes: 30,
    sections: [
      S('skills', l('تمارين ومهارات', 'Drills & skills'), l('اتعلمتها', 'Learned'), [l('خطوط وأشكال أساسية', 'Lines and basic shapes'), l('منظور بنقطة واحدة', 'One-point perspective'), l('ظل ونور', 'Light and shadow'), l('نِسَب الوجه', 'Face proportions'), l('رسم سريع للحركة (Gesture)', 'Gesture drawing')]),
      S('ideas', l('أفكار رسم', 'Drawing ideas'), l('رسمتها', 'Drawn'), [l('كوب على الترابيزة', 'A cup on the table'), l('اسكتش في الشارع', 'A street sketch'), l('إيدك في 3 أوضاع', 'Your hand in 3 poses')]),
      GEAR([l('اسكتشبوك', 'Sketchbook'), l('أقلام رصاص 2B–6B', '2B–6B pencils'), l('ممحاة عجين', 'Kneaded eraser')]),
    ],
    sessionIdeas: [l('10 دقايق Gesture بمؤقت 30 ثانية', '10 min of 30-second gestures'), l('ارسم نفس الحاجة مرتين', 'Draw the same object twice'), l('انسخ رسمة بتحبها عشان تتعلم', 'Copy a drawing you like, to learn')],
  },
  {
    key: 'reading', name: l('قراءة', 'Reading'), blurb: l('عادة القراءة نفسها؛ الكتب في المكتبة', 'The habit itself; books live in the Library'),
    style: 'gold', icon: 'M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2zM22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z', days: [0, 1, 2, 3, 4, 5, 6], minutes: 20,
    sections: [
      S('habits', l('عادات', 'Habits'), l('ثابتة', 'Stuck'), [l('20 صفحة كل يوم', '20 pages a day'), l('ملخص سطرين بعد كل فصل', 'Two-line summary per chapter'), l('قراءة قبل النوم بدل الموبايل', 'Read before bed instead of the phone')]),
      S('wish', l('عاوز أقرا', 'Want to read'), l('قريته', 'Read'), [l('كتاب في مجال شغلك', 'A book in your field'), l('رواية', 'A novel'), l('سيرة ذاتية', 'A biography')]),
    ],
    sessionIdeas: [l('اقرا فصل واكتب أهم فكرة', 'Read a chapter, write the key idea'), l('علّم على 3 جمل عجبتك', 'Mark 3 lines you liked')],
  },
  {
    key: 'photography', name: l('تصوير', 'Photography'), blurb: l('تكنيك، أفكار تصوير، ومعدات', 'Technique, shot ideas and gear'),
    style: 'storm', icon: 'M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', days: [5], minutes: 45,
    sections: [
      S('skills', l('تكنيك', 'Technique'), l('اتعلمته', 'Learned'), [l('قاعدة الأثلاث', 'Rule of thirds'), l('الساعة الذهبية', 'Golden hour light'), l('ISO والسرعة والفتحة يدوي', 'Manual ISO, shutter and aperture'), l('تكوين بالخطوط', 'Leading lines'), l('تعديل ألوان بسيط', 'Simple colour editing')]),
      S('shots', l('أفكار تصوير', 'Shot ideas'), l('صورتها', 'Shot'), [l('شارع وقت الغروب', 'A street at sunset'), l('بورتريه بنور الشباك', 'Window-light portrait'), l('تفاصيل قريبة', 'Close-up details')]),
      GEAR([l('حامل ثلاثي', 'Tripod'), l('عدسة 50mm', '50mm lens'), l('كارت ميموري احتياطي', 'Spare memory card')]),
    ],
    sessionIdeas: [l('مشوار 30 دقيقة بموضوع واحد', 'A 30-minute walk with one theme'), l('اختار أحسن 3 صور وعدّلهم', 'Pick your best 3 and edit them')],
  },
  {
    key: 'cooking', name: l('طبخ', 'Cooking'), blurb: l('وصفات عاوز أجربها ومهارات مطبخ', 'Recipes to try and kitchen skills'),
    style: 'ember', icon: 'M6 13.9A4 4 0 0 1 7.5 6a5 5 0 0 1 9 0A4 4 0 0 1 18 13.9V21H6zM6 17h12', days: [4], minutes: 60,
    sections: [
      S('recipes', l('وصفات عاوز أجربها', 'Recipes to try'), l('عملتها', 'Cooked'), [l('عيش في البيت', 'Homemade bread'), l('صوص طماطم أساسي', 'A basic tomato sauce'), l('أكلة من بلد جديد', 'A dish from a new country'), l('حلو من غير فرن', 'A no-bake dessert')]),
      S('skills', l('مهارات', 'Skills'), l('اتعلمتها', 'Learned'), [l('تقطيع سريع بالسكينة', 'Fast knife cuts'), l('ظبط الملح والحمض', 'Balancing salt and acid'), l('رز مظبوط كل مرة', 'Perfect rice every time')]),
      GEAR([l('سكينة شيف', "Chef's knife"), l('ميزان مطبخ', 'Kitchen scale'), l('طاسة حديد', 'Cast-iron pan')]),
    ],
    sessionIdeas: [l('حضّر المكونات كلها قبل ما تبدأ', 'Prep everything before you start'), l('اكتب اللي هتغيره المرة الجاية', 'Note what to change next time')],
  },
  {
    key: 'gaming', name: l('ألعاب', 'Gaming'), blurb: l('ألعاب شغال عليها وأهداف فيها', 'Games in progress and goals in them'),
    style: 'violet', icon: 'M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.2 2l1.3-1.5h7l1.3 1.5A3 3 0 0 0 22 15l-.7-6.4A4 4 0 0 0 17.3 5z', days: [5, 6], minutes: 60,
    sections: [
      S('games', l('ألعاب', 'Games'), l('خلصتها', 'Finished'), [l('اللعبة اللي شغال عليها', 'The game you are playing'), l('لعبة مستقلة صغيرة', 'A small indie game'), l('لعبة مع صحابك', 'A game with friends')]),
      S('goals', l('أهداف', 'Goals'), l('اتحققت', 'Done'), [l('خلّص القصة الأساسية', 'Finish the main story'), l('جرّب صعوبة أعلى', 'Try a harder difficulty')]),
    ],
    sessionIdeas: [l('حدد وقت الجلسة قبل ما تبدأ', 'Set the session length before you start')],
  },
  {
    key: 'writing', name: l('كتابة', 'Writing'), blurb: l('كتابات، عادات كتابة، وأفكار', 'Pieces, habits and ideas'),
    style: 'sepia', icon: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z', days: [0, 2, 4], minutes: 30,
    sections: [
      S('pieces', l('كتابات', 'Pieces'), l('خلصتها', 'Finished'), [l('مقال قصير', 'A short essay'), l('قصة قصيرة', 'A short story'), l('رسالة لنفسك بعد سنة', 'A letter to yourself in a year')]),
      S('habits', l('عادات', 'Habits'), l('ثابتة', 'Stuck'), [l('300 كلمة في اليوم', '300 words a day'), l('مراجعة مسودة كل أسبوع', 'Revise a draft weekly')]),
      S('ideas', l('أفكار', 'Ideas'), l('كتبتها', 'Written'), [l('موقف حصل النهارده', 'Something that happened today')]),
    ],
    sessionIdeas: [l('اكتب 15 دقيقة من غير ما تمسح', 'Write 15 minutes without deleting'), l('عدّل فقرة واحدة بس', 'Revise just one paragraph')],
  },
  {
    key: 'language', name: l('لغة جديدة', 'A new language'), blurb: l('مهارات، ممارسة يومية، ومصادر', 'Skills, daily practice and sources'),
    style: 'teal', icon: 'M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6', days: [0, 1, 2, 3, 4], minutes: 20,
    sections: [
      S('skills', l('مهارات', 'Skills'), l('اتعلمتها', 'Learned'), [l('100 كلمة أساسية', '100 core words'), l('الأرقام والتواريخ', 'Numbers and dates'), l('تقديم نفسك', 'Introducing yourself'), l('محادثة 5 دقايق', 'A 5-minute conversation'), l('قراءة نص قصير', 'Reading a short text')]),
      S('practice', l('ممارسة', 'Practice'), l('ثابتة', 'Stuck'), [l('مراجعة بطاقات يومية', 'Daily flashcards'), l('حلقة بودكاست باللغة', 'A podcast episode in it'), l('تغيير لغة الموبايل', 'Switch your phone language')]),
    ],
    sessionIdeas: [l('10 دقايق بطاقات + 10 استماع', '10 min flashcards + 10 listening'), l('اوصف يومك بصوت عالي', 'Describe your day out loud')],
  },
  {
    key: 'running', name: l('جري', 'Running'), blurb: l('أهداف جري وخطة ومعدات', 'Running goals, plan and gear'),
    style: 'lime', icon: 'M13 4a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 22l3-6 3 2v6M5 12l3-4 4 1 3 3 3 1M10 16l-2-4', days: [0, 2, 4], minutes: 30,
    sections: [
      S('goals', l('أهداف', 'Goals'), l('اتحققت', 'Done'), [l('5 كم من غير وقوف', '5 km without stopping'), l('3 مرات في الأسبوع لمدة شهر', '3 times a week for a month'), l('أول سباق 10 كم', 'First 10 km race')]),
      S('plan', l('خطة الجري', 'Plan'), l('عملتها', 'Done'), [l('إحماء 5 دقايق', '5-minute warm-up'), l('دقيقة جري ودقيقة مشي × 10', '1 min run / 1 min walk × 10'), l('جرية طويلة هادية آخر الأسبوع', 'A long easy run at the weekend')]),
      GEAR([l('جزمة جري', 'Running shoes'), l('ساعة أو تطبيق للمسافة', 'A watch or app for distance')]),
    ],
    sessionIdeas: [l('ابدأ أبطأ من ما انت متخيل', 'Start slower than you think'), l('اختم بإطالة 5 دقايق', 'Finish with 5 minutes of stretching')],
  },
  {
    key: 'gardening', name: l('زراعة', 'Gardening'), blurb: l('نباتات، رعاية، ومعدات', 'Plants, care and gear'),
    style: 'moss', icon: 'M7 20h10M10 20c5.5-2.5 2.8-6.4 2-10M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8zM14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z', days: [1, 4], minutes: 20,
    sections: [
      S('plants', l('نباتات', 'Plants'), l('بتطلع', 'Growing'), [l('ريحان', 'Basil'), l('نعناع', 'Mint'), l('صبار', 'Cactus'), l('طماطم شيري', 'Cherry tomatoes')]),
      S('care', l('رعاية', 'Care'), l('اتعملت', 'Done'), [l('سقاية مرتين في الأسبوع', 'Water twice a week'), l('تسميد كل شهر', 'Feed monthly'), l('تغيير القصرية لما تكبر', 'Repot when it grows')]),
      GEAR([l('تربة', 'Potting soil'), l('مقص تقليم', 'Pruning shears'), l('رشاشة مية', 'Spray bottle')]),
    ],
    sessionIdeas: [l('بص على الورق من تحت', 'Check under the leaves'), l('صوّر النبتة كل أسبوع عشان تشوف الفرق', 'Photograph each plant weekly')],
  },
  {
    key: 'chess', name: l('شطرنج', 'Chess'), blurb: l('تكتيكات، افتتاحيات، وأهداف', 'Tactics, openings and goals'),
    style: 'night', icon: 'M9 21h6M8 17h8l1 4H7zM12 3v3M10.5 4.5h3M9 9a3 3 0 0 1 6 0c0 2-1 3-1 5h-4c0-2-1-3-1-5z', days: [1, 3, 5], minutes: 30,
    sections: [
      S('skills', l('مهارات', 'Skills'), l('اتعلمتها', 'Learned'), [l('الشوكة والتثبيت', 'Forks and pins'), l('افتتاحية واحدة بالأبيض', 'One opening as White'), l('افتتاحية واحدة بالأسود', 'One defence as Black'), l('نهايات الملك والعسكري', 'King and pawn endings'), l('تحليل دور بعد ما تخلص', 'Reviewing your games')]),
      S('goals', l('أهداف', 'Goals'), l('اتحققت', 'Done'), [l('10 ألغاز كل يوم لأسبوع', '10 puzzles a day for a week'), l('دور طويل كل أسبوع', 'One long game a week')]),
    ],
    sessionIdeas: [l('15 دقيقة ألغاز + دور + تحليل', '15 min puzzles + a game + review')],
  },
  {
    key: 'film', name: l('أفلام ومسلسلات', 'Films & series'), blurb: l('قائمة مشاهدة وملاحظات', 'A watchlist and notes'),
    style: 'aurora', icon: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4', days: [4, 5], minutes: 120,
    sections: [
      S('watch', l('عاوز أشوف', 'Watchlist'), l('شفته', 'Watched'), [l('فيلم كلاسيكي', 'A classic film'), l('فيلم وثائقي', 'A documentary'), l('فيلم بلغة تانية', 'A film in another language'), l('مسلسل قصير', 'A short series')]),
      S('themes', l('مواضيع عاوز أستكشفها', 'Themes to explore'), l('اتشافت', 'Explored'), [l('أفلام مخرج واحد', "One director's films"), l('أفلام سنة معينة', 'Films from one year')]),
    ],
    sessionIdeas: [l('اكتب سطرين بعد كل فيلم', 'Write two lines after each film')],
  },
  {
    key: 'crafts', name: l('أشغال يدوية', 'Crafts'), blurb: l('كروشيه، خشب، خياطة… مشاريع ومهارات', 'Crochet, wood, sewing… projects and skills'),
    style: 'mint', icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z', days: [6], minutes: 45,
    sections: [
      S('projects', l('قطع عاوز أعملها', 'Things to make'), l('عملتها', 'Made'), [l('أول قطعة صغيرة', 'A first small piece'), l('هدية لحد', 'A gift for someone'), l('حاجة مفيدة للبيت', 'Something useful at home')]),
      S('skills', l('مهارات', 'Skills'), l('اتعلمتها', 'Learned'), [l('الغرز الأساسية', 'Basic stitches'), l('القياس والقص', 'Measuring and cutting'), l('التشطيب', 'Finishing')]),
      GEAR([l('أدوات أساسية', 'Basic tools'), l('خامات للتجربة', 'Practice materials')]),
    ],
    sessionIdeas: [l('خلّص جزء صغير واحد', 'Finish one small part')],
  },
  {
    key: 'custom', name: l('هواية تانية', 'Something else'), blurb: l('ابدأ فاضي وسمّي الأقسام بنفسك', 'Start blank'),
    style: 'ocean', icon: 'M12 5v14M5 12h14', days: [], minutes: 30,
    sections: [
      S('skills', l('مهارات', 'Skills'), l('اتعلمتها', 'Learned'), []),
      S('ideas', l('أفكار', 'Ideas'), l('اتعملت', 'Done'), []),
      GEAR([]),
    ],
    sessionIdeas: [],
  },
]

export const templateOf = (k: string) => TEMPLATES.find((t) => t.key === k) ?? TEMPLATES[TEMPLATES.length - 1]
export const tr = (x: L, lang: Lang) => x[lang]

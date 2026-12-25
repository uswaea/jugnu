// Everything Jugnu says in the family's chat, in three languages.
// Kind and honest: never promise that someone will be found, and never pretend that Jugnu is a person.
//
// labels: written before each answer in the message that the control room and the agent read.
// The agent finds the family's language from the words in that message (agent/tools/ask_family.py), so in English
// letters the labels are words that it does not count. Never put an example time or a place name in a label.
const LABELS = ['', 'Last contact', 'Place', 'Vehicle', 'More']

export const LANGUAGES = [['en', 'English'], ['roman', 'Roman Urdu'], ['ur', 'اردو']]

export const TEXT = {
  en: {
    labels: LABELS, notKnown: 'unknown',
    hello: ['I am sorry. This must be very hard for you.', 'I am Jugnu, the control room’s automatic helper. We will take this one step at a time.'],
    questions: [
      'Who is missing? Tell me their names, and how many people are together.',
      'When did you last hear from them? Tell me the day and the hour, as near as you can.',
      'Where were they then, and where were they going? Please also name a bigger place near there.',
      'What were they travelling in? The colour helps too.',
      'Is there anything else you want to tell us? You can also correct something.',
    ],
    help: { 1: 'Your phone may show the time. Open your last call or message with them and look. I will wait here.', 2: 'Do you know which town they left from, or where they were going? Either one helps.' },
    thanks: ['Thank you for telling me. The next two things help rescuers the most.', 'Thank you. That helps.', 'Thank you. That helps.', 'Thank you.'],
    fine: 'That is all right. You do not have to know everything.',
    fineAgain: 'That is all right. Thank you for trying.',
    haveIt: 'Yes, you told me. Thank you.',
    dontKnow: 'I do not know', already: 'I already said it', sendNow: 'That is all, send it now', noMore: 'No, send it now',
    write: 'Write here', send: 'Send', full: 'This message is full. Press Send to go on.',
    notYet: 'The control room gets this when you finish.',
    sending: 'Sending this to the control room...',
    sent: ['The control room has your message now. Thank you, you have helped.', 'A person there will check it and may call you, so please keep your phone on.', 'You can keep this page open. If we need to ask something, I will ask you here. If you can, stay with someone while you wait.'],
    oneMore: 'I have one more question. If you do not know, that is all right.',
    passed: 'Thank you. The control room has your answer now.',
    other: 'A message was already sent with this link, so what you wrote here was not sent. Please tell the control room when they call.',
    changed: 'The question changed, so that answer was not saved.',
    failed: 'Not sent yet. Check your signal. I keep trying.', failedAnswer: 'Not sent. Check your signal and press Send again.',
    offline: 'No connection. I keep trying.',
    change: 'Language',
  },
  roman: {
    labels: LABELS, notKnown: 'unknown',
    hello: ['Mujhe afsos hai. Yeh waqt aap ke liye bohat mushkil hoga.', 'Main Jugnu hoon, control room ka automatic madadgar. Hum aik aik kar ke baat karein ge.'],
    questions: [
      'Kaun lapata hai? Un ke naam batayein, aur yeh ke kitne log sath hain.',
      'Un se aakhri baar raabta kab hua tha? Din batayein, aur taqreeban kitne baje thay.',
      'Us waqt woh kahan thay, aur kahan ja rahe thay? Qareeb ki kisi bari jagah ka naam bhi likh dein.',
      'Woh kis gari mein thay? Gari ka rang bhi batayein.',
      'Kya aap kuch aur batana chahte hain? Aap koi baat durust bhi kar sakte hain.',
    ],
    help: { 1: 'Shayad aap ke phone mein waqt mil jaye. Un ki aakhri call ya message khol kar dekhein. Main yahin hoon.', 2: 'Kya maloom hai ke woh kis sheher se nikle thay, ya kahan ja rahe thay? Aik baat bhi kaafi hai.' },
    thanks: ['Batane ka shukriya. Agli do baatein rescue team ki sab se zyada madad karti hain.', 'Shukriya. Is se madad milegi.', 'Shukriya. Is se madad milegi.', 'Shukriya.'],
    fine: 'Koi baat nahi. Sab kuch maloom hona zaroori nahi.',
    fineAgain: 'Koi baat nahi. Koshish ka shukriya.',
    haveIt: 'Ji, aap ne bata diya tha. Shukriya.',
    dontKnow: 'Maloom nahi', already: 'Pehle bata diya', sendNow: 'Bas itna hi, bhej dein', noMore: 'Nahi, bhej dein',
    write: 'Yahan likhein', send: 'Bhejein', full: 'Yeh paigham poora bhar gaya. Aage barhne ke liye Bhejein dabayein.',
    notYet: 'Baat poori hone par yeh control room ko mil jaye ga.',
    sending: 'Control room ko bheja ja raha hai...',
    sent: ['Aap ka paigham control room ko mil gaya hai. Shukriya, aap ne madad ki hai.', 'Wahan aik shakhs isay dekhe ga aur aap ko call kar sakta hai, is liye phone on rakhein.', 'Yeh page khula rakh sakte hain. Kuch poochna hua to yahin poochein ge. Ho sake to intezar mein kisi ke sath rahein.'],
    oneMore: 'Aik aur sawal hai. Agar maloom nahi to koi baat nahi.',
    passed: 'Shukriya. Aap ka jawab control room ko mil gaya hai.',
    other: 'Is link se pehle hi aik paigham bheja ja chuka hai, is liye aap ki yeh baat nahi bheji gayi. Jab control room call kare to unhein bata dein.',
    changed: 'Sawal badal gaya tha, is liye woh jawab save nahi hua.',
    failed: 'Abhi nahi bheja gaya. Signal dekhein. Koshish jari hai.', failedAnswer: 'Nahi bheja gaya. Signal dekhein aur dobara Bhejein dabayein.',
    offline: 'Connection nahi hai. Koshish jari hai.',
    change: 'Zaban',
  },
  ur: {
    labels: ['', 'آخری رابطہ', 'جگہ', 'گاڑی', 'مزید'], notKnown: 'معلوم نہیں',
    hello: ['مجھے افسوس ہے۔ یہ وقت آپ کے لیے بہت مشکل ہوگا۔', 'میں جگنو ہوں، کنٹرول روم کا خودکار مددگار۔ ہم ایک ایک کر کے بات کریں گے۔'],
    questions: [
      'کون لاپتہ ہے؟ ان کے نام بتائیں، اور یہ کہ کتنے لوگ ساتھ ہیں۔',
      'ان سے آخری بار رابطہ کب ہوا تھا؟ دن بتائیں، اور تقریباً کتنے بجے تھے۔',
      'اس وقت وہ کہاں تھے، اور کہاں جا رہے تھے؟ قریب کی کسی بڑی جگہ کا نام بھی لکھ دیں۔',
      'وہ کس گاڑی میں تھے؟ گاڑی کا رنگ بھی بتائیں۔',
      'کیا آپ کچھ اور بتانا چاہتے ہیں؟ آپ کوئی بات درست بھی کر سکتے ہیں۔',
    ],
    help: { 1: 'شاید آپ کے فون میں وقت مل جائے۔ ان کی آخری کال یا میسج کھول کر دیکھیں۔ میں یہیں ہوں۔', 2: 'کیا معلوم ہے کہ وہ کس شہر سے نکلے تھے، یا کہاں جا رہے تھے؟ ایک بات بھی کافی ہے۔' },
    thanks: ['بتانے کا شکریہ۔ اگلی دو باتیں ریسکیو ٹیم کی سب سے زیادہ مدد کرتی ہیں۔', 'شکریہ۔ اس سے مدد ملے گی۔', 'شکریہ۔ اس سے مدد ملے گی۔', 'شکریہ۔'],
    fine: 'کوئی بات نہیں۔ سب کچھ معلوم ہونا ضروری نہیں۔',
    fineAgain: 'کوئی بات نہیں۔ کوشش کا شکریہ۔',
    haveIt: 'جی، آپ نے بتا دیا تھا۔ شکریہ۔',
    dontKnow: 'معلوم نہیں', already: 'پہلے بتا دیا', sendNow: 'بس اتنا ہی، بھیج دیں', noMore: 'نہیں، بھیج دیں',
    write: 'یہاں لکھیں', send: 'بھیجیں', full: 'یہ پیغام پورا بھر گیا ہے۔ آگے بڑھنے کے لیے بھیجیں دبائیں۔',
    notYet: 'بات پوری ہونے پر یہ کنٹرول روم کو مل جائے گا۔',
    sending: 'کنٹرول روم کو بھیجا جا رہا ہے...',
    sent: ['آپ کا پیغام کنٹرول روم کو مل گیا ہے۔ شکریہ، آپ نے مدد کی ہے۔', 'وہاں ایک شخص اسے دیکھے گا اور آپ کو کال کر سکتا ہے، اس لیے فون آن رکھیں۔', 'یہ صفحہ کھلا رکھ سکتے ہیں۔ کچھ پوچھنا ہوا تو یہیں پوچھیں گے۔ ہو سکے تو انتظار میں کسی کے ساتھ رہیں۔'],
    oneMore: 'ایک اور سوال ہے۔ اگر معلوم نہیں تو کوئی بات نہیں۔',
    passed: 'شکریہ۔ آپ کا جواب کنٹرول روم کو مل گیا ہے۔',
    other: 'اس لنک سے پہلے ہی ایک پیغام بھیجا جا چکا ہے، اس لیے آپ کی یہ بات نہیں بھیجی گئی۔ جب کنٹرول روم کال کرے تو انہیں بتا دیں۔',
    changed: 'سوال بدل گیا تھا، اس لیے وہ جواب محفوظ نہیں ہوا۔',
    failed: 'ابھی نہیں بھیجا گیا۔ سگنل دیکھیں۔ کوشش جاری ہے۔', failedAnswer: 'نہیں بھیجا گیا۔ سگنل دیکھیں اور دوبارہ بھیجیں دبائیں۔',
    offline: 'کنکشن نہیں ہے۔ کوشش جاری ہے۔',
    change: 'زبان',
  },
}

export const LONGEST = 1000 // the same limit as the reports and questions tables

// THE ORDER OF THE CHAT
// answers: [{ q, kind, said }]. q is the number of the question. kind is 'said', 'unknown' or 'already'.
const WHEN = 1
const WHERE = 2
const LAST = 4

// Typed instead of pressing the button
const DONT_KNOW = /^(i )?(do not know|don['\u2019]?t know|not sure|no idea|idk|pat[ah] nahi|maloom nahi|معلوم نہیں|پت[اہ] نہیں)n?[.!۔]*$/i
export const kindOf = (said) => (DONT_KNOW.test(said) ? 'unknown' : 'said')

// What to ask next: { q, again }, or null at the end.
// Without a time and a place the road score cannot use a report. So when one of them is missing, Jugnu helps once
// (again: true) and then goes on. It never stops a family from sending what they have.
// A time without a number, such as "morning", counts as missing: the agent would have to guess the hour.
export function nextStep(answers) {
  const last = answers.at(-1)
  if (!last) return { q: 0, again: false }
  const helped = answers.at(-2)?.q === last.q
  const missing = (last.q === WHEN || last.q === WHERE) && (last.kind === 'unknown' || (last.q === WHEN && last.kind === 'said' && !/\p{Nd}/u.test(last.said)))
  if (missing && !helped) return { q: last.q, again: true }
  return last.q < LAST ? { q: last.q + 1, again: false } : null
}

// They can finish early only after the time and the place.
export const canFinish = (step) => step.q > WHERE

// One link holds one message, so the whole chat becomes one message. The family's own words come first.
export function toMessage(answers, text) {
  return text.labels.map((label, q) => {
    const mine = answers.filter((a) => a.q === q)
    const said = mine.filter((a) => a.kind === 'said').map((a) => a.said).join(', ')
    const value = said || (mine.some((a) => a.kind === 'unknown') ? text.notKnown : '')
    return value && (label ? `${label}: ${value}` : value)
  }).filter(Boolean).join('\n').slice(0, LONGEST)
}

// How long the next answer can be, so that the questions after it still have some space.
export function spaceLeft(answers, text, { q, again }) {
  const after = text.labels.slice(q + 1).reduce((sum, label) => sum + label.length + 43, 0)
  const help = (q <= WHEN && !again ? 42 : 0) + (q <= WHERE && !(q === WHERE && again) ? 42 : 0) // a second answer to when or where
  return LONGEST - toMessage(answers, text).length - (again ? 2 : text.labels[q].length + 3) - after - help
}

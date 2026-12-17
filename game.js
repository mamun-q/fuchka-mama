'use strict';
/* ফুচকা মামা — tap game. One plate at a time; serve by tapping the customer. */
const $ = (id) => document.getElementById(id);
const BN = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
const bn = (n) => String(n).replace(/\d/g, (d) => BN[+d]);

const FACES = ['🧑','👩','🧔','👵','👦','👧','🧕','👴','👱‍♀️','🧑‍🎓'];
const CLD = 'https://res.cloudinary.com/e3sdmsgs/image/upload/f_auto,q_auto,w_360/';
const PORTRAITS = [
  { img: CLD + 'v1795980345/fclpijdbfn86w01pmdby.jpg', lang: 'bn' },
  { img: CLD + 'v1795980346/ip7pj0xfqem9uta8qnvi.jpg', lang: 'bn' },
  { img: CLD + 'v1795980347/i9cf27gqeeexnwy35ox7.jpg', lang: 'bn' },
  { img: CLD + 'v1795980348/lgbb85i23dphuluipwts.jpg', lang: 'bn' },
  { img: CLD + 'v1795980349/quzueqgli2mhvqbr1f17.jpg', lang: 'bn' },
  { img: CLD + 'v1795980350/y7t4vypr9cndamx3umlm.jpg', lang: 'hi' },
];
const enteredIds = new Set();
const PRICE = { none: 30, egg: 40, doi: 50 };
const EXTRA_LABEL = { none: 'সাধারণ', egg: 'ডিম ফুচকা', doi: 'দই ফুচকা' };

let day = 1, money = 0, dayMoney = 0, streak = 0, strikes = 0;
let best = +(localStorage.getItem('fm_best') || 0);
let customers = []; // {id, face, tok:'jhal'|'misti', extra:'none'|'egg'|'doi', patience, maxPatience}
const custEls = new Map(); // id -> {root, fill}
let lastReady = false;
let plate = null;   // {shell, fill, tok, extra}
let timeLeft = 90, playing = false, custSeq = 0, spawnIn = 0, lastTs = 0;

const el = {
  day: $('hudDay'), money: $('hudMoney'), streak: $('hudStreak'), strikes: $('hudStrikes'),
  best: $('hudBest'), time: $('hudTime'), timerFill: $('timerFill'),
  customers: $('customers'), msg: $('msgLine'), bubble: $('stageBubble'), mama: $('mamaImg'), plateItems: $('plateItems'), plateStatus: $('plateStatus'),
  overlay: $('startOverlay'), dayResult: $('dayResult'), btnStart: $('btnStart'), btnNextDay: $('btnNextDay'),
  btnShare: $('btnShare'), name: $('playerName'),
  btns: { shell: $('btnShell'), fill: $('btnFill'), jhal: $('btnTokJhal'), misti: $('btnTokMisti'), egg: $('btnEgg'), doi: $('btnDoi'), trash: $('btnTrash') },
};

el.name.value = localStorage.getItem('fm_name') || '';
el.best.textContent = '৳' + bn(best);

function say(text) {
  el.msg.textContent = text;
  if (el.bubble) el.bubble.textContent = text;
}
function mamaReact(cls) {
  if (!el.mama) return;
  el.mama.classList.remove('react-happy', 'react-no');
  void el.mama.offsetWidth;
  el.mama.classList.add(cls);
  setTimeout(() => el.mama.classList.remove(cls), 750);
}
function coinFloat(amount) {
  const host = el.money.parentElement;
  if (!host) return;
  const s = document.createElement('span');
  s.className = 'coin-float';
  s.textContent = '+৳' + bn(amount);
  host.appendChild(s);
  setTimeout(() => s.remove(), 1000);
}

/* Funny voices: Bangla customers (bn) + Indian customers (hi), via the device speech engine. */
let voiceOn = localStorage.getItem('fm_voice') !== 'off';
let lastSpoke = 0;
const LINES = {
  bn_order: ['মামা, এক প্লেট ফুচকা!', 'মামা, জলদি করো, খিদে পাইছে!', 'মামা, টকটা ঝাল করে দিও!'],
  bn_happy: ['আহ, দারুণ হইছে মামা!', 'মজা পাইছি মামা!', 'সেরা ফুচকা মামা!'],
  bn_wrong: ['এটা কী দিলা মামা?!', 'আমি এটা চাই নাই!'],
  bn_angry: ['ধুর, আর আসব না!', 'এত দেরি! গেলাম!'],
  hi_order: ['भैया, गोलगप्पा दीजिए!', 'भैया, जल्दी करो, भूख लगी है!'],
  hi_happy: ['बहुत बढ़िया भैया!', 'मज़ा आ गया भैया!'],
  hi_wrong: ['अरे भैया, ये क्या दिया?!'],
  hi_angry: ['अरे भैया, बहुत देर कर दी!'],
};
function pickVoice(lang) {
  try {
    const vs = speechSynthesis.getVoices();
    return vs.find((v) => v.lang && v.lang.toLowerCase().startsWith(lang)) || null;
  } catch (e) { return null; }
}
function speak(kind, lang) {
  if (!voiceOn || !('speechSynthesis' in window)) return;
  try {
    const now = performance.now();
    if (now - lastSpoke < 2200) return;
    lastSpoke = now;
    const lines = LINES[lang + '_' + kind] || LINES['bn_' + kind];
    if (!lines || !lines.length) return;
    const u = new SpeechSynthesisUtterance(lines[Math.floor(Math.random() * lines.length)]);
    const v = pickVoice(lang === 'hi' ? 'hi' : 'bn');
    if (v) u.voice = v;
    u.lang = lang === 'hi' ? 'hi-IN' : 'bn-BD';
    u.rate = 1.05; u.pitch = 1.1 + Math.random() * 0.4;
    speechSynthesis.speak(u);
  } catch (e) { /* voice must never break the game */ }
}
/* Meme reactions: big on-screen pop + spoken in a funny high pitch. */
const MEMES = ['সেই হইছে মামা!', 'ও মা গো, সেরা!', 'খাইছে আমারে!', 'প্যারা নাই, চিল করো!', 'মামা তুমি ওস্তাদ!', 'হায় হায়, কী হইলো!', 'একদম ফাটাফাটি!', 'বাপ রে বাপ!'];
let memeTimer = null;
function showMeme() {
  const t = MEMES[Math.floor(Math.random() * MEMES.length)];
  const pop = $('memePop');
  pop.textContent = t;
  pop.classList.remove('hidden');
  pop.style.animation = 'none'; void pop.offsetWidth; pop.style.animation = '';
  clearTimeout(memeTimer);
  memeTimer = setTimeout(() => pop.classList.add('hidden'), 1450);
  if (voiceOn && 'speechSynthesis' in window) {
    try {
      const u = new SpeechSynthesisUtterance(t);
      const v = pickVoice('bn'); if (v) u.voice = v;
      u.lang = 'bn-BD'; u.rate = 1.1; u.pitch = 1.5;
      speechSynthesis.speak(u); lastSpoke = performance.now();
    } catch (e) { /* voice must never break the game */ }
  }
}
const voiceState = $('voiceState');
function renderVoiceBtn() { voiceState.textContent = voiceOn ? 'চালু' : 'বন্ধ'; }
$('voiceToggle').addEventListener('click', () => {
  voiceOn = !voiceOn;
  localStorage.setItem('fm_voice', voiceOn ? 'on' : 'off');
  if (!voiceOn && 'speechSynthesis' in window) speechSynthesis.cancel();
  renderVoiceBtn();
});
renderVoiceBtn();
if ('speechSynthesis' in window) speechSynthesis.getVoices();

function newPlate() { plate = { shell: false, fill: false, tok: null, extra: 'none' }; renderPlate(); }
function plateReady() { return plate && plate.shell && plate.fill && plate.tok; }
function plateDesc() {
  if (!plate || !plate.shell) return 'প্লেট খালি';
  const parts = ['খোসা'];
  if (plate.fill) parts.push('আলু ভর্তা');
  if (plate.tok) parts.push(plate.tok === 'jhal' ? 'ঝাল টক' : 'মিষ্টি টক');
  if (plate.extra === 'egg') parts.push('ডিম');
  if (plate.extra === 'doi') parts.push('দই');
  return parts.join(' + ') + (plateReady() ? ' — তৈরি!' : '');
}
function renderPlate() {
  el.plateItems.innerHTML = '';
  if (plate && plate.shell) {
    const count = plate.fill ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const d = document.createElement('div');
      d.className = 'piece' + (plate.extra === 'egg' ? ' egg' : plate.extra === 'doi' ? ' doi' : '');
      el.plateItems.appendChild(d);
    }
  }
  el.plateStatus.textContent = plateDesc();
  el.btns.shell.disabled = !playing || !plate || plate.shell;
  el.btns.fill.disabled = !playing || !plate || !plate.shell || plate.fill;
  el.btns.jhal.disabled = !playing || !plateReady0() || !!plate.tok;
  el.btns.misti.disabled = el.btns.jhal.disabled;
  el.btns.egg.disabled = !playing || !plate || !plate.shell || plate.extra !== 'none';
  el.btns.doi.disabled = el.btns.egg.disabled;
  el.btns.trash.disabled = !playing || !plate || !plate.shell;
  renderCustomers();
}
function plateReady0() { return plate && plate.shell && plate.fill; }

function spawnCustomer() {
  const maxPatience = Math.max(11, 23 - day * 1.3);
  const extraRoll = Math.random();
  const extra = extraRoll < 0.55 ? 'none' : extraRoll < 0.78 ? 'egg' : 'doi';
  const p = PORTRAITS[Math.floor(Math.random() * PORTRAITS.length)];
  const c = {
    id: ++custSeq,
    face: FACES[Math.floor(Math.random() * FACES.length)],
    img: p.img,
    tok: Math.random() < 0.5 ? 'jhal' : 'misti',
    extra,
    lang: p.lang,
    patience: maxPatience, maxPatience,
  };
  customers.push(c);
  if (Math.random() < 0.45) speak('order', c.lang);
  renderCustomers();
}
function orderText(c) {
  return EXTRA_LABEL[c.extra] + ' · ' + (c.tok === 'jhal' ? 'ঝাল টক' : 'মিষ্টি টক');
}
function renderCustomers() {
  el.customers.innerHTML = '';
  custEls.clear();
  lastReady = plateReady();
  for (let i = 0; i < 3; i++) {
    const c = customers[i];
    const div = document.createElement('div');
    if (!c) {
      div.className = 'cust empty';
      div.textContent = 'কাস্টমার আসছে…';
    } else {
      div.className = 'cust' + (lastReady ? ' ready' : '') + (enteredIds.has(c.id) ? '' : ' enter');
      enteredIds.add(c.id);
      const pct = Math.max(0, (c.patience / c.maxPatience) * 100);
      const face = document.createElement('div'); face.className = 'face';
      const pic = document.createElement('img');
      pic.className = 'cust-img'; pic.src = c.img; pic.alt = 'কাস্টমার'; pic.loading = 'lazy';
      pic.addEventListener('error', () => { pic.remove(); face.textContent = c.face; face.classList.add('emoji-face'); });
      face.appendChild(pic);
      const order = document.createElement('div'); order.className = 'order'; order.textContent = orderText(c);
      const bar = document.createElement('div'); bar.className = 'patience';
      const fill = document.createElement('div'); fill.style.width = pct + '%';
      if (pct < 30) fill.className = 'low';
      bar.appendChild(fill);
      div.append(face, order, bar);
      div.addEventListener('click', () => serve(c.id, div));
      custEls.set(c.id, { root: div, fill });
    }
    el.customers.appendChild(div);
  }
}
function updatePatienceBars() {
  for (const c of customers) {
    const rec = custEls.get(c.id);
    if (!rec) continue;
    const pct = Math.max(0, (c.patience / c.maxPatience) * 100);
    rec.fill.style.width = pct + '%';
    rec.fill.classList.toggle('low', pct < 30);
    rec.root.classList.toggle('hurry', pct < 30);
  }
  if (plateReady() !== lastReady) renderCustomers();
}
function serve(id, cardEl) {
  if (!playing) return;
  const idx = customers.findIndex((c) => c.id === id);
  if (idx < 0) return;
  const c = customers[idx];
  if (!plate || !plate.shell) { say('আগে প্লেটে ফুচকা বানাও!'); return; }
  if (!plateReady()) { say('প্লেট এখনো তৈরি হয়নি — ' + (plate.fill ? 'টক দাও' : 'আলু ভর্তা দাও')); mamaReact('react-no'); cardEl.classList.add('shake'); setTimeout(() => cardEl.classList.remove('shake'), 320); return; }
  if (plate.tok !== c.tok || plate.extra !== c.extra) {
    say('ভুল অর্ডার! ও চেয়েছিল: ' + orderText(c) + ' — প্লেট ফেলে আবার বানাও।');
    mamaReact('react-no');
    speak('wrong', c.lang);
    cardEl.classList.add('shake'); setTimeout(() => cardEl.classList.remove('shake'), 320);
    streak = 0; newPlate(); updateHud(); return;
  }
  let earn = PRICE[c.extra];
  const pct = c.patience / c.maxPatience;
  if (pct > 0.6) earn += 10; else if (pct > 0.35) earn += 5;
  streak += 1;
  if (streak >= 3) earn += Math.min(15, (streak - 2) * 5);
  money += earn; dayMoney += earn;
  mamaReact('react-happy');
  coinFloat(earn);
  say(c.face + ' খুশি! +৳' + bn(earn) + (streak >= 3 ? ' · ধারাবাহিক ' + bn(streak) : ''));
  if (streak >= 3 || Math.random() < 0.22) showMeme(); else speak('happy', c.lang);
  customers.splice(idx, 1);
  newPlate(); updateHud();
}
function updateHud() {
  el.day.textContent = bn(day);
  el.money.textContent = '৳' + bn(money);
  el.streak.textContent = bn(streak);
  el.strikes.textContent = bn(strikes) + '/৩';
  el.best.textContent = '৳' + bn(Math.max(best, dayMoney));
  el.time.textContent = 'সময়: ' + bn(Math.max(0, Math.ceil(timeLeft))) + ' সেকেন্ড';
  el.timerFill.style.width = Math.max(0, (timeLeft / 90) * 100) + '%';
}

el.btns.shell.addEventListener('click', () => { if (plate) { plate.shell = true; renderPlate(); } });
el.btns.fill.addEventListener('click', () => { if (plate) { plate.fill = true; renderPlate(); } });
el.btns.jhal.addEventListener('click', () => { if (plate) { plate.tok = 'jhal'; renderPlate(); } });
el.btns.misti.addEventListener('click', () => { if (plate) { plate.tok = 'misti'; renderPlate(); } });
el.btns.egg.addEventListener('click', () => { if (plate) { plate.extra = 'egg'; renderPlate(); } });
el.btns.doi.addEventListener('click', () => { if (plate) { plate.extra = 'doi'; renderPlate(); } });
el.btns.trash.addEventListener('click', () => { newPlate(); say('প্লেট ফেলে দেওয়া হলো।'); });

function startDay() {
  const name = el.name.value.trim();
  if (name) localStorage.setItem('fm_name', name);
  money = day === 1 ? 0 : money;
  dayMoney = 0; streak = 0; strikes = 0; customers = []; enteredIds.clear(); timeLeft = 90; spawnIn = 0.4;
  playing = true; newPlate(); lastTs = performance.now();
  el.overlay.classList.add('hidden');
  say('দিন ' + bn(day) + ' শুরু! কাস্টমার আসছে…');
  updateHud(); renderCustomers();
  requestAnimationFrame(tick);
}
function endDay(reason) {
  playing = false;
  if (reason === 'time') showMeme();
  if (dayMoney > best) { best = dayMoney; localStorage.setItem('fm_best', String(best)); }
  el.dayResult.textContent = (reason === 'strikes'
    ? 'তিনজন কাস্টমার রেগে চলে গেছে — দিন শেষ!'
    : 'দিন শেষ!') + ' আজকের আয় ৳' + bn(dayMoney) + ' · মোট ৳' + bn(money) + ' · সেরা ৳' + bn(best);
  el.btnStart.classList.add('hidden');
  el.btnNextDay.classList.remove('hidden');
  el.btnShare.classList.remove('hidden');
  el.overlay.classList.remove('hidden');
  say('দিন ' + bn(day) + ' শেষ হলো।');
  updateHud();
}
function tick(ts) {
  if (!playing) return;
  const dt = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
  timeLeft -= dt;
  spawnIn -= dt;
  if (spawnIn <= 0 && customers.length < 3) {
    spawnCustomer();
    spawnIn = Math.max(2.1, 4.4 - day * 0.25) * (0.75 + Math.random() * 0.5);
  }
  let changed = false;
  for (let i = customers.length - 1; i >= 0; i--) {
    customers[i].patience -= dt;
    if (customers[i].patience <= 0) {
      speak('angry', customers[i].lang);
      mamaReact('react-no');
      customers.splice(i, 1);
      strikes += 1; streak = 0; changed = true;
      say('একজন কাস্টমার রেগে চলে গেল! (' + bn(strikes) + '/৩)');
    }
  }
  if (strikes >= 3) { endDay('strikes'); return; }
  if (timeLeft <= 0) { endDay('time'); return; }
  if (changed) renderCustomers();
  updatePatienceBars(); updateHud();
  requestAnimationFrame(tick);
}

el.btnStart.addEventListener('click', () => { day = 1; money = 0; startDay(); });
el.btnNextDay.addEventListener('click', () => { day += 1; startDay(); });
el.btnShare.addEventListener('click', async () => {
  const text = 'আমি ফুচকা মামা গেমে দিন ' + bn(day) + ' পর্যন্ত খেলে ৳' + bn(money) + ' আয় করেছি! তুমি পারবে? খেলো: https://mamun-q.github.io/fuchka-mama/';
  if (navigator.share) { try { await navigator.share({ title: 'ফুচকা মামা', text }); } catch (e) { /* cancelled */ } }
  else if (navigator.clipboard) { await navigator.clipboard.writeText(text); say('স্কোর কপি হয়েছে — বন্ধুদের পাঠিয়ে দাও!'); }
});

newPlate(); updateHud(); renderCustomers();

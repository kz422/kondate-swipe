// トップの札。料理と出やすさ、ひとことは dishes.js（アプリから書き出したもの）を使う。
const GENRES = [
  ['和食', '--matcha', '--paper'], ['洋食', '--tomato', '--paper'],
  ['中華', '--mustard', '--ink'], ['韓国・エスニック', '--eggplant', '--paper'],
];
const DISHES = KONDATE.dishes.map(([cols, genre, minutes, night, day, groups]) => {
  const columns = cols.split('|');
  return { columns, name: columns.join(''), genre, minutes, night, day, groups };
});
const $ = (id) => document.getElementById(id);
const find = (name) => DISHES.find((d) => d.name === name);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const daytime = new Date().getHours() < 15;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function paint(node, dish) {
  node.style.setProperty('--bg', `var(${GENRES[dish.genre][1]})`);
  node.style.setProperty('--fg', `var(${GENRES[dish.genre][2]})`);
}

function nameOf(dish) {
  const node = el('div', 'name', ...dish.columns.map((c) => el('span', '', c)));
  const longest = Math.max(...dish.columns.map((c) => c.length));
  node.style.setProperty('--rows', dish.columns.length > 1 ? longest + 0.7 : longest);
  node.style.setProperty('--cols', dish.columns.length);
  return node;
}

function cardOf(dish) {
  const time = el('span', '', '約', el('b', '', String(dish.minutes)), '分');
  const node = el('div', 'card', nameOf(dish), el('div', 'facts', time, el('span', '', GENRES[dish.genre][0])));
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', factsOf(dish));
  node.dish = dish;
  paint(node, dish);
  return node;
}
const factsOf = (dish) => `${dish.name}、約${dish.minutes}分、${GENRES[dish.genre][0]}`;

/** 重み付きの抽選。アプリと同じ選び方。 */
function shuffled(weight) {
  return DISHES.map((d) => [d, -Math.log(1 - Math.random()) / weight(d)])
    .sort((a, b) => a[1] - b[1]).map((e) => e[0]);
}

/** 決めた料理へのひとこと。 */
function commentFor(dish) {
  const groups = dish.groups.map((i) => KONDATE.groups[i]);
  return any(groups.length && Math.random() < 0.6 ? any(groups) : KONDATE.any);
}

/* ---- めくる札 ---- */
const deck = $('deck');
const hero = $('hero');
let queue = shuffled((d) => (daytime ? d.day : d.night));
let kept = [];
let top, next, busy = false;

function deal() {
  top = next ?? cardOf(queue.shift());
  if (!queue.length) queue = shuffled((d) => d.night);
  next = cardOf(queue.shift());
  next.classList.add('next');
  next.setAttribute('aria-hidden', 'true');
  top.classList.remove('next');
  top.classList.add('top');
  top.removeAttribute('aria-hidden');
  for (const [dir, label] of [['right', 'これを作る'], ['left', '今日は違う'], ['up', 'キープ']]) {
    top.append(el('span', `stamp ${dir}`, label));
  }
  if (!top.isConnected) deck.append(top);
  deck.prepend(next);
}

function follow(card, x, y) {
  const width = card.offsetWidth;
  card.style.transform = `translate(${x}px, ${y}px) rotate(${(x / width) * 11}deg)`;
  const dir = Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : x < 0 ? 'left' : '') : y < 0 ? 'up' : '';
  const progress = Math.min(Math.max(Math.abs(x), -y) / (width * 0.32), 1);
  for (const stamp of card.querySelectorAll('.stamp')) {
    stamp.style.opacity = stamp.classList.contains(dir) ? progress : 0;
  }
  next.style.transform = `translateY(${3.2 * (1 - progress)}%) scale(${0.94 + 0.06 * progress})`;
  next.style.filter = `brightness(${0.82 + 0.18 * progress})`;
  return { dir, progress };
}

/** 流した料理。新しいものを先頭にして、線を引いて残す。 */
function pass(dish) {
  $('passed').prepend(el('li', '', dish.name));
  while ($('passed').children.length > 40) $('passed').lastChild.remove();
}

async function move(card, transform, duration, easing) {
  const from = getComputedStyle(card).transform;
  card.style.transform = transform;
  if (calm) return;
  await card.animate([{ transform: from === 'none' ? 'translate(0)' : from }, { transform }], { duration, easing }).finished.catch(() => {});
}

async function swipe(dir) {
  if (busy) return;
  busy = true;
  const card = top;
  const { dish } = card;
  card.classList.add('leaving');
  for (const stamp of card.querySelectorAll('.stamp')) {
    stamp.style.opacity = stamp.classList.contains(dir) ? 1 : 0;
  }
  next.style.transform = 'none';
  next.style.filter = 'none';
  if (dir === 'right') {
    decide(dish, card);
    await move(card, `translate(${innerWidth * 0.5}px, -20px) rotate(16deg)`, 420, 'ease-in');
    card.remove();
  } else if (dir === 'left') {
    await move(card, `translate(${-innerWidth}px, 20px) rotate(-16deg)`, 320, 'ease-in');
    card.remove();
    pass(dish);
  } else {
    await move(card, `translate(0, ${-innerHeight}px)`, 280, 'ease-in');
    card.remove();
    kept = [...kept.filter((d) => d !== dish), dish].slice(-2);
    showKept();
  }
  next.style.transform = next.style.filter = '';
  deal();
  busy = false;
  if (dir !== 'right') $('live').textContent = factsOf(top.dish);
}

function showKept() {
  $('kept').replaceChildren(...kept.map((dish) => {
    const button = el('button', '', el('span', '', dish.name));
    button.type = 'button';
    button.setAttribute('aria-label', `キープした${dish.name}を作る`);
    paint(button, dish);
    button.onclick = () => {
      if (busy) return;
      kept = kept.filter((d) => d !== dish);
      decide(dish, button);
      showKept();
    };
    return button;
  }));
}

function decide(dish, from) {
  const box = from.getBoundingClientRect();
  const base = hero.getBoundingClientRect();
  const x = box.left + box.width / 2 - base.left;
  const y = box.top + box.height / 2 - base.top;
  const reach = Math.hypot(Math.max(x, base.width - x), Math.max(y, base.height - y));
  paint(hero, dish);
  hero.classList.add('decided');
  $('stage').inert = true;
  const flood = $('flood');
  flood.style.clipPath = `circle(${reach}px at ${x}px ${y}px)`;
  if (!calm) {
    flood.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${reach}px at ${x}px ${y}px)` }],
      { duration: 620, easing: 'cubic-bezier(.5,0,.2,1)' });
  }
  setTimeout(() => {
    $('result-name').replaceChildren(nameOf(dish));
    $('result-facts').textContent = `約${dish.minutes}分　${GENRES[dish.genre][0]}`;
    $('result-say').textContent = commentFor(dish);
    $('result-recipe').href = `https://www.google.com/search?q=${encodeURIComponent(`${dish.name} レシピ`)}`;
    $('result').hidden = false;
    $('live').textContent = `今日は${dish.name}。${$('result-say').textContent}`;
    $('result-title').focus({ preventScroll: true });
    // 画面より大きくなったときに、外側を円で切らないようにする。
    flood.style.clipPath = 'none';
  }, calm ? 0 : 420);
}

$('again').onclick = () => {
  $('result').hidden = true;
  hero.classList.remove('decided');
  $('stage').inert = false;
  const flood = $('flood');
  flood.style.clipPath = 'circle(0 at 50% 50%)';
  if (!calm) flood.animate([{ clipPath: 'circle(120% at 50% 50%)' }, { clipPath: 'circle(0% at 50% 50%)' }], { duration: 480, easing: 'cubic-bezier(.5,0,.2,1)' });
  document.querySelector('[data-swipe="right"]').focus({ preventScroll: true });
};

document.querySelectorAll('[data-swipe]').forEach((b) => { b.onclick = () => swipe(b.dataset.swipe); });

let drag = null;
deck.addEventListener('pointerdown', (e) => {
  if (busy || drag || e.button || !top.contains(e.target)) return;
  top.getAnimations().forEach((a) => a.cancel());
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, card: top, at: e.timeStamp };
  top.setPointerCapture(e.pointerId);
});
deck.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  Object.assign(drag, follow(drag.card, e.clientX - drag.x, e.clientY - drag.y));
});
function release(e) {
  if (e.pointerId !== drag?.id) return;
  const { card, dir, progress = 0, x, y, at } = drag;
  const far = Math.max(Math.abs(e.clientX - x), y - e.clientY);
  const speed = far / Math.max(e.timeStamp - at, 1);
  drag = null;
  if (e.type === 'pointerup' && dir && (progress >= 1 || (far > 30 && speed > 0.6))) {
    swipe(dir);
    return;
  }
  move(card, 'none', 320, 'cubic-bezier(.3,1.5,.5,1)');
  card.querySelectorAll('.stamp').forEach((s) => { s.style.opacity = 0; });
  next.style.transform = next.style.filter = '';
}
deck.addEventListener('pointerup', release);
deck.addEventListener('pointercancel', release);

// 最初の一枚は、誰でも知っている定番にする。
const first = find(daytime ? 'オムライス' : '肉じゃが');
queue = [first, ...queue.filter((d) => d !== first)];
deal();
// めくれることを、一度だけ動いて知らせる。
if (!calm) {
  setTimeout(() => {
    if (busy || drag || hero.classList.contains('decided')) return;
    const stamp = top.querySelector('.stamp.right');
    const options = { duration: 1300, easing: 'ease-in-out' };
    top.animate([{ transform: 'none' }, { transform: 'translate(64px, -6px) rotate(6deg)', offset: .35 }, { transform: 'translate(64px, -6px) rotate(6deg)', offset: .6 }, { transform: 'none' }], options);
    stamp.animate([{ opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: 1, offset: .6 }, { opacity: 0 }], options);
  }, 1100);
}

/* ---- お品書き ---- */
$('menu').addEventListener('click', (e) => {
  const button = e.target.closest('[data-dish]');
  if (!button || busy) return;
  scrollTo({ top: 0, behavior: 'instant' });
  if (hero.classList.contains('decided')) $('again').click();
  decide(DISHES[button.dataset.dish], deck);
});

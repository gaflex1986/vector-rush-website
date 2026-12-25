'use strict';
const find = (selector, parent = document) => parent.querySelector(selector);
const all = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const pad = number => String(number).padStart(2, '0');
const ease = 'cubic-bezier(.22,.78,.26,1)';

const nav = find('nav');
const menu = find('#menu');
function toggleMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', open);
  menu.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
}
menu.addEventListener('click', () => toggleMenu(!nav.classList.contains('open')));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
const links = all('nav a');
const sections = links.map(a => find(a.hash));
function currentPage() {
  const index = sections.findLastIndex(s => s.getBoundingClientRect().top <= 135);
  links.forEach((a, i) => {
    if (i === index) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  });
}
currentPage();
window.addEventListener('scroll', currentPage, {passive:true});
window.addEventListener('resize', currentPage);

if (motion.matches) {
  const dust = find('.motes');
  for (let i = 0; i < 35; i++) {
    const fleck = document.createElement('i');
    fleck.style.cssText = 'left:' + (32+Math.random()*62) + '%;top:' + Math.random()*100 +
      '%;width:' + (2+Math.random()*8) + 'px;animation-duration:' + (4+Math.random()*6) +
      's;animation-delay:-' + Math.random()*9 + 's';
    dust.append(fleck);
  }
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      reveal.unobserve(entry.target);
      if (entry.boundingClientRect.top < innerHeight * .5 || !motion.matches) continue;
      entry.target.animate([{opacity:0,transform:'translateY(21px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:600,easing:ease});
    }
  });
  all('.block, #download').forEach(section => reveal.observe(section));
}

function controls(section, callback) {
  find('.prev',section).onclick = () => callback(-1);
  find('.next',section).onclick = () => callback(1);
}
function swipe(element, callback) {
  let origin;
  element.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' && e.isPrimary) origin = [e.clientX, e.clientY];
  });
  element.addEventListener('pointercancel', () => {origin = null});
  element.addEventListener('pointerup', e => {
    if (!origin) return;
    const dx = e.clientX - origin[0], dy = e.clientY - origin[1];
    origin = null;
    if (Math.abs(dx) < 34 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    callback(Math.sign(-dx));
    const stop = evt => {
      evt.preventDefault();
      evt.stopImmediatePropagation();
    };
    element.addEventListener('click', stop, {capture:true, once:true});
    setTimeout(() => element.removeEventListener('click', stop, true), 300);
  });
}

const choose = find('#choose'), cinema = find('#cinema'), video = find('video');
for (const el of all('#download p, #download .files')) find('.choices').append(el.cloneNode(true));
find('.get-game').addEventListener('click', event => {
  if (!choose.showModal || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  choose.showModal();
});
for (const dialog of all('dialog')) {
  find('.close',dialog).onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
  });
}
for (const link of all('[data-movie]')) link.onclick = event => {
  if (!cinema.showModal || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  const trailer = link.dataset.movie === 'trailer';
  find('#movie-title').textContent = trailer ? 'Трейлер' : 'Геймплей';
  video.poster = trailer ? 'images/gameplay.jpg' : 'images/play-1.webp';
  video.src = link.href;
  cinema.showModal();
  video.play().catch(() => {});
};
cinema.addEventListener('close', () => {
  video.pause();
  video.removeAttribute('src');
  video.load();
});

const gallery = find('#gallery'), maps = all('.map'), box = find('#lightbox');
const totalMaps = maps.length;
let map = 0, preview = 0;
const ticks = maps.map((link,i) => {
  const button = document.createElement('button');
  button.setAttribute('aria-label', 'Показать карту «' + find('strong',link).textContent + '»');
  button.onclick = () => rotateMaps(i-map);
  find('.ticks').append(button);
  link.onclick = e => {
    if (!box.showModal || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    preview = i;
    showMap(0);
    box.showModal();
  };
  return button;
});
function updateGallery() {
  find('#maps .counter b').textContent = pad(map+1);
  const step = maps[0].offsetWidth + parseFloat(getComputedStyle(gallery).columnGap);
  const shown = Math.round((gallery.offsetWidth + step - maps[0].offsetWidth) / step);
  maps.forEach((link, i) => {
    link.inert = (i-map+totalMaps)%totalMaps >= shown;
    if (i === map) ticks[i].setAttribute('aria-current','true');
    else ticks[i].removeAttribute('aria-current');
  });
}
function rotateMaps(change) {
  if (!change) return;
  gallery.getAnimations().forEach(a => a.cancel());
  map = (map+change+totalMaps)%totalMaps;
  const direction = Math.sign(change);
  const one = Math.abs(change) === 1;
  const distance = maps[0].offsetWidth + parseFloat(getComputedStyle(gallery).columnGap);
  for (let i=0; i<Math.abs(change); i++) {
    if (direction>0) gallery.append(gallery.firstElementChild);
    else gallery.prepend(gallery.lastElementChild);
  }
  // Keep the outgoing card visible while a forward step slides into place.
  if (motion.matches && one) {
    for (const item of maps) item.getAnimations().forEach(a => a.cancel());
    const options = {duration:450,easing:ease};
    gallery.animate([{transform:'translateX(' + direction*distance + 'px)'},{transform:'translateX(0)'}],options);
    if (direction>0) {
      const x = 'translateX(-' + totalMaps*distance + 'px)';
      gallery.lastElementChild.animate([{transform:x},{transform:x}],options);
    }
  } else if (motion.matches) gallery.animate([{opacity:.22},{opacity:1}],{duration:340});
  updateGallery();
}
function showMap(change) {
  preview=(preview+change+totalMaps)%totalMaps;
  const link=maps[preview];
  const name=find('strong',link).textContent;
  const screen=find('#screen');
  find('#map-name').textContent = name;
  find('.counter b',box).textContent = pad(preview+1);
  screen.alt='Вид от первого лица на карте «' + name + '»';
  screen.src=link.href;
  if (change && motion.matches) screen.animate([{opacity:.3},{opacity:1}],{duration:290});
}
controls(find('#maps'),rotateMaps);
controls(box,showMap);
swipe(gallery,rotateMaps);
swipe(find('#screen'),showMap);
box.onkeydown = e => {
  if (e.key === 'ArrowLeft') showMap(-1);
  if (e.key === 'ArrowRight') showMap(1);
};
window.addEventListener('resize',updateGallery);
updateGallery();

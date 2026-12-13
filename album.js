'use strict';

const byId = id => document.getElementById(id);
const postcards = [
  ['assets/forever5-portrait.jpeg', 'Forever5 smiling in a pink top', 'That smile. Always.'],
  ['assets/travel2.jpg', 'Kabs and Forever5 smiling together', 'My favorite company.'],
  ['assets/forever5-birthday.jpg', 'A birthday portrait of Forever5', 'Happy birthday, my love.']
];
let coverIndex = 0;

function turnPostcard(direction) {
  coverIndex = (coverIndex + direction + postcards.length) % postcards.length;
  const [src, alt, caption] = postcards[coverIndex];
  byId('coverStill').src = src;
  byId('coverStill').alt = alt;
  byId('postcardTitle').textContent = caption;
  byId('coverCount').textContent = '0' + (coverIndex + 1) + ' / 03';
}
byId('coverPrev').onclick = () => turnPostcard(-1);
byId('coverNext').onclick = () => turnPostcard(1);

const chapters = document.querySelector('.chapter-menu');
document.addEventListener('click', event => {
  if (!chapters.contains(event.target) || event.target.closest('a')) chapters.open = false;
});
chapters.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    chapters.open = false;
    chapters.querySelector('summary').focus();
  }
});

const song = byId('songPlayer');
const songButton = byId('dockPlay');
songButton.addEventListener('click', async () => {
  if (!song.paused) return song.pause();
  try {
    await song.play();
  } catch {
    byId('audioStatus').textContent = 'Playback could not start. Try the player below.';
    location.hash = 'song';
  }
});
function syncSong() {
  const playing = !song.paused && !song.ended;
  songButton.setAttribute('aria-pressed', String(playing));
  byId('dockLabel').textContent = playing ? 'Pause our song' : 'Play our song';
  byId('audioStatus').textContent = playing ? 'Playing Happy Birthday, Forever5.' : 'The birthday song is ready to play.';
}
['play', 'pause', 'ended'].forEach(name => song.addEventListener(name, syncSong));

document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog || dialog.getAttribute('aria-busy') === 'true') return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
});
document.querySelectorAll('[data-letter], [data-secret]').forEach(trigger => {
  trigger.addEventListener('click', () => {
    byId('modalTitle').textContent = trigger.dataset.letter || 'Just for you';
    byId('modalMessage').textContent = (trigger.dataset.message || trigger.dataset.secret).replaceAll('\\n', '\n');
    byId('modal').showModal();
  });
});
byId('closeModal').onclick = () => byId('modal').close();

const gallery = [...document.querySelectorAll('.slide-card')];
let portrait = 0;
function selectPhoto(index) {
  portrait = (index + gallery.length) % gallery.length;
  const figure = gallery[portrait];
  const img = figure.querySelector('img');
  byId('viewPhoto').src = img.src;
  byId('viewPhoto').alt = img.alt;
  byId('viewCaption').textContent = figure.querySelector('figcaption').textContent;
  byId('viewCount').textContent = (portrait + 1) + ' / ' + gallery.length;
}
gallery.forEach((figure, i) => {
  const img = figure.querySelector('img');
  const button = document.createElement('button');
  button.className = 'slide-open';
  button.setAttribute('aria-label', 'Enlarge portrait. ' + img.alt);
  img.replaceWith(button);
  button.append(img);
  button.onclick = () => {
    selectPhoto(i);
    byId('photoViewer').showModal();
  };
});
byId('viewPrev').onclick = () => selectPhoto(portrait - 1);
byId('viewNext').onclick = () => selectPhoto(portrait + 1);
byId('photoViewer').querySelector('.viewer-close').onclick = () => byId('photoViewer').close();
byId('photoViewer').addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') selectPhoto(portrait - 1);
  if (event.key === 'ArrowRight') selectPhoto(portrait + 1);
});

const player = byId('videoLightboxPlayer');
function openFilm(src, title) {
  song.pause();
  player.src = src;
  player.setAttribute('aria-label', title);
  byId('videoLightbox').showModal();
  player.play().catch(() => {});
}
byId('openFilm').onclick = () => openFilm('assets/opening.mp4', 'Opening birthday film');
byId('closeVideoLightbox').onclick = () => byId('videoLightbox').close();
byId('videoLightbox').addEventListener('close', () => {
  if (byId('videoLightbox').open) return;
  player.pause();
  player.removeAttribute('src');
  player.load();
});

document.querySelectorAll('.memory-reel video, .level-up-media video').forEach(video => {
  const button = document.createElement('button');
  const title = video.getAttribute('aria-label');
  const source = video.querySelector('source').src;
  button.className = 'video-preview';
  button.setAttribute('aria-label', 'Play ' + title);
  const icon = document.createElement('span');
  icon.className = 'video-preview-play';
  icon.textContent = '▶';
  icon.setAttribute('aria-hidden', 'true');
  const poster = document.createElement('img');
  poster.src = source.replace(/\.mp4$/, '-poster.jpg');
  poster.alt = '';
  poster.loading = 'lazy';
  video.replaceWith(button);
  button.append(poster, icon);
  button.onclick = () => openFilm(source, title);
});

const form = byId('wishForm');
const dialog = byId('wishDialog');
const status = byId('wishFormStatus');
const submit = byId('wishSubmit');
const recordStart = byId('recordStart');
const recordStop = byId('recordStop');
const preview = byId('recordPreview');
const playback = byId('recordPlayback');
const localKey = 'forever5-birthday-wishes';
let remoteWishes = [];
let recording = null;
let draftBlob = null;
let previewUrl = '';
let generation = 0;

function localWishes() {
  try {
    const items = JSON.parse(localStorage.getItem(localKey) || '[]');
    return Array.isArray(items) ? items.filter(wish => wish && wish.message) : [];
  } catch { return []; }
}
function renderWishes() {
  const wishes = [...remoteWishes, ...localWishes()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const grid = byId('wishGrid');
  grid.replaceChildren();
  for (const wish of wishes) {
    const card = document.createElement('article');
    card.className = 'wish-card';
    const name = document.createElement('strong');
    name.textContent = wish.name;
    const time = document.createElement('time');
    time.dateTime = wish.createdAt;
    time.textContent = new Date(wish.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' });
    if (wish.id.startsWith('local-')) time.textContent += ' · Only on this device';
    card.append(name, time);
    if (wish.message) {
      const p = document.createElement('p');
      p.textContent = wish.message;
      card.append(p);
    }
    if (wish.mediaUrl?.startsWith('/api/wishes/media/') && ['video', 'audio'].includes(wish.type)) {
      const media = document.createElement(wish.type);
      media.src = wish.mediaUrl;
      media.controls = true;
      media.preload = 'none';
      media.setAttribute('playsinline', '');
      media.setAttribute('aria-label', 'Birthday wish from ' + wish.name);
      card.append(media);
    }
    grid.append(card);
  }
  byId('wishStatus').textContent = wishes.length ? wishes.length + (wishes.length === 1 ? ' birthday wish.' : ' birthday wishes.') : 'Be the first to leave Forever5 a birthday wish.';
}

let sharedAvailable = true;
async function loadWishes() {
  try {
    const response = await fetch('/api/wishes', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error();
    const { wishes } = await response.json();
    if (!Array.isArray(wishes)) throw new Error();
    remoteWishes = [...new Map([...wishes, ...remoteWishes].map(wish => [wish.id, wish])).values()];
  } catch { sharedAvailable = false; }
  renderWishes();
  if (!sharedAvailable) byId('wishStatus').textContent = 'The shared wall is unavailable. Text wishes can be saved on this device.';
}
byId('wishOpen').onclick = () => {
  dialog.showModal();
  byId('wishName').focus();
};
byId('wishClose').onclick = () => dialog.close();

function discardRecording() {
  generation++;
  if (recording) {
    if (recording.state !== 'inactive') recording.stop();
    recording.stream.getTracks().forEach(track => track.stop());
    recording = null;
  }
  for (const media of [playback, preview]) {
    media.pause();
    media.srcObject = null;
    media.removeAttribute('src');
    media.load();
    media.hidden = true;
  }
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = '';
  draftBlob = null;
  recordStart.disabled = false;
  recordStop.disabled = true;
}
function chooseType() {
  discardRecording();
  const type = form.elements.type.value;
  byId('recordPanel').hidden = type === 'text';
  byId('wishTextLabel').hidden = type !== 'text';
  byId('wishText').required = type === 'text';
  byId('recordHint').textContent = 'Record a ' + (type === 'audio' ? 'voice' : 'video') + ' message of up to one minute.';
  submit.disabled = type !== 'text';
  status.textContent = '';
}
form.querySelectorAll('[name=type]').forEach(input => input.onchange = chooseType);
dialog.addEventListener('close', () => {
  form.reset();
  chooseType();
});
recordStart.onclick = async () => {
  discardRecording();
  const version = generation;
  const type = form.elements.type.value;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    status.textContent = 'This browser cannot record here. Choose Text to send a written wish.';
    return;
  }
  recordStart.disabled = true;
  submit.disabled = true;
  status.textContent = 'Waiting for microphone' + (type === 'video' ? ' and camera' : '') + ' access…';
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
    if (version !== generation) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const capture = new MediaRecorder(stream, { videoBitsPerSecond: 900000, audioBitsPerSecond: 96000 });
    recording = capture;
    const chunks = [];
    capture.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const timeout = setTimeout(() => { if (capture.state === 'recording') capture.stop(); }, 60000);
    capture.onstop = () => {
      clearTimeout(timeout);
      stream.getTracks().forEach(track => track.stop());
      if (version !== generation) return;
      recording = null;
      preview.srcObject = null;
      preview.hidden = true;
      draftBlob = new Blob(chunks, { type: capture.mimeType });
      previewUrl = URL.createObjectURL(draftBlob);
      const media = type === 'video' ? preview : playback;
      media.muted = false;
      media.controls = true;
      media.src = previewUrl;
      media.hidden = false;
      recordStop.disabled = true;
      recordStart.disabled = false;
      submit.disabled = !draftBlob.size;
      status.textContent = draftBlob.size ? 'Ready to preview or share.' : 'The recording is empty. Please try again.';
    };
    capture.start();
    song.pause();
    if (type === 'video') {
      preview.muted = true;
      preview.controls = false;
      preview.srcObject = stream;
      preview.hidden = false;
      preview.play().catch(() => {});
    }
    recordStop.disabled = false;
    status.textContent = 'Recording…';
  } catch {
    stream?.getTracks().forEach(track => track.stop());
    if (version !== generation) return;
    recordStart.disabled = false;
    status.textContent = 'Recording could not start. Check your microphone or camera permission, or choose Text.';
  }
};
recordStop.onclick = () => {
  if (recording?.state === 'recording') recording.stop();
  recordStop.disabled = true;
};

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const data = new FormData(form);
  const type = data.get('type');
  const name = data.get('name').trim();
  const message = type === 'text' ? data.get('message').trim() : '';
  if (!name || (type === 'text' && !message)) {
    status.textContent = 'Please enter your name and a birthday message.';
    return;
  }
  if (type !== 'text' && !draftBlob) return;
  data.set('name', name);
  data.set('message', message);
  if (draftBlob) data.set('media', draftBlob, 'wish.' + (draftBlob.type.includes('mp4') ? 'mp4' : 'webm'));
  submit.disabled = true;
  const fields = [...form.querySelectorAll('input, textarea, button')];
  const disabledBefore = fields.map(field => field.disabled);
  fields.forEach(field => field.disabled = true);
  const preventClose = event => event.preventDefault();
  dialog.addEventListener('cancel', preventClose);
  dialog.setAttribute('aria-busy', 'true');
  status.textContent = 'Sharing your wish…';
  let confirmation = '';
  try {
    const response = await fetch('/api/wishes', { method: 'POST', body: data });
    if (!response.ok) throw new Error();
    const wish = await response.json();
    if (!wish.id) throw new Error();
    remoteWishes.unshift(wish);
    confirmation = 'Your wish has been shared.';
  } catch {
    if (type === 'text' && !sharedAvailable) {
      try {
        const wish = { id: 'local-' + Date.now(), name, type, message, createdAt: new Date().toISOString() };
        localStorage.setItem(localKey, JSON.stringify([wish, ...localWishes()].slice(0, 50)));
        confirmation = 'Your wish is saved on this device.';
      } catch { status.textContent = 'The wish could not be saved. Your message is still here.'; }
    } else {
      status.textContent = 'Sharing failed. Your ' + (type === 'text' ? 'message' : 'recording') + ' is here to try again.';
    }
  } finally {
    fields.forEach((field, i) => field.disabled = disabledBefore[i]);
    submit.disabled = false;
    dialog.removeEventListener('cancel', preventClose);
    dialog.removeAttribute('aria-busy');
  }
  if (confirmation) {
    renderWishes();
    byId('wishStatus').textContent = confirmation;
    dialog.close();
  }
});

loadWishes();

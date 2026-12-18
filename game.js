(() => {
'use strict';
const $ = id => document.getElementById(id);
const screens = [...document.querySelectorAll('.screen')];
const cinemaActions = document.querySelector('.cinema-actions');
if (cinemaActions) $('cinema').appendChild(cinemaActions);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const state = {
  name: 'Estrellita', word: 'esperanza', message: '', difficulty: 'normal', softScares: false,
  sound: true, volume: 0.55, avatar: { hair: '#8b5a46', hairStyle: 'long', clothes: '#ee9bc4', accessory: '🎀', shadow: '#c38bbd', lips: '#a84467', blush: '#ec91ae' },
  forest: null, garden: null, memories: null, runway: null, scene: null, currentScene: '', raf: 0, last: 0,
  keys: Object.create(null), currentChapter: 'forest', gameComplete: false, timers: [], editorFromMenu: false,
  shareConsent: false, pendingArchiveRecord: null
};

// ---------- Audio procedurally created with Web Audio (no external sound files) ----------
let audioCtx = null, masterGain = null, ambientGain = null, ambienceNodes = [], ambienceTimer = 0, musicTimer = 0, musicStep = 0;
// Sin narrador ni voces sintetizadas: los personajes solo se expresan con subtítulos.
function speakText() { /* intencionalmente vacío */ }
function ensureAudio() {
  if (!state.sound) return false;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audioCtx = new AC();
      masterGain = audioCtx.createGain(); masterGain.gain.value = state.volume; masterGain.connect(audioCtx.destination);
      ambientGain = audioCtx.createGain(); ambientGain.gain.value = 0.24; ambientGain.connect(masterGain);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return true;
  } catch (_) { return false; }
}
function setVolume() { state.volume = Number($('volume').value) / 100; if (masterGain) masterGain.gain.setTargetAtTime(state.sound ? state.volume : 0, audioCtx.currentTime, .04); }
function tone(freq, duration = .25, type = 'sine', level = .12, slide = 0) {
  if (!ensureAudio()) return;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), audioCtx.currentTime + duration);
  gain.gain.setValueAtTime(.0001, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(.001, level), audioCtx.currentTime + .025);
  gain.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + duration);
  osc.connect(gain); gain.connect(masterGain); osc.start(); osc.stop(audioCtx.currentTime + duration + .04);
}
function noiseBurst(duration = .5, level = .1, highpass = 450) {
  if (!ensureAudio()) return;
  const length = Math.max(1, Math.floor(audioCtx.sampleRate * duration));
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = audioCtx.createBufferSource(), filter = audioCtx.createBiquadFilter(), gain = audioCtx.createGain();
  source.buffer = buffer; filter.type = 'highpass'; filter.frequency.value = highpass;
  gain.gain.value = level; source.connect(filter); filter.connect(gain); gain.connect(masterGain); source.start();
}
function sfx(kind) {
  if (!ensureAudio()) return;
  if (kind === 'bell') { tone(880, .45, 'sine', .12, 520); setTimeout(() => tone(1320, .3, 'sine', .05), 100); }
  else if (kind === 'step') tone(75, .08, 'triangle', .025, -25);
  else if (kind === 'door') { tone(95, .34, 'sawtooth', .08, -35); noiseBurst(.2, .04, 180); }
  else if (kind === 'sting') { tone(160, .65, 'sawtooth', .18, -110); tone(47, .8, 'sine', .2, -12); noiseBurst(.45, .13, 200); }
  else if (kind === 'hit') { tone(62, .28, 'sawtooth', .13, -25); noiseBurst(.2, .09, 100); }
  else if (kind === 'glass') { noiseBurst(.34, .13, 950); tone(1180, .18, 'sine', .055, -720); timerLater(() => tone(740, .24, 'sine', .035, -410), 90); }
  else if (kind === 'heartbeat') { tone(54, .13, 'sine', .16, -5); timerLater(() => tone(48, .16, 'sine', .14, -4), 230); }
  else if (kind === 'footstep') { noiseBurst(.08, .025, 120); tone(82, .09, 'triangle', .025, -20); }
  else if (kind === 'magic') { tone(520, .3, 'sine', .07, 620); tone(780, .4, 'sine', .05, 450); }
  else if (kind === 'plant') { tone(360, .16, 'triangle', .07, 260); }
  else if (kind === 'win') { tone(523, .24, 'sine', .09); setTimeout(() => tone(659, .24, 'sine', .09), 150); setTimeout(() => tone(784, .5, 'sine', .1), 300); }
  else if (kind === 'lose') { tone(190, .5, 'triangle', .1, -90); }
  else if (kind === 'whoosh') { noiseBurst(.38, .08, 700); tone(110, .4, 'sine', .06, 160); }
}
function stopAmbience() {
  if (ambienceTimer) clearInterval(ambienceTimer);
  if (musicTimer) clearInterval(musicTimer);
  ambienceTimer = 0; musicTimer = 0; musicStep = 0;
  ambienceNodes.forEach(n => { try { n.stop?.(); n.disconnect?.(); } catch (_) {} });
  ambienceNodes = [];
}
const ORIGINAL_MUSIC = {
  // Melodía original de campanitas, compuesta para este juego.
  village: [659, 784, 880, 1046, 880, 784, 659, 587, 659, 784, 988, 880, 784, 659, 587, 523],
  ending:  [784, 880, 1046, 1175, 1046, 988, 880, 784, 880, 988, 1175, 1318, 1175, 1046, 988, 880],
  forest:  [196, 233, 261, 220, 185, 220, 246, 196, 174, 207, 233, 196, 164, 196, 220, 185],
  garden:  [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 988, 880, 784, 659, 587],
  memories:[880, 1046, 784, 1175, 988, 784, 698, 880, 1046, 1318, 1175, 988, 880, 784, 698, 784],
  runway:  [392, 494, 587, 494, 440, 523, 659, 523, 392, 494, 587, 698, 659, 587, 494, 440]
};
function sceneMusicKey(key) { return key === 'prologue' ? 'village' : key; }
function startAmbience(kind = 'village') {
  if (!ensureAudio()) return;
  stopAmbience();
  const lowFreq = kind === 'forest' ? 43 : kind === 'garden' ? 73 : kind === 'memories' ? 110 : kind === 'runway' ? 98 : 55;
  const drone = audioCtx.createOscillator(), low = audioCtx.createOscillator(), gain = audioCtx.createGain(), filter = audioCtx.createBiquadFilter();
  drone.type = kind === 'forest' ? 'sawtooth' : 'triangle';
  drone.frequency.value = kind === 'forest' ? 62 : kind === 'garden' ? 146 : kind === 'memories' ? 174 : kind === 'runway' ? 130 : 82;
  low.type = 'sine'; low.frequency.value = lowFreq;
  filter.type = 'lowpass'; filter.frequency.value = kind === 'forest' ? 260 : kind === 'runway' ? 900 : 720;
  gain.gain.value = kind === 'forest' ? .045 : kind === 'runway' ? .018 : .022;
  drone.connect(filter); low.connect(filter); filter.connect(gain); gain.connect(ambientGain);
  drone.start(); low.start(); ambienceNodes.push(drone, low, filter, gain);

  const melody = ORIGINAL_MUSIC[kind] || ORIGINAL_MUSIC.village;
  const tempo = kind === 'forest' ? 760 : kind === 'memories' ? 560 : kind === 'runway' ? 340 : kind === 'garden' ? 390 : 470;
  musicTimer = setInterval(() => {
    if (!state.sound || !audioCtx || audioCtx.state !== 'running') return;
    const freq = melody[musicStep % melody.length];
    const noteType = kind === 'forest' ? 'triangle' : 'sine';
    const duration = kind === 'forest' ? .78 : kind === 'memories' ? .58 : kind === 'runway' ? .30 : .52;
    // Campanita principal + una segunda armónica suave para que suene a tema musical y no a pitidos aislados.
    tone(freq, duration, noteType, kind === 'forest' ? .015 : kind === 'runway' ? .025 : .027);
    if (kind !== 'forest' && musicStep % 2 === 0) tone(freq * 1.5, duration * .72, 'sine', .008);
    if (musicStep % 4 === 0) {
      const root = kind === 'forest' ? 55 : kind === 'runway' ? 98 : kind === 'garden' ? 131 : kind === 'memories' ? 110 : 65;
      tone(root, 1.05, 'triangle', kind === 'forest' ? .018 : .011);
      if (kind !== 'forest') tone(root * 1.25, .92, 'sine', .007);
    }
    if (kind === 'runway' && musicStep % 2 === 0) tone(78, .08, 'triangle', .018, -12);
    musicStep++;
  }, tempo);

  ambienceTimer = setInterval(() => {
    if (!state.sound || !audioCtx) return;
    if (kind === 'village' || kind === 'ending') {
      tone(rand(880, 1320), .32, 'sine', .018, 120);
      if (Math.random() < .45) tone(rand(580, 790), .28, 'sine', .012);
    } else if (kind === 'forest') {
      if (Math.random() < .7) noiseBurst(.8, .018, 900);
      else { tone(rand(42, 66), .7, 'sine', .045, -8); }
    } else if (kind === 'garden') {
      tone(rand(740, 1100), .18, 'sine', .014, 180);
    } else if (kind === 'memories') {
      tone(rand(1040, 1450), .24, 'sine', .018, 160);
    } else if (kind === 'runway') {
      tone(110, .1, 'triangle', .02, -8);
    }
  }, kind === 'forest' ? 3600 : 4900);
}

// ---------- Shared helpers ----------
function show(id) { cancelLoop(); screens.forEach(s => s.classList.toggle('active', s.id === id)); }
function cancelLoop() { if (state.raf) cancelAnimationFrame(state.raf); state.raf = 0; }
function save() {
  try { localStorage.setItem('maggisita-v2', JSON.stringify({ name: state.name, word: state.word, message: state.message, difficulty: state.difficulty, avatar: state.avatar, gameComplete: state.gameComplete })); } catch (_) {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem('maggisita-v2') || '{}');
    if (d.name) $('playerName').value = d.name;
    if (d.word) $('magicWord').value = d.word;
    if (d.message) $('playerMessage').value = d.message;
    if (d.avatar) state.avatar = { ...state.avatar, ...d.avatar };
    if (d.difficulty && DIFFICULTY_NAMES[d.difficulty]) $('difficulty').value = d.difficulty;
  } catch (_) {}
  applyAvatar();
}
function timerLater(fn, ms) { const id = setTimeout(fn, ms); state.timers.push(id); return id; }
function clearTimers() { state.timers.forEach(clearTimeout); state.timers = []; const overlay = $('scareOverlay'); if (overlay) overlay.classList.remove('active'); document.querySelectorAll('.screen-crack.active').forEach(el => el.classList.remove('active')); }
function whisper(el, text, duration = 3400) {
  el.textContent = `"${text}"`; el.classList.add('show');
  timerLater(() => el.classList.remove('show'), duration);
}
function triggerScare(crackElement = null, force = false) {
  if (!force && state.softScares) { if (crackElement) { crackElement.classList.remove('active'); void crackElement.offsetWidth; crackElement.classList.add('active'); timerLater(() => crackElement.classList.remove('active'), 900); } return; }
  const overlay = $('scareOverlay'); overlay.classList.remove('active'); void overlay.offsetWidth; overlay.classList.add('active');
  if (crackElement) { crackElement.classList.remove('active'); void crackElement.offsetWidth; crackElement.classList.add('active'); }
  sfx('sting'); timerLater(() => overlay.classList.remove('active'), state.difficulty === 'nightmare' ? 1050 : 820);
}
function difficultyFactor() { return ({ easy: .82, normal: 1, hard: 1.24, nightmare: 1.42 })[state.difficulty] || 1; }
const DIFFICULTY_NAMES = { easy: 'Navidad Dulcecita', normal: 'Navidad Encantada', hard: 'Pesadilla Navideña', nightmare: 'Krampus te está mirando' };
function syncDifficultyCards() {
  const value = $('difficulty').value;
  document.querySelectorAll('[data-difficulty]').forEach(card => { const selected = card.dataset.difficulty === value; card.classList.toggle('is-selected', selected); card.setAttribute('aria-pressed', String(selected)); });
  const label = $('difficultyCurrent'); if (label) label.textContent = `Seleccionada: ${DIFFICULTY_NAMES[value] || DIFFICULTY_NAMES.normal}`;
}
document.querySelectorAll('[data-difficulty]').forEach(card => card.addEventListener('click', () => { $('difficulty').value = card.dataset.difficulty; syncDifficultyCards(); }));
$('difficulty').addEventListener('change', syncDifficultyCards);

// ---------- Cinematic sequence system ----------
const SCENES = {
  prologue: [
    { title: 'La última estrella', text: '"¡Mira! Dejé un espacio para ti junto al árbol. ¿Me ayudas a colocar la estrella?"', who: 'MAGGISITA', style: 'village', sound: 'village', mood: 'happy', action: 'greet', duration: 5600 },
    { title: 'Algo se rompió', text: '"Espera... esa esfera estaba en la rama. ¿Quién la tiró? No estamos solos..."', who: 'MAGGISITA', style: 'dark', sound: 'glass', mood: 'scared', action: 'startle', duration: 5600 },
    { title: 'Detrás del cristal', text: '"No te muevas. Hay alguien al otro lado de la ventana... y no tiene rostro de persona."', who: 'MAGGISITA', style: 'dark', sound: 'breath', mood: 'afraid', action: 'window', duration: 6000 },
    { title: 'El ladrón de Navidad', text: '"¡Qué árbol tan precioso! Me lo llevo... y cuando termine con él, tú serás el siguiente bocado."', who: 'KRAMPUS', style: 'krampus-reveal', sound: 'sting', mood: 'snarl', action: 'snatch', scare: true, duration: 7200 },
    { title: 'Krampus te ha visto', text: '"No te escondas de mí, estrellita. Puedo oír tus pasos incluso cuando dejas de respirar."', who: 'KRAMPUS', style: 'forest', sound: 'heartbeat', mood: 'snarl', action: 'lunge', scare: true, duration: 6200 },
    { title: 'Juntos contra la oscuridad', text: '"Quédate conmigo. ¡Recuperaremos las campanitas y la estrella! No voy a dejar que te atrape."', who: 'MAGGISITA', style: 'forest', sound: 'forest', mood: 'brave', action: 'run', duration: 6200 }
  ],
  garden: [
    { title: 'El jardín se marchita', text: '"¡Las flores están perdiendo su brillo! Ayúdame a plantarlas antes de que esas sombras lleguen."', who: 'MAGGISITA', style: 'garden', sound: 'garden', mood: 'worried', action: 'plant', duration: 6000 },
    { title: 'Una risa entre las raíces', text: '"Puedes proteger cada pétalo... pero no puedes vigilar todas las flores al mismo tiempo."', who: 'KRAMPUS', style: 'garden', sound: 'sting', mood: 'snarl', action: 'shadow', scare: true, duration: 6200 },
    { title: 'No dejes pasar a las sombras', text: '"¡Rápido! Las rosas atacan, los girasoles te dan magia y los tulipanes frenan a las criaturas. ¡Defendamos el jardín!"', who: 'MAGGISITA', style: 'garden', sound: 'garden', mood: 'brave', action: 'team', duration: 6500 }
  ],
  memories: [
    { title: 'Los recuerdos se escapan', text: '"¡Nuestros adornos! El viento se los está llevando. Ven, atrapemos los que todavía brillan."', who: 'MAGGISITA', style: 'memories', sound: 'memories', mood: 'worried', action: 'reach', duration: 5900 },
    { title: 'Una voz entre los adornos', text: '"Uno de esos recuerdos es mío. Puedes quedarte con los demás... si logras distinguirlos."', who: 'KRAMPUS', style: 'memories', sound: 'breath', mood: 'snarl', action: 'appear', duration: 6100 },
    { title: 'No sueltes el lazo', text: '"¡Estoy a tu lado! Atrapa las esferas luminosas y aléjate de las que tienen mi marca."', who: 'MAGGISITA', style: 'memories', sound: 'memories', mood: 'brave', action: 'team', duration: 6000 }
  ],
  runway: [
    { title: 'El desafío de medianoche', text: '"¡Llegó la hora de nuestra pasarela! Yo estaré contigo. Vamos a demostrarle a Krampus cómo se brilla de verdad."', who: 'MAGGISITA', style: 'runway', sound: 'runway', mood: 'happy', action: 'runway', duration: 6200 },
    { title: 'El modelo de las pesadillas', text: '"¿Te gusta mi sonrisa? La practiqué con todos los que intentaron ganarme. Ahora... ¡desfila!"', who: 'KRAMPUS', style: 'runway', sound: 'sting', mood: 'snarl', action: 'monster-pose', scare: true, duration: 6300 },
    { title: 'Brilla sin miedo', text: '"Sigue las señales, cambia de pose y no pierdas el ritmo. ¡Yo voy a animarte desde aquí!"', who: 'MAGGISITA', style: 'runway', sound: 'runway', mood: 'brave', action: 'cheer', duration: 6000 }
  ],
  ending: [
    { title: 'La estrella vuelve a casa', text: '"¡Lo logramos! Mira cómo vuelven las luces... Nevaville está brillando otra vez."', who: 'MAGGISITA', style: 'ending', sound: 'ending', mood: 'happy', action: 'celebrate', duration: 6100 },
    { title: 'La última amenaza', text: '"¡Esto no ha terminado! La próxima vez apagaré hasta el recuerdo de tu nombre..."', who: 'KRAMPUS', style: 'ending', sound: 'sting', mood: 'snarl', action: 'retreat', duration: 5900 },
    { title: 'Un recuerdo para ti', text: '"Gracias por quedarte conmigo. Quiero que te lleves una lucecita de esta Navidad... y que recuerdes que fuiste muy valiente."', who: 'MAGGISITA', style: 'ending', sound: 'magic', mood: 'tender', action: 'hug', duration: 6900 }
  ]
};
function playScene(key, onDone) {
  cancelLoop(); clearTimers(); stopAmbience(); state.currentScene = key; state.scene = { lines: SCENES[key], index: 0, done: onDone };
  show('cinema'); startAmbience(sceneMusicKey(key)); renderScene();
}
function renderScene() {
  clearTimers();
  const s = state.scene, line = s.lines[s.index];
  const back = $('cinemaBackdrop');
  back.className = `cinema-backdrop scene-${line.style || 'village'} mood-${line.mood || 'neutral'} action-${line.action || 'idle'}`;
  $('sceneCounter').textContent = `ESCENA ${String(s.index + 1).padStart(2, '0')} / ${String(s.lines.length).padStart(2, '0')}`;
  $('sceneKicker').textContent = state.currentScene === 'prologue' ? 'NOCHEBUENA · NEVAVILLE' : `CAPÍTULO ${({ garden: 'II', memories: 'III', runway: 'IV', ending: 'FINAL' })[state.currentScene] || ''}`;
  $('sceneTitle').textContent = line.title;
  $('sceneText').textContent = line.text;
  $('sceneSpeaker').textContent = line.who;
  $('sceneSpeaker').hidden = false;
  speakText(line.text, line.who);
  $('sceneNext').textContent = 'Siguiente escena';
  $('cinemaSubtitle').textContent = '';
  if (line.sound === 'glass') sfx('glass');
  else if (line.sound === 'breath') { noiseBurst(.85, .065, 115); tone(46, .95, 'sine', .1, -9); }
  else if (line.sound === 'heartbeat') sfx('heartbeat');
  else if (line.sound === 'sting') sfx('sting');
  else if (line.sound === 'whoosh') sfx('whoosh');
  else if (line.sound === 'win') sfx('win');
  else if (line.sound === 'magic') sfx('magic');
  if (line.scare) {
    timerLater(() => { back.classList.add('scare-beat'); triggerScare(null, false); }, 850);
    timerLater(() => back.classList.remove('scare-beat'), 1750);
  }
  // Las escenas avanzan solas; el jugador puede adelantarlas manualmente.
  const sceneIndex = s.index;
  const autoDelay = Math.max(line.duration || 0, Math.min(9000, 2800 + line.text.length * 40));
  timerLater(() => { if (state.scene && state.scene.index === sceneIndex) nextScene(); }, autoDelay || 6000);
}
function nextScene() {
  if (!state.scene) return;
  if (state.scene.index < state.scene.lines.length - 1) { state.scene.index++; renderScene(); }
  else {
    const fn = state.scene.done; state.scene = null; clearTimers();
    stopAmbience(); if (fn) fn();
  }
}$('sceneNext').addEventListener('click', nextScene);
$('sceneSkip').addEventListener('click', () => { if (!state.scene) return; const fn = state.scene.done; state.scene = null; clearTimers(); stopAmbience(); if (fn) fn(); });

// ---------- Character drawing: hair fully covers scalp, with long locks and animation ----------
function drawGirl(ctx, x, y, scale = 1, phase = 0, outfit = null, isMaggisita = false, scared = false) {
  ctx.save(); ctx.translate(x, y + Math.sin(phase) * 1.5 * scale); ctx.scale(scale, scale);
  const hair = isMaggisita ? '#b9825b' : state.avatar.hair;
  const dress = isMaggisita ? '#f2a9cc' : state.avatar.clothes;
  const sway = Math.sin(phase * 1.15) * 5;
  const gait = Math.sin(phase * 2.25) * 3.8;
  const hairGrad = ctx.createLinearGradient(-22, -92, 24, 0);
  hairGrad.addColorStop(0, isMaggisita ? '#75452f' : hair);
  hairGrad.addColorStop(.38, hair);
  hairGrad.addColorStop(.62, isMaggisita ? '#e0ad7c' : hair);
  hairGrad.addColorStop(1, isMaggisita ? '#8b563b' : hair);
  // Sombrilla sobre la nieve y botas rositas con pequeñas hebillas doradas.
  ctx.fillStyle = '#09061166'; ctx.beginPath(); ctx.ellipse(0, 4, 27, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8b29d'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(-7 + gait, 17); ctx.moveTo(6, -2); ctx.lineTo(7 - gait, 17); ctx.stroke();
  ctx.fillStyle = isMaggisita ? '#f3a9cf' : '#dca0c2';
  ctx.beginPath(); ctx.roundRect(-15 + gait, 12, 14, 10, 4); ctx.roundRect(2 - gait, 12, 14, 10, 4); ctx.fill();
  ctx.fillStyle = '#e7c47f'; ctx.fillRect(-12 + gait, 14, 3, 2); ctx.fillRect(5 - gait, 14, 3, 2);
  // Cabello largo hasta la cintura: volumen posterior, mechones curvos y reflejos.
  ctx.fillStyle = hairGrad; ctx.beginPath(); ctx.moveTo(-16, -66); ctx.bezierCurveTo(-30, -55, -27 + sway, -16, -22 + sway, 1); ctx.quadraticCurveTo(-15 + sway, 8, -13, -18); ctx.lineTo(-9, -60); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, -66); ctx.bezierCurveTo(30, -55, 27 - sway, -16, 22 - sway, 1); ctx.quadraticCurveTo(15 - sway, 8, 13, -18); ctx.lineTo(9, -60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f1c99a'; ctx.globalAlpha = .75; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-12, -70); ctx.quadraticCurveTo(-23, -35, -17 + sway, -4); ctx.moveTo(10, -70); ctx.quadraticCurveTo(22, -37, 17 - sway, -3); ctx.stroke(); ctx.globalAlpha = 1;
  // Vestido navideño rosa pastel con cuello y borde de peluche blanco.
  ctx.fillStyle = dress; ctx.beginPath(); ctx.moveTo(-10, -39); ctx.quadraticCurveTo(0, -44, 10, -39); ctx.lineTo(21, -4); ctx.quadraticCurveTo(0, 4, -21, -4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff4f8'; ctx.beginPath(); ctx.moveTo(-10, -39); ctx.quadraticCurveTo(0, -34, 10, -39); ctx.lineTo(6, -32); ctx.quadraticCurveTo(0, -28, -6, -32); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff3f8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-20, -5); ctx.quadraticCurveTo(0, 0, 20, -5); ctx.stroke();
  ctx.strokeStyle = '#d58bad'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-14, -13); ctx.quadraticCurveTo(0, -8, 14, -13); ctx.stroke();
  // Brazos y guantes blancos, moviéndose con cada paso.
  ctx.strokeStyle = dress; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-9, -34); ctx.lineTo(-18 + gait, -19); ctx.moveTo(9, -34); ctx.lineTo(18 - gait, -19); ctx.stroke();
  ctx.strokeStyle = '#fff5f8'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-18 + gait, -20); ctx.lineTo(-19 + gait, -14); ctx.moveTo(18 - gait, -20); ctx.lineTo(19 - gait, -14); ctx.stroke();
  ctx.fillStyle = '#e8c17d'; ctx.beginPath(); ctx.arc(-18 + gait, -15, 1.8, 0, Math.PI * 2); ctx.arc(19 - gait, -15, 1.8, 0, Math.PI * 2); ctx.fill();
  // Cuello, rostro dulce, ojos grandes con reflejos, sombra rosita y labios vino.
  ctx.fillStyle = '#e8b6a3'; ctx.fillRect(-4, -53, 8, 12);
  ctx.fillStyle = '#f5cbb7'; ctx.beginPath(); ctx.ellipse(0, -66, 14, 17, 0, 0, Math.PI * 2); ctx.fill();
  // Cap de cabello que cubre por completo la parte superior de la cabeza.
  ctx.fillStyle = hairGrad; ctx.beginPath(); ctx.moveTo(-15, -68); ctx.bezierCurveTo(-19, -91, 18, -95, 16, -66); ctx.quadraticCurveTo(8, -72, 4, -63); ctx.quadraticCurveTo(0, -72, -4, -62); ctx.quadraticCurveTo(-10, -72, -15, -68); ctx.fill();
  // Flequillo con mechones suaves, no deja visible la coronilla.
  ctx.beginPath(); ctx.moveTo(-14, -71); ctx.quadraticCurveTo(-6, -82, 0, -71); ctx.quadraticCurveTo(7, -82, 14, -70); ctx.lineTo(11, -58); ctx.quadraticCurveTo(7, -63, 4, -56); ctx.quadraticCurveTo(0, -65, -4, -56); ctx.quadraticCurveTo(-9, -63, -12, -57); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f5c7d8'; ctx.globalAlpha = .6; ctx.beginPath(); ctx.ellipse(-6, -74, 3, 1.2, -.35, 0, Math.PI * 2); ctx.ellipse(5, -76, 3, 1.2, -.35, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  // Cejas y pestañas.
  ctx.strokeStyle = '#70452f'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-10, -73); ctx.quadraticCurveTo(-6, -76, -2, -73); ctx.moveTo(2, -73); ctx.quadraticCurveTo(7, -76, 10, -73); ctx.stroke();
  ctx.fillStyle = '#fffaf8'; ctx.beginPath(); ctx.ellipse(-5, -67, 4.2, scared ? 5.4 : 4.8, 0, 0, Math.PI * 2); ctx.ellipse(5, -67, 4.2, scared ? 5.4 : 4.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#62445e'; ctx.beginPath(); ctx.ellipse(-4.8, -66, 2.4, 3.4, 0, 0, Math.PI * 2); ctx.ellipse(5.2, -66, 2.4, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5.7, -68, 1.15, 0, Math.PI * 2); ctx.arc(4.1, -68, 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#53372f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-9, -72); ctx.lineTo(-11, -75); ctx.moveTo(8, -72); ctx.lineTo(11, -75); ctx.stroke();
  ctx.fillStyle = '#ed91b2'; ctx.globalAlpha = .72; ctx.beginPath(); ctx.ellipse(-10, -58, 4.1, 2.2, -.15, 0, Math.PI * 2); ctx.ellipse(10, -58, 4.1, 2.2, .15, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#bb746f'; ctx.beginPath(); ctx.arc(0, -61, 1, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = isMaggisita ? '#873b5e' : '#974f68'; ctx.lineWidth = 1.6; ctx.beginPath();
  if (scared) ctx.ellipse(0, -55, 2.8, 3.5, 0, 0, Math.PI * 2); else ctx.arc(0, -57, 3.5, .12, Math.PI - .12);
  ctx.stroke();
  // Accesorios dorados y gran moño rosa en el cabello.
  ctx.fillStyle = '#e8c17d'; ctx.beginPath(); ctx.arc(-12, -62, 1.7, 0, Math.PI * 2); ctx.arc(12, -62, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.font = '13px serif'; ctx.fillText(isMaggisita ? '🎀' : (state.avatar.accessory || ''), 11, -78);
  if (isMaggisita) { ctx.fillStyle = '#e8c17d'; ctx.fillRect(-2, -29, 4, 5); ctx.fillStyle = '#fff1f7'; ctx.font = '7px serif'; ctx.fillText('✦', -3, -12); }
  ctx.restore();
}
function drawKrampus(ctx, x, y, scale = 1, phase = 0) {
  ctx.save(); ctx.translate(x, y + Math.sin(phase * .7) * 2); ctx.scale(scale, scale);
  ctx.fillStyle = '#09070c9c'; ctx.beginPath(); ctx.ellipse(0, 3, 35, 11, 0, 0, Math.PI * 2); ctx.fill();
  // long shaggy coat
  ctx.fillStyle = '#19131c'; ctx.beginPath(); ctx.moveTo(-19, -69); ctx.quadraticCurveTo(-42, -59, -39, -10); ctx.lineTo(-29, 0); ctx.lineTo(-22, -9); ctx.lineTo(-13, 2); ctx.lineTo(-4, -8); ctx.lineTo(6, 2); ctx.lineTo(16, -9); ctx.lineTo(26, 2); ctx.lineTo(39, -12); ctx.quadraticCurveTo(40, -58, 18, -70); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 13; i++) { const xx = -29 + i * 4.8; ctx.strokeStyle = i % 2 ? '#44303b' : '#09080d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xx, -61 + Math.sin(i) * 3); ctx.lineTo(xx + Math.sin(phase + i) * 2, -10 + (i % 3) * 3); ctx.stroke(); }
  // arms and claws
  ctx.strokeStyle = '#2d1c27'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-22, -61); ctx.lineTo(-39, -36); ctx.lineTo(-42, -21); ctx.moveTo(22, -61); ctx.lineTo(40, -38); ctx.lineTo(43, -22); ctx.stroke();
  ctx.strokeStyle = '#c4ad9f'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-43 + i * 4, -22); ctx.lineTo(-48 + i * 3, -15); ctx.moveTo(43 - i * 4, -22); ctx.lineTo(48 - i * 3, -15); ctx.stroke(); }
  // horns
  ctx.strokeStyle = '#c1a28d'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-15, -83); ctx.bezierCurveTo(-35, -103, -33, -124, -47, -128); ctx.moveTo(15, -83); ctx.bezierCurveTo(35, -103, 33, -124, 47, -128); ctx.stroke();
  ctx.strokeStyle = '#79646c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-31, -106); ctx.lineTo(-40, -116); ctx.moveTo(31, -106); ctx.lineTo(40, -116); ctx.stroke();
  // skull-like face, ears, muzzle
  ctx.fillStyle = '#59414b'; ctx.beginPath(); ctx.ellipse(0, -75, 25, 31, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#392630'; ctx.beginPath(); ctx.moveTo(-21, -84); ctx.lineTo(-35, -91); ctx.lineTo(-26, -72); ctx.fill(); ctx.beginPath(); ctx.moveTo(21, -84); ctx.lineTo(35, -91); ctx.lineTo(26, -72); ctx.fill();
  ctx.fillStyle = '#ff294a'; ctx.shadowColor = '#ff2349'; ctx.shadowBlur = 13; ctx.beginPath(); ctx.ellipse(-10, -80, 5, 3, 0, 0, Math.PI * 2); ctx.ellipse(10, -80, 5, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#80616a'; ctx.beginPath(); ctx.ellipse(0, -61, 17, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#140c15'; ctx.beginPath(); ctx.ellipse(0, -54, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ead9c8'; for (let i = 0; i < 6; i++) { const tx = -12 + i * 4.8; ctx.beginPath(); ctx.moveTo(tx, -62); ctx.lineTo(tx + 2, -54); ctx.lineTo(tx + 4, -62); ctx.fill(); }
  // tongue
  ctx.fillStyle = '#c94261'; ctx.beginPath(); ctx.moveTo(1, -51); ctx.quadraticCurveTo(11, -39 + Math.sin(phase) * 2, 5, -29); ctx.quadraticCurveTo(-2, -32, 1, -51); ctx.fill();
  ctx.restore();
}

// ---------- Chapter I: stealth / hiding ----------
const forestCanvas = $('forestCanvas'), fctx = forestCanvas.getContext('2d');
const FOREST_BLOCKS = [
  { x: 160, y: 75, w: 135, h: 94, type: 'house' }, { x: 400, y: 70, w: 120, h: 100, type: 'house' }, { x: 690, y: 85, w: 148, h: 100, type: 'house' },
  { x: 65, y: 285, w: 100, h: 75, type: 'tree' }, { x: 320, y: 395, w: 135, h: 74, type: 'tree' }, { x: 570, y: 230, w: 115, h: 85, type: 'tree' }, { x: 785, y: 350, w: 100, h: 83, type: 'tree' },
  { x: 230, y: 500, w: 90, h: 36, type: 'bench' }, { x: 500, y: 500, w: 110, h: 38, type: 'bench' }
];
const HIDE_SPOTS = [{ x: 70, y: 178, w: 62, h: 55 }, { x: 835, y: 475, w: 62, h: 55 }, { x: 460, y: 175, w: 62, h: 55 }];
function farthestForestCorner(x, y) {
  return [{ x: 45, y: 48 }, { x: 915, y: 48 }, { x: 45, y: 540 }, { x: 915, y: 540 }]
    .sort((a, b) => Math.hypot(b.x - x, b.y - y) - Math.hypot(a.x - x, a.y - y))[0];
}
function resetForest() {
  const time = ({ easy: 125, normal: 100, hard: 82, nightmare: 72 })[state.difficulty] || 100;
  const lives = ({ easy: 4, normal: 3, hard: 2, nightmare: 2 })[state.difficulty] || 3;
  const scareClock = ({ easy: 48, normal: 23, hard: 14, nightmare: 9 })[state.difficulty] || 23;
  state.forest = { player: { x: 75, y: 510, dir: 0, hidden: false, hide: null, invuln: 0, grace: 0, walk: 0 }, maggi: { x: 48, y: 532 }, krampus: { x: 820, y: 110, mode: 'patrol', alert: 0, searchTimer: 0, noHunt: 0, hideSearchComplete: false, retreatTarget: { x: 45, y: 48 }, patrolAngle: 0 }, bells: [{ x: 300, y: 225, got: false }, { x: 735, y: 485, got: false }, { x: 545, y: 340, got: false }], collected: 0, lives, time, gameOver: false, frame: 0, scareClock, lastStep: 0 };
  $('forestTimer').textContent = time; $('forestBells').textContent = '0/3'; $('forestLives').textContent = String(lives); $('forestThreat').textContent = 'Lejos'; $('forestObjective').textContent = 'Recupera las tres campanitas y escapa por el arco rosa. Si Krampus te sigue, entra en un escondite: buscará un rato y después se irá.';
}
function rectCircleBlocked(x, y) { return FOREST_BLOCKS.some(o => x > o.x - 12 && x < o.x + o.w + 12 && y > o.y - 10 && y < o.y + o.h + 10); }
function drawForest() {
  const c = fctx, W = forestCanvas.width, H = forestCanvas.height, g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#101927'); g.addColorStop(.55, '#22283a'); g.addColorStop(1, '#77647c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // distant hills and road
  c.fillStyle = '#101724'; c.beginPath(); c.moveTo(0, 190); for (let x = 0; x <= W; x += 80) c.lineTo(x, 140 + Math.sin(x * .016) * 55); c.lineTo(W, 580); c.lineTo(0, 580); c.fill();
  c.fillStyle = '#786879'; c.globalAlpha = .3; c.beginPath(); c.moveTo(0, 405); c.lineTo(960, 300); c.lineTo(960, 535); c.lineTo(0, 580); c.fill(); c.globalAlpha = 1;
  // snowy ground flecks
  for (let i = 0; i < 140; i++) { const x = (i * 127 + state.forest.frame * .22) % W, y = (i * 59 + state.forest.frame * .42) % H; c.fillStyle = i % 4 ? '#f5edf2' : '#f2bed9'; c.globalAlpha = .35; c.fillRect(x, y, i % 3 ? 2 : 3, i % 3 ? 2 : 3); } c.globalAlpha = 1;
  // houses, fir trees, lamplights
  FOREST_BLOCKS.forEach(o => {
    if (o.type === 'house') {
      c.fillStyle = '#382c40'; c.fillRect(o.x, o.y, o.w, o.h); c.fillStyle = '#151521'; c.beginPath(); c.moveTo(o.x - 12, o.y + 3); c.lineTo(o.x + o.w / 2, o.y - 50); c.lineTo(o.x + o.w + 12, o.y + 3); c.fill();
      c.fillStyle = '#ffdba8'; c.fillRect(o.x + 17, o.y + 30, 22, 23); c.fillRect(o.x + o.w - 40, o.y + 30, 22, 23); c.fillStyle = '#211927'; c.fillRect(o.x + o.w / 2 - 12, o.y + 55, 24, 39); c.fillStyle = '#f4e8f4'; c.fillRect(o.x - 2, o.y + 1, o.w + 4, 6);
    } else if (o.type === 'tree') {
      c.fillStyle = '#11252b'; c.beginPath(); c.moveTo(o.x + o.w / 2, o.y - 30); c.lineTo(o.x - 4, o.y + o.h); c.lineTo(o.x + o.w + 4, o.y + o.h); c.fill(); c.fillStyle = '#e4dce7'; c.fillRect(o.x + o.w / 2 - 5, o.y + o.h - 2, 10, 18);
    } else { c.fillStyle = '#46394a'; c.fillRect(o.x, o.y, o.w, o.h); c.fillStyle = '#d8c6d8'; c.fillRect(o.x + 4, o.y + 2, o.w - 8, 5); }
  });
  // hide spots glow subtly
  HIDE_SPOTS.forEach(h => { c.fillStyle = '#352338'; c.fillRect(h.x, h.y, h.w, h.h); c.strokeStyle = '#d99abb'; c.lineWidth = 2; c.strokeRect(h.x, h.y, h.w, h.h); c.fillStyle = '#f1cbe0'; c.font = '10px Arial'; c.fillText('ESCONDERSE · E', h.x - 4, h.y - 6); });
  // exit gate
  const f = state.forest; c.fillStyle = f.collected === 3 ? '#e99abd' : '#473149'; c.fillRect(888, 242, 46, 125); c.strokeStyle = f.collected === 3 ? '#fff0f8' : '#89637f'; c.lineWidth = 5; c.strokeRect(888, 242, 46, 125); c.fillStyle = '#fff'; c.font = '11px Arial'; c.fillText('SALIDA', 884, 232);
  if (f.collected === 3) { c.shadowColor = '#ffadd7'; c.shadowBlur = 25; c.strokeStyle = '#ffdaed'; c.strokeRect(888, 242, 46, 125); c.shadowBlur = 0; }
  // bells
  f.bells.forEach(b => { if (b.got) return; const by = b.y + Math.sin(f.frame / 13 + b.x) * 4; c.save(); c.translate(b.x, by); c.shadowColor = '#ffe9a9'; c.shadowBlur = 19; c.fillStyle = '#e9c57f'; c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff3ca'; c.fillRect(-3, -15, 6, 6); c.fillStyle = '#aa7f4d'; c.fillRect(-2, 6, 4, 7); c.restore(); });
  // Krampus distance and character
  drawKrampus(c, f.krampus.x, f.krampus.y, 1.1, f.frame / 10);
  // player and Maggisita companion; companion smoothly follows, with long hair animation
  if (!f.player.hidden) {
    const closeThreat = f.krampus.mode === 'hunt' && Math.hypot(f.krampus.x - f.player.x, f.krampus.y - f.player.y) < 250;
    drawGirl(c, f.maggi.x, f.maggi.y, .88, f.frame / 9, null, true, f.krampus.mode === 'hunt');
    drawGirl(c, f.player.x, f.player.y, .95, f.player.walk / 5, null, false, closeThreat);
  }
  else { drawGirl(c, f.maggi.x, f.maggi.y, .82, f.frame / 10, null, true, true); c.fillStyle = '#f6c9e0'; c.font = '13px Arial'; c.fillText('Maggisita te espera…', f.maggi.x - 58, f.maggi.y - 30); }
  // flashlight cone and vignette
  const cone = c.createRadialGradient(f.player.x, f.player.y, 12, f.player.x, f.player.y, 220); cone.addColorStop(0, '#fff8df20'); cone.addColorStop(1, '#03040bca'); c.fillStyle = cone; c.fillRect(0, 0, W, H);
  const vignette = c.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 600); vignette.addColorStop(0, 'transparent'); vignette.addColorStop(1, '#05040bc9'); c.fillStyle = vignette; c.fillRect(0, 0, W, H);
}
function forestInteract() {
  const f = state.forest, p = f.player;
  if (!f || f.gameOver) return;
  if (p.hidden) {
    p.hidden = false; p.hide = null; p.grace = Math.max(p.grace, ({ easy: 6.5, normal: 4.6, hard: 3.0, nightmare: 2.0 })[state.difficulty] || 4.6);
    const k = f.krampus; k.mode = 'retreat'; k.retreatTarget = farthestForestCorner(p.x, p.y);
    k.noHunt = Math.max(k.noHunt, ({ easy: 18, normal: 13, hard: 9, nightmare: 6 })[state.difficulty] || 13);
    k.alert = 0; k.hideSearchComplete = true; sfx('door');
    $('forestObjective').textContent = '¡Saliste! Krampus se aleja hacia el otro extremo del bosque. Tienes unos segundos de ventaja para correr.';
    $('forestThreat').textContent = 'Huyendo de ti'; whisper($('forestWhisper'), 'No… aquí ya no hay nadie. Seguiré buscando en otra parte.'); return;
  }
  let best = null, bestD = Infinity;
  HIDE_SPOTS.forEach(h => { const d = Math.hypot(p.x - (h.x + h.w / 2), p.y - (h.y + h.h / 2)); if (d < bestD) { bestD = d; best = h; } });
  if (best && bestD < 104) { p.hidden = true; p.hide = best; p.grace = 0; const k = f.krampus; k.mode = 'search'; k.searchTimer = ({ easy: 2.8, normal: 3.8, hard: 4.8, nightmare: 5.4 })[state.difficulty] || 3.8; k.noHunt = 0; k.alert = 0; k.hideSearchComplete = false; sfx('door'); $('forestObjective').textContent = 'Espera un momento: Krampus buscará durante unos segundos y se irá al otro extremo. Puedes salir con E o con el botón SALIR DEL ESCONDITE.'; $('forestThreat').textContent = 'Buscando…'; return; }
  const bell = f.bells.find(b => !b.got && Math.hypot(p.x - b.x, p.y - b.y) < 43);
  if (bell) { collectBell(bell); return; }
  if (f.collected === 3 && p.x > 860 && p.y > 220 && p.y < 390) finishForest(true);
}
function collectBell(bell) { const f = state.forest; if (bell.got) return; bell.got = true; f.collected++; $('forestBells').textContent = `${f.collected}/3`; sfx('bell'); $('forestObjective').textContent = f.collected === 3 ? '¡La salida está abierta! Corre al arco rosa.' : `Campanita recuperada: ${f.collected} de 3.`; if (f.collected === 3) whisper($('forestWhisper'), 'Ya abriste la salida… pero ahora sí te estoy mirando.'); }
function finishForest(win) {
  const f = state.forest; if (f.gameOver) return; f.gameOver = true;
  if (win) { sfx('win'); playScene('garden', startGarden); }
  else { sfx('lose'); $('forestObjective').textContent = 'Krampus te alcanzó. Pulsa R para intentarlo otra vez.'; whisper($('forestWhisper'), 'Aún no termina. Puedes volver a intentarlo.'); }
}
function updateForest(dt) {
  const f = state.forest; if (!f || f.gameOver) return; f.frame++;
  const p = f.player, k = f.krampus; f.time -= dt; if (p.invuln > 0) p.invuln -= dt;
  const dx = (state.keys.ArrowRight || state.keys.d ? 1 : 0) - (state.keys.ArrowLeft || state.keys.a ? 1 : 0);
  const dy = (state.keys.ArrowDown || state.keys.s ? 1 : 0) - (state.keys.ArrowUp || state.keys.w ? 1 : 0);
  if (!p.hidden && (dx || dy)) {
    const n = Math.hypot(dx, dy), run = !!state.keys.Shift || !!state.keys.shift, speed = (run ? 222 : 148) / difficultyFactor();
    const mx = dx / n * speed * dt, my = dy / n * speed * dt;
    if (!rectCircleBlocked(p.x + mx, p.y)) p.x = clamp(p.x + mx, 17, 942);
    if (!rectCircleBlocked(p.x, p.y + my)) p.y = clamp(p.y + my, 25, 564);
    p.dir = Math.atan2(dy, dx); p.walk += dt * (run ? 17 : 10); f.maggi.x += (p.x - 28 - f.maggi.x) * Math.min(1, dt * 4); f.maggi.y += (p.y + 19 - f.maggi.y) * Math.min(1, dt * 4);
    if (run) { k.alert = Math.max(k.alert, 1.2); if (f.frame % 16 === 0) sfx('step'); }
  } else { f.maggi.x += (p.x - 28 - f.maggi.x) * Math.min(1, dt * 2); f.maggi.y += (p.y + 19 - f.maggi.y) * Math.min(1, dt * 2); }
  if (p.grace > 0) p.grace = Math.max(0, p.grace - dt);
  if (k.noHunt > 0) k.noHunt = Math.max(0, k.noHunt - dt);
  if (k.alert > 0) k.alert = Math.max(0, k.alert - dt);
  const dist = Math.hypot(p.x - k.x, p.y - k.y);
  // IA de persecución más justa: cuando encuentra el escondite, busca poco tiempo y luego huye lejos.
  if (p.hidden) {
    if (!k.hideSearchComplete && k.mode !== 'search' && k.mode !== 'retreat') { k.mode = 'search'; k.searchTimer = 3.6; }
    if (k.mode === 'search') {
      const h = p.hide || HIDE_SPOTS[0], tx = h.x + h.w / 2 + 26, ty = h.y + h.h / 2;
      const d = Math.hypot(tx - k.x, ty - k.y) || 1;
      k.x += (tx - k.x) / d * 35 * dt; k.y += (ty - k.y) / d * 35 * dt;
      k.searchTimer -= dt;
      if (Math.floor(k.searchTimer) !== Math.floor(k.searchTimer + dt)) $('forestThreat').textContent = `Buscando ${Math.max(0, Math.ceil(k.searchTimer))}s`;
      if (k.searchTimer <= 0) {
        k.mode = 'retreat'; k.hideSearchComplete = true; k.retreatTarget = farthestForestCorner(tx, ty);
        k.noHunt = ({ easy: 18, normal: 13, hard: 9, nightmare: 6 })[state.difficulty] || 13;
        $('forestThreat').textContent = 'Se está alejando';
        $('forestObjective').textContent = '¡Ya se fue! Sal del escondite y corre hacia las campanitas. Tendrás un margen amplio para avanzar.';
        whisper($('forestWhisper'), 'No estás aquí… debo seguir buscando en otra parte.');
      }
    } else if (k.mode === 'retreat') {
      const target = k.retreatTarget || farthestForestCorner(p.x, p.y), d = Math.hypot(target.x - k.x, target.y - k.y) || 1;
      k.x += (target.x - k.x) / d * 225 * dt; k.y += (target.y - k.y) / d * 225 * dt;
      if (d < 18) { k.mode = 'patrol'; $('forestThreat').textContent = 'Muy lejos'; }
    }
    // Después de terminar la búsqueda, Krampus no vuelve a bloquear la salida del escondite.
  } else if (k.mode === 'retreat') {
    const target = k.retreatTarget || farthestForestCorner(p.x, p.y), d = Math.hypot(target.x - k.x, target.y - k.y) || 1;
    k.x += (target.x - k.x) / d * 225 * dt; k.y += (target.y - k.y) / d * 225 * dt;
    if (d < 18) { k.mode = 'patrol'; $('forestThreat').textContent = 'Muy lejos'; }
  } else {
    const detectionRadius = ({ easy: 160, normal: 210, hard: 265, nightmare: 305 })[state.difficulty] || 210;
    const aggro = k.noHunt <= 0 && p.grace <= 0 && (dist < detectionRadius || k.alert > 0);
    if (aggro) {
      if (k.mode !== 'hunt') { sfx('whoosh'); whisper($('forestWhisper'), 'Ahí estás… tus huellas me han traído hasta ti.'); $('forestThreat').textContent = '¡Te ha visto!'; }
      k.mode = 'hunt'; const d = Math.max(1, dist);
      const speed = ({ easy: 38, normal: 53, hard: 68, nightmare: 82 })[state.difficulty];
      k.x += (p.x - k.x) / d * speed * dt; k.y += (p.y - k.y) / d * speed * dt;
    } else {
      if (k.mode === 'hunt') { k.mode = 'patrol'; $('forestThreat').textContent = k.noHunt > 0 ? 'Se alejó' : 'Buscando'; }
      const home = k.noHunt > 0 ? (k.retreatTarget || { x: 880, y: 70 }) : { x: 500 + Math.sin(f.frame / 160) * 260, y: 250 + Math.cos(f.frame / 130) * 150 };
      const d = Math.hypot(home.x - k.x, home.y - k.y) || 1;
      k.x += (home.x - k.x) / d * (k.noHunt > 0 ? 105 : 28) * dt; k.y += (home.y - k.y) / d * (k.noHunt > 0 ? 105 : 28) * dt;
      if (k.noHunt <= 0 && dist > detectionRadius + 80) $('forestThreat').textContent = 'Patrullando';
    }
  }
  if (!p.hidden && p.grace <= 0 && dist < 35 && p.invuln <= 0) {
    f.lives--; $('forestLives').textContent = f.lives; p.invuln = 2.8; p.grace = ({ easy: 6.5, normal: 4.5, hard: 3.0, nightmare: 2.2 })[state.difficulty] || 4.5; p.x = 77; p.y = 510; k.x = 820; k.y = 110; k.alert = 0; k.mode = 'retreat'; k.retreatTarget = farthestForestCorner(p.x, p.y); k.noHunt = ({ easy: 18, normal: 13, hard: 9, nightmare: 6 })[state.difficulty] || 13; k.hideSearchComplete = true; $('forestThreat').textContent = 'Se está alejando'; triggerScare($('forestCrack')); sfx('hit');
    if (f.lives <= 0) { f.gameOver = true; $('forestObjective').textContent = 'Krampus te encontró. Pulsa R para reintentar el capítulo.'; }
    else { whisper($('forestWhisper'), 'No puedes esconderte para siempre. Pero todavía tienes otra oportunidad.'); }
  }
  if (f.frame % ({ easy: 900, normal: 620, hard: 420, nightmare: 300 })[state.difficulty] === 0 && !p.hidden) { const lines = ['No mires hacia atrás. Ya estoy más cerca.', 'Sé que estás ahí. Puedo distinguir tus pasos.', 'Tu linterna ilumina justo donde quiero que mires.', '¿También escuchaste esos pasos... detrás de Maggisita?', 'No cierres los ojos. Esta vez no voy a desaparecer.', 'Maggisita no puede protegerte de todo lo que vive aquí.', '¿Creíste que esa puerta era una salida?', 'Te vi esconderte. Fue adorable.']; whisper($('forestWhisper'), lines[Math.floor(Math.random() * lines.length)]); }
  f.scareClock -= dt;
  if (f.scareClock <= 0 && !p.hidden && p.grace <= 0 && dist < 340) { if (state.difficulty !== 'easy') triggerScare($('forestCrack')); whisper($('forestWhisper'), 'No te apresures… puedo esperar en la oscuridad todo el tiempo que haga falta.'); f.scareClock = rand(24, 32) / difficultyFactor(); }
  if (!p.hidden && dist < 185 && f.frame % 150 === 0) { noiseBurst(.55, .04, 110); tone(49, .65, 'sine', .07, -8); }
  if (Math.floor(f.time) !== Math.floor(f.time + dt)) $('forestTimer').textContent = Math.ceil(f.time);
  if (f.time <= 0) { f.gameOver = true; $('forestObjective').textContent = 'Se acabó el tiempo. Pulsa R para volver a intentarlo.'; }
  // collection by touch as well as E
  f.bells.forEach(b => { if (!b.got && Math.hypot(p.x - b.x, p.y - b.y) < 22) collectBell(b); });
  if (f.collected === 3 && p.x > 865 && p.y > 220 && p.y < 390) finishForest(true);
}
function forestLoop(now) { const dt = Math.min(.045, (now - state.last) / 1000 || 0); state.last = now; updateForest(dt); drawForest(); if (state.forest && !state.forest.gameOver) state.raf = requestAnimationFrame(forestLoop); }
function startForest() { resetForest(); show('forest'); startAmbience('forest'); state.last = performance.now(); state.raf = requestAnimationFrame(forestLoop); }

// ---------- Chapter II: garden lane-defense ----------
const gardenCanvas = $('gardenCanvas'), gctx = gardenCanvas.getContext('2d');
const plantInfo = { rose: { cost: 30, hp: 3, emoji: '🌹' }, sun: { cost: 25, hp: 3, emoji: '🌻' }, ice: { cost: 35, hp: 3, emoji: '❄️' }, candy: { cost: 20, hp: 7, emoji: '🍭' } };
let selectedPlant = 'rose';
function resetGarden() { const energy = ({ easy: 105, normal: 80, hard: 72, nightmare: 65 })[state.difficulty] || 80; const time = ({ easy: 55, normal: 45, hard: 42, nightmare: 40 })[state.difficulty] || 45; const lives = ({ easy: 4, normal: 3, hard: 2, nightmare: 2 })[state.difficulty] || 3; state.garden = { energy, time, lives, plants: [], enemies: [], shots: [], frame: 0, spawn: 1.8, produced: 0, done: false, score: 0, scareCooldown: ({ easy: 34, normal: 15, hard: 10, nightmare: 7 })[state.difficulty] || 15 }; $('magicEnergy').textContent = energy; $('gardenTimer').textContent = time; $('gardenLives').textContent = lives; $('gardenHint').textContent = 'Selecciona una flor y toca una casilla vacía.'; }
function gardenCellAt(clientX, clientY) { const rect = gardenCanvas.getBoundingClientRect(); const x = (clientX - rect.left) * gardenCanvas.width / rect.width, y = (clientY - rect.top) * gardenCanvas.height / rect.height; const col = Math.floor((x - 76) / 108), row = Math.floor((y - 80) / 125); if (col < 0 || col >= 7 || row < 0 || row >= 3) return null; return { col, row, x: 112 + col * 108, y: 142 + row * 125 }; }
gardenCanvas.addEventListener('pointerdown', e => {
  if (!state.garden || state.garden.done) return; const cell = gardenCellAt(e.clientX, e.clientY); if (!cell) return;
  const g = state.garden, info = plantInfo[selectedPlant];
  if (g.plants.some(p => p.row === cell.row && p.col === cell.col)) { $('gardenHint').textContent = 'Esa casilla ya tiene una flor.'; return; }
  if (g.energy < info.cost) { $('gardenHint').textContent = 'Todavía no tienes suficiente magia.'; return; }
  g.energy -= info.cost; g.plants.push({ type: selectedPlant, ...cell, cooldown: .7, hp: info.hp, pulse: 0 }); $('magicEnergy').textContent = Math.floor(g.energy); $('gardenHint').textContent = `${info.emoji} ${selectedPlant === 'rose' ? 'Rosa' : selectedPlant === 'sun' ? 'Girasol' : selectedPlant === 'ice' ? 'Tulipán helado' : 'Flor de caramelo'} colocada.`; sfx('plant');
});
document.querySelectorAll('[data-plant]').forEach(b => b.addEventListener('click', () => { selectedPlant = b.dataset.plant; document.querySelectorAll('[data-plant]').forEach(x => x.classList.toggle('selected', x === b)); }));
function drawGarden() {
  const c = gctx, g = state.garden, W = 900, H = 510; if (!g) return;
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#233d39'); bg.addColorStop(1, '#9a98a2'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.fillStyle = '#23372d'; c.fillRect(0, 0, W, 63); c.fillStyle = '#f6d7e8'; c.font = '16px Georgia'; c.fillText('EL JARDÍN ENCANTADO', 24, 37);
  for (let r = 0; r < 3; r++) for (let col = 0; col < 7; col++) { const x = 76 + col * 108, y = 80 + r * 125; c.fillStyle = (r + col) % 2 ? '#61775c' : '#718668'; c.fillRect(x, y, 102, 116); c.strokeStyle = '#d7c6d355'; c.strokeRect(x, y, 102, 116); }
  // garden wall/portals
  c.fillStyle = '#20222e'; c.fillRect(0, 65, 55, 410); c.fillStyle = '#e9bfd7'; c.fillRect(8, 85, 5, 385);
  // plants
  g.plants.forEach(p => { p.pulse += .07; c.save(); c.translate(p.x, p.y); c.fillStyle = '#284b35'; c.fillRect(-3, 4, 6, 28); if (p.type === 'rose') { c.fillStyle = '#ed8eb9'; c.beginPath(); c.arc(0, -6, 17 + Math.sin(p.pulse) * 1.5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ffdfeb'; c.beginPath(); c.arc(-7, -11, 6, 0, Math.PI * 2); c.arc(6, -13, 6, 0, Math.PI * 2); c.arc(0, -1, 5, 0, Math.PI * 2); c.fill(); }
    else if (p.type === 'sun') { c.fillStyle = '#f0bd55'; for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse(Math.cos(i * Math.PI / 4) * 13, -8 + Math.sin(i * Math.PI / 4) * 13, 5, 9, i * Math.PI / 4, 0, Math.PI * 2); c.fill(); } c.fillStyle = '#694c32'; c.beginPath(); c.arc(0, -8, 8, 0, Math.PI * 2); c.fill(); }
    else if (p.type === 'ice') { c.strokeStyle = '#b9eff8'; c.lineWidth = 4; for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(-17, -9); c.lineTo(17, -9); c.stroke(); } }
    else { c.fillStyle = '#d774ad'; c.beginPath(); c.arc(-7, -8, 10, 0, Math.PI * 2); c.arc(7, -8, 10, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fff2d8'; c.fillRect(-5, -12, 10, 9); }
    c.restore(); });
  // shadow creatures
  g.enemies.forEach(e => { c.save(); c.translate(e.x, e.y + Math.sin(g.frame / 8 + e.row) * 3); c.fillStyle = '#19131e'; c.beginPath(); c.ellipse(0, 0, 22, 25, 0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#ff3b58'; c.fillRect(-10, -6, 5, 3); c.fillRect(5, -6, 5, 3); c.fillStyle = '#8c3048'; c.beginPath(); c.moveTo(-18, -17); c.lineTo(-27, -33); c.lineTo(-6, -23); c.moveTo(18, -17); c.lineTo(27, -33); c.lineTo(6, -23); c.fill(); c.restore(); });
  // projectiles
  g.shots.forEach(s => { c.save(); c.translate(s.x, s.y); c.shadowColor = s.ice ? '#8be9ff' : '#ffe4ad'; c.shadowBlur = 14; c.fillStyle = s.ice ? '#8be9ff' : '#fff0ad'; c.beginPath(); c.arc(0, 0, s.ice ? 6 : 5, 0, Math.PI * 2); c.fill(); c.restore(); });
  // Maggisita acompaña al jugador desde el borde del jardín y reacciona a las sombras.
  drawGirl(c, 31, 474, .66, g.frame / 11, null, true, g.enemies.length >= 4);
  // fog edge
  const fog = c.createLinearGradient(710, 0, 900, 0); fog.addColorStop(0, 'transparent'); fog.addColorStop(1, '#0a0710aa'); c.fillStyle = fog; c.fillRect(700, 60, 200, 420);
  if (g.done) { c.fillStyle = '#100c18a8'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = 'bold 34px Georgia'; c.textAlign = 'center'; c.fillText(g.lives > 0 ? '¡JARDÍN PROTEGIDO!' : 'EL JARDÍN SE HA OSCURECIDO', W / 2, H / 2); c.textAlign = 'left'; }
}
function endGarden(win) {
  const g = state.garden; if (g.done) return; g.done = true;
  if (win) { sfx('win'); timerLater(() => playScene('memories', startMemories), 1000); }
  else { sfx('lose'); $('gardenHint').textContent = 'Las sombras cruzaron el jardín. Pulsa R para reintentarlo.'; }
}
function updateGarden(dt) {
  const g = state.garden; if (!g || g.done) return; g.frame++; g.time -= dt;
  if (Math.floor(g.time) !== Math.floor(g.time + dt)) $('gardenTimer').textContent = Math.ceil(g.time);
  g.scareCooldown -= dt;
  if (state.difficulty !== 'easy' && g.scareCooldown <= 0 && g.enemies.some(e => e.x < 390)) {
    triggerScare(); $('gardenHint').textContent = 'Algo se movió entre las flores… ¡no pierdas de vista el jardín!';
    g.scareCooldown = ({ normal: 17, hard: 11, nightmare: 8 })[state.difficulty] || 22;
  }
  // trickle of magic and sunflower production
  g.energy += dt * ({ easy: 3.0, normal: 2.2, hard: 1.7, nightmare: 1.35 })[state.difficulty];
  g.plants.forEach(p => { if (p.type === 'sun') { p.cooldown -= dt; if (p.cooldown <= 0) { p.cooldown = 4.5; g.energy += 14; sfx('magic'); } } else if (p.type === 'rose' || p.type === 'ice') { p.cooldown -= dt; if (p.cooldown <= 0 && g.enemies.some(e => e.row === p.row && e.x > p.x)) { p.cooldown = p.type === 'ice' ? 2.1 : 1.35; g.shots.push({ x: p.x + 20, y: p.y - 7, row: p.row, ice: p.type === 'ice', damage: p.type === 'ice' ? 1 : 2 }); } } });
  $('magicEnergy').textContent = Math.floor(g.energy);
  g.spawn -= dt; if (g.spawn <= 0) { g.spawn = rand(2.5, 3.5) / difficultyFactor(); const row = Math.floor(Math.random() * 3); const hp = ({ easy: 2, normal: 3, hard: 4, nightmare: 5 })[state.difficulty]; g.enemies.push({ x: 875, y: 140 + row * 125, row, hp, slow: 0, wobble: Math.random() * 6 }); }
  g.enemies.forEach(e => {
    // La Flor de Caramelo crea una barrera: detiene al enemigo y recibe sus mordidas.
    const barrier = g.plants
      .filter(p => p.type === 'candy' && p.row === e.row && p.x <= e.x && e.x - p.x < 46)
      .sort((a, b) => b.x - a.x)[0];
    if (barrier) {
      e.x = Math.max(e.x, barrier.x + 38);
      e.biteCooldown = (e.biteCooldown ?? .35) - dt;
      if (e.biteCooldown <= 0) {
        e.biteCooldown = 1.15; barrier.hp--;
        if (barrier.hp <= 0) { const plantIndex = g.plants.indexOf(barrier); if (plantIndex !== -1) g.plants.splice(plantIndex, 1); sfx('hit'); }
      }
    } else if (e.slow > 0) e.slow -= dt;
    else e.x -= dt * ({ easy: 26, normal: 35, hard: 43, nightmare: 51 })[state.difficulty];
  });
  // Cada proyectil recuerda su recorrido: así no atraviesa enemigos entre dos fotogramas.
  for (let i = g.shots.length - 1; i >= 0; i--) {
    const shot = g.shots[i], previousX = shot.x;
    shot.x += dt * 255;
    const hit = g.enemies
      .filter(e => e.row === shot.row && Math.abs(e.y - (142 + shot.row * 125)) < 42 && e.x >= previousX - 18 && e.x <= shot.x + 18)
      .sort((a, b) => Math.abs(a.x - shot.x) - Math.abs(b.x - shot.x))[0];
    if (hit) {
      hit.hp -= shot.damage;
      if (shot.ice) hit.slow = 2.4;
      g.shots.splice(i, 1);
      if (hit.hp <= 0) { const enemyIndex = g.enemies.indexOf(hit); if (enemyIndex !== -1) g.enemies.splice(enemyIndex, 1); g.score++; sfx('hit'); }
    } else if (shot.x > 930) g.shots.splice(i, 1);
  }
  for (let i = g.enemies.length - 1; i >= 0; i--) { const e = g.enemies[i]; if (e.x < 48) { g.enemies.splice(i, 1); g.lives--; $('gardenLives').textContent = g.lives; sfx('hit'); if (g.lives <= 0) { endGarden(false); return; } } }
  if (g.time <= 0) endGarden(true);
}
function gardenLoop(now) { const dt = Math.min(.05, (now - state.last) / 1000 || 0); state.last = now; updateGarden(dt); drawGarden(); if (state.garden && !state.garden.done) state.raf = requestAnimationFrame(gardenLoop); else drawGarden(); }
function startGarden() { resetGarden(); show('garden'); startAmbience('garden'); state.last = performance.now(); state.raf = requestAnimationFrame(gardenLoop); }

// ---------- Chapter III: catch the memories ----------
const memoryCanvas = $('memoryCanvas'), mctx = memoryCanvas.getContext('2d');
function resetMemories() { const time = ({ easy: 48, normal: 40, hard: 36, nightmare: 33 })[state.difficulty] || 40; const lives = ({ easy: 4, normal: 3, hard: 2, nightmare: 1 })[state.difficulty] || 3; const target = ({ easy: 7, normal: 8, hard: 9, nightmare: 10 })[state.difficulty] || 8; state.memories = { x: 450, items: [], time, lives, target, count: 0, spawn: .6, frame: 0, done: false, dragging: false, scareCooldown: ({ easy: 25, normal: 15, hard: 10, nightmare: 7 })[state.difficulty] || 15 }; $('memoryCount').textContent = `0/${target}`; $('memoryTimer').textContent = String(time); $('memoryLives').textContent = String(lives); }
function moveBasket(clientX) { const rect = memoryCanvas.getBoundingClientRect(); const x = (clientX - rect.left) * memoryCanvas.width / rect.width; state.memories.x = clamp(x, 42, 858); }
memoryCanvas.addEventListener('pointerdown', e => { if (!state.memories || state.memories.done) return; state.memories.dragging = true; memoryCanvas.setPointerCapture?.(e.pointerId); moveBasket(e.clientX); });
memoryCanvas.addEventListener('pointermove', e => { if (state.memories?.dragging) moveBasket(e.clientX); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => memoryCanvas.addEventListener(ev, () => { if (state.memories) state.memories.dragging = false; }));
function drawMemories() {
  const c = mctx, m = state.memories, W = 900, H = 500; if (!m) return;
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#25223c'); bg.addColorStop(1, '#946c8b'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 75; i++) { const x = (i * 113 + m.frame * .25) % W, y = (i * 57 + m.frame * .45) % H; c.fillStyle = '#fff'; c.globalAlpha = .45; c.fillRect(x, y, 2, 2); } c.globalAlpha = 1;
  // distant Christmas tree and snow hill
  c.font = '170px serif'; c.globalAlpha = .23; c.fillText('🎄', 35, 210); c.globalAlpha = 1;
  m.items.forEach(o => { c.save(); c.translate(o.x, o.y); c.rotate(o.rot); c.font = `${o.bad ? 30 : 29}px serif`; c.shadowColor = o.bad ? '#ef304b' : '#ffe6af'; c.shadowBlur = 15; c.fillText(o.emoji, -13, 10); c.restore(); });
  // Maggisita anima desde el lateral mientras el jugador recupera los adornos.
  drawGirl(c, 45, 454, .68, m.frame / 10, null, true, m.lives <= 1);
  // basket / ribbon catcher
  c.save(); c.translate(m.x, 438); c.shadowColor = '#f4a9ce'; c.shadowBlur = 20; c.strokeStyle = '#ffd9eb'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 35, .1, Math.PI - .1); c.stroke(); c.beginPath(); c.moveTo(-34, 0); c.quadraticCurveTo(0, 31, 34, 0); c.lineTo(24, -14); c.stroke(); c.fillStyle = '#f0a8ca'; c.beginPath(); c.arc(0, -18, 8, 0, Math.PI * 2); c.fill(); c.restore();
  if (m.done) { c.fillStyle = '#130c1bcc'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 32px Georgia'; c.fillText(m.count >= m.target ? '¡RECUERDOS RECUPERADOS!' : 'SE HAN PERDIDO DEMASIADOS RECUERDOS', W / 2, 245); c.textAlign = 'left'; }
}
function endMemories(win) { const m = state.memories; if (m.done) return; m.done = true; if (win) { sfx('win'); timerLater(() => playScene('runway', () => openMakeup(true)), 1000); } else { sfx('lose'); $('memoryCount').textContent = `${m.count}/${m.target} · Pulsa R para reintentar`; } }
function updateMemories(dt) {
  const m = state.memories; if (!m || m.done) return; m.frame++; m.time -= dt;
  const dx = (state.keys.ArrowRight || state.keys.d ? 1 : 0) - (state.keys.ArrowLeft || state.keys.a ? 1 : 0); if (dx) m.x = clamp(m.x + dx * 360 * dt, 42, 858);
  if (Math.floor(m.time) !== Math.floor(m.time + dt)) $('memoryTimer').textContent = Math.ceil(m.time);
  m.spawn -= dt; if (m.spawn <= 0) { m.spawn = rand(.48, .8) / difficultyFactor(); const good = Math.random() > ({ easy: .16, normal: .25, hard: .34, nightmare: .40 })[state.difficulty]; const goodItems = ['🎀', '🔔', '⭐', '🎁', '🧸', '❄️', '💗']; m.items.push({ x: rand(36, 864), y: -30, bad: !good, emoji: good ? goodItems[Math.floor(Math.random() * goodItems.length)] : '🖤', rot: rand(-.6, .6), vy: rand(95, 160) * ({ easy: .9, normal: 1, hard: 1.16, nightmare: 1.3 })[state.difficulty] }); }
  for (let i = m.items.length - 1; i >= 0; i--) { const o = m.items[i]; o.y += o.vy * dt; o.rot += dt * (o.bad ? -.8 : .7); if (o.y > 404 && o.y < 467 && Math.abs(o.x - m.x) < 42) { if (o.bad) { m.lives--; $('memoryLives').textContent = m.lives; triggerScare($('memoryCrack')); sfx('hit'); } else { m.count++; $('memoryCount').textContent = `${m.count}/${m.target}`; sfx('bell'); } m.items.splice(i, 1); if (m.lives <= 0) { endMemories(false); return; } }
    else if (o.y > 520) m.items.splice(i, 1);
  }
  if (m.count >= m.target) endMemories(true); else if (m.time <= 0) endMemories(false);
}
function memoriesLoop(now) { const dt = Math.min(.05, (now - state.last) / 1000 || 0); state.last = now; updateMemories(dt); drawMemories(); if (state.memories && !state.memories.done) state.raf = requestAnimationFrame(memoriesLoop); else drawMemories(); }
function startMemories() { resetMemories(); show('memories'); startAmbience('memories'); state.last = performance.now(); state.raf = requestAnimationFrame(memoriesLoop); }

// ---------- Chapter IV: avatar creator and runway duel ----------
const hairColors = ['#8b5a46', '#4a302d', '#17151b', '#d8b477', '#bd6949', '#e99bc6', '#d85c9d', '#8cb7dc', '#2877b6', '#f3eff0', '#aaa9b8', '#a78ac8', '#e2a36f', '#7a426d', '#5b779a', '#d8d4c9'];
function applyAvatar() {
  const a = state.avatar, preview = $('avatarPreview');
  preview.style.setProperty('--hair', a.hair); preview.style.setProperty('--clothes', a.clothes); preview.style.setProperty('--shadow', a.shadow); preview.style.setProperty('--lips', a.lips); preview.style.setProperty('--blush', a.blush);
  document.querySelectorAll('.cinema-player').forEach(sceneAvatar => { sceneAvatar.style.setProperty('--mini-hair', a.hair); sceneAvatar.style.setProperty('--player-clothes', a.clothes); });
  preview.classList.remove('hair-long', 'hair-wavy', 'hair-bob', 'hair-up', 'hair-short'); preview.classList.add(`hair-${a.hairStyle}`);
  $('avatarPreview').querySelector('.avatar-bow').textContent = a.accessory;
  document.querySelectorAll('[data-hair-style]').forEach(b => b.classList.toggle('selected', b.dataset.hairStyle === a.hairStyle));
  document.querySelectorAll('[data-clothes]').forEach(b => b.classList.toggle('selected', b.dataset.clothes === a.clothes));
  document.querySelectorAll('[data-accessory]').forEach(b => b.classList.toggle('selected', b.dataset.accessory === a.accessory));
  if ($('eyeShadow')) $('eyeShadow').value = a.shadow; if ($('lipstick')) $('lipstick').value = a.lips; if ($('blushColor')) $('blushColor').value = a.blush;
}
hairColors.forEach(color => { const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch'; b.style.background = color; b.title = color; b.setAttribute('aria-label', `Cabello ${color}`); b.addEventListener('click', () => { state.avatar.hair = color; document.querySelectorAll('#hairSwatches .swatch').forEach(x => x.classList.toggle('selected', x === b)); applyAvatar(); save(); }); $('hairSwatches').appendChild(b); });
$('hairSwatches').addEventListener('click', e => { if (e.target.matches('.swatch')) { document.querySelectorAll('#hairSwatches .swatch').forEach(x => x.classList.toggle('selected', x === e.target)); } });
document.querySelectorAll('[data-hair-style]').forEach(b => b.addEventListener('click', () => { state.avatar.hairStyle = b.dataset.hairStyle; applyAvatar(); save(); }));
document.querySelectorAll('[data-clothes]').forEach(b => b.addEventListener('click', () => { state.avatar.clothes = b.dataset.clothes; applyAvatar(); save(); }));
document.querySelectorAll('[data-accessory]').forEach(b => b.addEventListener('click', () => { state.avatar.accessory = b.dataset.accessory; applyAvatar(); save(); }));
$('eyeShadow').addEventListener('change', e => { state.avatar.shadow = e.target.value; applyAvatar(); save(); });
$('lipstick').addEventListener('change', e => { state.avatar.lips = e.target.value; applyAvatar(); save(); });
$('blushColor').addEventListener('change', e => { state.avatar.blush = e.target.value; applyAvatar(); save(); });
function openMakeup(fromCampaign = false) { state.editorFromMenu = !fromCampaign; show('makeup'); applyAvatar(); startAmbience('runway'); }

const RUNWAY_PROMPTS = [
  { key: 'left', text: 'GIRO A LA IZQUIERDA ←' }, { key: 'pose', text: '¡POSE DE ESTRELLA! ✧' },
  { key: 'right', text: 'GIRO A LA DERECHA →' }, { key: 'walk', text: 'CAMINA CON ELEGANCIA' }, { key: 'pose', text: '¡POSE FINAL!' }
];
function startRunway() {
  stopAmbience(); state.runway = { round: 0, score: 0, rival: 0, time: 4.5, done: false, frame: 0 };
  $('runwayFeedback').textContent = ''; $('runwayYou').innerHTML = '<span class="mini-hair"></span><span class="mini-face">◕‿◕</span><span class="mini-dress"></span>';
  $('runwayYou').style.setProperty('--mini-hair', state.avatar.hair); $('runwayYou').style.setProperty('--mini-dress', state.avatar.clothes);
  $('runwayYou').style.transform = 'none'; show('runway'); startAmbience('runway'); nextRunwayPrompt(); state.last = performance.now(); state.raf = requestAnimationFrame(runwayLoop);
}
function nextRunwayPrompt() {
  const r = state.runway; if (r.round >= RUNWAY_PROMPTS.length) { endRunway(); return; }
  $('runwayPrompt').textContent = RUNWAY_PROMPTS[r.round].text; $('runwayRound').textContent = `${r.round + 1}/5`; $('youScore').textContent = r.score; $('krampusScore').textContent = r.rival; r.time = ({ easy: 5.4, normal: 4.5, hard: 3.65, nightmare: 3.0 })[state.difficulty] || 4.5;
}
function runwayAction(action) {
  const r = state.runway; if (!r || r.done) return;
  const prompt = RUNWAY_PROMPTS[r.round]; if (!prompt) return;
  const doll = $('runwayYou');
  if (r.round === 2 && state.difficulty !== 'easy' && !r.midShowScare) { r.midShowScare = true; timerLater(() => { if (state.runway && !state.runway.done) triggerScare(); }, 180); }
  if (action === 'left') doll.style.transform = 'translateX(-33px) rotate(-23deg)';
  else if (action === 'right') doll.style.transform = 'translateX(33px) rotate(23deg)';
  else if (action === 'walk') doll.style.transform = 'translateY(-20px) scale(1.12)';
  else doll.style.transform = 'scale(1.22) rotate(5deg)';
  const correct = action === prompt.key;
  if (correct) { r.score += 22 + Math.floor(Math.random() * 8); $('runwayFeedback').textContent = '¡Perfecto! El público aplaude tu movimiento.'; sfx('magic'); }
  else { r.score += 5; $('runwayFeedback').textContent = '¡Uy! No era ese movimiento. Concéntrate en la siguiente señal.'; }
  r.rival += ({ easy: 6, normal: 10, hard: 14, nightmare: 17 })[state.difficulty] + Math.floor(Math.random() * ({ easy: 8, normal: 12, hard: 14, nightmare: 17 })[state.difficulty]); r.round++; $('youScore').textContent = r.score; $('krampusScore').textContent = r.rival;
  timerLater(() => { if (state.runway && !state.runway.done && $('runway').classList.contains('active')) { doll.style.transform = 'none'; nextRunwayPrompt(); } }, 550);
}
function endRunway() {
  const r = state.runway; if (!r || r.done) return; r.done = true; cancelLoop(); const win = r.score >= r.rival;
  if (win) { $('runwayPrompt').textContent = '¡GANASTE EL DUELO DE ESTILO!'; $('runwayFeedback').textContent = 'Krampus pierde su corona y la estrella queda libre. ¡La Navidad está a salvo!'; sfx('win'); timerLater(() => playScene('ending', finishCampaign), 1300); }
  else { $('runwayPrompt').textContent = 'KRAMPUS GANÓ ESTA RONDA'; $('runwayFeedback').textContent = '¡Puedes repetir la pasarela! Observa cada indicación y vuelve a intentarlo.'; sfx('lose'); const b = document.createElement('button'); b.className = 'primary'; b.textContent = 'Reintentar pasarela'; b.addEventListener('click', startRunway); $('runwayFeedback').appendChild(document.createElement('br')); $('runwayFeedback').appendChild(b); }
}
function updateRunway(dt) { const r = state.runway; if (!r || r.done) return; r.frame++; r.time -= dt; if (r.time <= 0) { // missed prompt: score rival and advance
    r.rival += ({ easy: 8, normal: 13, hard: 18, nightmare: 22 })[state.difficulty]; r.round++; $('runwayFeedback').textContent = 'Se acabó el compás. ¡No pierdas el ritmo!'; if (r.round >= RUNWAY_PROMPTS.length) endRunway(); else nextRunwayPrompt();
  } }
function runwayLoop(now) { const dt = Math.min(.05, (now - state.last) / 1000 || 0); state.last = now; updateRunway(dt); if (state.runway && !state.runway.done) state.raf = requestAnimationFrame(runwayLoop); }
document.querySelectorAll('[data-pose]').forEach(b => b.addEventListener('click', () => runwayAction(b.dataset.pose)));
$('enterRunway').addEventListener('click', () => { if (state.editorFromMenu) { save(); stopAmbience(); show('menu'); } else startRunway(); });
$('editorBack').addEventListener('click', () => { save(); stopAmbience(); show('menu'); });

// ---------- Campaign and personalised letter ----------
function finishCampaign() {
  state.gameComplete = true; save(); archiveCompletedGame(); show('ending'); startAmbience('ending');
  $('endingText').textContent = 'Maggisita recuperó la estrella contigo. La villa vuelve a brillar y Krampus se marcha, derrotado por la luz de todos los recuerdos.';
}
function makeLetter() {
  const n = String(state.name || 'Estrellita').trim().slice(0, 24);
  const w = String(state.word || 'esperanza').trim().slice(0, 30);
  const lower = w.toLocaleLowerCase('es-MX');
  let thought = 'cada persona guarda una historia valiosa';
  if (/mamá|mama|familia|papá|papa|abuela|abuelo|herman/.test(lower)) thought = 'el cariño de quienes nos acompañan nos da fuerza';
  else if (/empezar|nuevo|cambio|oportunidad/.test(lower)) thought = 'siempre podemos comenzar de nuevo';
  else if (/extraño|extrano|recuerdo|nostalgia/.test(lower)) thought = 'los recuerdos importantes merecen un lugar especial';
  else if (/feliz|felicidad|alegría|alegria|amor|paz|amistad|sueño|sueno/.test(lower)) thought = 'la alegría vive en los pequeños detalles';
  const message = String(state.message || '').trim().replace(/\s+/g, ' ').slice(0, 35);
  const personalNote = message ? ` También guardaré tu mensaje: "${message}".` : '';
  const letter = `Holiii, ${n}. 💗 ¡Salvamos Nevaville! Gracias por reunir campanitas, cuidar las flores y rescatar recuerdos. Tu palabra "${w}" me recuerda que ${thought}.${personalNote} Que esta Navidad te traiga cariño, calma y sonrisas. Con cariño, Maggisita 🎀`;
  return letter.length <= 400 ? letter : letter.slice(0, 397).trimEnd() + '…';
}
function animateLetterPresentation() {
  const stage = $('letterStage'), envelope = $('letterEnvelope');
  stage.classList.remove('letter-playing', 'letter-envelope-held'); void stage.offsetWidth; stage.classList.add('letter-playing');
  envelope.classList.remove('envelope-taken'); $('letterPaper').classList.remove('paper-open');
  $('letterStageDialogue').textContent = `Maggisita: "Este regalito lo hice especialmente para ti. Espero que te guste muchísimo."`;
  timerLater(() => { envelope.classList.add('envelope-taken'); stage.classList.add('letter-envelope-held'); $('letterStageDialogue').textContent = `Maggisita: "La preparé con mucho cariño. Tiene un recuerdo de todo lo que vivimos."`; speakText('La preparé con mucho cariño. Tiene un recuerdo de todo lo que vivimos.', 'MAGGISITA'); sfx('magic'); }, 2450);
  timerLater(() => { $('letterPaper').classList.add('paper-open'); $('letterStageDialogue').textContent = `Maggisita: "Espero que guardes esta cartita como un pequeño recuerdo de Nevaville."`; }, 3900);
}
$('getLetter').addEventListener('click', () => {
  clearTimers();
  $('letterName').textContent = state.name; $('letterPaperName').textContent = state.name;
  $('letterText').textContent = makeLetter(); show('letter'); startAmbience('ending'); speakText('Este regalito lo hice especialmente para ti. Espero que te guste muchísimo.', 'MAGGISITA');
  animateLetterPresentation();
});
$('downloadLetter').addEventListener('click', () => {
  const text = `Una carta para ${state.name}\n\n${$('letterText').textContent}`;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = `Carta-Maggisita-${state.name.replace(/[^a-z0-9]/gi, '-')}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
function downloadLetterImage() {
  const content = $('letterText').textContent || makeLetter();
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const width = 1400, margin = 120, lineHeight = 43, font = '30px Georgia';
  ctx.font = font;
  const paragraphs = content.split(/\n+/), lines = [];
  paragraphs.forEach(p => {
    if (!p.trim()) { lines.push(''); return; }
    let line = '';
    p.split(/\s+/).forEach(word => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > width - margin * 2 && line) { lines.push(line); line = word; } else line = test;
    });
    if (line) lines.push(line);
  });
  const height = Math.max(1700, 440 + lines.length * lineHeight + 170); canvas.width = width; canvas.height = height;
  const bg = ctx.createLinearGradient(0, 0, width, height); bg.addColorStop(0, '#fffaf6'); bg.addColorStop(1, '#f9e5ef'); ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#d990b4'; ctx.lineWidth = 12; ctx.strokeRect(42, 42, width - 84, height - 84);
  ctx.strokeStyle = '#e8bfd2'; ctx.lineWidth = 3; ctx.strokeRect(64, 64, width - 128, height - 128);
  ctx.textAlign = 'center'; ctx.fillStyle = '#bd7fa0'; ctx.font = '42px Georgia'; ctx.fillText('✧  ❄  ♡  ❄  ✧', width / 2, 150);
  ctx.fillStyle = '#8c5574'; ctx.font = 'bold 54px Georgia'; ctx.fillText(`Para ${state.name}`, width / 2, 245);
  ctx.fillStyle = '#bb83a0'; ctx.font = 'italic 26px Georgia'; ctx.fillText('UN RECUERDO DE NEVAVILLE', width / 2, 300);
  ctx.textAlign = 'left'; ctx.fillStyle = '#604b59'; ctx.font = font;
  let y = 400; lines.forEach(line => { if (line) ctx.fillText(line, margin, y); y += lineHeight; });
  ctx.textAlign = 'center'; ctx.fillStyle = '#9a5e80'; ctx.font = 'italic 32px Georgia'; ctx.fillText('Con cariño, tu amiga Maggisita 🎀', width / 2, y + 90);
  canvas.toBlob(blob => { if (!blob) return; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `Carta-Maggisita-${state.name.replace(/[^a-z0-9]/gi, '-')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1200); }, 'image/png');
}
$('downloadLetterImage').addEventListener('click', downloadLetterImage);
$('downloadLetterPdf').addEventListener('click', () => { document.body.classList.add('printing-letter'); window.print(); setTimeout(() => document.body.classList.remove('printing-letter'), 1200); });
$('continueGift').addEventListener('click', startGiftScene);
function setGiftDialogue(speaker, text) {
  const box = $('giftDialogue'); box.replaceChildren();
  const b = document.createElement('b'); b.textContent = speaker; const span = document.createElement('span'); span.textContent = text; box.append(b, span); speakText(text, speaker);
  const maggi = $('giftMaggi'); if (maggi) {
    maggi.classList.remove('mood-happy', 'mood-tender', 'mood-scared', 'mood-brave', 'mood-worried');
    const mood = speaker === 'KRAMPUS' ? 'scared' : /gracias|abrazo|cariño|Navidad/i.test(text) ? 'tender' : /\!|AYYY|emoción|ADIÓS/i.test(text) ? 'happy' : 'brave';
    maggi.classList.add(`mood-${mood}`);
  }
}
function startGiftScene() {
  clearTimers(); show('gift'); stopAmbience(); startAmbience('ending');
  const scene = $('giftScene'); scene.className = 'gift-scene gift-opening';
  $('giftPlayerName').textContent = state.name; $('giftChoices').hidden = true; $('giftFinalMessage').hidden = true;
  $('giftDialogue').hidden = false; $('giftBox').classList.remove('gift-box-drop');
  $('giftKrampus').classList.remove('krampus-leaving');
  setGiftDialogue('ÁRBOL MÁGICO', `Maggisita... gracias por proteger nuestra Navidad. Y gracias a ti, ${state.name}, nuestra nueva estrellita, por ayudarla.`);
  timerLater(() => { $('giftBox').classList.add('gift-box-drop'); sfx('magic'); }, 1200);
  timerLater(() => { setGiftDialogue('MAGGISITA', '¡AYYY! ¡Un regalito! ¿Es para mí? ¡Qué emoción!'); }, 3200);
  timerLater(() => { setGiftDialogue('ÁRBOL MÁGICO', 'Sí, Maggisita. Es por tu valentía y por compartir tu Navidad con los demás. Y este segundo regalo es para quien nos ayudó.'); }, 5600);
  timerLater(() => { setGiftDialogue('MAGGISITA', `Ven, ${state.name}. ¡Quiero darte las gracias! ¿Me das un abrazo o celebramos juntos?`); $('giftChoices').hidden = false; }, 8500);
}
function finishGiftMoment(choice) {
  $('giftChoices').hidden = true;
  const scene = $('giftScene'); scene.classList.remove('gift-opening'); scene.classList.add(choice === 'hug' ? 'gift-hug' : 'gift-celebrate');
  if (choice === 'hug') { setGiftDialogue('MAGGISITA', 'Gracias por venir a mi mundo. Espero que esta Navidad te deje recuerdos tan bonitos como los que tú me ayudaste a crear.'); }
  else { setGiftDialogue('MAGGISITA', '¡Esooo! ¡Una celebración para recordar! Gracias por ayudarme a salvar Nevaville.'); }
  sfx('win');
  timerLater(() => { $('giftKrampus').classList.add('krampus-leaving'); setGiftDialogue('KRAMPUS', 'Odio las Navidades felices... Volveré cuando se apaguen esas luces.'); }, 4200);
  timerLater(() => { setGiftDialogue('MAGGISITA', '¡ADIÓS, SEÑOR AMARGADO! JA, JA, JA.'); }, 6500);
  timerLater(() => { $('giftFinalMessage').hidden = false; $('giftDialogue').hidden = true; scene.classList.add('gift-finale'); sfx('win'); }, 8500);
}
$('hugChoice').addEventListener('click', () => finishGiftMoment('hug'));
$('cheerChoice').addEventListener('click', () => finishGiftMoment('cheer'));
$('giftFinish').addEventListener('click', () => { state.gameComplete = false; save(); stopAmbience(); show('menu'); });
$('replay').addEventListener('click', () => { state.gameComplete = false; save(); stopAmbience(); show('menu'); });

// ---------- Public player memory export ----------
function makeRecordId() {
  try { return crypto.randomUUID(); }
  catch (_) { return `mag-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
}
function scoreSummary() {
  const f = state.forest, g = state.garden, m = state.memories, r = state.runway;
  const forest = { bells: f?.collected ?? 0, livesLeft: f?.lives ?? 0, secondsLeft: Math.max(0, Math.round(f?.time ?? 0)) };
  const garden = { enemiesDefeated: g?.score ?? 0, plantsPlaced: g?.plants?.length ?? 0, livesLeft: g?.lives ?? 0, magicLeft: Math.max(0, Math.floor(g?.energy ?? 0)) };
  const memories = { recovered: m?.count ?? 0, livesLeft: m?.lives ?? 0 };
  const runway = { player: r?.score ?? 0, krampus: r?.rival ?? 0, won: (r?.score ?? 0) >= (r?.rival ?? 0) };
  const total = forest.bells * 100 + garden.enemiesDefeated * 10 + memories.recovered * 50 + runway.player;
  return { forest, garden, memories, runway, total };
}
function createPlayerRecord() {
  return {
    schema: 'maggisita-player-record-v1', id: makeRecordId(), createdAt: new Date().toISOString(),
    name: String(state.name || 'Estrellita').slice(0, 24), word: String(state.word || '').slice(0, 60),
    letter: makeLetter(), difficulty: String(state.difficulty || 'normal'), status: 'completed',
    scores: scoreSummary(), avatar: { ...state.avatar }, photo: null,
    consent: { archive: true, photo: false }
  };
}
function setArchiveStatus(message, isError = false) {
  const el = $('archiveStatus'); if (!el) return;
  el.textContent = message; el.classList.toggle('is-error', isError);
}
function downloadJsonFile(record, filename = 'recuerdo-maggisita.json') {
  const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function archiveCompletedGame() {
  $('downloadPlayerRecord').hidden = true;
  if (!state.shareConsent) {
    state.pendingArchiveRecord = null;
    setArchiveStatus('No aceptaste compartir tu recuerdo. Tu carta y tus resultados se quedan contigo.');
    return;
  }
  state.pendingArchiveRecord = createPlayerRecord();
  $('downloadPlayerRecord').hidden = false;
  setArchiveStatus('¡Tu recuerdo está listo! Descarga el archivo y envíaselo directamente a Maggisita. El juego no lo sube a internet.');
}
$('downloadPlayerRecord').addEventListener('click', () => {
  if (!state.pendingArchiveRecord) return;
  const safeName = String(state.name || 'jugador').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_-]/gi, '-').slice(0, 24);
  downloadJsonFile(state.pendingArchiveRecord, `recuerdo-${safeName}.json`);
});

// ---------- Navigation, controls, mobile ----------
function beginCampaign() {
  state.name = $('playerName').value.trim().slice(0, 24) || 'Estrellita';
  state.word = $('magicWord').value.trim().slice(0, 60) || 'esperanza';
  state.message = $('playerMessage').value.trim().slice(0, 160); state.difficulty = $('difficulty').value; state.softScares = $('softScares').checked; state.gameComplete = false;
  state.shareConsent = $('archiveConsent').checked; state.pendingArchiveRecord = null;
  save(); ensureAudio(); startAmbience('village'); sfx('bell'); playScene('prologue', startForest);
}
$('startBtn').addEventListener('click', beginCampaign);
$('customizeBtn').addEventListener('click', () => { state.name = $('playerName').value.trim() || 'Estrellita'; openMakeup(false); });
$('helpBtn').addEventListener('click', () => $('modal').classList.add('open'));
$('closeModal').addEventListener('click', () => $('modal').classList.remove('open'));
$('modalOk').addEventListener('click', () => $('modal').classList.remove('open'));
$('soundBtn').addEventListener('click', () => { state.sound = !state.sound; $('soundBtn').textContent = `♫ Sonido: ${state.sound ? 'sí' : 'no'}`; if (!audioCtx && state.sound) ensureAudio(); if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(state.sound ? state.volume : 0, audioCtx.currentTime, .04); if (state.sound) { const active = screens.find(x => x.classList.contains('active'))?.id; const key = active === 'cinema' ? sceneMusicKey(state.currentScene) : active === 'forest' ? 'forest' : active === 'garden' ? 'garden' : active === 'memories' ? 'memories' : ['runway','makeup'].includes(active) ? 'runway' : active === 'ending' || active === 'letter' ? 'ending' : 'village'; startAmbience(key); } else { stopAmbience(); } });
$('volume').addEventListener('input', setVolume);
$('leaveHiding').addEventListener('click', () => { if (state.forest?.player.hidden) forestInteract(); else whisper($('forestWhisper'), 'No estás dentro de un escondite.'); });
$('hideTouch').addEventListener('click', forestInteract);
$('runTouch').addEventListener('pointerdown', () => { state.keys.Shift = true; }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('runTouch').addEventListener(ev, () => { state.keys.Shift = false; }));
document.querySelectorAll('[data-key]').forEach(b => { const key = b.dataset.key; b.addEventListener('pointerdown', e => { e.preventDefault(); state.keys[key] = true; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => state.keys[key] = false)); });
window.addEventListener('keydown', e => {
  const active = screens.find(s => s.classList.contains('active'))?.id;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && ['forest', 'memories', 'runway', 'cinema'].includes(active)) e.preventDefault();
  state.keys[e.key] = true; state.keys[e.key.toLowerCase()] = true;
  if (e.key === 'Escape' && $('modal').classList.contains('open')) $('modal').classList.remove('open');
  if (active === 'cinema' && (e.key === ' ' || e.key === 'Enter')) nextScene();
  else if (active === 'forest' && e.key.toLowerCase() === 'e') forestInteract();
  else if (active === 'forest' && e.key.toLowerCase() === 'r' && state.forest?.gameOver) { startForest(); }
  else if (active === 'forest' && e.key === ' ') whisper($('forestWhisper'), `Maggisita: "Estoy contigo, ${state.name}. ¡No te detengas!"`);
  else if (active === 'garden' && e.key.toLowerCase() === 'r' && state.garden?.done) startGarden();
  else if (active === 'memories' && e.key.toLowerCase() === 'r' && state.memories?.done) startMemories();
  else if (active === 'runway') { if (e.key === ' ') runwayAction('pose'); else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') runwayAction('left'); else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') runwayAction('right'); else if (e.key.toLowerCase() === 'w' || e.key === 'ArrowUp') runwayAction('walk'); }
});
window.addEventListener('keyup', e => { state.keys[e.key] = false; state.keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { Object.keys(state.keys).forEach(k => state.keys[k] = false); });

// Reattempt controls for garden and memories after failure
$('gardenCanvas').addEventListener('click', () => { if (state.garden?.done && state.garden.lives <= 0) startGarden(); });
$('memoryCanvas').addEventListener('click', () => { if (state.memories?.done && state.memories.count < 8) startMemories(); });

// Loading and safety defaults
load();
$('softScares').checked = false;
syncDifficultyCards();
})();

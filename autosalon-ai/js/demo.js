/* AutoSalon AI · Demo del prototipo (interfaz). El motor de conversación está en agent.js */
const days = ['Lun 2', 'Mar 3', 'Mié 4', 'Jue 5', 'Vie 6'], hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const busy = { '0-10': 1, '0-12': 1, '0-19': 1, '2-11': 1, '2-17': 1, '3-10': 1, '3-16': 1, '4-14': 1, '4-17': 1 };
const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));

function drawAgenda() {
  let h = '<tr><th></th>' + days.map(d => '<th>' + d + '</th>').join('') + '</tr>';
  hours.forEach(r => {
    h += '<tr><th>' + r + ':00</th>';
    days.forEach((d, i) => {
      let c = '', t = '';
      if (i == 1) c = 'closed'; else if (busy[i + '-' + r]) { c = 'busy'; t = 'Ocupado'; }
      h += '<td id="c' + i + '-' + r + '" class="' + c + '">' + t + '</td>';
    });
    h += '</tr>';
  });
  $('ag').innerHTML = h;
}

/* ---------- Guiones del ejemplo (modo «Ver ejemplo») ---------- */
const chat = [
  ['me', 'Hola, buenas. Quería pedir cita para cortarme el pelo el viernes por la mañana.', 1],
  ['bot', 'Hola, soy el asistente virtual de la peluquería Raquel Climent. Encantado de ayudarte. ¿Es corte de mujer, hombre o niño?', 2],
  ['me', 'De mujer, con lavado y secado.', 2],
  ['bot', 'Genial. El viernes 6 de noviembre tengo hueco a las 10:00, 11:30 y 12:30. ¿Cuál te va mejor?', 2],
  ['me', 'A las 11:30.', 3],
  ['bot', 'Perfecto. ¿A nombre de quién la reservo?', 3],
  ['me', 'Marta Soler.', 3],
  ['bot', 'Listo, Marta ✅ Cita reservada: viernes 6 de noviembre, 11:30, corte de mujer con lavado y secado. Ya está en la agenda de Raquel.', 3, { cell: 'c4-11', txt: 'Marta S. · Corte + lavado' }],
  ['bot', 'Te enviaré un SMS de recordatorio el día antes. ¡Hasta el viernes!', 4, { sms: 'Jueves 5 nov · 18:00 — Hola Marta, te recordamos tu cita de mañana viernes a las 11:30 en Peluquería Raquel Climent. Si no puedes venir, responde CANCELAR.' }]];
const call = [
  ['bot', 'Peluquería Raquel Climent, le atiende el asistente virtual. Le aviso de que la llamada puede grabarse para gestionar su cita. ¿En qué puedo ayudarle?', 1],
  ['me', 'Hola, quería hora para hacerme un tinte.', 2],
  ['bot', 'Claro. ¿Para qué día le viene bien?', 2],
  ['me', 'El lunes por la tarde, si puede ser.', 2],
  ['bot', 'El lunes 2 de noviembre tengo hueco a las 16:00 y a las 17:30. ¿Cuál prefiere?', 2],
  ['me', 'A las 16:00.', 3],
  ['bot', 'Perfecto. ¿Me dice su nombre?', 3],
  ['me', 'Pedro Gil.', 3],
  ['bot', 'Reservado, Pedro: tinte el lunes 2 de noviembre a las 16:00. Le llegará un SMS de confirmación y otro de recordatorio el día antes. ¿Algo más?', 4, { cell: 'c0-16', txt: 'Pedro G. · Tinte', sms: 'Domingo 1 nov · 18:00 — Hola Pedro, le recordamos su cita de mañana lunes a las 16:00 en Peluquería Raquel Climent.' }],
  ['me', 'No, gracias.', 4], ['bot', 'A usted. Hasta el lunes.', 4]];

let mode = 'chat', token = 0, interactive = false, agent = null, timer = null;

/* ---------- Utilidades de interfaz ---------- */
function addMsg(who, text, cls) {
  const d = document.createElement('div');
  d.className = 'm' + (who == 'me' ? ' me' : '') + (cls ? ' ' + cls : '');
  d.textContent = (mode == 'call' && !cls ? (who == 'me' ? '🧑 ' : '🤖 ') : '') + text;
  $('msgs').appendChild(d);
  $('msgs').scrollTop = 1e5;
  return d;
}
function lightSteps(n) { for (let i = 1; i <= n; i++) $('s' + i).classList.add('on'); }
function speak(text) {
  if (mode == 'call' && $('voz').checked && window.speechSynthesis) {
    const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ''));
    u.lang = 'es-ES'; u.rate = 1.05; speechSynthesis.speak(u);
  }
}
function startTimer() {
  stopTimer();
  const t0 = Date.now();
  const f = () => { const s = Math.floor((Date.now() - t0) / 1000); $('phead').textContent = '📞 Llamada en curso · ' + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  f(); timer = setInterval(f, 1000);
}
function stopTimer() { if (timer) clearInterval(timer); timer = null; }
function setChips(list) {
  $('chips').innerHTML = '';
  list.forEach(txt => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = txt; b.onclick = () => send(txt);
    $('chips').appendChild(b);
  });
}
function setInput(on, ph) { $('txt').disabled = !on; $('sendBtn').disabled = !on; $('txt').placeholder = ph; if (on) $('txt').focus({ preventScroll: true }); }

function reset() {
  token++; interactive = false; agent = null; stopTimer();
  if (window.speechSynthesis) speechSynthesis.cancel();
  $('msgs').innerHTML = ''; $('sms').style.display = 'none'; drawAgenda(); setChips([]);
  [1, 2, 3, 4].forEach(i => $('s' + i).classList.remove('on'));
  $('phead').textContent = mode == 'chat' ? 'Peluquería Raquel Climent · asistente virtual en línea' : '📞 Llamada en curso…';
  $('mic').style.display = 'none';
  setInput(false, 'Pulsa «Probar tú mismo» para escribir');
}
function setMode(m) {
  mode = m; $('tChat').classList.toggle('on', m == 'chat'); $('tCall').classList.toggle('on', m == 'call');
  startInteractive();
}

/* ---------- Modo 1: ejemplo guionizado ---------- */
async function run() {
  reset(); const my = token;
  setInput(false, 'Reproduciendo el ejemplo…');
  for (const [who, text, step, fx] of (mode == 'chat' ? chat : call)) {
    if (my != token) return; await wait(1100); if (my != token) return;
    addMsg(who, text); lightSteps(step);
    if (who == 'bot') speak(text);
    if (fx && fx.cell) { const c = $(fx.cell); c.className = 'new'; c.textContent = fx.txt; }
    if (fx && fx.sms) { $('sms').textContent = '📩 SMS programado: ' + fx.sms; $('sms').style.display = 'block'; }
  }
  if (my == token) setInput(false, 'Fin del ejemplo. Pulsa «Probar tú mismo».');
}

/* ---------- Modo 2: el usuario conversa con el asistente ---------- */
function apply(ef) {
  const b = ef.booking;
  if (ef.type == 'book') for (let k = 0; k < b.dur; k++) {
    const c = $('c' + b.day + '-' + (b.hour + k));
    if (c) { c.className = 'new'; c.textContent = k == 0 ? b.short + ' · ' + b.label : ''; c.title = b.label; }
  }
  if (ef.type == 'cancel') {
    for (let k = 0; k < b.dur; k++) { const c = $('c' + b.day + '-' + (b.hour + k)); if (c) { c.className = ''; c.textContent = ''; } }
    $('sms').style.display = 'none';
  }
  if (ef.type == 'sms') { $('sms').textContent = '📩 SMS programado: ' + ef.text; $('sms').style.display = 'block'; }
  if (ef.type == 'handoff') { stopTimer(); $('phead').textContent = '👩 Atendido por una persona del salón'; }
}
async function render(out, my) {
  setChips([]); setInput(false, 'El asistente está escribiendo…');
  for (const m of out.msgs) {
    const tp = addMsg('bot', '···', 'typing');
    await wait((mode == 'call' ? 450 : 650) + Math.min(m.length * 6, 600));
    if (my != token) return;
    tp.remove(); addMsg('bot', m); speak(m);
  }
  lightSteps(out.steps || 0);
  out.effects.forEach(apply);
  setChips(out.chips || []);
  if (out.end) setInput(false, 'Conversación derivada. Pulsa «Reiniciar».');
  else setInput(true, mode == 'call' ? 'Escribe lo que dirías por teléfono…' : 'Escribe tu mensaje…');
}
function startInteractive() {
  reset(); const my = token;
  interactive = true;
  agent = AutoSalonAgent.create({ busy: busy, mode: mode });
  if (mode == 'call') startTimer();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  $('mic').style.display = (SR && mode == 'call') ? '' : 'none';
  render(agent.greet(), my);
}
function send(text) {
  text = (text || '').trim();
  if (!interactive || !text || $('txt').disabled) return;
  addMsg('me', text);
  render(agent.reply(text), token);
}

/* ---------- Eventos ---------- */
$('tChat').onclick = () => setMode('chat');
$('tCall').onclick = () => setMode('call');
$('play').onclick = run;
$('try').onclick = startInteractive;
$('inp').onsubmit = e => { e.preventDefault(); const v = $('txt').value; $('txt').value = ''; send(v); };
$('mic').onclick = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || !interactive || $('txt').disabled) return;
  const r = new SR(); r.lang = 'es-ES';
  r.onresult = ev => send(ev.results[0][0].transcript);
  r.onend = () => $('mic').classList.remove('rec');
  $('mic').classList.add('rec'); r.start();
};
startInteractive();

/* AutoSalon AI · Motor de conversación de la demo
   Asistente basado en REGLAS (no es IA real): entiende frases en español,
   rellena los datos de la cita y devuelve respuestas + efectos para la agenda. */
(function (root) {
  'use strict';
  const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'];
  const DATES = [2, 3, 4, 5, 6];
  const OPEN = 9, CLOSE = 20, CLOSED_DAY = 1; // horario 9-20 h, los martes cerrado
  const DUR = { corte: 1, peinado: 1, tinte: 2, mechas: 3 }; // horas por servicio

  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!;,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cap = w => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w);
  const fmtH = h => String(h).padStart(2, '0') + ':00';
  const fmtDay = d => DAYS[d] + ' ' + DATES[d] + ' de noviembre';
  const listEs = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1]);
  const spread = (a, n) => {
    if (a.length <= n) return a.slice();
    const r = [];
    for (let i = 0; i < n; i++) r.push(a[Math.round(i * (a.length - 1) / (n - 1))]);
    return [...new Set(r)];
  };

  /* ---- 1. Comprensión: extrae servicio, día, franja, hora... del texto ---- */
  function extract(raw) {
    let t = norm(raw);
    const e = {};
    if (/(por la|de|en la|a la) manana|mananas|temprano/.test(t)) {
      e.period = 'am';
      t = t.replace(/(por la|de|en la|a la) manana|mananas|temprano/g, ' ');
    }
    if (/\btarde\b|despues de comer|\bnoche\b/.test(t)) e.period = 'pm';

    const dm = t.match(/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/);
    if (dm) {
      const i = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes'].indexOf(dm[1]);
      if (i < 0) e.weekend = true; else e.day = i;
    } else if (/cualquier dia|lo antes posible|primer hueco|cuando sea|da igual|lo primero que tengas/.test(t)) {
      e.day = 'any';
    } else if (/\b(hoy|manana|pasado manana)\b/.test(t)) {
      e.relative = true;
    }

    const m = t.match(/\b(?:a las|sobre las|hacia las|las)\s*(\d{1,2})(?::(\d{2}))?\s*(?:h\b|horas)?/) ||
              t.match(/^(\d{1,2})(?::(\d{2}))?\s*(?:h|horas)?$/);
    if (m) {
      let h = +m[1];
      const mi = m[2] ? +m[2] : 0;
      if (h >= 1 && h <= 8) h += 12;
      if (h <= 23) { if (mi) e.badMinute = true; else e.hour = h; }
    }
    const om = t.match(/\b(primer|segund|tercer|cuart|ultim)[oa]?\b/);
    if (om) e.ord = { primer: 0, segund: 1, tercer: 2, cuart: 3, ultim: 'last' }[om[1]];

    if (/mecha|balayage|californiana/.test(t)) e.service = 'mechas';
    else if (/tint|colorear|\bcolor\b|raiz|raices/.test(t)) e.service = 'tinte';
    else if (/cort|pelad|rapar/.test(t)) e.service = 'corte';
    else if (/peinad|lavad|secad|brushing|marcado|recogido/.test(t)) e.service = 'peinado';
    if (e.service === 'corte' && /lavad|secad/.test(t)) e.wash = true;

    if (/mujer|senora|chica|femenin|\bella\b/.test(t)) e.who = 'mujer';
    else if (/hombre|caballero|chico|masculin|barba/.test(t)) e.who = 'hombre';
    else if (/\bnin[oa]s?\b|infantil|\bpeque|\bhij[oa]\b/.test(t)) e.who = 'niño';
    return e;
  }

  function parseName(raw) {
    let s = raw.trim().replace(/[.!]+$/, '')
      .replace(/^(me llamo|mi nombre es|soy|a nombre de|ponlo a nombre de|es|para)\s+/i, '');
    if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'’ -]{2,40}$/.test(s)) return null;
    if (/^(si|sí|no|vale|ok|ya|nada|hola|gracias|adios|adiós|buenas)$/i.test(s)) return null;
    const w = s.split(/\s+/);
    if (w.length > 4) return null;
    return w.map(cap).join(' ');
  }

  const RX = {
    human: /(hablar|pasame|pasa me|comunicame|ponme|quiero)\s+(con\s+)?(una\s+)?(persona|alguien|humano|recepcionista)|con alguien|persona real|operador|humano/,
    complex: /\b(boda|novia|novio|comunion|bautizo|evento|fiesta|grupo)\b|\b(\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+personas\b/,
    price: /precio|cuanto (cuesta|vale|cobra)|tarifa|presupuesto|reclam|queja/,
    cancel: /cancel|anula/,
    hours: /horario|a que hora (abr|cierr)|abierto|abris|abren|cerrais|cierran|cuando abr/,
    bye: /gracias|adios|hasta luego|hasta pronto|nada mas|ya esta|\bno\b/,
    hello: /^(hola|buenas|buenos dias|buenas tardes|buenas noches|hey|ey|buen dia)\b/,
    wantsCita: /cita|reserv|\bhora\b|turno|pedir/
  };

  /* ---- 2. Agente: conserva el contexto de la conversación ---- */
  function create(opts) {
    const busy = (opts && opts.busy) || {};
    const call = !!(opts && opts.mode === 'call');
    const U = (tu, usted) => (call && usted !== undefined ? usted : tu); // tuteo / trato de usted
    const bookings = [];
    let ctx, phase = 'start', closed = false, offered = [];
    const blank = () => ({ service: null, who: null, wash: false, day: null, period: null, hour: null, name: null });
    ctx = blank();

    const free = (d, h) => d !== CLOSED_DAY && h >= OPEN && h < CLOSE && !busy[d + '-' + h] &&
      !bookings.some(b => b.day === d && h >= b.hour && h < b.hour + b.dur);
    const slots = (d, dur, per) => {
      const r = [];
      for (let h = OPEN; h + dur <= CLOSE; h++) {
        if (per === 'am' && h >= 14) continue;
        if (per === 'pm' && h < 14) continue;
        let ok = true;
        for (let k = 0; k < dur; k++) if (!free(d, h + k)) { ok = false; break; }
        if (ok) r.push(h);
      }
      return r;
    };
    const daysWith = (dur, per) => [0, 1, 2, 3, 4].filter(d => slots(d, dur, per).length);
    const label = () => ctx.service === 'corte'
      ? 'corte de ' + ctx.who + (ctx.wash ? ' con lavado y secado' : '')
      : ctx.service === 'peinado' ? 'lavado y peinado' : ctx.service;
    const shortName = n => { const p = n.split(' '); return p[1] ? p[0] + ' ' + p[1][0] + '.' : p[0]; };
    const samples = () => ['Quiero un tinte el jueves por la tarde', 'Pedir cita para cortarme el pelo', '¿Qué horario tenéis?', 'Hablar con una persona'];

    function smsText(b) {
      const prev = b.day === 0 ? 'Domingo 1 nov' : cap(DAYS[b.day - 1]) + ' ' + DATES[b.day - 1] + ' nov';
      const first = b.name.split(' ')[0];
      return U(
        `${prev} · 18:00 — Hola ${first}, te recordamos tu cita de mañana ${DAYS[b.day]} a las ${fmtH(b.hour)} en Peluquería Raquel Climent. Si no puedes venir, responde CANCELAR.`,
        `${prev} · 18:00 — Hola ${first}, le recordamos su cita de mañana ${DAYS[b.day]} a las ${fmtH(b.hour)} en Peluquería Raquel Climent. Si no puede venir, responda CANCELAR.`);
    }

    function book(out) {
      const b = { day: ctx.day, hour: ctx.hour, dur: DUR[ctx.service], label: label(), name: ctx.name, short: shortName(ctx.name) };
      bookings.push(b);
      const first = b.name.split(' ')[0];
      out.effects.push({ type: 'book', booking: b });
      out.msgs.push(U(
        `Listo, ${first} ✅ Cita reservada: ${fmtDay(b.day)}, ${fmtH(b.hour)}, ${b.label}. Ya está en la agenda de Raquel.`,
        `Reservado, ${first}: ${b.label} el ${fmtDay(b.day)} a las ${fmtH(b.hour)}.`));
      out.effects.push({ type: 'sms', text: smsText(b) });
      out.msgs.push(U('Te enviaré un SMS de recordatorio el día antes. ¿Necesitas algo más?',
        'Le llegará un SMS de confirmación y otro de recordatorio el día antes. ¿Algo más?'));
      out.chips = ['Pedir otra cita', 'Cancelar mi cita', 'No, gracias'];
      out.steps = 4;
      phase = 'done';
      ctx = blank();
    }

    /* Pregunta lo que falta (relleno de huecos) o reserva si ya está todo */
    function advance(out) {
      const say = m => out.msgs.push(m);
      if (!ctx.service) {
        phase = 'askService';
        say(U('¿Qué servicio necesitas? Puedo reservar corte, tinte, mechas o lavado y peinado.',
          '¿Qué servicio necesita? Puedo reservar corte, tinte, mechas o lavado y peinado.'));
        out.chips = ['Corte', 'Tinte', 'Mechas', 'Lavado y peinado'];
        return;
      }
      if (ctx.service === 'corte' && !ctx.who) {
        phase = 'askWho';
        say('Genial. ¿Es corte de mujer, hombre o niño?');
        out.chips = ['Mujer', 'Hombre', 'Niño'];
        return;
      }
      const dur = DUR[ctx.service];
      if (ctx.day === 'any') {
        const ds = daysWith(dur, ctx.period);
        ctx.day = ds.length ? ds[0] : null;
        if (ctx.day !== null) say(U('Vale, te busco el primer hueco libre.', 'De acuerdo, busco el primer hueco libre.'));
      }
      if (ctx.day === null) {
        phase = 'askDay';
        const ds = daysWith(dur, ctx.period);
        if (!ds.length) {
          say('Esta semana no me quedan huecos para eso' + (ctx.period ? ' en esa franja' : '') +
            '. Si quieres, te paso con una persona del salón.');
          ctx.period = null;
          out.chips = ['Hablar con una persona'];
          return;
        }
        say(U('¿Para qué día te viene bien? ', '¿Para qué día le viene bien? ') + 'Tengo hueco el ' + listEs(ds.map(d => DAYS[d])) + '.');
        out.chips = ds.map(d => cap(DAYS[d]));
        return;
      }
      const sl = slots(ctx.day, dur, ctx.period);
      if (!sl.length) {
        say(`El ${DAYS[ctx.day]} ya no me quedan huecos${ctx.period === 'am' ? ' por la mañana' : ctx.period === 'pm' ? ' por la tarde' : ''}.`);
        ctx.day = null;
        return advance(out);
      }
      if (ctx.hour !== null && !sl.includes(ctx.hour)) {
        say(`A las ${fmtH(ctx.hour)} no tengo hueco.`);
        ctx.hour = null;
      }
      if (ctx.hour === null) {
        phase = 'askSlot';
        offered = spread(sl, 4);
        say(`El ${fmtDay(ctx.day)} tengo hueco a las ${listEs(offered.map(fmtH))}. ${U('¿Cuál te va mejor?', '¿Cuál prefiere?')}`);
        out.chips = offered.map(fmtH);
        return;
      }
      if (!ctx.name) {
        phase = 'askName';
        say(U('Perfecto. ¿A nombre de quién la reservo?', 'Perfecto. ¿Me dice su nombre?'));
        return;
      }
      book(out);
    }

    function handoff(out, text) {
      out.msgs.push(text);
      out.effects.push({ type: 'handoff' });
      out.end = true;
      closed = true;
      phase = 'handoff';
    }

    function run(raw, out) {
      const say = m => out.msgs.push(m);
      const t = norm(raw);

      if (closed) {
        say(U('Ya te he pasado con una persona del salón. Si quieres volver a probar el asistente, pulsa «Reiniciar».',
          'Ya le he pasado con una persona del salón. Si quiere volver a probar el asistente, pulse «Reiniciar».'));
        out.end = true;
        return;
      }
      // Atención híbrida: lo complejo pasa a una persona
      if (RX.human.test(t)) return handoff(out, U('Entendido, te paso con una persona del salón. Un momento, por favor.', 'Entendido, le paso con una persona del salón. Un momento, por favor.'));
      if (RX.complex.test(t)) return handoff(out, U('Eso es una consulta especial y prefiero que te atienda una persona del salón. Te paso con ella ahora mismo.', 'Esa es una consulta especial y prefiero que le atienda una persona del salón. Le paso con ella ahora mismo.'));
      if (RX.price.test(t)) return handoff(out, U('Los precios exactos te los confirma una persona del salón. Te paso con ella.', 'Los precios exactos se los confirma una persona del salón. Le paso con ella.'));

      if (RX.cancel.test(t)) {
        const b = bookings.pop();
        if (b) {
          out.effects.push({ type: 'cancel', booking: b });
          say(U(`Hecho. He cancelado tu cita del ${fmtDay(b.day)} a las ${fmtH(b.hour)} (${b.label}) y he liberado el hueco en la agenda.`,
            `Hecho. He cancelado su cita del ${fmtDay(b.day)} a las ${fmtH(b.hour)} (${b.label}) y he liberado el hueco en la agenda.`));
          out.chips = ['Pedir otra cita'];
        } else if (phase.startsWith('ask')) {
          ctx = blank();
          say('Sin problema, lo dejamos aquí. Cuando quieras, dime qué servicio necesitas.');
          out.chips = samples();
        } else {
          say(U('No tengo ninguna cita tuya en esta conversación.', 'No tengo ninguna cita suya en esta llamada.'));
        }
        phase = 'done';
        return;
      }

      const e = extract(raw);
      const hasEnt = Object.keys(e).length > 0;

      if (RX.hours.test(t)) {
        say('Abrimos de lunes a viernes, de 9:00 a 20:00. Los martes el salón cierra.');
        if (!hasEnt) {
          if (phase.startsWith('ask')) advance(out);
          else { say(U('¿Quieres que te reserve una cita?', '¿Quiere que le reserve una cita?')); out.chips = ['Pedir cita']; }
          return;
        }
      }

      // Esperando el nombre
      if (phase === 'askName' && e.service === undefined && e.day === undefined && !e.weekend && !e.relative && e.hour === undefined) {
        const n = parseName(raw);
        if (!n) {
          say(U('No he entendido el nombre. ¿A nombre de quién la reservo?', 'No he entendido el nombre. ¿Me dice su nombre, por favor?'));
          return;
        }
        ctx.name = n;
        return advance(out);
      }

      if (!hasEnt) {
        if (RX.bye.test(t) && ['done', 'idle', 'start'].includes(phase)) {
          say(U('¡A ti! Hasta pronto 😊', 'A usted. Hasta pronto.'));
          phase = 'done';
          return;
        }
        if (RX.hello.test(t)) {
          say(U('¡Hola! ¿En qué puedo ayudarte?', 'Hola, dígame. ¿En qué puedo ayudarle?'));
          out.chips = samples();
          return;
        }
        if (RX.wantsCita.test(t)) { ctx = blank(); return advance(out); }
        say(U('No te he entendido del todo. Prueba con algo como «quiero un tinte el jueves por la tarde», o pídeme hablar con una persona.',
          'Perdone, no le he entendido bien. Puede decirme, por ejemplo, «quiero un tinte el jueves por la tarde», o pedir hablar con una persona.'));
        if (phase.startsWith('ask')) advance(out); else out.chips = samples();
        return;
      }

      // Guardar lo que ha dicho el cliente en el contexto
      if (e.service) {
        if (e.service === 'peinado' && ctx.service === 'corte' && !/peinad/.test(t)) ctx.wash = true;
        else if (e.service !== ctx.service) { ctx.service = e.service; if (e.service !== 'corte') ctx.who = null; }
      }
      if (e.who) ctx.who = e.who;
      if (e.wash) ctx.wash = true;
      if (e.weekend) { say('Los fines de semana el salón no tiene agenda en esta demo.'); ctx.day = null; ctx.hour = null; }
      if (e.day === 1) { say('Los martes el salón está cerrado.'); ctx.day = null; ctx.hour = null; }
      else if (e.day !== undefined) { if (e.day !== ctx.day && e.hour === undefined) ctx.hour = null; ctx.day = e.day; }
      if (e.relative) say('Esta demo trabaja con la semana del lunes 2 al viernes 6 de noviembre, así que dime el día de la semana.');
      if (e.period) ctx.period = e.period;
      if (e.hour !== undefined) { ctx.hour = e.hour; ctx.period = null; }
      if (e.badMinute) say('Mis huecos son siempre a horas en punto.');
      if (e.ord !== undefined && phase === 'askSlot' && offered.length) {
        const i = e.ord === 'last' ? offered.length - 1 : e.ord;
        if (offered[i] !== undefined) ctx.hour = offered[i];
      }
      advance(out);
    }

    return {
      greet() {
        phase = 'idle';
        return {
          msgs: [call
            ? 'Peluquería Raquel Climent, le atiende el asistente virtual. Le aviso de que la llamada puede grabarse para gestionar su cita. ¿En qué puedo ayudarle?'
            : '¡Hola! Soy el asistente virtual de la peluquería Raquel Climent. Encantado de ayudarte. ¿Qué necesitas?'],
          chips: samples(), effects: [], steps: 0, end: false
        };
      },
      reply(raw) {
        const out = { msgs: [], chips: [], effects: [], steps: 1, end: false };
        run(raw, out);
        if (out.steps < 4) out.steps = (ctx.service || ctx.day !== null) ? 2 : 1;
        return out;
      }
    };
  }

  const api = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AutoSalonAgent = api;
})(typeof window !== 'undefined' ? window : this);

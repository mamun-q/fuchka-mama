'use strict';
/* ফুচকা মামা — live adda chat via Supabase Realtime broadcast (no messages are stored). */
(function () {
  const SUPABASE_URL = 'https://ouyuijpxhhvtnxnvavza.supabase.co';
  const ANON_KEY = 'sb_publishable_-hldx2wyXfAjxFLAZf4sHA_uu72VfTn';
  const TOPIC = 'realtime:fuchka-adda';
  const BAD = ['fuck', 'shit', 'bitch', 'sex', 'porn', 'খানকি', 'মাগি', 'শালা', 'হারামি', 'বাল'];

  const $ = (id) => document.getElementById(id);
  const panel = $('chatPanel'), msgs = $('chatMsgs'), form = $('chatForm'),
    input = $('chatInput'), status = $('chatStatus'), dot = $('chatDot'), toggle = $('chatToggle');

  toggle.addEventListener('click', () => {
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) { connect(); input.focus(); }
  });

  function myName() {
    const n = ($('playerName').value || '').trim() || localStorage.getItem('fm_name') || '';
    return (n || 'খেলোয়াড়' + Math.floor(100 + Math.random() * 900)).slice(0, 20);
  }
  function clean(text) {
    let t = text;
    for (const w of BAD) t = t.split(w).join('***');
    return t.slice(0, 200);
  }
  function addMsg(name, text, mine) {
    const div = document.createElement('div');
    div.className = 'chat-msg' + (mine ? ' mine' : '');
    const who = document.createElement('span'); who.className = 'who'; who.textContent = name + ': ';
    div.append(who, document.createTextNode(text));
    msgs.appendChild(div);
    while (msgs.children.length > 60) msgs.removeChild(msgs.firstChild);
    msgs.scrollTop = msgs.scrollHeight;
  }

  let ws = null, ref = 0, joined = false, heartbeat = null, reconnect = null, lastSend = 0;
  const presence = new Set();

  function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
  function setStatus(t, on) { status.textContent = t; dot.className = 'dot ' + (on ? 'dot-on' : 'dot-off'); }

  function connect() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
    setStatus('সংযোগ হচ্ছে…', false);
    const url = SUPABASE_URL.replace('https://', 'wss://') + '/realtime/v1/websocket?apikey=' + ANON_KEY + '&vsn=1.0.0';
    ws = new WebSocket(url);
    ws.onopen = () => {
      send({ topic: TOPIC, event: 'phx_join', payload: { config: { broadcast: { ack: false, self: true }, presence: { key: myName() } } }, ref: String(++ref) });
      clearInterval(heartbeat);
      heartbeat = setInterval(() => send({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) }), 25000);
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.topic !== TOPIC) return;
      if (m.event === 'phx_reply' && m.payload && m.payload.status === 'ok') {
        joined = true; setStatus('লাইভ', true);
      } else if (m.event === 'presence_state') {
        presence.clear();
        Object.keys(m.payload || {}).forEach((k) => presence.add(k));
        setStatus('লাইভ · ' + presence.size + ' জন অনলাইন', true);
      } else if (m.event === 'presence_diff') {
        Object.keys((m.payload && m.payload.joins) || {}).forEach((k) => presence.add(k));
        Object.keys((m.payload && m.payload.leaves) || {}).forEach((k) => presence.delete(k));
        if (joined) setStatus('লাইভ · ' + Math.max(1, presence.size) + ' জন অনলাইন', true);
      } else if (m.event === 'broadcast' && m.payload && m.payload.event === 'chat') {
        const p = m.payload.payload || {};
        if (p.name && p.text) addMsg(String(p.name).slice(0, 20), String(p.text).slice(0, 200), p.name === myName());
      }
    };
    ws.onclose = () => {
      joined = false; clearInterval(heartbeat);
      if (!panel.classList.contains('hidden')) {
        setStatus('সংযোগ ছিন্ন — আবার চেষ্টা হচ্ছে…', false);
        clearTimeout(reconnect); reconnect = setTimeout(connect, 3000);
      } else setStatus('বন্ধ', false);
    };
    ws.onerror = () => { try { ws.close(); } catch (e) { /* noop */ } };
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = clean(input.value.trim());
    if (!text) return;
    const now = Date.now();
    if (now - lastSend < 1200) { setStatus('একটু ধীরে লেখো…', joined); return; }
    if (!joined) { setStatus('আগে সংযোগ হতে দাও…', false); connect(); return; }
    lastSend = now;
    send({ topic: TOPIC, event: 'broadcast', payload: { type: 'broadcast', event: 'chat', payload: { name: myName(), text, ts: now } }, ref: String(++ref) });
    input.value = '';
  });
})();

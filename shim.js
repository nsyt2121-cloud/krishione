/* KrishiOne outside Claude: gives the page the same claude.use(...) surface it has inside a Claude artifact.
   sample   -> our /api/ask server function (Claude API, with web search)
   tts      -> the browser's own speech synthesis
   dictation-> browser speech recognition, or a recording the AI writes down
   db, user -> Firestore and the signed-in farmer (login.js); before sign-in, records stay on this device */
(function () {
  if (window.claude && window.claude.use) return;

  const getCode = () => { try { return localStorage.getItem('k1code') || ''; } catch (e) { return ''; } };
  const setCode = c => { try { localStorage.setItem('k1code', c); } catch (e) {} };

  async function ask(prompt, opts, audio) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let r;
      try {
        r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-access-code': getCode() }, body: JSON.stringify(audio ? { audio } : { prompt, webSearch: !!(opts && opts.webSearch) }) });
      } catch (e) { throw { code: 'offline' }; }
      if (r.status === 401) {
        const c = window.prompt('KrishiOne access code / ആക്സസ് കോഡ്');
        if (!c) throw { code: 'not_granted' };
        setCode(c.trim()); continue;
      }
      const data = await r.json().catch(() => ({}));
      if (r.status === 429) throw { code: 'rate_limited' };
      if (!r.ok) throw { code: data.error || 'failed' };
      return data;
    }
    throw { code: 'not_granted' };
  }

  const sample = async (prompt, opts) => { const d = await ask(prompt, opts); return { text: d.text || '', sources: d.sources || [] }; };
  sample.json = async (prompt, opts) => {
    const d = await ask(prompt, opts);
    const m = (d.text || '').match(/\{[\s\S]*\}/);
    if (!m) throw { code: 'bad_json' };
    const v = JSON.parse(m[0]);
    if (v && typeof v === 'object' && !Array.isArray(v.sources) && d.sources && d.sources.length) v.sources = d.sources;
    if (v && typeof v === 'object' && d.searched === false) { v._searched = false; v.sources = []; }
    return v;
  };
  sample.limits = async () => ({ webSearch: true });

  const synth = window.speechSynthesis;
  const pickVoice = lang => (synth ? synth.getVoices() : []).find(v => v.lang && v.lang.toLowerCase().startsWith(lang));
  const tts = synth ? {
    speak(text, o) {
      return new Promise((res, rej) => {
        const lang = (o && o.language) || (/[ഀ-ൿ]/.test(text) ? 'ml' : 'en');
        const voice = pickVoice(lang);
        if (lang === 'ml' && !voice) return rej({ code: 'no_voice' });
        synth.cancel();
        const u = new SpeechSynthesisUtterance(String(text).slice(0, 2000));
        u.lang = lang === 'ml' ? 'ml-IN' : 'en-IN'; if (voice) u.voice = voice; u.rate = 0.95;
        u.onend = () => res(); u.onerror = () => rej({ code: 'failed' });
        synth.speak(u);
      });
    },
    stop() { synth.cancel(); return Promise.resolve(); }
  } : null;
  if (synth) synth.getVoices(); // starts loading the voice list

  /* ---- mic that works in every browser ----
     1) the browser's own speech recognition (instant, live text), in Malayalam;
     2) if that is missing or fails (Brave, Firefox, iPhone, "network" errors),
        record the voice and let the AI write it down. */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const getFlag = () => { try { return localStorage.getItem('k1rec') === '1'; } catch (e) { return false; } };
  const setFlag = () => { try { localStorage.setItem('k1rec', '1'); } catch (e) {} };
  const ml = () => document.documentElement.lang !== 'en';
  const toB64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(blob); });

  function makeDictation() {
    const cb = { p() {}, f() {}, s() {} };
    let useRec = !SR || getFlag(), rec = null, mr = null, stream = null, chunks = [], timer = 0, srFail = false;

    async function startRecorder() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) throw { code: 'not_granted' };
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { throw { code: 'not_granted' }; }
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
      mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined); chunks = [];
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = async () => {
        clearTimeout(timer); stream.getTracks().forEach(t => t.stop());
        const mime = (mr.mimeType || type || 'audio/webm').split(';')[0];
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 1200) { cb.s({ state: 'idle', reason: 'stopped' }); return; }
        cb.p({ text: ml() ? 'എഴുതുന്നു…' : 'Writing it down…' });
        try {
          const d = await ask('', {}, { data: await toB64(blob), mime });
          cb.p({ text: '' });
          const text = (d.text || '').trim();
          if (text) cb.f({ text });
          cb.s({ state: 'idle', reason: 'stopped' });
        } catch (e) {
          cb.p({ text: e && e.code === 'rate_limited' ? (ml() ? 'ഇന്നത്തെ സൗജന്യ പരിധി കഴിഞ്ഞു. ടൈപ്പ് ചെയ്യുക.' : 'Free limit reached for now. Please type.') : (ml() ? 'കേൾക്കാനായില്ല. വീണ്ടും പറയുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.' : 'Could not catch that. Say it again or type.') });
          cb.s({ state: 'idle', reason: 'error' });
        }
      };
      mr.start(1000);
      timer = setTimeout(() => { if (mr && mr.state === 'recording') mr.stop(); }, 60000);
      // stop by itself after ~1.6 s of quiet once the farmer has spoken
      try {
        const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser();
        ac.createMediaStreamSource(stream).connect(an); an.fftSize = 1024;
        const buf = new Uint8Array(an.fftSize); let spoke = false, quietSince = 0, floor = 0, n = 0;
        const iv = setInterval(() => {
          if (!mr || mr.state !== 'recording') { clearInterval(iv); ac.close().catch(() => {}); return; }
          an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) sum += (v - 128) * (v - 128);
          const level = Math.sqrt(sum / buf.length), now = performance.now();
          if (n < 4) { floor = Math.max(floor, level); n++; }            // first ~0.25 s: room noise
          const loud = level > Math.max(6, floor * 1.8);
          if (loud) { spoke = true; quietSince = 0; }
          else if (spoke) { if (!quietSince) quietSince = now; else if (now - quietSince > 1600) { clearInterval(iv); mr.stop(); return; } }
        }, 60);
      } catch (e) {}
      cb.s({ state: 'listening' });
    }

    function startSR() {
      return new Promise((res, rej) => {
        rec = new SR(); rec.lang = 'ml-IN'; rec.interimResults = true; rec.continuous = true;
        let started = false, settled = false, err = null; srFail = false;
        const timer = setTimeout(() => { if (!settled) { rec.abort(); finish({code:'failed'}); } }, 15000);
        const finish = error => {
          if (settled) return;
          settled = true; clearTimeout(timer);
          if (error) rej(error); else res();
        };
        const fallback = () => {
          if (settled) return;
          settled = true; clearTimeout(timer);
          useRec = true; setFlag(); startRecorder().then(res, rej);
        };
        rec.onstart = () => { if (settled) return; started = true; cb.s({ state: 'listening' }); finish(); };
        rec.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) cb.f({ text: r[0].transcript.trim() }); else interim += r[0].transcript; } cb.p({ text: interim }); };
        rec.onerror = e => {
          if (e.error === 'not-allowed') err = 'not_granted';
          else if (e.error === 'no-speech' || e.error === 'aborted') err = null;
          else { srFail = true; } // network, service-not-allowed, language-not-supported, audio-capture...
          if (!started) { if (srFail) fallback(); else finish({code:err || 'failed'}); }
        };
        rec.onend = () => {
          cb.p({ text: '' });
          if (started && srFail) { useRec = true; setFlag(); startRecorder().then(() => cb.p({ text: ml() ? 'ദയവായി ഒന്നുകൂടി പറയൂ…' : 'Please say it once more…' }), () => cb.s({ state: 'idle', reason: 'error' })); return; }
          if (started && err) { cb.p({text:ml()?'മൈക്ക് ഉപയോഗിക്കാൻ അനുമതി നൽകുക.':'Allow microphone access to speak.'}); cb.s({state:'idle',reason:'error'}); }
          else if (started) cb.s({ state: 'idle', reason: 'stopped' });
          else finish({code:'failed'});
        };
        try { rec.start(); } catch (e) { fallback(); }
      });
    }

    return {
      web: true, site: true,
      start() { return useRec ? startRecorder() : startSR(); },
      stop() { try { if (mr && mr.state === 'recording') mr.stop(); else if (rec) rec.stop(); } catch (e) {} return Promise.resolve(); },
      onPartial(f) { cb.p = f; }, onFinal(f) { cb.f = f; }, onState(f) { cb.s = f; }
    };
  }
  const canMic = !!(SR || (navigator.mediaDevices && window.MediaRecorder));

  // db and user come from login.js once the farmer has signed in (Firebase); until then the app keeps records on the device
  let cloudSet; const cloud = new Promise(r => { cloudSet = r; });
  window.K1cloudSet = v => cloudSet(v || null);
  const caps = { sample, tts, dictation: canMic ? makeDictation() : null };
  window.claude = { use: name => name === 'db' || name === 'user' ? cloud.then(c => (c && c[name]) || null) : new Promise(r => setTimeout(() => r(caps[name] || null), 0)) };

  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
})();

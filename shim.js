/* KrishiOne outside Claude: gives the page the same claude.use(...) surface it has inside a Claude artifact.
   sample   -> our /api/ask server function (Claude API, with web search)
   tts      -> the browser's own speech synthesis
   dictation-> null, so the page uses the browser's Malayalam speech recognition
   db, user -> null, so records are kept on this device */
(function () {
  if (window.claude && window.claude.use) return;

  const getCode = () => { try { return localStorage.getItem('k1code') || ''; } catch (e) { return ''; } };
  const setCode = c => { try { localStorage.setItem('k1code', c); } catch (e) {} };

  async function ask(prompt, opts) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let r;
      try {
        r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-access-code': getCode() }, body: JSON.stringify({ prompt, webSearch: !!(opts && opts.webSearch) }) });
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

  const caps = { sample, tts };
  window.claude = { use: name => new Promise(r => setTimeout(() => r(caps[name] || null), 0)) };

  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
})();

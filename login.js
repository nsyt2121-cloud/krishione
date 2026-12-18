// KrishiOne sign-in for the website (not used inside the Claude artifact).
// Phone OTP or Google through Firebase Authentication; each farmer's records and settings
// are kept in Firestore under users/{uid}, readable only by that farmer (firestore.rules).
// Without /firebase-config.json the app runs as before, saving on the device only.

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const lsj = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));

let lang = lsj('k1p', {}).lang === 'en' ? 'en' : 'ml';
const W = {
  hello: ['Welcome', 'നമസ്കാരം'],
  sub: ['Your farm book, weather and market prices, all in one place.', 'കൃഷിയുടെ കണക്കും കാലാവസ്ഥയും ചന്ത വിലയും, എല്ലാം ഒരിടത്ത്.'],
  phone: ['Mobile number', 'മൊബൈൽ നമ്പർ'],
  send: ['Send OTP', 'OTP അയയ്ക്കുക'],
  sending: ['Sending…', 'അയയ്ക്കുന്നു…'],
  or: ['or', 'അല്ലെങ്കിൽ'],
  google: ['Continue with Google', 'Google വഴി തുടരുക'],
  otp: ['Enter the OTP', 'OTP നൽകുക'],
  otpSub: ['We sent a 6-digit code to', '6 അക്ക കോഡ് അയച്ചത് ഈ നമ്പറിലേക്ക്:'],
  verify: ['Verify', 'ഉറപ്പാക്കുക'],
  checking: ['Checking…', 'പരിശോധിക്കുന്നു…'],
  resendIn: ['Resend code in', 'വീണ്ടും അയയ്ക്കാം:'],
  resend: ['Resend code', 'കോഡ് വീണ്ടും അയയ്ക്കുക'],
  change: ['Change number', 'നമ്പർ മാറ്റുക'],
  about: ['About you', 'നിങ്ങളെക്കുറിച്ച്'],
  aboutSub: ['So KrishiOne can greet you and fit your farm. You can change this later in Settings.', 'ആപ്പ് നിങ്ങളെ പേര് വിളിക്കാനും നിങ്ങളുടെ കൃഷിക്ക് ചേരാനും. പിന്നീട് ക്രമീകരണത്തിൽ മാറ്റാം.'],
  name: ['Your name', 'നിങ്ങളുടെ പേര്'],
  district: ['District', 'ജില്ല'],
  acres: ['Farm size (acres)', 'കൃഷി സ്ഥലം (ഏക്കർ)'],
  start: ["Let's start", 'തുടങ്ങാം'],
  welcome: ['Welcome', 'സ്വാഗതം'],
  private: ['Only you can see your records.', 'നിങ്ങളുടെ രേഖകൾ നിങ്ങൾക്ക് മാത്രമേ കാണാനാകൂ.'],
  needName: ['Please type your name.', 'ദയവായി പേര് ടൈപ്പ് ചെയ്യുക.'],
  badPhone: ['Please type a 10-digit mobile number.', 'ദയവായി 10 അക്ക മൊബൈൽ നമ്പർ ടൈപ്പ് ചെയ്യുക.'],
  badCode: ['That code is not right. Please check the SMS and try again.', 'കോഡ് ശരിയല്ല. SMS നോക്കി വീണ്ടും ശ്രമിക്കുക.'],
  expired: ['The code has expired. Tap "Resend code".', 'കോഡിന്റെ സമയം കഴിഞ്ഞു. "കോഡ് വീണ്ടും അയയ്ക്കുക" തൊടുക.'],
  tooMany: ['Too many tries. Please wait a little and try again, or use Google.', 'ഒരുപാട് ശ്രമങ്ങൾ. കുറച്ചു കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കുക, അല്ലെങ്കിൽ Google ഉപയോഗിക്കുക.'],
  noSms: ['SMS sign-in is not switched on yet. Please use Google for now.', 'SMS വഴിയുള്ള ലോഗിൻ ഇപ്പോൾ ലഭ്യമല്ല. ഇപ്പോൾ Google ഉപയോഗിക്കുക.'],
  noNet: ['No internet. Please connect and try again.', 'ഇന്റർനെറ്റ് ഇല്ല. കണക്ട് ചെയ്ത് വീണ്ടും ശ്രമിക്കുക.'],
  firstNet: ['You need internet to sign in the first time.', 'ആദ്യമായി കയറാൻ ഇന്റർനെറ്റ് വേണം.'],
  domain: ['This website is not yet allowed in Firebase (Authorized domains).', 'ഈ വെബ്സൈറ്റ് Firebase-ൽ ഇനിയും അനുവദിച്ചിട്ടില്ല (Authorized domains).'],
  failed: ['Could not sign in. Please try again.', 'ലോഗിൻ ആയില്ല. വീണ്ടും ശ്രമിക്കുക.'],
};
const t = k => (W[k] ? W[k][lang === 'ml' ? 1 : 0] : k);
const DISTRICTS = [['Thiruvananthapuram', 'തിരുവനന്തപുരം'], ['Kollam', 'കൊല്ലം'], ['Pathanamthitta', 'പത്തനംതിട്ട'], ['Alappuzha', 'ആലപ്പുഴ'], ['Kottayam', 'കോട്ടയം'], ['Idukki', 'ഇടുക്കി'], ['Ernakulam', 'എറണാകുളം'], ['Thrissur', 'തൃശ്ശൂർ'], ['Palakkad', 'പാലക്കാട്'], ['Malappuram', 'മലപ്പുറം'], ['Kozhikode', 'കോഴിക്കോട്'], ['Wayanad', 'വയനാട്'], ['Kannur', 'കണ്ണൂർ'], ['Kasaragod', 'കാസർഗോഡ്']];

/* ---------------- look ---------------- */
const CSS = `
#k1login{position:fixed;inset:0;z-index:9999;display:grid;overflow:hidden;font-family:var(--font);color:var(--ink);background:linear-gradient(180deg,var(--sky1),var(--sky2) 70%);opacity:1;transition:opacity .6s var(--ease)}
#k1login.bye{opacity:0;pointer-events:none}
#k1login .scene{position:absolute;inset:0;pointer-events:none}
#k1login .sun{position:absolute;left:62%;top:18%;width:150px;height:150px;border-radius:50%;background:var(--sun);box-shadow:0 0 90px 30px color-mix(in srgb,var(--sun) 45%,transparent);animation:k1rise 2.4s var(--ease) both}
@keyframes k1rise{from{transform:translateY(160px);opacity:0}to{transform:none;opacity:1}}
#k1login .hills,#k1login .field,#k1login .palm{position:absolute;left:0;right:0;bottom:0;width:100%}
#k1login .hills{height:62%}
#k1login .field{height:30%}
#k1login .palm{left:auto;right:4%;width:min(34vw,240px);height:auto;bottom:22%;transform-origin:50% 100%;animation:k1palm 7s ease-in-out infinite alternate}
@keyframes k1palm{to{transform:rotate(1.6deg)}}
#k1login .stalk{transform-box:fill-box;transform-origin:50% 100%;animation:k1sway 3.6s ease-in-out infinite alternate}
@keyframes k1sway{from{transform:rotate(-4deg)}to{transform:rotate(5deg)}}
#k1login .bird{position:absolute;top:14%;left:-60px;width:34px;color:var(--deep);opacity:.55;animation:k1fly 26s linear infinite}
#k1login .bird.b2{top:20%;width:24px;animation-duration:34s;animation-delay:-12s}
@keyframes k1fly{to{transform:translateX(calc(100vw + 120px))}}
#k1login .wrap{position:relative;display:grid;place-items:center;padding:24px;min-height:100%}
#k1login .card{width:min(440px,100%);background:color-mix(in srgb,var(--card) 90%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid var(--line);border-radius:28px;padding:30px 28px 24px;box-shadow:0 30px 80px -30px rgba(0,0,0,.45);animation:k1up .8s var(--spring) .25s both}
@keyframes k1up{from{transform:translateY(40px) scale(.97);opacity:0}to{transform:none;opacity:1}}
#k1login .top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}
#k1login .brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:18px;color:var(--green)}
#k1login .brand svg{width:34px;height:34px}
#k1login .lng{display:flex;gap:2px;background:var(--soft);border:1px solid var(--line);border-radius:999px;padding:3px}
#k1login .lng button{border:0;background:none;color:var(--mute);font:inherit;font-size:13px;padding:6px 11px;border-radius:999px;cursor:pointer}
#k1login .lng button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(0,0,0,.15)}
#k1login h1{font-size:32px;line-height:1.15;margin:0 0 8px;font-weight:600;letter-spacing:-.01em}
#k1login p.sub{margin:0 0 22px;color:var(--mute);font-size:16px;line-height:1.5}
#k1login label.f{display:block;font-size:14px;font-weight:500;margin:0 0 8px;color:var(--mute)}
#k1login .ph{display:flex;align-items:center;border:2px solid var(--line);border-radius:18px;background:var(--card);transition:border-color .2s,box-shadow .2s}
#k1login .ph:focus-within{border-color:var(--green);box-shadow:0 0 0 4px color-mix(in srgb,var(--green) 18%,transparent)}
#k1login .ph b{padding:0 6px 0 18px;font-size:20px;font-weight:500;color:var(--mute)}
#k1login input{font:inherit;color:var(--ink);background:none;border:0;outline:0;width:100%}
#k1login .ph input{font-size:22px;letter-spacing:.06em;padding:16px 16px 16px 4px}
#k1login .in{border:2px solid var(--line);border-radius:16px;padding:14px 16px;font-size:18px;background:var(--card)}
#k1login .in:focus{border-color:var(--green)}
#k1login select.in{width:100%;appearance:none}
#k1login .go{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;margin-top:16px;border:0;border-radius:18px;padding:17px 20px;font:inherit;font-size:18px;font-weight:600;cursor:pointer;background:var(--green);color:var(--card);transition:transform .15s,filter .2s}
#k1login .go:active{transform:scale(.98)}
#k1login .go[disabled]{filter:saturate(.4) opacity(.7);cursor:default}
#k1login .gg{background:var(--card);color:var(--ink);border:2px solid var(--line);font-weight:500}
#k1login .gg svg{width:22px;height:22px}
#k1login .orl{display:flex;align-items:center;gap:12px;margin:20px 0 4px;color:var(--mute);font-size:14px}
#k1login .orl::before,#k1login .orl::after{content:"";flex:1;height:1px;background:var(--line)}
#k1login .otp{display:flex;gap:8px;justify-content:space-between;margin:6px 0 4px}
#k1login .otp input{width:100%;max-width:52px;aspect-ratio:.86;text-align:center;font-size:26px;font-weight:600;border:2px solid var(--line);border-radius:14px;background:var(--card);transition:border-color .15s,transform .15s}
#k1login .otp input:focus{border-color:var(--green);transform:translateY(-2px)}
#k1login .otp.shake{animation:k1shake .4s}
@keyframes k1shake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
#k1login .links{display:flex;justify-content:space-between;gap:10px;margin-top:14px;font-size:14px}
#k1login .links button{border:0;background:none;color:var(--green);font:inherit;font-weight:500;cursor:pointer;padding:6px 0}
#k1login .links button[disabled]{color:var(--mute);cursor:default}
#k1login .err{min-height:22px;margin:12px 0 0;color:var(--red);font-size:14px;line-height:1.4}
#k1login .note{display:flex;align-items:center;gap:8px;justify-content:center;margin:18px 0 0;color:var(--mute);font-size:13px}
#k1login .note svg{width:15px;height:15px}
#k1login .row2{display:grid;grid-template-columns:1.4fr 1fr;gap:12px;margin-top:14px;align-items:end}
#k1login .step{animation:k1in .45s var(--ease) both}
@keyframes k1in{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:none}}
#k1login .spin{width:18px;height:18px;border:2.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:k1spin .7s linear infinite}
@keyframes k1spin{to{transform:rotate(1turn)}}
#k1login .done{display:grid;place-items:center;text-align:center;padding:10px 0 6px}
#k1login .done svg{width:120px;height:120px}
#k1login .done .grow{stroke-dasharray:140;stroke-dashoffset:140;animation:k1draw 1s var(--ease) .1s forwards}
#k1login .done .lf{transform-box:fill-box;transform-origin:0 100%;transform:scale(0);animation:k1leaf .6s var(--spring) forwards}
#k1login .done .lf.r{transform-origin:100% 100%;animation-delay:.75s}
#k1login .done .lf.l{animation-delay:.55s}
@keyframes k1draw{to{stroke-dashoffset:0}}
@keyframes k1leaf{to{transform:scale(1)}}
#k1login .done h1{margin-top:6px}
#k1rc{position:fixed;bottom:0;left:0}
@media(max-width:600px){
  #k1login .wrap{align-items:end;padding:0}
  #k1login .card{border-radius:28px 28px 0 0;padding:26px 22px calc(22px + env(safe-area-inset-bottom));border-bottom:0}
  #k1login .sun{width:84px;height:84px;top:3%;left:58%}
  #k1login .palm{bottom:auto;top:2%;width:22vw;max-height:20%}
  #k1login .hills{bottom:auto;top:7%;height:17%}
  #k1login .field{bottom:auto;top:15%;height:10%}
  #k1login .bird{top:6%}
  #k1login .bird.b2{top:9%}
  #k1login .scene::after{content:"";position:absolute;left:0;right:0;top:24.5%;bottom:0;background:var(--field)}
  #k1login h1{font-size:28px}
}
@media(prefers-reduced-motion:reduce){#k1login *{animation:none!important;transition:none!important}#k1login .done .grow{stroke-dashoffset:0}#k1login .done .lf{transform:none}}
`;

const LOGO = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--leaf)"/><path d="M20 31V15" stroke="var(--deep)" stroke-width="2.4" stroke-linecap="round"/><path d="M20 21c-5 0-8-3-8-8 5 0 8 3 8 8zM20 18c4 0 7-2.5 7-7-4 0-7 2.5-7 7z" fill="var(--deep)"/></svg>`;
const G_ICON = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.5z"/></svg>`;
const LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;

const scene = () => {
  let stalks = '';
  for (let i = 0; i < 46; i++) {
    const x = 6 + i * 22 + (i % 3) * 4, h = 46 + ((i * 37) % 30), d = (-((i * 53) % 36) / 10).toFixed(1);
    stalks += `<g class="stalk" style="animation-delay:${d}s"><path d="M${x} 120 Q${x + 2} ${120 - h / 2} ${x + 6} ${120 - h}" stroke="var(--stalk)" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="${x + 7}" cy="${124 - h}" rx="3.2" ry="7" fill="var(--grain)" transform="rotate(24 ${x + 7} ${124 - h})"/><path d="M${x + 1} ${120 - h / 3} q-8 -6 -10 -16" stroke="var(--stalk)" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>`;
  }
  return `<div class="scene" aria-hidden="true">
    <div class="sun"></div>
    <svg class="bird" viewBox="0 0 34 12"><path d="M1 9 Q8 1 17 8 Q26 1 33 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    <svg class="bird b2" viewBox="0 0 34 12"><path d="M1 9 Q8 1 17 8 Q26 1 33 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    <svg class="hills" viewBox="0 0 1000 400" preserveAspectRatio="none"><path d="M0 170 Q160 60 330 150 T640 120 T1000 150 V400 H0Z" fill="var(--hill1)"/><path d="M0 250 Q220 160 470 235 T1000 210 V400 H0Z" fill="var(--hill2)"/></svg>
    <svg class="palm" viewBox="0 0 200 260"><path d="M104 258 C100 190 92 130 112 70" stroke="var(--soil)" stroke-width="9" fill="none" stroke-linecap="round"/><g fill="var(--field2)"><path d="M112 70 C80 52 46 58 22 84 C54 70 84 70 112 74Z"/><path d="M112 70 C140 46 176 48 196 72 C166 62 138 66 114 76Z"/><path d="M112 68 C98 36 70 16 40 14 C70 30 92 48 110 74Z"/><path d="M112 68 C128 34 156 18 186 22 C156 34 132 50 114 74Z"/><path d="M112 70 C112 40 120 14 136 2 C126 26 120 48 114 74Z"/></g><circle cx="108" cy="80" r="6" fill="var(--soil)"/><circle cx="118" cy="82" r="5.5" fill="var(--soil)"/></svg>
    <svg class="field" viewBox="0 0 1024 140" preserveAspectRatio="none"><rect y="96" width="1024" height="44" fill="var(--field)"/><path d="M0 100 Q512 82 1024 100" stroke="var(--field2)" stroke-width="6" fill="none"/>${stalks}</svg>
  </div>`;
};

/* ---------------- screen ---------------- */
let root, card, step = 'start', phone = '', confirmRes = null, verifier = null, resendAt = 0, resendTimer = 0, busy = false;
let F = null; // firebase pieces

function mount() {
  if (root) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.id = 'k1login'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'KrishiOne sign in');
  root.innerHTML = scene() + `<div class="wrap"><div class="card" id="k1card"></div></div><div id="k1rc"></div>`;
  document.body.appendChild(root);
  card = root.querySelector('#k1card');
  document.documentElement.style.overflow = 'hidden';
  draw();
}
function unmount() {
  if (!root) return;
  root.classList.add('bye'); document.documentElement.style.overflow = '';
  setTimeout(() => { root?.remove(); root = null; }, reduce ? 0 : 650);
}

const head = () => `<div class="top"><span class="brand">${LOGO}KrishiOne</span><div class="lng" role="group" aria-label="Language"><button data-l="ml" class="${lang === 'ml' ? 'on' : ''}">മലയാളം</button><button data-l="en" class="${lang === 'en' ? 'on' : ''}">English</button></div></div>`;

let phoneOn = true;
function draw(focus = true) {
  if (!card) return;
  const prof = window.K1auth?.user || {};
  let h = head();
  if (step === 'start') {
    h += `<div class="step"><h1>${t('hello')}</h1><p class="sub">${t('sub')}</p>
      ${phoneOn ? `<label class="f" for="k1ph">${t('phone')}</label>
      <div class="ph"><b>+91</b><input id="k1ph" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="12" placeholder="98765 43210" value="${esc(phone)}"></div>
      <button class="go" id="k1send">${t('send')}</button>
      <div class="orl">${t('or')}</div>` : ''}
      <button class="go gg" id="k1g">${G_ICON}${t('google')}</button>
      <p class="err" id="k1err" role="alert"></p>
      <p class="note">${LOCK}${t('private')}</p></div>`;
  } else if (step === 'otp') {
    h += `<div class="step"><h1>${t('otp')}</h1><p class="sub">${t('otpSub')} <b style="color:var(--ink)">+91 ${esc(phone.replace(/(\d{5})(\d{5})/, '$1 $2'))}</b></p>
      <div class="otp" id="k1otp">${[0, 1, 2, 3, 4, 5].map(i => `<input inputmode="numeric" maxlength="1" aria-label="digit ${i + 1}" ${i === 0 ? 'autocomplete="one-time-code"' : 'autocomplete="off"'}>`).join('')}</div>
      <button class="go" id="k1verify">${t('verify')}</button>
      <div class="links"><button id="k1change">${t('change')}</button><button id="k1resend"></button></div>
      <p class="err" id="k1err" role="alert"></p></div>`;
  } else if (step === 'profile') {
    h += `<div class="step"><h1>${t('about')}</h1><p class="sub">${t('aboutSub')}</p>
      <label class="f" for="k1name">${t('name')}</label><input class="in" id="k1name" autocomplete="name" maxlength="60" value="${esc(prof.name || '')}">
      <div class="row2"><div><label class="f" for="k1dist">${t('district')}</label><select class="in" id="k1dist">${DISTRICTS.map(d => `<option value="${d[0]}" ${d[0] === 'Thrissur' ? 'selected' : ''}>${lang === 'ml' ? d[1] : d[0]}</option>`).join('')}</select></div>
      <div><label class="f" for="k1ac">${t('acres')}</label><input class="in" id="k1ac" type="number" min="0" step="any" inputmode="decimal" placeholder="1.5"></div></div>
      <button class="go" id="k1start">${t('start')}</button>
      <p class="err" id="k1err" role="alert"></p></div>`;
  } else if (step === 'done') {
    const nm = String(window.K1auth?.profileName || prof.name || '').trim().split(/\s+/)[0];
    h += `<div class="done step"><svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="104" rx="34" ry="7" fill="var(--soil)" opacity=".5"/><path class="grow" d="M60 104 C60 84 58 66 62 44" stroke="var(--green)" stroke-width="5" fill="none" stroke-linecap="round"/><path class="lf l" d="M60 72 C46 72 34 62 32 46 C48 48 58 56 60 72Z" fill="var(--leaf)"/><path class="lf r" d="M61 56 C74 55 86 46 88 30 C72 32 63 41 61 56Z" fill="var(--green)"/></svg><h1>${t('welcome')}${nm ? ', ' + esc(nm) : ''}!</h1></div>`;
  } else if (step === 'offline') {
    h += `<div class="step"><h1>${t('hello')}</h1><p class="sub">${t('firstNet')}</p><button class="go" id="k1retry">↻</button></div>`;
  }
  card.innerHTML = h;
  wire(focus);
}

function setErr(msg) { const e = card?.querySelector('#k1err'); if (e) e.textContent = msg || ''; }
function setBusy(btn, on, label) {
  busy = on; const b = card?.querySelector(btn); if (!b) return;
  b.disabled = on; b.innerHTML = on ? `<span class="spin"></span>${label}` : label;
}
function errText(e) {
  const c = e?.code || '';
  if (/invalid-phone/.test(c)) return t('badPhone');
  if (/invalid-verification-code|missing-verification-code/.test(c)) return t('badCode');
  if (/code-expired/.test(c)) return t('expired');
  if (/too-many-requests|quota-exceeded/.test(c)) return t('tooMany');
  if (/billing-not-enabled|operation-not-allowed|captcha-check-failed|invalid-app-credential/.test(c)) return t('noSms');
  if (/network-request-failed/.test(c) || !navigator.onLine) return t('noNet');
  if (/unauthorized-domain/.test(c)) return t('domain');
  return t('failed');
}

function wire(focus) {
  card.querySelectorAll('[data-l]').forEach(b => b.onclick = () => {
    lang = b.dataset.l; const p = lsj('k1p', {}); p.lang = lang; ls.set('k1p', JSON.stringify(p));
    dispatchEvent(new CustomEvent('k1lang', { detail: lang })); if (F) F.auth.languageCode = lang; draw(false);
  });
  const q = s => card.querySelector(s);
  if (step === 'start') {
    const ph = q('#k1ph');
    q('#k1g').onclick = google;
    if (!ph) return;
    ph.oninput = () => { phone = ph.value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '').slice(0, 10); setErr(''); };
    ph.onkeydown = e => { if (e.key === 'Enter') sendOtp(); };
    q('#k1send').onclick = sendOtp;
    if (focus && matchMedia('(pointer:fine)').matches) ph.focus();
  } else if (step === 'otp') {
    const boxes = [...card.querySelectorAll('#k1otp input')];
    const code = () => boxes.map(b => b.value).join('');
    const fill = str => { str.replace(/\D/g, '').slice(0, 6).split('').forEach((d, i) => { boxes[i].value = d; }); const n = Math.min(str.replace(/\D/g, '').length, 5); boxes[n].focus(); if (code().length === 6) verify(code()); };
    boxes.forEach((b, i) => {
      b.oninput = () => { setErr(''); const v = b.value.replace(/\D/g, ''); if (v.length > 1) { fill(v); return; } b.value = v; if (v && i < 5) boxes[i + 1].focus(); if (code().length === 6) verify(code()); };
      b.onkeydown = e => { if (e.key === 'Backspace' && !b.value && i > 0) { boxes[i - 1].focus(); boxes[i - 1].value = ''; } if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus(); if (e.key === 'ArrowRight' && i < 5) boxes[i + 1].focus(); };
      b.onpaste = e => { e.preventDefault(); fill((e.clipboardData || window.clipboardData).getData('text')); };
    });
    q('#k1verify').onclick = () => verify(code());
    q('#k1change').onclick = () => { step = 'start'; confirmRes = null; draw(); };
    q('#k1resend').onclick = () => { if (Date.now() >= resendAt) sendOtp(); };
    tickResend();
    if (focus) boxes[0].focus();
  } else if (step === 'profile') {
    q('#k1start').onclick = saveProfile;
    q('#k1name').onkeydown = e => { if (e.key === 'Enter') saveProfile(); };
    if (focus) q('#k1name').focus();
  } else if (step === 'offline') {
    q('#k1retry').onclick = () => location.reload();
  }
}

function tickResend() {
  clearInterval(resendTimer);
  const upd = () => {
    const b = card?.querySelector('#k1resend'); if (!b) { clearInterval(resendTimer); return; }
    const s = Math.ceil((resendAt - Date.now()) / 1000);
    b.disabled = s > 0; b.textContent = s > 0 ? `${t('resendIn')} ${s}s` : t('resend');
    if (s <= 0) clearInterval(resendTimer);
  };
  upd(); resendTimer = setInterval(upd, 1000);
}

/* ---------------- sign-in actions ---------------- */
async function sendOtp() {
  if (busy) return;
  if (!/^[6-9]\d{9}$/.test(phone)) { setErr(t('badPhone')); card.querySelector('#k1ph')?.focus(); return; }
  const btn = step === 'start' ? '#k1send' : '#k1resend';
  setBusy(btn, true, t('sending')); setErr('');
  try {
    if (!verifier) verifier = new F.RecaptchaVerifier(F.auth, 'k1rc', { size: 'invisible' });
    confirmRes = await F.signInWithPhoneNumber(F.auth, '+91' + phone, verifier);
    resendAt = Date.now() + 30000; busy = false; step = 'otp'; draw();
  } catch (e) {
    console.warn('KrishiOne phone sign-in:', e?.code || e);
    busy = false; setBusy(btn, false, step === 'start' ? t('send') : t('resend')); setErr(errText(e));
    try { verifier?.clear(); } catch (x) {} verifier = null;
    const rc = root?.querySelector('#k1rc'); if (rc) rc.innerHTML = '';
  }
}
async function verify(code) {
  if (busy || !confirmRes) return;
  if (!/^\d{6}$/.test(code)) { setErr(t('badCode')); return; }
  setBusy('#k1verify', true, t('checking')); setErr('');
  try { await confirmRes.confirm(code); /* onAuthStateChanged continues */ }
  catch (e) {
    busy = false; setBusy('#k1verify', false, t('verify')); setErr(errText(e));
    const o = card.querySelector('#k1otp'); if (o) { o.classList.remove('shake'); void o.offsetWidth; o.classList.add('shake'); o.querySelectorAll('input').forEach(i => { i.value = ''; }); o.querySelector('input').focus(); }
  }
}
async function google() {
  if (busy) return;
  setErr('');
  const p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await F.signInWithPopup(F.auth, p); }
  catch (e) {
    const c = e?.code || '';
    if (/popup-closed-by-user|cancelled-popup-request/.test(c)) return;
    if (/popup-blocked|operation-not-supported-in-this-environment/.test(c)) { try { await F.signInWithRedirect(F.auth, p); return; } catch (x) { setErr(errText(x)); return; } }
    console.warn('KrishiOne Google sign-in:', c || e); setErr(errText(e));
  }
}
async function saveProfile() {
  if (busy) return;
  const name = card.querySelector('#k1name').value.trim().replace(/\s+/g, ' ');
  if (name.length < 2) { setErr(t('needName')); card.querySelector('#k1name').focus(); return; }
  const district = card.querySelector('#k1dist').value;
  const ac = parseFloat(card.querySelector('#k1ac').value); const acres = isFinite(ac) && ac >= 0 ? ac : null;
  setBusy('#k1start', true, t('start'));
  const u = F.auth.currentUser;
  try { await F.setDoc(F.doc(F.db, 'users', u.uid), { name, district, acres, createdAt: F.serverTimestamp() }, { merge: true }); } catch (e) { /* kept offline by Firestore; sent later */ }
  dispatchEvent(new CustomEvent('k1profile', { detail: { name, place: `${district}, Kerala`, acres } }));
  window.K1auth.profileName = name;
  busy = false;
  await finish(u, true);
}

/* ---------------- account and database ---------------- */
const KEEP = ['k1theme', 'k1rec'];
function wipeLocal(keepLang = true) {
  const l = lsj('k1p', {}).lang;
  ['k1e', 'k1out', 'k1q', 'k1p', 'k1uid', 'k1code'].forEach(k => ls.del(k));
  if (keepLang && l) ls.set('k1p', JSON.stringify({ lang: l, guided: true }));
}

// the app reads and writes paths like data/users/{uid}/{entryId} and data/users/{uid}/settings/main
function cloudFor(uid) {
  const map = p => {
    let m = p.match(/^data\/users\/([^/]+)\/settings\/main$/); if (m) return ['users', m[1], 'meta', 'settings'];
    m = p.match(/^data\/users\/([^/]+)\/([^/]+)$/); if (m) return ['users', m[1], 'entries', m[2]];
    throw new Error('KrishiOne: unknown path ' + p);
  };
  const mapC = p => { const m = p.match(/^data\/users\/([^/]+)$/); if (m) return ['users', m[1], 'entries']; throw new Error('KrishiOne: unknown path ' + p); };
  const db = {
    doc: p => {
      const ref = F.doc(F.db, ...map(p));
      return {
        set: data => F.setDoc(ref, data),
        delete: () => F.deleteDoc(ref),
        onSnapshot: (cb, err) => F.onSnapshot(ref, s => cb({ exists: s.exists(), data: () => s.data() }), err),
      };
    },
    collection: p => ({
      onSnapshot: (cb, err) => F.onSnapshot(F.collection(F.db, ...mapC(p)), s => cb({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) }), err),
    }),
  };
  return { db, user: { id: async () => uid } };
}

/* ---------------- farmer community ----------------
   posts/{id}: authorUid, name, district, type, crop, text, createdAt, likes, likedBy[]
   posts/{id}/comments/{id}: authorUid, name, district, text, createdAt
   reports/{id}: create-only, read in the Firebase console */
const TYPES = ['question', 'tip', 'experience'];
function community(uid) {
  let me = null;
  const profile = async () => {
    if (me) return me;
    let d = {};
    try { const s = await F.getDoc(F.doc(F.db, 'users', uid)); d = s.exists() ? s.data() : {}; } catch (e) {}
    const name = String(d.name || window.K1auth?.profileName || F.auth.currentUser?.displayName || 'Farmer').trim().slice(0, 60);
    return (me = { name, district: String(d.district || '').slice(0, 40) });
  };
  const ts = v => (v && typeof v.toMillis === 'function' ? v.toMillis() : Date.now());
  const post = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, authorUid: x.authorUid, name: x.name || '', district: x.district || '', type: x.type, crop: x.crop || '', text: x.text || '', at: ts(x.createdAt), likes: x.likes || 0, liked: (x.likedBy || []).includes(uid), mine: x.authorUid === uid, pending: d.metadata.hasPendingWrites }; };
  const comment = d => { const x = d.data({ serverTimestamps: 'estimate' }); return { id: d.id, name: x.name || '', district: x.district || '', text: x.text || '', at: ts(x.createdAt), mine: x.authorUid === uid }; };
  const postRef = id => F.doc(F.db, 'posts', id);
  const comments = id => F.collection(F.db, 'posts', id, 'comments');
  return {
    uid,
    // live feed: newest first, or most liked
    watch(sort, cb, err) {
      const q = F.query(F.collection(F.db, 'posts'), F.orderBy(sort === 'popular' ? 'likes' : 'createdAt', 'desc'), F.limit(40));
      return F.onSnapshot(q, s => cb(s.docs.map(post)), err);
    },
    async add({ type, crop, text }) {
      text = String(text || '').trim().slice(0, 2000);
      if (!text || !TYPES.includes(type)) throw new Error('bad post');
      const p = await profile();
      const ref = F.doc(F.collection(F.db, 'posts'));
      await F.setDoc(ref, { authorUid: uid, name: p.name, district: p.district, type, crop: String(crop || '').slice(0, 40), text, createdAt: F.serverTimestamp(), likes: 0, likedBy: [] });
      return ref.id;
    },
    like: (id, on) => F.updateDoc(postRef(id), on ? { likedBy: F.arrayUnion(uid), likes: F.increment(1) } : { likedBy: F.arrayRemove(uid), likes: F.increment(-1) }),
    async remove(id) {
      const s = await F.getDocs(F.query(comments(id), F.limit(400)));
      const b = F.writeBatch(F.db); s.docs.forEach(d => b.delete(d.ref)); b.delete(postRef(id));
      await b.commit();
    },
    watchComments: (id, cb, err) => F.onSnapshot(F.query(comments(id), F.orderBy('createdAt', 'asc'), F.limit(100)), s => cb(s.docs.map(comment)), err),
    count: async id => { try { return (await F.getCountFromServer(comments(id))).data().count; } catch (e) { return null; } },
    async comment(id, text) {
      text = String(text || '').trim().slice(0, 1000); if (!text) return;
      const p = await profile();
      await F.addDoc(comments(id), { authorUid: uid, name: p.name, district: p.district, text, createdAt: F.serverTimestamp() });
    },
    uncomment: (id, cid) => F.deleteDoc(F.doc(F.db, 'posts', id, 'comments', cid)),
    report: (id, reason, commentId = '') => F.addDoc(F.collection(F.db, 'reports'), { postId: id, commentId, reporterUid: uid, reason: String(reason || '').slice(0, 200), createdAt: F.serverTimestamp() }),
  };
}

let finished = false;
async function finish(u, animate) {
  if (finished) return; finished = true;
  const provider = u.providerData.some(p => p.providerId === 'phone') || (u.phoneNumber && !u.email) ? 'phone' : 'google';
  window.K1auth = Object.assign(window.K1auth || {}, {
    user: { uid: u.uid, name: u.displayName || window.K1auth?.profileName || '', email: u.email || '', phone: u.phoneNumber || '', photo: u.photoURL || '', provider },
    logout: async () => { try { await F.signOut(F.auth); } catch (e) {} wipeLocal(); location.hash = ''; location.reload(); },
  });
  F.setDoc(F.doc(F.db, 'users', u.uid), { phone: u.phoneNumber || null, email: u.email || null, provider, lastSeen: F.serverTimestamp() }, { merge: true }).catch(() => {});
  window.K1cloudSet?.(cloudFor(u.uid));
  window.K1community = community(u.uid);
  dispatchEvent(new Event('k1auth'));
  if (root) {
    if (animate && !reduce) { step = 'done'; draw(false); await sleep(1700); }
    if (!location.hash || location.hash === '#home') location.hash = '#farm'; // straight to the farm after signing in
    unmount();
  }
}

async function onUser(u) {
  if (!u) {
    if (finished) { location.reload(); return; } // signed out in another tab
    mount(); return;
  }
  const prev = ls.get('k1uid');
  if (prev && prev !== u.uid) { wipeLocal(); ls.set('k1uid', u.uid); location.reload(); return; } // a different farmer on this phone
  ls.set('k1uid', u.uid);
  if (!root) { await finish(u, false); return; } // already signed in on this device
  // first sign-in here: ask name and district once, unless this account already has them
  let known = false;
  try { const s = await F.getDoc(F.doc(F.db, 'users', u.uid)); known = s.exists() && !!s.data().name; if (known) window.K1auth = { ...(window.K1auth || {}), profileName: s.data().name }; }
  catch (e) { known = true; }
  if (known) { await finish(u, true); return; }
  window.K1auth = { ...(window.K1auth || {}), user: { name: u.displayName || '' } };
  step = 'profile'; draw();
}

/* ---------------- start ---------------- */
(async () => {
  let cfg = null;
  try { const r = await fetch('/firebase-config.json', { cache: 'no-cache' }); if (r.ok) cfg = await r.json(); } catch (e) {}
  if (!cfg || !cfg.apiKey) { window.K1cloudSet?.(null); return; } // sign-in not set up: app works on the device only
  phoneOn = cfg.phoneSignIn !== false; delete cfg.phoneSignIn; // "phoneSignIn": false hides the phone OTP option
  const signedBefore = !!ls.get('k1uid');
  if (!signedBefore) mount(); // show the welcome straight away for new visitors
  try {
    const [app, auth, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
    const fb = app.initializeApp(cfg);
    const a = auth.getAuth(fb); a.languageCode = lang;
    let db;
    try { db = fs.initializeFirestore(fb, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }); }
    catch (e) { db = fs.getFirestore(fb); }
    F = { auth: a, db, ...auth, ...fs };
    auth.getRedirectResult(a).catch(e => { if (root) { draw(); setErr(errText(e)); } });
    auth.onAuthStateChanged(a, u => { onUser(u).catch(e => console.warn('KrishiOne sign-in:', e)); });
  } catch (e) {
    // the sign-in library did not load (no internet): a farmer who signed in before keeps using the app on the device
    console.warn('KrishiOne: sign-in library not loaded', e);
    if (signedBefore) { window.K1cloudSet?.(null); return; }
    mount(); step = 'offline'; draw();
  }
})();

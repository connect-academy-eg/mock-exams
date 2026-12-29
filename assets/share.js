'use strict';
/* Connect Academy exam simulator — results to the sheet, question stats, and a shareable result card. */

(function(){
  const s = document.createElement('style');
  s.textContent = '.sharewrap{max-width:min(560px,94vw)}'
    + '.cardbox{margin:16px 0 4px;border-radius:14px;overflow:hidden;background:var(--soft);display:flex;align-items:center;justify-content:center;min-height:140px}'
    + '.cardimg{display:block;width:100%;height:auto}'
    + '.cardhint{color:var(--mut);font-size:.8em;margin:10px 0 0;text-align:center}';
  document.head.appendChild(s);
})();

/* ---------- who is this ---------- */
function cardName(){ return (S.reg && S.reg.name) || S.cardName || ''; }

/* ---------- one submission -> Apps Script ---------- */
function resultBody(pid){
  const s = S.p[pid], m = META[pid], b = bankOf(pid), n = pm(pid).count, v = score(pid);
  const ans = s.a.map(a => (a >= 0 ? a : -1)).join(',');
  const key = m.questions.map(q => (typeof q.a === 'number' ? q.a : -1)).join(',');
  return new URLSearchParams({
    type: 'result',
    name: cardName(),
    phone: (S.reg && S.reg.phone) || '',
    bank: b.short || b.name,
    paper: titleOf(pid),
    pid: pid,
    score: String(v),
    total: String(n),
    seconds: String(Math.max(0, Math.round((s.end - s.start) / 1000))),
    blank: String(n - answered(pid)),
    at: new Date(s.end).toISOString(),
    ans: ans,
    key: key
  }).toString();
}

function postResult(body){
  if(!window.ENDPOINT) return;
  fetch(window.ENDPOINT, {method:'POST', mode:'no-cors', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body: body})
    .catch(() => { S.pq = S.pq || []; if(S.pq.indexOf(body) < 0) S.pq.push(body); save(); });
}

function sendResult(pid){
  if(!S.p[pid] || !META[pid]) return;
  if(!cardName()){                       /* no name yet: hold the result until the student registers */
    S.pd = S.pd || [];
    if(S.pd.indexOf(pid) < 0) S.pd.push(pid);
    save();
    return;
  }
  postResult(resultBody(pid));
}

function flushResults(){
  if(!window.ENDPOINT) return;
  if(S.pd && S.pd.length && cardName()){
    const held = S.pd;
    S.pd = [];
    save();
    held.forEach(pid => { if(S.p[pid] && S.p[pid].end && META[pid]) postResult(resultBody(pid)); });
  }
  if(S.pq && S.pq.length){
    const q = S.pq;
    S.pq = [];
    save();
    q.forEach(postResult);
  }
}

/* ---------- result card ---------- */
let LOGO = null;
function loadLogo(){
  if(LOGO) return LOGO;
  LOGO = new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = 'connect-logo.png';
  });
  return LOGO;
}

function cardFile(pid){ return 'connect-result-' + pid + '.png'; }

function roundRect(x, X, Y, W, H, r){
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + W, Y, X + W, Y + H, r);
  x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r);
  x.arcTo(X, Y, X + W, Y, r);
  x.closePath();
}

function wrapLines(x, text, maxW){
  const words = String(text || '').split(' ');
  const lines = [];
  let line = '';
  words.forEach(w => {
    const t = line ? line + ' ' + w : w;
    if(x.measureText(t).width > maxW && line){ lines.push(line); line = w; }
    else line = t;
  });
  if(line) lines.push(line);
  return lines;
}

let CARD = {pid: null, blob: null, url: ''};

function renderCard(pid){
  return loadLogo().then(logo => new Promise(resolve => {
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const n = pm(pid).count, v = score(pid), pct = n ? Math.round(v / n * 1000) / 10 : 0;
    const s = S.p[pid];
    const sans = "-apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
    const serif = "Georgia, 'Times New Roman', serif";
    const gold = '#d8b567', teal = '#0f3538', cream = '#f4efe3';
    const name = cardName();

    x.fillStyle = teal; x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(W / 2, 220, 60, W / 2, 220, 900);
    g.addColorStop(0, 'rgba(216,181,103,.22)');
    g.addColorStop(1, 'rgba(15,53,56,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(216,181,103,.45)'; x.lineWidth = 3;
    roundRect(x, 44, 44, W - 88, H - 88, 34); x.stroke();

    if(logo){
      const plateW = 600, plateH = 244, px = (W - plateW) / 2, py = 104;
      x.fillStyle = cream; roundRect(x, px, py, plateW, plateH, 22); x.fill();
      const k = Math.min((plateW - 100) / logo.width, (plateH - 76) / logo.height);
      const lw = logo.width * k, lh = logo.height * k;
      x.drawImage(logo, (W - lw) / 2, py + (plateH - lh) / 2, lw, lh);
    }

    x.textAlign = 'center';
    x.direction = 'rtl';
    x.fillStyle = 'rgba(244,239,227,.9)';
    x.font = '600 29px ' + sans;
    x.fillText('التحضير الحقيقي يبدأ هنا', W / 2, 382);
    x.direction = 'ltr';

    x.fillStyle = gold;
    x.font = '600 25px ' + sans;
    x.fillText('EXAM SIMULATOR', W / 2, 442);

    x.fillStyle = 'rgba(244,239,227,.72)';
    x.font = '600 33px ' + sans;
    x.fillText(bankOf(pid).name, W / 2, 500);

    x.fillStyle = cream;
    x.font = '700 54px ' + sans;
    const lines = wrapLines(x, titleOf(pid), 860).slice(0, 2);
    lines.forEach((ln, i) => x.fillText(ln, W / 2, 576 + i * 64));

    x.fillStyle = gold;
    x.font = '700 196px ' + serif;
    x.fillText(pct + '%', W / 2, 832);

    x.fillStyle = 'rgba(244,239,227,.82)';
    x.font = '500 34px ' + sans;
    x.fillText(v + ' of ' + n + ' correct', W / 2, 898);

    x.strokeStyle = 'rgba(216,181,103,.45)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(W / 2 - 190, 960); x.lineTo(W / 2 + 190, 960); x.stroke();

    const spent = Math.max(0, (s.end || 0) - (s.start || 0));
    const left = [
      ['TIME USED', clock(spent)],
      ['LEFT BLANK', String(n - answered(pid))]
    ];
    left.forEach((pair, i) => {
      const cx = i ? W * 0.68 : W * 0.32;
      x.fillStyle = 'rgba(244,239,227,.6)';
      x.font = '600 22px ' + sans;
      x.fillText(pair[0], cx, 1024);
      x.fillStyle = cream;
      x.font = '700 42px ' + sans;
      x.fillText(pair[1], cx, 1078);
    });

    if(name){
      x.fillStyle = 'rgba(216,181,103,.85)';
      x.font = '600 22px ' + sans;
      x.fillText('STUDENT', W / 2, 1152);
      x.direction = /[\u0600-\u06FF]/.test(name) ? 'rtl' : 'ltr';
      x.fillStyle = cream;
      x.font = '700 50px ' + sans;
      const nl = wrapLines(x, name, 880).slice(0, 2);
      nl.forEach((ln, i) => x.fillText(ln, W / 2, 1210 + i * 58));
      x.direction = 'ltr';
    }

    x.fillStyle = 'rgba(244,239,227,.55)';
    x.font = '500 24px ' + sans;
    x.fillText('Connect Academy · Where great specialists are built', W / 2, 1298);

    cv.toBlob(blob => resolve({blob: blob, url: URL.createObjectURL(blob)}), 'image/png');
  }));
}

function shareResult(pid){
  if(!done(pid)) return;
  if(cardName()) return openShare(pid);
  modal('<div class="inner"><h2>Name on the card</h2>'
    + '<p class="sub">Your result image shows your name and score.</p>'
    + '<form onsubmit="return saveCardName(event,\'' + pid + '\')">'
    + '<div class="field"><label for="c-name">Full name</label><input id="c-name" autocomplete="name" placeholder="e.g. Mohamed Yousef" required></div>'
    + '<div class="acts">' + btn('Cancel', 'closePop()') + '<button class="primary" type="submit">Show my card</button></div>'
    + '</form></div>');
  setTimeout(() => { const i = el('c-name'); if(i) i.focus(); }, 80);
}

function saveCardName(ev, pid){
  ev.preventDefault();
  const input = el('c-name');
  const v = (input.value || '').trim().replace(/\s+/g, ' ');
  if(v.length < 3){ input.focus(); return false; }
  S.cardName = v;
  save();
  openShare(pid);
  return false;
}

function openShare(pid){
  modal('<div class="inner sharewrap"><h2>Your result card</h2>'
    + '<div id="cardbox" class="cardbox"><span class="sub">Drawing your card…</span></div>'
    + '<p class="cardhint" id="cardhint"></p>'
    + '<div class="acts" id="cardacts">' + btn('Close', 'closePop()') + '</div></div>');
  renderCard(pid).then(out => {
    if(CARD.url) URL.revokeObjectURL(CARD.url);
    CARD = {pid: pid, blob: out.blob, url: out.url};
    const box = el('cardbox');
    if(!box) return;
    box.innerHTML = '<img class="cardimg" alt="Your Connect Academy result" src="' + out.url + '">';
    const acts = el('cardacts');
    if(!acts) return;
    let canShare = false;
    try{
      canShare = !!(navigator.canShare && out.blob && navigator.canShare({files: [new File([out.blob], cardFile(pid), {type: 'image/png'})]}));
    }catch(e){ canShare = false; }
    acts.innerHTML = (canShare ? btn('Share', 'doShare(\'' + pid + '\')', 'primary') : '')
      + btn(canShare ? 'Save PNG' : 'Download PNG', 'downloadCard(\'' + pid + '\')', canShare ? '' : 'primary')
      + btn('Close', 'closePop()');
    const hint = el('cardhint');
    if(hint) hint.textContent = canShare
      ? 'Share it to WhatsApp or save it to your phone.'
      : 'On iPhone, press and hold the image to save it.';
  }).catch(() => {
    const box = el('cardbox');
    if(box) box.innerHTML = '<span class="sub">The image could not be drawn in this browser.</span>';
  });
}

function doShare(pid){
  if(!CARD.blob) return;
  const file = new File([CARD.blob], cardFile(CARD.pid || pid), {type: 'image/png'});
  if(navigator.canShare && navigator.canShare({files: [file]})){
    navigator.share({files: [file], title: 'My Connect Academy result'}).catch(() => {});
  } else {
    downloadCard(pid);
  }
}

function downloadCard(pid){
  if(!CARD.url) return;
  const a = document.createElement('a');
  a.href = CARD.url;
  a.download = cardFile(CARD.pid || pid);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/* the student registers right after their first paper: send the result held back until then */
if(typeof window.submitGate === 'function'){
  const gate = window.submitGate;
  window.submitGate = function(ev){
    const r = gate(ev);
    setTimeout(flushResults, 60);
    return r;
  };
}
window.addEventListener('online', flushResults);
document.addEventListener('visibilitychange', () => { if(!document.hidden) flushResults(); });

flushResults();

'use strict';
/* Connect Academy exam simulator — static, no build step. */
const ENDPOINT = window.ENDPOINT = 'https://script.google.com/macros/s/AKfycbx22WJOpuluN5od-wybxo5Q7AlwCLJwyLCxL-1Xmbqm0xVNnzZceidQoO8oa6mwamNt/exec';                 /* Apps Script web-app /exec URL, filled after deploy */
const AB = 'ABCDE';
const LET = 'ABCDEFGHIJKLMNO';   /* EMQ option letters: sets carry up to 15 options */
const KEY = 'connect.exam.v1';
let IDX = null, META = {}, S = load(), view = 'home';
let cur = null, pos = 0, filter = 'all', topic = -1, kind = 'paper', list = [], cursor = 0;
let gateFor = null;

/* ---------- storage ---------- */
function fresh(){ return {v:1,size:16,night:false,bank:'mrcog',bankSelected:false,reg:null,p:{},hist:[]}; }
function load(){
  try{ const raw = localStorage.getItem(KEY); if(raw){ const s = JSON.parse(raw); return Object.assign(fresh(), s); } }catch(e){}
  return fresh();
}
function save(){ try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){ storageWarn(); } }
let warned = false;
function storageWarn(){
  if(warned) return; warned = true;
  modal('<div class="inner"><h2>Browser storage is blocked</h2><p>Your answers cannot be saved in this browser. Keep this tab open, and export a backup from the Progress page before closing.</p>'+btn('OK','closePop()','primary')+'</div>');
}

/* ---------- small helpers ---------- */
const el = id => document.getElementById(id);
const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function txt(s){
  return esc(s).replace(/\^(\d+)/g,'<sup>$1</sup>').replace(/\^(st|nd|rd|th)\b/gi,'<sup>$1</sup>');
}
const btn = (t,f,c='',d=false)=>'<button class="'+c+'" onclick="'+String(f).replace(/"/g,'&quot;')+'"'+(d?' disabled':'')+'>'+t+'</button>';
const row = (t,v)=>'<div class="stat"><span>'+t+'</span><b>'+v+'</b></div>';
const track = n=>'<div class="track"><i style="width:'+Math.max(0,Math.min(100,n))+'%"></i></div>';
const ring = (v,t)=>'<div class="ring" style="--v:'+v+'"><div>'+t+'</div></div>';
/* faint brand marks and the student's own trace on a question page */
const wmMark = cls => '<div class="exam-watermark'+(cls?' '+cls:'')+'"'+(cls?' aria-hidden="true"':' aria-label="Connect Academy"')+'>Connect Academy</div>';
function wmTrace(){
  const r = S.reg || {};
  if(!r.name && !r.phone) return '';
  return '<div class="exam-trace" aria-hidden="true">'+esc(r.name||'')+(r.name&&r.phone?' · ':'')+esc(r.phone||'')+'</div>';
}
const zero = n => String(n).padStart(2,'0');
function clock(ms){
  const t = Math.max(0, Math.ceil(ms/1000));
  return [Math.floor(t/3600), Math.floor(t/60)%60, t%60].map(zero).join(':');
}
function modal(html, cls){ const p = el('popup'); p.className = cls || ''; p.innerHTML = html; if(!p.open) p.showModal(); }
function closePop(){ const p = el('popup'); if(p.open) p.close(); }
function setView(name, html, top=true){
  view = name; el('app').innerHTML = html;
  if(top) window.scrollTo(0,0);
}

/* ---------- catalogue ---------- */
const BANK = id => IDX.banks.find(b => b.id === id);
const bankOf = pid => IDX.banks.find(b => b.papers.some(p => p.id === pid));
const pm = pid => { for(const b of IDX.banks){ const p = b.papers.find(x=>x.id===pid); if(p) return Object.assign({bank:b},p); } return null; };
const durOf = pid => { const p = pm(pid); return (p && p.duration) || bankOf(pid).duration; };
const titleOf = pid => { const p = pm(pid); if(!p) return pid; if(!p.paper) return p.exam; return (p.bank.id==='mrcog'||p.bank.id==='mrcog2'||p.bank.id==='frca-primary'||p.bank.id==='frca-mcai') ? p.exam+' · '+p.paper : p.paper+' '+p.exam; };
function paperIds(b){ return b.papers.map(p=>p.id); }
const formatLine = pid => pm(pid).count+' questions · '+durOf(pid)+' minutes · '
  + (bankOf(pid).id==='mrcog2' ? '50 SBAs + 50 EMQs' : 'One best answer per question');

/* ---------- progress state ---------- */
const st = pid => S.p[pid];
const done = pid => !!(S.p[pid] && S.p[pid].end);
const answered = pid => (S.p[pid] ? S.p[pid].a.filter(a=>a>=0).length : 0);
const flagged = pid => (S.p[pid] ? S.p[pid].f.filter(Boolean).length : 0);
function score(pid){
  const s = S.p[pid], m = META[pid]; if(!s || !m) return 0;
  return m.questions.reduce((n,q,i)=> n + (q.a === s.a[i] ? 1 : 0), 0);
}
/* ---------- question order: one shuffle per attempt, fixed for that attempt ---------- */
const ordOf = pid => { const s = S.p[pid]; return (s && s.ord && s.ord.length) ? s.ord : null; };

/* one unit per question, or per EMQ set: a set's stems always move together */
function shuffleOrder(pid){
  const m = META[pid], qs = m.canon || m.questions, n = qs.length, ord = [];
  let run = [], kind = null;
  const flush = () => {
    for(let i=run.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); const t = run[i]; run[i] = run[j]; run[j] = t; }
    run.forEach(st=>{ const sn = qs[st].emq ? (qs[st].sn||1) : 1; for(let j=0;j<sn;j++) ord.push(st+j); });
    run = []; kind = null;
  };
  for(let i=0;i<n;i++){
    const q = qs[i];
    if(q.emq && q.si>0) continue;                 /* the later stems of a set travel with its first */
    const k = q.emq ? 'set' : 'sba';
    if(kind && k!==kind) flush();                 /* Section A stays SBAs, Section B stays EMQ sets */
    kind = k; run.push(i);
  }
  flush();
  return ord;
}

/* render the paper in this attempt's order; the stored answers are lined up with that order */
function applyOrd(pid){
  const m = META[pid]; if(!m) return;
  if(!m.canon) m.canon = m.questions;
  const canon = m.canon, n = canon.length, ord = ordOf(pid);
  if(!ord || ord.length !== n){ m.questions = canon; m.ordApplied = null; return; }
  if(m.ordApplied === ord) return;
  const out = [];
  let k = 0;
  while(k < n){
    const q = canon[ord[k]];
    if(q.emq){
      const sn = q.sn || 1;
      for(let j=0;j<sn && k+j<n;j++){ const c = Object.assign({}, canon[ord[k+j]]); c.si = j; c.sn = sn; out.push(c); }
      k += sn;
    } else { out.push(Object.assign({}, q)); k++; }
  }
  m.questions = out; m.ordApplied = ord;
}

function running(){ return Object.keys(S.p).find(pid => S.p[pid] && !S.p[pid].end) || null; }
function finishedIn(b){ return paperIds(b).filter(done); }
function tally(b){
  const ps = finishedIn(b); const qs = ps.reduce((n,pid)=> n + (pm(pid)?.count||100), 0);
  let r=0,e=0,u=0,f=0;
  ps.forEach(pid=>{ const s=S.p[pid], n=pm(pid).count, sc=score(pid);
    r+=sc; e+=answered(pid)-sc; u+=n-answered(pid); f+=flagged(pid); });
  return {n:ps.length, total:paperIds(b).length, r, e, u, f, qs};
}
function metaLoad(pid){
  if(META[pid]) return Promise.resolve(META[pid]);
  pendingPid = pid;
  const reg = S.reg || {};
  const q = '?cmd=paper&pid='+encodeURIComponent(pid)
    + '&name='+encodeURIComponent(reg.name||'')+'&phone='+encodeURIComponent(reg.phone||'');
  const t0 = performance.now();
  return fetch(ENDPOINT + q, {cache:'no-store'}).then(r=>r.text()).then(async txt=>{
    let box; try{ box = JSON.parse(txt); }catch(e){ throw {code:'server'}; }
    if(!box.ok) throw {code: box.error || 'server'};
    const bin = Uint8Array.from(atob(box.data), c=>c.charCodeAt(0));
    let json;
    if(box.enc === 'gzip'){
      if(typeof DecompressionStream === 'undefined') throw {code:'browser'};
      const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
      json = await new Response(stream).text();
    } else {
      json = new TextDecoder().decode(bin);
    }
    const m = JSON.parse(json);
    m.__ms = Math.round(performance.now()-t0);
    META[pid]=m; pendingPid=null; applyOrd(pid); return m;
  }).catch(err=>{ paperFail(pid, (err && err.code) || 'server'); throw err; });
}
var pendingPid = null;

/* a clear message instead of an empty screen when the paper cannot be loaded */
function paperFail(pid, code){
  const AR = {
    auth: 'اسمك أو رقم تليفونك مش مسجل عندنا. سجّل تاني بنفس الاسم والرقم اللي استخدمتهم في فورم التسجيل، وبعدها افتح الورقة.',
    rate: 'وصلت للحد الأقصى لعدد الأوراق. جرب تاني بكرة.',
    review_locked: 'النتايج والمذاكرة مقفولة مؤقتًا على الرقم ده. جرب تاني بعد ما القفل يخلص.',
    missing: 'الورقة دي مش متاحة دلوقتي. جرب ورقة تانية أو كلمنا.',
    browser: 'المتصفح قديم شوية ومش عارف يفتح الورقة. حدّث المتصفح أو افتح الموقع من كروم أو سفاري.',
    pid: 'حصل خطأ في اسم الورقة. ارجع للقائمة وجرب تاني.',
    server: 'السيرفر مش رادّ دلوقتي. الورقة مش ضايعة، جرب تاني بعد لحظات.'
  };
  const EN = {
    auth: 'Your name or phone is not on the registration list. Register again with the same name and phone you used in the sign-up form, then open the paper.',
    rate: 'You have reached the paper limit. Please try again tomorrow.',
    review_locked: 'Your results and review are locked on this number for now. Please try again after the lock ends.',
    missing: 'This paper is not available right now. Try another paper or contact us.',
    browser: 'This browser is too old to open the paper. Please update it or use Chrome or Safari.',
    pid: 'There was a problem with the paper name. Go back to the list and try again.',
    server: 'The server is not responding right now. Nothing is lost, try again in a moment.'
  };
  const ar = AR[code] || AR.server, en = EN[code] || EN.server;
  el('app').innerHTML = '<section class="card" style="margin-top:26px">'
    + '<h3>تعذر تحميل الورقة · Could not load the paper</h3>'
    + '<p class="sub" dir="rtl">'+ar+'</p>'
    + '<p class="sub" dir="ltr">'+en+'</p>'
    + '<div class="acts mt">'+btn('إعادة المحاولة · Retry','retryPaper()','primary')
    + btn('الرجوع للقائمة · Back to list','home()','quiet')+'</div></section>';
}

function retryPaper(){
  const pid = pendingPid || cur;
  if(!pid) return home();
  el('app').innerHTML = '<div class="loading">Loading paper…</div>';
  loadAll([pid]).then(()=>openPaper(pid)).catch(()=>{});
}
function loadAll(ids){ return Promise.all(ids.map(metaLoad)); }

/* ---------- chrome ---------- */
function nav(active, noChange){
  const b = BANK(S.bank), t = tally(b);
  const items = [['Exams','home()',null],['Progress','progress()',null],['Mistake Tracker','logView(2)',t.e],['Flagged Questions','logView(3)',t.f]];
  return '<nav class="links">'+items.map(([label,fn,badge],i)=>
    '<button class="'+(i===active?'active':'')+'" onclick="'+fn+'">'+label+(badge?'<span class="badge">'+badge+'</span>':'')+'</button>').join('')
    + (noChange ? '' : btn('Change specialty','changeSpecialty()','nav-change'))+'</nav>';
}
function theme(){
  /* header controls removed: always the light theme at the default text size */
  document.documentElement.classList.remove('dark');
  document.documentElement.style.removeProperty('--base');
  S.night = false;
  S.size = 16;
}
function scale(d){ S.size = Math.max(14, Math.min(21, S.size+d)); theme(); save(); }
function night(){ S.night = !S.night; theme(); save(); }

/* ---------- home ---------- */
let mockOpen = false;
function toggleMocks(){ mockOpen = !mockOpen; home(); }
function pickMock(i){ S.pick = i; mockOpen = false; save(); home(); }

function home(){
  closePop();
  if(expire()) return;
  if(!S.bankSelected) return bankChooser();
  const b = BANK(S.bank), t = tally(b), ids = paperIds(b);
  const run = running();
  const next = ids.find(pid => !done(pid)) || null;

  let hero;
  if(run && bankOf(run).id===b.id){
    const s = S.p[run], left = s.start + durOf(run)*60000 - Date.now();
    hero = '<section class="hero"><div><span class="label">In progress</span><h2>'+esc(titleOf(run))+'</h2>'
      + '<p>'+answered(run)+' answered · <b id="timer">'+clock(left)+'</b> left</p>'
      + btn('Resume paper'+arrow(),'openPaper(\''+run+'\')')+'</div></section>';
  } else if(next){
    hero = '<section class="hero"><div><span class="label">Up next</span><h2>'+esc(titleOf(next))+'</h2>'
      + '<p>'+formatLine(next)+'</p>'
      + btn('Start paper'+arrow(),'openPaper(\''+next+'\')')+'</div></section>';
  } else {
    hero = '<section class="hero"><div><span class="label">Series complete</span><h2>All papers submitted</h2>'
      + '<p>Review your scores and revisit the questions you missed.</p>'+btn('View progress'+arrow(),'progress()')+'</div></section>';
  }

  /* papers: one mock picked from a dropdown, then that mock's papers */
  const groups = b.groups;
  const pickDefault = () => {
    const ir = groups.findIndex(g => g.papers.indexOf(run) >= 0);
    if(ir >= 0) return ir;
    const iu = groups.findIndex(g => g.papers.some(pid => !done(pid)));
    return iu >= 0 ? iu : 0;
  };
  const pi = (typeof S.pick === 'number' && S.pick >= 0 && S.pick < groups.length) ? S.pick : pickDefault();
  const pg = groups[pi];
  const leftMin = pid => Math.max(1, Math.round((S.p[pid].start + durOf(pid)*60000 - Date.now())/60000));
  const pstate = pid => {
    const s = S.p[pid];
    if(!s) return 'Not started';
    if(!s.end) return 'Resume · ' + leftMin(pid) + ' min';
    return score(pid) + '%';
  };
  const gstate = g => {
    const ip = g.papers.find(pid => S.p[pid] && !S.p[pid].end);
    if(ip) return 'Paper ' + (g.papers.indexOf(ip)+1) + ' in progress';
    const dn = g.papers.filter(done);
    if(dn.length === g.papers.length) return 'Best ' + Math.max.apply(null, dn.map(score)) + '%';
    if(dn.length) return score(dn[0]) + '% · ' + (g.papers.length - dn.length) + ' left';
    return 'Not started';
  };
  const chev = up => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+(up?'m6 15 6-6 6 6':'m6 9 6 6 6-6')+'"/></svg>';
  let menu = '';
  if(mockOpen){
    menu = '<div style="position:absolute;left:0;right:0;top:calc(100% + 6px);background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:0 10px 24px #12242b26;z-index:20;max-height:min(58vh,340px);overflow:auto">'
      + groups.map((g,i)=>{
          const cur = i === pi;
          return '<div onclick="pickMock('+i+')" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;cursor:pointer;border-bottom:1px solid var(--line)'+(cur?';background:var(--soft)':'')+'">'
            + '<div><div style="font-weight:'+(cur?'700':'600')+'">'+esc(g.label)+'</div><div class="sub">'+esc(gstate(g))+'</div></div>'
            + (cur ? '<span style="color:var(--brand2);font-weight:700">✓</span>' : '') + '</div>';
        }).join('')
      + '<div class="sub" style="padding:10px 16px;text-align:center">All '+groups.length+' mocks</div></div>';
  }
  let dir = '<section class="card">'
    + '<div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">Papers</h2>'
    + '<button class="quiet mini" onclick="changeSpecialty()">Change specialty</button></div>'
    + '<p class="sub mb">Pick a mock, then a paper.</p>'
    + '<div style="position:relative">'
    + '<button class="full" style="justify-content:space-between;min-height:52px;font-size:1em" onclick="toggleMocks()"><span><strong>'+esc(pg.label)+'</strong> <span class="sub">· '+esc(gstate(pg))+'</span></span>'+chev(mockOpen)+'</button>'
    + menu
    + '</div>'
    + '<div style="display:grid;grid-template-columns:'+(pg.papers.length===1?'1fr':'1fr 1fr')+';gap:10px;margin-top:14px">'
    + pg.papers.map((pid,i)=>{
        const s = S.p[pid], d = done(pid);
        const label = b.groupCols[i] || ('Paper '+(i+1));
        const look = d ? 'color:var(--ok);background:var(--okbg);border-color:#126b5733' : '';
        return '<button class="'+(s && !d ? 'primary' : '')+'" style="min-height:52px;flex-direction:column;gap:2px;'+look+'" onclick="openPaper(\''+pid+'\')">'
          + '<span>'+esc(label)+'</span>'
          + '<span style="font-size:.76em;font-weight:'+((s&&!d)?'600':'400')+'">'+esc(pstate(pid))+'</span></button>';
      }).join('')
    + '</div>'
    + '<p class="sub" style="margin:14px 0 0">'+esc(b.tagline)+'</p>'
    + '</section>';

  const pct = t.total ? Math.round(t.n/t.total*100) : 0;
  const st = b.stats || {};
  const side = '<aside class="stack">'
    + '<section class="card"><h3>My progress</h3><div class="line my">'+ring(pct, pct+'%')+'<div><b>'+t.n+' of '+t.total+'</b><div class="sub">Papers submitted</div></div></div>'
    + row('Mean score', t.n ? (t.r/t.n).toFixed(1)+'%' : '—')+row('Incorrect answers', t.e)+row('Unanswered on submission', t.u)+'</section>'
    + '<section class="card"><h3>Inside each paper</h3>'
    + row('Syllabus topics', st.topics || (pm(ids[0]).topics||[]).length)
    + (st.easy ? row('Easy', st.easy)+row('Moderate', st.moderate)+row('Hard', st.hard) : '')
    + row('Questions', pm(ids[0]).count)+row('Time allowed', durOf(ids[0])+' min')
    + btn('Exam guide','guide()','full tint mt')+'</section>'
    + backup()+'</aside>';

  setView('home', nav(0, true) + '<div class="home-title"><div class="intro"><h1>Connect Academy exam simulator</h1><p class="sub">Timed practice papers with answers and explanations.</p></div></div>'
    + hero + '<div class="grid"><div class="stack">'+dir+'</div>'+side+'</div>');
  tick();
}
const arrow = ()=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';

function bankChooser(){
  const cards = IDX.banks.map(bk=>{
    const t = tally(bk);
    return '<button class="bankcard select-bank-card" data-select-bank="'+esc(bk.id)+'">'
      + '<b>'+esc(bk.name)+'</b><span>'+esc(bk.tagline)+'</span>'
      + '<span>'+t.n+' of '+t.total+' papers submitted'+(t.n?' · mean '+(t.r/t.n).toFixed(1)+'%':'')+'</span>'
      + '<span class="select-action">Open bank <span aria-hidden="true">→</span></span></button>';
  }).join('');
  setView('chooser','<section class="chooser-head"><span class="label">Exam simulator</span><h1>Choose your specialty</h1>'
    + '<p class="sub">Select a question bank to open its mock exams, progress and study tools.</p></section>'
    + '<div class="bankpick choose-banks">'+cards+'</div>');
  document.querySelectorAll('[data-select-bank]').forEach(card=>{
    card.addEventListener('click',()=>selectBank(card.dataset.selectBank));
  });
}
function selectBank(id){
  if(!BANK(id)) return;
  S.bank=id; S.bankSelected=true; save(); home();
}
function changeSpecialty(){
  S.bankSelected=false; save(); home();
}

function guide(){
  const b = BANK(S.bank);
  const diff = b.stats && b.stats.easy ? row('Easy', b.stats.easy)+row('Moderate', b.stats.moderate)+row('Hard', b.stats.hard) : '';
  modal('<div class="inner"><h2>Exam guide</h2>'
   + (b.id==='mrcog2'
       ? '<p>Each paper is '+pm(paperIds(b)[0]).count+' questions in '+durOf(paperIds(b)[0])+' minutes: Section A is 50 single-best-answer questions with five options, Section B is 50 extended-matching questions arranged in sets. A set shows one shared option list and one to three stems; you pick one option for every stem. Every correct answer earns one mark; incorrect and unanswered questions score zero.</p>'
       : '<p>Each paper is '+pm(paperIds(b)[0]).count+' single-best-answer questions with five options, in '+durOf(paperIds(b)[0])+' minutes. Every correct answer earns one mark; incorrect and unanswered questions score zero.</p>')
   + '<p>The timer keeps running if you leave a paper, and the paper submits itself when time runs out. Answers and explanations appear after submission.</p>'
   + (b.id==='mrcog2'
       ? '<p>In Section A use <b>A–E</b> to answer; in Section B tap a letter under each stem. <b>← →</b> moves between questions and sets, and <b>F</b> flags one.</p>'
       : '<p>Use <b>A–E</b> to answer, <b>← →</b> to move between questions, and <b>F</b> to flag one.</p>')
   + '<h3 class="mb">Inside each paper</h3>'+(b.stats? row('Syllabus topics', b.stats.topics):'')+diff
   + '<p class="sub" style="margin-top:14px">Practice material for revision. Topic labels and difficulty levels are study aids. There is no fixed pass mark here, and this simulator is not affiliated with the RCOG or the RCPCH.</p>'
   + btn('Close','closePop()','primary full')+'</div>');
}

/* ---------- registration gate ---------- */
function gateRequired(){ return !S.reg; }

function showGate(pid, then){
  gateFor = {pid: pid||null, then: then||null};
  const p = pid ? pm(pid) : null;
  modal('<div class="inner">'
   + '<div class="gate-ar"><h2>سجّل اسمك ورقم تليفونك</h2>'
   + '<p class="sub">قبل ما تبدأ الورقة الجديدة، اكتب اسمك ورقم تليفونك عشان نكمّل معاك.</p></div>'
   + '<form onsubmit="return submitGate(event)" novalidate>'
   + '<div class="field"><label for="g-name">الاسم / Name</label><input id="g-name" name="name" autocomplete="name" placeholder="اسمك بالكامل" value="'+(S.reg?esc(S.reg.name):'')+'"></div>'
   + '<div class="field"><label for="g-phone">رقم التليفون / Phone</label><input id="g-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="+201012345678" value="'+(S.reg?esc(S.reg.phone):'')+'"><div class="hint">اكتب رقمك بأي صيغة دولية، مثل +201012345678</div><div class="hint" dir="ltr" style="text-align:right">مصري: 010 · 011 · 012 · 015</div><div class="err" id="g-err" hidden></div></div>'
   + (p ? '<p class="sub">Next paper: <b>'+esc(titleOf(pid))+'</b></p>' : '')
   + '<div class="acts">'+(pid?btn('لاحقًا / Later','closePop()'):'')+btn('متابعة / Continue','','primary')+'</div>'
   + '</form></div>');
  const f = document.querySelector('#popup form');
  if(f){ f.querySelector('button.primary').type = 'submit'; const i = el('g-name'); if(i) i.focus(); }
}

function normPhone(v){
  return String(v||'').trim().replace(/[\s\-().]/g,'');   /* keep the number as typed, international form included */
}

function submitGate(ev){
  ev.preventDefault();
  const name = (el('g-name').value||'').trim().replace(/\s+/g,' ');
  const phone = normPhone(el('g-phone').value);
  const err = el('g-err');
  if(name.length < 3){ err.hidden = false; err.textContent = 'اكتب اسمك (٣ حروف على الأقل)'; el('g-name').focus(); return false; }
  if(!/^\+?\d{8,15}$/.test(phone)){ err.hidden = false; err.textContent = 'اكتب رقم صحيح: كود الدولة + الأرقام (٨ إلى ١٥ رقم)، مثل +201012345678'; el('g-phone').focus(); return false; }
  const first = Object.keys(S.p)[0];
  S.reg = {name, phone, at: Date.now(), sent: false,
           reached: gateFor && gateFor.pid ? gateFor.pid : first,
           papers: finishedIn(BANK(S.bank)).length};
  save();
  sendReg();
  closePop();
  const g = gateFor; gateFor = null;
  if(g && g.then) g.then();
  else if(g && g.pid) openPaper(g.pid);
  else if(view === 'summary' && cur) summary(cur);
  else home();
  return false;
}

function sendReg(){
  if(!S.reg || S.reg.sent) return;
  if(!window.ENDPOINT){ S.reg.pending = true; save(); return; }
  const body = new URLSearchParams({
    name: S.reg.name, phone: S.reg.phone, at: new Date(S.reg.at).toISOString(),
    reached: S.reg.reached || '', papers: String(S.reg.papers || 0),
    bank: BANK(S.bank).name, page: location.href
  });
  fetch(window.ENDPOINT, {method:'POST', mode:'no-cors', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body: body})
    .then(()=>{ S.reg.sent = true; S.reg.pending = false; save(); })
    .catch(()=>{ S.reg.pending = true; save(); });
}

/* ---------- per-question reports ---------- */
function reportOpen(){
  const pid = cur, i = pos, q = META[pid] ? META[pid].questions[i] : null;
  if(!q) return;
  const span = (q.emq && q.sn > 1) ? (i + 1) + '–' + (i + q.sn) : String(i + 1);
  const seen = (S.rq || []).some(r => r.pid === pid && r.qno === i + 1);
  modal('<div class="inner">'
   + '<h2>بلّغ عن مشكلة في السؤال</h2>'
   + '<p class="sub">Report a problem with this question</p>'
   + '<p class="sub rep-ctx">' + esc(titleOf(pid)) + ' · ' + (q.emq && q.sn > 1 ? 'Questions ' : 'Question ') + span + '</p>'
   + '<form onsubmit="return submitReport(event)">'
   + '<div class="field"><label for="r-why">المشكلة / What is wrong?</label>'
   + '<textarea id="r-why" rows="4" dir="auto" placeholder="اكتب المشكلة بالعربي أو الإنجليزي — مثال: الإجابة الصحيحة غلط، السؤال ناقص، الشرح مش واضح"></textarea>'
   + '<div class="hint">مثال: answer is wrong · question is incomplete · explanation is unclear</div>'
   + '<div class="err" id="r-err" hidden></div></div>'
   + '<div class="acts">' + btn('إلغاء / Cancel', 'closePop()') + '<button class="primary" type="submit">إرسال / Send</button></div>'
   + '</form>'
   + (seen ? '<p class="sub rep-sent">سبق إنك بلّغت عن السؤال ده — تقدر تبعت تاني لو فيه حاجة تانية.</p>' : '')
   + '</div>');
  setTimeout(() => { const t = el('r-why'); if(t) t.focus(); }, 60);
}

function submitReport(ev){
  ev.preventDefault();
  const t = el('r-why'), err = el('r-err');
  const why = (t.value || '').trim().replace(/\s+/g, ' ');
  if(why.length < 4){ err.hidden = false; err.textContent = 'اكتب سبب البلاغ (٤ حروف على الأقل) / Please describe the problem'; t.focus(); return false; }
  const pid = cur, i = pos, q = META[pid].questions[i];
  const entry = {
    pid: pid, qno: i + 1, topic: q.t || '', stem: String(q.q || '').slice(0, 300),
    why: why.slice(0, 1000), at: new Date().toISOString(), sent: false,
    bank: BANK(S.bank).name, paper: titleOf(pid),
    name: (S.reg && S.reg.name) || S.cardName || '',
    phone: (S.reg && S.reg.phone) || '',
    lang: /[\u0600-\u06FF]/.test(why) ? 'ar' : 'en',
    page: location.href
  };
  S.rq = S.rq || [];
  S.rq.push(entry);
  save();
  closePop();
  sendReport(entry);
  modal('<div class="inner"><h2>تم إرسال البلاغ — شكرًا لك</h2><p class="sub">Report sent. Thanks — the team will check this question.</p>'
   + btn('تمام / Close', 'closePop()', 'primary full') + '</div>');
  return false;
}

function sendReport(r){
  if(!window.ENDPOINT || !r || r.sent) return;
  const body = new URLSearchParams({
    type: 'report', name: r.name, phone: r.phone, bank: r.bank, paper: r.paper,
    pid: r.pid, qno: String(r.qno), topic: r.topic, stem: r.stem,
    reason: r.why, lang: r.lang, at: r.at, page: r.page
  });
  fetch(window.ENDPOINT, {method:'POST', mode:'no-cors', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body: body})
    .then(() => { r.sent = true; save(); })
    .catch(() => {});
}

function flushReports(){
  if(!window.ENDPOINT || !S.rq) return;
  S.rq.filter(r => !r.sent).forEach(sendReport);
}
window.addEventListener('online', flushReports);
document.addEventListener('visibilitychange', () => { if(!document.hidden) flushReports(); });

/* ---------- opening and running a paper ---------- */
function openPaper(pid, redo=false){
  if(done(pid) && !redo){ loadAll([pid]).then(()=>summary(pid)).catch(()=>{}); return; }
  if(S.p[pid] && !S.p[pid].end){
    cur = pid; pos = Math.min(Math.max(0, S.p[pid].at || 0), pm(pid).count-1);
    return loadAll([pid]).then(()=>exam()).catch(()=>{});
  }
  if(gateRequired()) return showGate(pid);
  const run = running();
  if(run) return modal('<div class="inner"><h2>Another paper is in progress</h2><p>Finish '+esc(titleOf(run))+' before starting a new paper. Its timer is still running.</p>'
    + '<div class="acts">'+btn('Close','closePop()')+btn('Resume','closePop();openPaper(\''+run+'\')','primary')+'</div></div>');
  const b = bankOf(pid), n = pm(pid).count;
  modal('<div class="inner"><span class="label">'+esc(b.name)+'</span><h2>'+esc(titleOf(pid))+'</h2>'
   + '<p>'+formatLine(pid)+'</p>'
   + '<p>The timer runs continuously, including while the page is closed. At zero, your saved answers are submitted automatically.</p>'
   + (redo ? '<p class="note">Retaking replaces your answers and flags for this paper. Your previous score stays in your history.</p>' : '')
   + '<div class="acts">'+btn('Cancel','closePop()')+btn('Begin paper','start(\''+pid+'\')','primary')+'</div></div>');
}

function start(pid){
  closePop();
  if(running()) return home();
  loadAll([pid]).then(()=>{
    cur = pid; pos = 0;
    S.p[pid] = {a: new Array(pm(pid).count).fill(-1), f: new Array(pm(pid).count).fill(false), at:0, start: Date.now(), end:0, ord: shuffleOrder(pid)};
    save(); applyOrd(pid); exam();
  }).catch(()=>{});
}

function expire(){
  const run = running();
  if(run && S.p[run].start + durOf(run)*60000 <= Date.now()){ finish(run, true); return true; }
  return false;
}

function tick(){
  if(expire()) return;
  const run = running(), t = el('timer');
  if(run && t){
    const left = S.p[run].start + durOf(run)*60000 - Date.now();
    t.textContent = clock(left);
    const c = t.closest('.clock'); if(c) c.classList.toggle('late', left < 600000);
  }
}

function finish(pid, auto=false){
  if(done(pid) || !S.p[pid]) return;
  closePop();
  const s = S.p[pid];
  s.end = Math.min(Date.now(), s.start + durOf(pid)*60000);
  s.auto = auto || s.end >= s.start + durOf(pid)*60000;
  S.hist.push({p: pid, at: s.end, score: score(pid), spent: s.end - s.start, n: pm(pid).count});
  save();
  sendResult(pid);
  loadAll([pid]).then(()=>summary(pid));
}

function confirmEnd(){
  if(expire()) return;
  const n = pm(cur).count, a = answered(cur), f = flagged(cur);
  modal('<div class="inner"><h2>Submit this paper?</h2><p class="sub">'+esc(titleOf(cur))+'</p>'
   + row('Answered', a+' / '+n)+row('Unanswered', n-a)+row('Flagged', f)
   + '<p class="mt">Once submitted, your answers are final. Unanswered questions score zero.</p>'
   + '<div class="acts">'+btn('Keep working','closePop()')+btn('Submit paper','finish(\''+cur+'\')','primary')+'</div></div>');
}

/* ---------- exam screen ---------- */
function media(q){
  if(q.tab){
    return '<table class="tbl">'+q.tab.map((r,i)=>'<tr>'+r.map(c=> (i===0 ? '<th>'+txt(c)+'</th>' : '<td>'+txt(c)+'</td>')).join('')+'</tr>').join('')+'</table>';
  }
  if(q.fig) return '<img class="fig" src="figures/'+encodeURIComponent(q.fig)+'" alt="Figure for this question" loading="lazy">';
  if(q.hasImageMissing) return '<div class="fig missing">This question in the original bank shows a figure that is not included in this bank. Answer from the text.</div>';
  return '';
}

function stem(q, a, review, wm){
  const opts = q.o.map((opt,k)=>{
    let cls = review ? (k===q.a ? 'right' : (k===a ? 'wrong' : '')) : (k===a ? 'picked' : '');
    const tag = review ? 'div' : 'button';
    const attrs = review ? '' : ' aria-pressed="'+(k===a)+'" onclick="choose('+k+')"';
    return '<'+tag+' class="option '+cls+'"'+attrs+'>'+(review ? '<span class="letter">'+AB[k]+'</span>' : '<span class="rad" aria-hidden="true"></span>')+'<div>'+txt(opt)+'</div>'
      + (review && k===q.a ? '<b class="end">✓</b>' : '')+'</'+tag+'>';
  }).join('');
  return '<div class="stem">'+txt(q.q)+'</div>'+media(q)+(wm||'')+'<div class="options" role="group">'+opts+'</div>';
}

/* ---------- EMQ sets: one shared option list, one to three stems ---------- */
function setStart(i){ const qs = META[cur].questions; return (qs[i] && qs[i].emq) ? i - (qs[i].si||0) : i; }
function setLen(i){ const qs = META[cur].questions, st = setStart(i); return (qs[st] && qs[st].emq) ? (qs[st].sn||1) : 1; }
function setAnswered(i){
  const s = S.p[cur], st = setStart(i), n = setLen(i);
  for(let j=0;j<n;j++){ if(s.a[st+j] >= 0) return true; }
  return false;
}
function pick(i, k){ if(expire() || view!=='exam') return; S.p[cur].a[i] = k; save(); exam(); }
function clearSet(i){
  if(expire()) return;
  const s = S.p[cur], st = setStart(i), n = setLen(i);
  for(let j=0;j<n;j++) s.a[st+j] = -1;
  save(); exam();
}

function emqHead(q0, n){
  return '<div class="emqhead"><span class="pill">EMQ · shared option list</span><span class="sub">'+esc(q0.t||'')+'</span></div>'
    + '<p class="emqlead">'+(n>1
        ? 'Choose one option for each of the '+n+' stems below. The same list applies to all of them.'
        : 'Choose one option from the list for the stem below.')+'</p>';
}

function emqExam(i){
  const qs = META[cur].questions, s = S.p[cur], st = setStart(i), n = setLen(i), q0 = qs[st];
  const opts = q0.o.map((o,k)=>'<li class="emqopt"><span class="letter">'+LET[k]+'</span><div>'+txt(o)+'</div></li>').join('');
  const stems = qs.slice(st, st+n).map((q,j)=>{
    const ii = st+j, a = s.a[ii];
    const picks = q0.o.map((o,k)=>'<button class="pick'+(k===a?' on':'')+'" aria-pressed="'+(k===a)+'" aria-label="Stem '+(j+1)+', option '+LET[k]+'" onclick="pick('+ii+','+k+')">'+LET[k]+'</button>').join('');
    return '<div class="emqstem'+(a>=0?' done':'')+'"><div class="emqtext"><b>S'+(j+1)+'</b><div>'+txt(q.q)+'</div></div>'
      + media(q)
      + '<div class="picks" role="group" aria-label="Answer for stem '+(j+1)+'">'+picks+'</div></div>';
  }).join('');
  return '<div class="emq">'+emqHead(q0, n)+'<ol class="emqlist">'+opts+'</ol>'+stems+'</div>';
}

function emqReview(i){
  const qs = META[cur].questions, s = S.p[cur], st = setStart(i), n = setLen(i), q0 = qs[st];
  const used = {}; qs.slice(st, st+n).forEach(q=>{ used[q.a] = (used[q.a]||0)+1; });
  const opts = q0.o.map((o,k)=>'<li class="emqopt'+(used[k]?' right':'')+'"><span class="letter">'+LET[k]+'</span><div>'+txt(o)+'</div>'+(used[k]?'<b class="end">✓</b>':'')+'</li>').join('');
  let right = 0;
  const stems = qs.slice(st, st+n).map((q,j)=>{
    const ii = st+j, a = s.a[ii], ok = q.a === a; if(ok) right++;
    const marks = q0.o.map((o,k)=>{
      let cls = ''; if(k===q.a) cls = 'right'; else if(k===a) cls = 'wrong';
      return '<span class="pick mark '+cls+'">'+LET[k]+'</span>';
    }).join('');
    return '<div class="emqstem"><div class="emqtext"><b>S'+(j+1)+'</b><div>'+txt(q.q)+'</div></div>'
      + media(q)
      + '<div class="picks">'+marks+'</div>'
      + '<div class="verdict '+(ok?'good':'bad')+'">'+(ok ? 'Correct' : 'Your answer: '+(a<0?'none':LET[a]+') '+txt(q0.o[a])))+' · correct: '+LET[q.a]+') '+txt(q0.o[q.a])+'</div></div>';
  }).join('');
  const ex = q0.xh ? '<div class="exhtml">'+q0.xh+'</div>' : (q0.x ? '<p>'+txt(q0.x)+'</p>' : '');
  return '<div class="emq">'+emqHead(q0, n)+'<div class="emqscore"><b>'+right+' / '+n+'</b> stems correct</div>'
    + '<ol class="emqlist">'+opts+'</ol>'+stems
    + (ex ? '<div class="explain"><div class="verdict">Explanation for this set</div>'+ex+'</div>' : '')+'</div>';
}

function mapHTML(rev){
  const s = S.p[cur], n = pm(cur).count;
  return '<h3>Question navigator</h3><p class="sub mb">'+answered(cur)+' answered · '+(n-answered(cur))+' blank · '+flagged(cur)+' flagged</p>'
   + '<div class="qgrid">'+s.a.map((a,i)=>{
      let cls = rev ? (a===META[cur].questions[i].a ? 'done' : a>=0 ? 'fail' : 'blank') : (a>=0 ? 'filled' : '');
      if(s.f[i]) cls += ' marked';
      if(!rev && pos===i) cls += ' current';
      const label = rev ? (a===META[cur].questions[i].a ? 'correct' : a<0 ? 'blank' : 'incorrect') : (a>=0 ? 'answered' : 'blank');
      const fn = rev ? 'reviewPaper(\''+cur+'\',\'all\',-1,'+i+')' : 'go('+i+')';
      return '<button class="'+cls+'" aria-label="Question '+(i+1)+', '+label+'" onclick="'+fn+'">'+(i+1)+'</button>';
    }).join('')+'</div>'
   + '<p class="sub mt">'+(rev ? 'Green marks correct answers, red marks errors.' : 'Gold corners mark flagged questions.')+'</p>'
   + (rev ? '' : '<div class="acts mt">'+btn('Next blank','seek(false)','tint mini',answered(cur)===n)+btn('Next flagged','seek(true)','tint mini',!flagged(cur))+'</div>');
}

function showMap(){ modal('<div class="inner">'+mapHTML(view==='review')+btn('Close','closePop()','full mt')+'</div>'); }

const BACKSVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4m7-7-7 7 7 7"/></svg>';
function flagSVG(on){
  return '<svg class="ico" viewBox="0 0 24 24" fill="'+(on?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4m0 0h11l-1.7 4L16 12H5"/></svg>';
}

function showNav(){
  const n = pm(cur).count, s = S.p[cur], ans = answered(cur), fl = flagged(cur);
  let g = '';
  for(let i=0;i<n;i++){
    let cls = s.a[i] >= 0 ? 'ans' : '';
    if(s.f[i]) cls += ' fl';
    if(i === pos) cls += ' cur';
    const lab = (s.a[i] >= 0 ? 'answered' : 'not answered') + (s.f[i] ? ', flagged' : '') + (i === pos ? ', current' : '');
    g += '<button class="'+cls+'" aria-label="Question '+(i+1)+', '+lab+'" onclick="go('+i+')">'+(i+1)+'</button>';
  }
  modal('<div class="inner">'
    + '<div class="navhead"><h3>Question navigator</h3><button class="navclose" onclick="closePop()">Close</button></div>'
    + '<div class="navleg"><span><i class="dot"></i>Answered</span><span><i class="ring"></i>Not answered</span><span><i class="fg">⚑</i>Flagged</span><span><i class="cursw"></i>Current</span></div>'
    + '<div class="navgrid"><div class="qgrid nav5">'+g+'</div></div>'
    + '<p class="sub mt">'+ans+' answered · '+(n-ans)+' blank · '+fl+' flagged</p>'
    + '</div>', 'navdlg');
  const dv = el('popup'); dv.setAttribute('tabindex','-1'); dv.focus();
}

function exam(){
  if(expire()) return;
  const b = bankOf(cur), n = pm(cur).count, s = S.p[cur], qs = META[cur].questions;
  pos = setStart(pos);
  const q = qs[pos], a = s.a[pos], span = q.emq ? (q.sn||1) : 1;
  s.at = pos; save();
  const ans = answered(cur), pct = Math.round(ans / n * 100), on = !!s.f[pos];
  const lab = (q.emq && span > 1) ? 'Questions '+(pos+1)+'–'+(pos+span) : 'Question '+(pos+1);
  const top = '<div class="exbar">'
    + '<button class="xback" onclick="exitExam()" aria-label="Back to the paper directory" title="Back to the directory">'+BACKSVG+'</button>'
    + '<b class="xtitle">'+esc(titleOf(cur))+'</b>'
    + '<span class="clock xclock" role="timer"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg><span id="timer"></span></span>'
    + '<button class="xflag'+(on?' on':'')+'" onclick="toggleFlag()" aria-pressed="'+on+'" aria-label="'+(on?'Remove flag from this question':'Flag this question for review')+'">'+flagSVG(on)+'<span>Flag</span></button>'
    + '</div>'
    + '<div class="xbar"><i style="width:'+pct+'%"></i></div>'
    + '<button class="xmeta" onclick="showNav()" aria-label="Open the question navigator, '+ans+' of '+n+' answered">'
    + '<span>'+lab+' of '+n+'</span>'
    + '<span>'+pct+'% complete <svg class="ico chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></span>'
    + '</button>';
  const card = '<section class="card xcard">'
    + wmMark('')
    + (q.emq ? emqExam(pos) : stem(q, a, false, wmMark('mid')))
    + wmMark('low') + wmTrace()
    + '<div class="reportline">'+btn('⚠ بلّغ عن مشكلة في السؤال · Report a problem','reportOpen()','reportbtn')+'</div>'
    + '</section>';
  const foot = '<div class="xfoot">'
    + btn('← Previous','go('+(pos-1)+')','xprev',pos===0)
    + (q.emq && span > 1 ? btn('Clear','clearSet('+pos+')','xclear', !setAnswered(pos)) : btn('Clear','choose(-1)','xclear',a<0))
    + btn('Next '+arrow(),'go('+(pos+span)+')','xnext', pos+span>=n)
    + btn('Submit','confirmEnd()','xsub')
    + '</div>';
  const aside = '<aside class="stack exammap"><section class="card">'+mapHTML(false)+'</section>'
    + '<p class="sub">A–E to answer · ← → to move · F to flag<br>'+durOf(cur)+' minute paper · the timer keeps running if you leave.</p></aside>';
  setView('exam', top+'<div class="grid">'+card+aside+'</div>'+foot, false);
  tick();
}

function go(i){ const n = pm(cur).count; if(i>=0 && i<n){ closePop(); pos = i; exam(); } }
function seek(flag){ const n = pm(cur).count, s = S.p[cur]; for(let j=1;j<=n;j++){ const i=(pos+j)%n; if(flag ? s.f[i] : s.a[i]<0) return go(i); } }
function choose(a){ if(expire() || view!=='exam') return; S.p[cur].a[pos] = a; save(); exam(); }
function toggleFlag(){
  if(expire()) return;
  const s = S.p[cur]; s.f[pos] = !s.f[pos]; save();
  if(view==='exam') exam(); else drawReview(false);
}
function exitExam(){
  modal('<div class="inner"><h2>Return to the directory?</h2><p>Your answers are saved. The timer keeps running and the paper submits itself when time runs out.</p>'
   + '<div class="acts">'+btn('Stay here','closePop()')+btn('Return to directory','closePop();home()','primary')+'</div></div>');
}

/* ---------- results ---------- */
function accuracy(ids, fn){
  const b = BANK(S.bank), topics = [];
  ids.forEach(pid => (META[pid]?META[pid].topics:pm(pid).topics||[]).forEach(t=>{ if(!topics.includes(t)) topics.push(t); }));
  const rows = topics.map(t=>{
    let n=0, r=0;
    ids.forEach(pid=>{
      const qs = META[pid] ? META[pid].questions : [];
      qs.forEach((q,i)=>{ if(q.t===t){ n++; if(S.p[pid] && q.a===S.p[pid].a[i]) r++; } });
    });
    return {t, n, r};
  }).filter(x=>x.n).sort((a,b2)=> a.r/a.n - b2.r/b2.n);
  const band = p => p < 50 ? 'var(--bad)' : (p < 70 ? 'var(--warn)' : 'var(--ok)');
  const CLIN = /clinical|data|epidem|statist|endocrin|management|diagnos|therap|obstet|gynaec|urogyn|surg|medicine|paediat|psych|ophthal|fetal|pre-natal|family planning/i;
  const buckets = [[], []];
  rows.forEach(x => buckets[CLIN.test(x.t) ? 1 : 0].push(x));
  const ring = p => {
    const C = 2 * Math.PI * 15;
    const on = (p / 100 * C).toFixed(1);
    return '<svg width="38" height="38" viewBox="0 0 38 38" style="flex:0 0 38px" aria-hidden="true">'
      + '<circle cx="19" cy="19" r="15" fill="none" stroke="var(--soft)" stroke-width="4"/>'
      + '<circle cx="19" cy="19" r="15" fill="none" stroke="' + band(p) + '" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + on + ' ' + C.toFixed(1) + '" transform="rotate(-90 19 19)"/>'
      + '<text x="19" y="19" text-anchor="middle" dominant-baseline="central" font-size="11" font-weight="700" fill="var(--ink)">' + p + '</' + 'text></svg>';
  };
  const tile = ({t, n, r}) => {
    const p = Math.round(r / n * 100);
    return '<button onclick="' + fn(t) + '" style="border:1px solid var(--line);border-radius:var(--r);padding:9px;background:var(--panel);display:flex;align-items:center;gap:9px;text-align:left;min-height:0;cursor:pointer">'
      + ring(p)
      + '<span style="min-width:0"><span style="display:block;font-weight:650;font-size:.8em;line-height:1.2;color:var(--ink)">' + txt(t) + '</' + 'span>'
      + '<span class="sub" style="font-size:.7em">' + r + ' of ' + n + '</' + 'span></span></button>';
  };
  let out = '<section class="card"><div class="row" style="justify-content:space-between;align-items:baseline"><h2 style="margin:0">Your subjects</' + 'h2><span class="sub">' + rows.length + ' topics</span></div>'
    + '<p class="sub mb">Tap a subject to review its questions. Blanks count as wrong.</' + 'p>';
  ['Basic sciences', 'Clinical and data'].forEach((head, gi) => {
    const g = buckets[gi];
    if (!g.length) return;
    if (buckets[0].length && buckets[1].length) out += '<h3 style="margin:14px 0 8px;font-size:.72em;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">' + head + '</' + 'h3>';
    out += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' + g.map(tile).join('') + '</div>';
  });
  return out + '</section>';
}

/* ---------- fellowship ad on the result screen ---------- */
const FELLOW_VIDEO = {
  'mrcp1': 'https://youtu.be/ercqTGoG9aI?t=34',
  'mrcpch': 'https://youtu.be/KW5lRXLs2l8?t=23',
  'mrcog': 'https://youtu.be/r8HxYWfTXqw?t=14',
  'mrcog2': 'https://youtu.be/Yzb7pmgdXSE',
  'mrcem': 'https://youtu.be/4sjUyq-AIRU?t=17',
  'frca-primary': 'https://youtu.be/HGFkQ-95MxE?t=18',
  'frca-mcai': 'https://youtu.be/HGFkQ-95MxE?t=18'
};
const WHATSAPP_NUMBER = '971522310644';
const CONNECT_FACEBOOK = 'https://www.facebook.com/Connectacademy1/';

function whatsappURL(pid){
  const b = bankOf(pid);
  const msg = 'From Mock Website — ' + b.name;
  return 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(msg);
}

function trackClick(which, pid, url){
  if(!window.ENDPOINT) return;
  const b = bankOf(pid);
  const body = new URLSearchParams({
    type: 'click',
    name: (S.reg && S.reg.name) || S.cardName || '',
    phone: (S.reg && S.reg.phone) || '',
    bank: b ? b.name : '', paper: titleOf(pid), pid: pid,
    button: which, page: location.href, target: String(url || '').slice(0, 300),
    at: new Date().toISOString()
  });
  try{
    fetch(window.ENDPOINT, {method:'POST', mode:'no-cors', keepalive:true, headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'}, body: body}).catch(()=>{});
  }catch(e){}
}

function fellowAd(pid){
  const b = bankOf(pid), vid = FELLOW_VIDEO[b.id], wa = whatsappURL(pid);
  const play = '<svg class="fellow-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" opacity=".18"/><path d="M9.6 7.8v8.4l7.2-4.2-7.2-4.2Z" fill="currentColor"/></svg>';
  return '<section class="fellow-ad" lang="ar" dir="rtl" aria-label="الزمالة مع Connect Academy">'
   + '<p class="fellow-head">كل سؤال غلط هنا فرصة تصلح قبل الامتحان — Connect Academy معاك من أول خطوة.</p>'
   + '<div class="fellow-actions">'
   + (vid ? '<a class="fellow-btn video" href="' + vid + '" target="_blank" rel="noopener noreferrer" onclick="trackClick(\'video\',\'' + pid + '\',this.href)">'
        + play + '<span class="fellow-txt"><b>طريقك للنجاح يبدأ من هنا</b><small>فيديو قصير عن التخصص</small></span></a>' : '')
   + '<a class="fellow-btn wa" href="' + wa + '" target="_blank" rel="noopener noreferrer" onclick="trackClick(\'whatsapp\',\'' + pid + '\',this.href)">'
   + '<span class="fellow-txt"><b>ابدأ الآن</b><small>طريق الزمالة</small></span></a>'
   + '</div>'
   + '<a class="fellow-follow" href="' + CONNECT_FACEBOOK + '" target="_blank" rel="noopener noreferrer">تابعنا لكل جديد</a>'
   + '</section>';
}


function paperHist(pid){
  return (S.hist || []).filter(x => x.p === pid).sort((a,b) => a.at - b.at);
}

function compareHTML(pid){
  const n = pm(pid).count, h = paperHist(pid);
  const pct = x => Math.round(x / n * 100);
  if(h.length < 2){
    return '<section class="card"><span class="label">Comparison</span>'
      + '<p style="margin:10px 0 0">First attempt on this paper &middot; <b>' + pct(score(pid)) + '%</b></p>'
      + '<p class="sub" style="margin:6px 0 0">Take it again and you will see how you move.</p></section>';
  }
  const now = h[h.length-1], prev = h[h.length-2];
  const np = pct(now.score), pp = pct(prev.score), d = np - pp;
  const when = new Date(prev.at).toLocaleDateString('en-GB', {day:'numeric', month:'short'}) + ', '
    + new Date(prev.at).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
  const best = pct(h.reduce((m,x) => Math.max(m, x.score), 0));
  return '<section class="card"><span class="label">Comparison</span>'
    + '<div class="row" style="justify-content:space-between;align-items:baseline;margin-top:10px"><span>This attempt</span><b style="font-size:1.2em">' + np + '%</b></div>'
    + '<div class="row" style="justify-content:space-between;align-items:baseline;margin-top:6px;color:var(--mut)"><span>Last attempt &middot; ' + when + '</span><b>' + pp + '%</b></div>'
    + '<div style="height:1px;background:var(--line);margin:12px 0"></div>'
    + '<p class="sub" style="margin:0">' + (d === 0 ? 'Same as your last attempt on this paper.' : Math.abs(d) + ' points ' + (d > 0 ? 'above' : 'below') + ' your last attempt on this paper.') + ' Your best is ' + best + '%.</p></section>';
}

function revisionHTML(pid){
  const qs = META[pid] ? META[pid].questions : [], s = S.p[pid], map = {};
  qs.forEach((q,i) => {
    if(!q.t) return;
    const b = map[q.t] || (map[q.t] = {n:0, r:0});
    b.n++; if(s && q.a === s.a[i]) b.r++;
  });
  const rows = Object.keys(map).map(t => ({t: t, n: map[t].n, miss: map[t].n - map[t].r, p: Math.round(map[t].r / map[t].n * 100)}))
    .filter(x => x.n).sort((a,b) => a.p - b.p || b.miss - a.miss || a.t.localeCompare(b.t)).slice(0, 2);
  if(!rows.length) return '';
  const band = p => p < 50 ? 'var(--bad)' : (p < 70 ? 'var(--warn)' : 'var(--ok)');
  const bars = rows.map(x => '<div class="row" style="justify-content:space-between;align-items:baseline;margin-top:12px"><span>' + txt(x.t) + '</span><b class="sub">' + x.p + '%</b></div>'
    + '<div class="track" style="margin:6px 0 0"><i style="width:' + x.p + '%;background:' + band(x.p) + '"></i></div>').join('');
  return '<section class="card"><span class="label">Recommended revision</span>'
    + '<p style="margin:8px 0 0">Focus on ' + (rows.length > 1 ? 'these two topics' : 'this topic') + ' before your next mock exam.</p>'
    + bars
    + '<div class="mt">' + btn('Review these topics', 'reviewPaper(\'' + pid + '\',\'miss\',' + JSON.stringify(rows.map(x => x.t)) + ')', 'full') + '</div></section>';
}

function summary(pid){
  closePop(); cur = pid;
  const b = bankOf(pid), s = S.p[pid], n = pm(pid).count, v = score(pid);
  const grp = b.groups.find(g=>g.papers.includes(pid)) || {papers:[pid]};
  const other = grp.papers.find(p=>p!==pid);
  const both = grp.papers.every(done);
  const tot = both ? grp.papers.reduce((x,p)=>x+score(p),0) : 0;
  const totN = grp.papers.reduce((x,p)=>x+pm(p).count,0);

  const head = '<div class="intro row" style="justify-content:space-between"><div><span class="label">'+(s.auto?'Time expired · auto-submitted':'Paper submitted')+'</span><h1>'+esc(titleOf(pid))+'</h1></div>'
    + btn('Retake paper','openPaper(\''+pid+'\',true)')+'</div>';

  const main = '<section class="card"><div class="line mb">'+ring(Math.round(v/n*100), Math.round(v/n*100)+'%')
    + '<div><h2 style="margin-bottom:2px">'+v+' / '+n+'</h2><p class="sub">Time used '+clock(s.end-s.start)+'</p></div></div>'
    + row('Correct', v)+row('Incorrect', answered(pid)-v)+row('Unanswered', n-answered(pid))+row('Flagged', flagged(pid))
    + '<div class="acts mt">'+btn('Review all','reviewPaper(\''+pid+'\')','primary')
    + btn('Errors & blanks','reviewPaper(\''+pid+'\',\'miss\')','',v===n)
    + btn('Flagged','reviewPaper(\''+pid+'\',\'flags\')','',flagged(pid)===0)
    + btn('Share your result','shareResult(\''+pid+'\')','')+'</div></section>';

  const combined = '<section class="card"><span class="label">'+esc(grp.label)+' · Combined</span>'
    + '<h2>'+(both ? tot+' / '+totN+' · '+(tot/totN*100).toFixed(1)+'%' : 'One paper left')+'</h2>'
    + '<div class="mt">'+track((grp.papers.reduce((x,p)=>x+(done(p)?score(p):0),0))/totN*100)+'</div>'
    + '<div class="mt">'+grp.papers.map(p=>row(pm(p).paper || pm(p).exam, done(p) ? score(p)+' / '+pm(p).count : 'Pending')).join('')+'</div>'
    + (other ? btn((both?'View ':(S.p[other]?'Resume ':'Start '))+ (pm(other).paper||pm(other).exam) +' '+arrow(), 'openPaper(\''+other+'\')','full mt '+(both?'tint':'primary')) : '')
    + '</section>';

  const aside = '<aside class="stack">'+combined+btn('← Exam directory','home()')+backup()+'</aside>';
  setView('summary', nav(0)+head+'<div class="grid"><div class="stack">'+main+compareHTML(pid)+revisionHTML(pid)+fellowAd(pid)+accuracy([pid], t=>"reviewPaper('"+pid+"','all',"+JSON.stringify(t)+")")+'</div>'+aside+'</div>');
}

/* ---------- review ---------- */
function reviewPaper(pid, f='all', t=-1, at=0){
  closePop(); kind='paper'; cur=pid; filter=f; topic=t;
  loadAll([pid]).then(()=>refresh(at));
}
function logView(k, t=-1){
  closePop();
  const b = BANK(S.bank), ids = finishedIn(b);
  kind = ['series','errors','flags'][k-1] || 'errors';
  filter = k===2 ? 'wrong' : k===3 ? 'flags' : 'all';
  topic = t;
  if(!ids.length) return setView('review', nav(k)+'<section class="card"><h3>Nothing submitted yet</h3><p class="sub mt">Submit a paper and its answers appear here.</p>'+btn('Choose a paper','home()','mt')+'</section>');
  loadAll(ids).then(()=>refresh());
}
function setTopic(v){
  if(v === '__multi'){ refresh(); return; }
  topic = (v === '-1') ? -1 : v;
  refresh();
}
function refresh(at=0){
  const b = BANK(S.bank);
  const ids = kind==='paper' ? [cur] : finishedIn(b);
  const hit = (q, a, f) => {
    const ok = q.a === a;
    if(topic!==-1 && !(Array.isArray(topic) ? topic.indexOf(q.t)>=0 : topic===q.t)) return false;
    return filter==='all' || filter==='wrong' && a>=0 && !ok || filter==='miss' && !ok || filter==='blank' && a<0
        || filter==='flags' && f || filter==='correct' && ok;
  };
  list = [];
  ids.forEach(pid=>{
    const qs = META[pid] ? META[pid].questions : [];
    const s = S.p[pid]; if(!s) return;
    qs.forEach((q,i)=>{
      if(q.emq && q.si>0) return;                     /* an EMQ set is one screen */
      const n = q.emq ? (q.sn||1) : 1;
      let keep = false;
      for(let j=0;j<n && !keep;j++) keep = hit(qs[i+j], s.a[i+j], s.f[i+j]);
      if(keep) list.push([pid,i]);
    });
  });
  cursor = Math.min(at, Math.max(0, list.length-1));
  drawReview();
}
function move(n){ if(n>=0 && n<list.length){ cursor=n; drawReview(); } }

function explainHTML(q, ok, a){
  if(q.xh){
    return '<div class="explain"><div class="verdict '+(ok?'good':'bad')+'">'
      + (ok ? 'Correct' : a<0 ? 'Unanswered' : 'Your answer: '+AB[a])
      + '</div><div class="sub" style="margin-bottom:6px">Best answer: <b>'+AB[q.a]+') '+txt(q.o[q.a])+'</b></div>'
      + '<div class="exhtml">'+q.xh+'</div></div>'
      + (q.s ? '<details class="summary"><summary>Topic summary · learn more</summary><p>'+txt(q.s)+'</p></details>' : '');
  }
  const lines = String(q.x||'').split('\n');
  const body = lines.map(line=>{
    const m = /^([A-E])\)\s/.test(line.trim());
    const corr = /-\s*CORRECT\s*$/.test(line.trim());
    if(corr) return '<span class="corr">'+txt(line)+'</span>';
    return txt(line);
  }).join('\n');
  return '<div class="explain"><div class="verdict '+(ok?'good':'bad')+'">'
    + (ok ? 'Correct' : a<0 ? 'Unanswered' : 'Your answer: '+AB[a])
    + '</div><div class="sub" style="margin-bottom:6px">Best answer: <b>'+AB[q.a]+') '+txt(q.o[q.a])+'</b></div>'
    + '<p>'+body+'</p></div>'
    + (q.s ? '<details class="summary"><summary>Topic summary · learn more</summary><p>'+txt(q.s)+'</p></details>' : '');
}

function drawReview(reset=true){
  const local = kind==='paper', b = BANK(S.bank);
  const tab = kind==='errors' ? 2 : kind==='flags' ? 3 : 1;
  let top = local
    ? '<div class="row mb mt" style="justify-content:space-between">'+btn('← Results','summary(\''+cur+'\')')+'<b>'+esc(titleOf(cur))+'</b>'+btn('Map','showMap()')+'</div>'
    : nav(tab)+'<h2 class="mb">'+(tab===2?'Mistake Tracker':tab===3?'Flagged Questions':'All submitted papers')+'</h2>';

  const fopts = tab===2 ? {wrong:'Incorrect', blank:'Unanswered', miss:'Errors & blanks'}
    : {all:'All questions', miss:'Errors & blanks', wrong:'Incorrect', blank:'Unanswered', flags:'Flagged', correct:'Correct'};
  const allTopics = [];
  (local ? [cur] : finishedIn(b)).forEach(pid => (META[pid]?META[pid].topics:[]).forEach(t=>{ if(!allTopics.includes(t)) allTopics.push(t); }));
  top += '<div class="reviewfilter">'
    + (tab===3 ? '' : '<select aria-label="Filter" onchange="filter=this.value;refresh()">'+Object.entries(fopts).map(([k,t])=>'<option value="'+k+'" '+(filter===k?'selected':'')+'>'+t+'</option>').join('')+'</select>')
    + '<select aria-label="Topic" onchange="setTopic(this.value)">'+(Array.isArray(topic)?'<option value="__multi" selected>'+esc(topic.join(' + '))+'</option>':'')+'<option value="-1">All topics</option>'+allTopics.map(t=>'<option value="'+esc(t)+'" '+(topic===t?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>'
    + '<small class="sub">'+(list.length ? (cursor+1)+' of ' : '')+list.length+' questions</small></div>';

  if(!list.length){
    return setView('review', top+'<section class="card"><h3>No matching questions</h3><p class="sub mt">Adjust the filters, or submit a paper first.</p>'+btn('Exam directory','home()','mt')+'</section>');
  }

  const [pid, i] = list[cursor];
  const q = META[pid].questions[i], s = S.p[pid], a = s.a[i], ok = q.a===a;
  cur = pid; pos = i;
  const body = '<div class="grid"><section class="card">'
    + '<div class="row" style="justify-content:space-between"><span class="counter"><b>'+(local?'Q':'')+(i+1)+(q.emq && q.sn>1 ? '–'+(i+q.sn) : '')+'</b>'+(local?'':' · '+esc(titleOf(pid)))+'</span>'
    + btn((s.f[i]?'★ Flagged':'☆ Flag'),'toggleFlag()', s.f[i]?'flag mini':'mini')+'</div>'
    + '<div class="acts mt"><span class="pill">'+txt(q.t||'—')+'</span>'+(q.d?'<span class="pill">'+txt(q.d)+'</span>':'')+'</div>'
    + wmMark('')
    + (q.emq ? emqReview(i) : stem(q, a, true, wmMark('mid')) + explainHTML(q, ok, a))
    + wmMark('low') + wmTrace()
    + '<div class="reportline">'+btn('⚠ بلّغ عن مشكلة في السؤال · Report a problem','reportOpen()','reportbtn')+'</div>'
    + '<div class="navfoot">'+btn('← Previous','move('+(cursor-1)+')','',!cursor)
    + btn(local?'Results':'Directory', local?"summary('"+pid+"')":'home()','quiet')
    + btn('Next '+arrow(),'move('+(cursor+1)+')','primary',cursor+1===list.length)+'</div></section>'
    + '<aside class="stack exammap"><section class="card">'+(local ? mapHTML(true)
      : '<h3>Review</h3><p class="sub my">'+(cursor+1)+' of '+list.length+' questions</p>'+track(100*(cursor+1)/list.length)
        + btn('Open paper results',"summary('"+pid+"')",'full mt'))+'</section></aside></div>';
  setView('review', top+body, reset);
}

/* ---------- progress ---------- */
function progress(){
  closePop();
  const b = BANK(S.bank), t = tally(b), ids = finishedIn(b);
  let main;
  if(!ids.length){
    main = '<section class="card"><h2>No papers submitted yet</h2><p class="sub my">Your scores and topic breakdown appear here once you submit a paper.</p>'+btn('Choose a paper','home()','primary')+'</section>';
  } else {
    main = accuracy(ids, t=>'logView(1,'+JSON.stringify(t)+')');
  }
  if(S.hist.length) main += historyChart();
  const reg = S.reg
    ? '<section class="card"><h3>Your details</h3>'+row('Name', esc(S.reg.name))+row('Phone', esc(S.reg.phone))+row('Saved', S.reg.sent ? '✓ sent' : (S.reg.pending ? 'waiting' : '—'))+'</section>'
    : '<section class="card"><h3>Your details</h3><p class="sub">Not registered yet. You will be asked for your name and phone before your first paper.</p>'+btn('Register now','showGate()','full tint mt')+'</section>';
  const aside = '<aside class="stack"><div class="card"><h3 class="mb">Latest attempts</h3>'
    + row('Papers', t.n+' / '+t.total)+row('Mean score', t.n?(t.r/t.n).toFixed(1)+'%':'—')
    + row('Correct', t.r)+row('Incorrect', t.e)+row('Unanswered', t.u)+'</div>'+reg+backup()+'</aside>';
  setView('progress', nav(1)+'<h1 class="mb">Progress</h1><div class="grid"><div class="stack">'+main+'</div>'+aside+'</div>');
}


/* attempt history as a line: one point per attempt, latest marked */
function historyChart(){
  const hs = S.hist.slice().reverse().slice(0, 20);
  const pts = hs.map(h => Math.round(h.score / (h.n || pm(h.p).count) * 100));
  const n = pts.length, W = 320, H = n > 1 ? 96 : 54, padX = 12, padY = 14;
  const X = i => n === 1 ? W / 2 : padX + i * (W - 2 * padX) / (n - 1);
  const Y = v => H - padY - (v / 100) * (H - 2 * padY);
  const line = pts.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  const area = n > 1 ? 'M' + X(0).toFixed(1) + ',' + (H - padY) + ' L' + line.split(' ').join(' L') + ' L' + X(n - 1).toFixed(1) + ',' + (H - padY) + ' Z' : '';
  const dots = pts.map((v, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="' + (i === n - 1 ? 4.2 : 2.4) + '" fill="var(--ok)"/>').join('');
  const delta = n > 1 ? (pts[n - 1] - pts[0]) : 0;
  const best = Math.max.apply(null, pts);
  return '<section class="card"><h2 class="mb">Attempt history</h2>'
    + '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><b style="font-size:1.7em;color:var(--ok)">' + pts[n - 1] + '%</b>'
    + '<span class="sub">latest' + (n > 1 ? ' · ' + (delta >= 0 ? 'up ' : 'down ') + Math.abs(delta) + ' points since your first attempt' : ' · first attempt') + '</span></div>'
    + '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;margin-top:8px" role="img" aria-label="Score by attempt">'
    + (area ? '<path d="' + area + '" fill="var(--soft)"/>' : '')
    + (n > 1 ? '<polyline points="' + line + '" fill="none" stroke="var(--ok)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' : '')
    + dots + '</svg>'
    + '<div class="row" style="justify-content:space-between"><span class="sub">' + n + (n === 1 ? ' attempt' : ' attempts') + '</span><span class="sub">best ' + best + '%</span></div>'
    + '</section>';
}

/* ---------- backup ---------- */
function backup(){
  return '<section class="card"><h3>Backup</h3><p class="sub">Progress is saved in this browser. Export it before switching device or clearing browser data.</p>'
   + '<div class="acts mt">'+btn('Export','exportS()','mini')+'<label class="btn mini">Import<input type="file" accept=".json" hidden onchange="importS(this)"></label></div></section>';
}
function exportS(){
  const blob = new Blob([JSON.stringify({key:KEY, S:S}, null, 0)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'connect-exam-progress.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
}
let pendingImport = null;
function importS(input){
  const f = input.files[0]; input.value = '';
  if(!f) return;
  f.text().then(t=>{
    try{
      const b = JSON.parse(t);
      if(b.key !== KEY || !b.S || !b.S.p) throw 0;
      pendingImport = b.S;
      modal('<div class="inner"><h2>Restore this backup?</h2><p>It replaces the answers, flags and history saved in this browser.</p>'
       + '<div class="acts">'+btn('Cancel','closePop()')+btn('Restore','restore()','primary')+'</div></div>');
    }catch(e){
      modal('<div class="inner"><h2>Cannot read this file</h2><p>Use a backup exported from this simulator.</p>'+btn('Close','closePop()','primary full')+'</div>');
    }
  });
}
function restore(){ S = Object.assign(fresh(), pendingImport); pendingImport = null; theme(); save(); closePop(); home(); }

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e=>{
  const p = el('popup');
  if((p && p.open) || e.ctrlKey || e.altKey || e.metaKey) return;
  const tag = (e.target.tagName||'').toUpperCase();
  if(tag==='SELECT' || tag==='INPUT' || tag==='TEXTAREA') return;
  const k = e.key.toUpperCase();
  if(view==='exam'){
    if(k==='ARROWRIGHT') go(pos+1);
    else if(k==='ARROWLEFT') go(pos-1);
    else if(k==='F') toggleFlag();
    else if(k.length===1 && AB.includes(k) && !META[cur].questions[setStart(pos)].emq) choose(AB.indexOf(k));
  } else if(view==='review' && list.length){
    if(k==='ARROWRIGHT') move(cursor+1);
    else if(k==='ARROWLEFT') move(cursor-1);
    else if(k==='F') toggleFlag();
  }
});
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) tick(); });

/* ---------- boot ---------- */
function boot(){
  theme();
  fetch('bank-index.json', {cache:'no-cache'}).then(r=>r.json()).then(idx=>{
    IDX = idx;
    if(!IDX.banks.some(b=>b.id===S.bank)){ S.bank = IDX.banks[0].id; S.bankSelected = false; save(); }
    if(S.reg && !S.reg.sent) sendReg();
    flushReports();
    return loadAll(Object.keys(S.p)).catch(()=>{});
  }).then(()=>{
    if(!expire()) home();
  }).catch(()=>{
    el('app').innerHTML = '<section class="card" style="margin-top:30px"><h3>Could not load the exam bank</h3><p class="sub">Check your connection and reload the page.</p></section>';
  });
  setInterval(tick, 500);
}
boot();

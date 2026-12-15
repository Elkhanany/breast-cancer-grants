const midnight = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const TODAY = midnight();   /* for chart geometry only; days() re-reads the clock */
/* ISO 'YYYY-MM-DD' parses as UTC via new Date(); parse as LOCAL so dots and day-counts agree. */
const pd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const CATS = [['government','Government'],['state','State / CPRIT'],['institutional','Institutional / BCM'],
              ['foundation','Foundation'],['trial-funding','Trial funding'],['organization','Organization']];
const FOCI = [['computational','Computational / RWD'],['iit','Investigator trials'],
              ['translational','Translational'],['equity','Health equity']];
const FLABEL = Object.fromEntries(FOCI);
/* Audience is the view, not a facet: a record is shown only in the views it belongs to.
   Absent `audience` means faculty-only, which is what every record meant before this. */
const AUDS = [['faculty','Faculty'],['fellow','Fellows & trainees']];
/* The fellows view filters by kind of award rather than by the PI's four research angles. */
const TYPES = [['travel','Travel & meetings'],['research','Research grants'],
               ['career','Career development'],['training','Fellowships & training']];
const TYLABEL = Object.fromEntries(TYPES);
/* `award_type` is set by the routine (REFRESH.md 5c); until a record has one, guess from its
   name. Order matters: a "Young Investigator Symposium" travel award is travel, not career. */
function guessType(g){
  const t=[g.program, (g.focus||[]).join(' ')].join(' ').toLowerCase();
  if(/travel|merit award|scholar-in-training|scholar in training|abstract|symposium|meeting|unit visit|congress/.test(t)) return 'travel';
  if(/young investigator|career|transition|k99|k08|k23|development award|scholar award|training award/.test(t)) return 'career';
  if(/fellowship|training|course|workshop|institute|mentor|supplement/.test(t)) return 'training';
  return 'research';
}

/* ---------- theme ---------- */
/* An explicit choice is stored per browser; without one the page follows the system setting.
   The <head> applies a stored choice before first paint. */
const THEME_KEY = 'bcgr.theme.v1';
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const effTheme = () => document.documentElement.getAttribute('data-theme') || (darkMQ && darkMQ.matches ? 'dark' : 'light');
function themeChrome(){
  const b=document.getElementById('themetoggle'); if(!b) return;
  b.setAttribute('aria-pressed', String(effTheme()==='dark'));
}
function toggleTheme(){
  const next = effTheme()==='dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem(THEME_KEY, next); } catch(e){}
  themeChrome();
}
if(darkMQ && darkMQ.addEventListener) darkMQ.addEventListener('change', themeChrome);

/* ---------- search ---------- */
/* Word-prefix matching on folded text: "ash" finds ASH but not Washington, "k99/r00" finds
   K99/R00, "her2" finds HER2-low. Quotes keep a phrase together; a leading minus excludes. */
const nz = s => ' '+String(s??'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-z0-9]+/g,' ').trim()+' ';
function parseQ(s){
  const out=[], re=/(-?)"([^"]*)"?|(-?)(\S+)/g; let m;
  while((m=re.exec(s||''))){
    const neg=!!(m[1]||m[3]), t=nz(m[2]!==undefined?m[2]:m[4]).trim();
    if(t) out.push({t,neg});
  }
  return out;
}
let Q=[], HL=null;
function setQ(raw){
  q=(raw||'').trim(); Q=parseQ(q);
  const words=[...new Set(Q.filter(t=>!t.neg).flatMap(t=>t.t.split(' ')))].sort((a,b)=>b.length-a.length);
  HL = words.length ? new RegExp('(^|[^a-z0-9])('+words.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi') : null;
}
const hit = hay => Q.every(t => t.neg ? !hay.includes(' '+t.t) : hay.includes(' '+t.t));
/* Escape, then mark every word the search matched at a word start. */
function hl(text){
  const s=String(text??'');
  if(!HL) return esc(s);
  let out='', last=0, m; HL.lastIndex=0;
  while((m=HL.exec(s))){
    const st=m.index+m[1].length;
    out+=esc(s.slice(last,st))+'<mark>'+esc(m[2])+'</mark>'; last=st+m[2].length;
    if(HL.lastIndex===m.index) HL.lastIndex++;
  }
  return out+esc(s.slice(last));
}

/* Profile lives in this browser only. Nothing personal is ever committed to the repo. */
const PROFILE_KEY = 'bcgr.profile.v1';
/* Career-stage numbers are not shown on the page; the routine's discovery profile carries them. */
const DEFAULT_PROFILE = { track:'unknown' };
function loadProfile(){
  try { return Object.assign({}, DEFAULT_PROFILE, JSON.parse(localStorage.getItem(PROFILE_KEY)||'{}')); }
  catch(e){ return Object.assign({}, DEFAULT_PROFILE); }
}
function saveProfile(p){ try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch(e){} }
let PROFILE = loadProfile();

let DATA = [], CHANGELOG = {entries:[]}, GENERATED = '', CANDIDATES = [], SIGNALS = null;
/* Re-read midnight per call so a tab left open overnight does not keep yesterday's counts. */
function days(d){ if(!d) return null; return Math.round((pd(d) - midnight())/864e5); }
function normalize(raw){
  return raw.map((g, idx) => ({
    idx,
    s:g.sponsor, sf:g.sponsor_full, p:g.program, c:g.category, t:g.tier, f:g.fit,
    v:g.verdict, rs:g.flags||[], tg:g.track_gate, loi:g.loi_deadline, fa:g.full_deadline,
    d:g.next_deadline, do:days(g.next_deadline), ds:g.deadline_status,
    amt:g.award_usd, amtx:g.award_text, yr:g.duration_years, ic:g.indirects,
    cy:g.cycle, fit:g.er_her2_fit, fo:g.focus||[], bs:g.breast_specific, cap:g.career_cap,
    lim:g.limited_submission, el:g.eligibility, n:g.notes, cf:g.confidence, u:g.url, ev:g.evidence,
    st:g.status, ro:g.retired_on, rr:g.retired_reason, lv:g.last_verified, fs:g.first_seen,
    au:(g.audience && g.audience.length ? g.audience : ['faculty']), an:g.audience_note,
    ty:(g.award_type && TYLABEL[g.award_type]) ? g.award_type : guessType(g),
    hay:nz([g.id,g.sponsor,g.sponsor_full,g.program,g.eligibility,g.notes,g.evidence,g.career_cap,
      g.award_text,g.url,(g.focus||[]).join(' '),g.audience_note,(g.flags||[]).join(' '),g.track_gate,
      (CATS.find(c=>c[0]===g.category)||[])[1],g.cycle,g.typical_month,g.tier,
      TYLABEL[g.award_type]||'', g.breast_specific?'breast-specific':'',
      (g.audience||[]).includes('fellow') ? 'fellow fellows trainee' : ''].filter(Boolean).join(' '))
  }));
}

let track=PROFILE.track, sortBy='fit', verd='live', tier='', q='';
let aud='faculty';
let cats=new Set(), foci=new Set(), types=new Set(), bsOnly=false, month=null, urg=null;
const open=new Set();

/* Track re-resolution: the gate direction decides whether a gated award is live for him. */
function resolve(r){
  if(r.v!=='track-gated') return r.v;
  if(track==='unknown') return 'track-gated';
  const needsTenure = (r.tg||'').includes('requires tenure-track');
  const needsNon    = (r.tg||'').includes('requires NON-tenure-track');
  if(needsTenure) return track==='tenure' ? 'eligible' : 'ruled-out';
  if(needsNon)    return track==='nontenure' ? 'eligible' : 'ruled-out';
  return 'track-gated';
}
const band = d => d==null ? 'roll' : d<0 ? 'past' : d<=14 ? 'crit' : d<=45 ? 'soon' : d<=120 ? 'range' : 'later';
const BANDLABEL={crit:'≤14 days',soon:'≤45 days',range:'≤120 days',later:'beyond 120',roll:'rolling / TBD',past:'passed'};
const money = v => !v ? '—' : v>=1e6 ? '$'+(v/1e6).toFixed(v%1e6?1:0)+'M' : '$'+Math.round(v/1e3)+'K';
const esc = s => String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt = s => { if(!s) return null; const [y,m,d]=s.split('-');
  return d+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m-1]+' '+y; };

function matchQ(r){ return !Q.length || hit(r.hay); }
/* skip names one dimension to ignore, so a facet never counts itself out of existence. */
function pool(skip){
  return DATA.filter(r=>{
    if(!r.au.includes(aud)) return false;
    const v=resolve(r);
    if(verd==='retired'){ if(r.st!=='retired') return false; }
    else if(r.st==='retired') return false;
    else if(verd==='live'){ if(v==='ruled-out') return false; }
    else if(verd!=='all' && v!==verd) return false;
    if(skip!=='tier') if(tier && r.t!==tier) return false;
    if(skip!=='cat') if(cats.size && !cats.has(r.c)) return false;
    if(skip!=='focus'){
      if(aud==='fellow'){ if(types.size && !types.has(r.ty)) return false; }
      else if(foci.size && !r.fo.some(f=>foci.has(f))) return false;
    }
    if(skip!=='bs') if(aud==='fellow' && bsOnly && !r.bs) return false;
    if(skip!=='urg') if(urg && band(r.do)!==urg) return false;
    if(skip!=='month') if(month && (r.d||'').slice(0,7)!==month) return false;
    if(!matchQ(r)) return false;
    return true;
  });
}
/* In the fellows view `fit` is hidden, because it is scored for the faculty profile and
   would be read as a ranking for a different person. Date is the honest default there. */
function sortRows(rows){
  const c={
    fit:(a,b)=>b.f-a.f,
    date:(a,b)=>(a.d?Date.parse(a.d):9e15)-(b.d?Date.parse(b.d):9e15),
    amt:(a,b)=>(b.amt||0)-(a.amt||0),
    sponsor:(a,b)=>a.s.localeCompare(b.s)||b.f-a.f
  }[sortBy];
  return rows.slice().sort(c);
}

/* ---------- urgency strip ---------- */
function strip(){
  const base=pool('urg');
  const g={crit:0,soon:0,range:0,later:0,roll:0,past:0};
  base.forEach(r=>{const b=band(r.do); if(b in g) g[b]++;});
  const defs=[['crit','Closing within 14 days'],['soon','Due within 45 days'],['range','Due within 120 days'],
              ['later','Beyond 120 days'],['roll','Rolling or date not set'],['past','Deadline passed']];
  document.getElementById('strip').innerHTML = defs.map(([k,l])=>
    `<div class="st ${k}" role="button" tabindex="0" data-urg="${k}" aria-pressed="${urg===k}">
       <div class="n">${g[k]}</div><div class="l">${l}</div></div>`).join('');
}

/* ---------- runway ---------- */
function runway(){
  const W=1180,H=190,L=44,R=22,T=26,B=42, iw=W-L-R;
  const t0=new Date(TODAY.getFullYear(), TODAY.getMonth(), 1);
  const t1=new Date(TODAY.getFullYear(), TODAY.getMonth()+13, 1);
  const span=t1-t0, x=d=>L+((new Date(d)-t0)/span)*iw;
  const rows=pool('month').filter(r=>r.d&&pd(r.d)>=t0&&pd(r.d)<t1);
  const COL={crit:'var(--crit)',soon:'var(--soon)',range:'var(--range)',later:'var(--later)',past:'var(--later)'};
  let s=`<svg class="rw" id="rwsvg" viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMinYMin meet" role="img" aria-label="Deadline timeline, ${rows.length} opportunities over the next thirteen months">`;
  // month gridlines + labels
  for(let i=0;i<13;i++){
    const d=new Date(t0.getFullYear(), t0.getMonth()+i, 1), xx=x(d);
    s+=`<line class="gl" x1="${xx.toFixed(1)}" y1="${T}" x2="${xx.toFixed(1)}" y2="${H-B}"/>`;
    s+=`<text class="mo" x="${(xx+4).toFixed(1)}" y="${H-B+15}">${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]}</text>`;
    if(d.getMonth()===0||i===0) s+=`<text x="${(xx+4).toFixed(1)}" y="${H-B+27}">${d.getFullYear()}</text>`;
  }
  s+=`<line class="base" x1="${L}" y1="${H-B}" x2="${W-R}" y2="${H-B}"/>`;
  // today marker
  const tx=x(TODAY);
  s+=`<line x1="${tx.toFixed(1)}" y1="${T-8}" x2="${tx.toFixed(1)}" y2="${H-B}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 3"/>`;
  s+=`<text x="${(tx+5).toFixed(1)}" y="${T-11}" style="fill:var(--accent);font-weight:600">today</text>`;
  // dots, vertically jittered by fit so high-fit sits high
  const maxA=Math.max(...rows.map(r=>r.amt||0),1);
  rows.forEach((r,i)=>{
    const rad=3+Math.sqrt((r.amt||0)/maxA)*9;
    const y=(H-B)-8-((r.f/140)*(H-B-T-16));
    const b=band(r.do);
    s+=`<circle cx="${x(pd(r.d)).toFixed(1)}" cy="${Math.max(T+4,y).toFixed(1)}" r="${rad.toFixed(1)}"
        fill="${COL[b]||'var(--later)'}" fill-opacity=".62" stroke="${COL[b]||'var(--later)'}" stroke-opacity=".9"
        data-i="${r.idx}"><title>${esc(r.s)} — ${esc(r.p)} · ${fmt(r.d)}</title></circle>`;
  });
  s+=`<text x="${W-R}" y="${T-11}" text-anchor="end">${aud==='fellow'
    ? 'vertical position = fit, scored for the faculty profile' : 'vertical position = fit score'}</text></svg>`;
  document.getElementById('rw').outerHTML=s;
  document.getElementById('rwsvg').id='rw';
  document.getElementById('rw').classList.add('rw');
}

/* ---------- masthead art ---------- */
/* A runway in perspective whose approach lights are the real deadlines in view: the soonest near
   the threshold, a year out at the horizon, coloured by urgency band and sized by award. It
   follows the view, the filters and the search, like everything else on the page. */
function hero(){
  const el=document.getElementById('mastart'); if(!el) return;
  const W=540, VH=186, HY=34, YB=VH-2, VX=372, NCX=292, NHW=210, DAYS_PER_Z=22, ZMAX=1+365/DAYS_PER_Z;
  const y=z=>HY+(YB-HY)/z, cx=z=>VX+(NCX-VX)/z, hw=z=>NHW/z, zOf=d=>1+d/DAYS_PER_Z;
  const f=n=>n.toFixed(1);
  const steps=[]; for(let z=1; z<=ZMAX+1e-9; z+=0.25) steps.push(z);
  const L=steps.map(z=>`${f(cx(z)-hw(z))},${f(y(z))}`), R=steps.map(z=>`${f(cx(z)+hw(z))},${f(y(z))}`);
  let g=`<defs><linearGradient id="tarmacfade" x1="0" y1="1" x2=".25" y2="0">
      <stop offset="0" style="stop-color:var(--tarmac);stop-opacity:.95"/>
      <stop offset="1" style="stop-color:var(--tarmac);stop-opacity:0"/></linearGradient>
    <filter id="lampglow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>`;
  g+=`<polygon class="tarmac" points="${L.join(' ')} ${R.slice().reverse().join(' ')}"/>`;
  g+=`<polyline class="edge" points="${L.join(' ')}"/><polyline class="edge" points="${R.join(' ')}"/>`;
  // threshold bars, then the centreline dashes shrinking into the distance
  for(let i=-5;i<=5;i++){ if(!i) continue; const fr=i/6*0.86, z0=1.02, z1=1.2;
    g+=`<line class="bar" x1="${f(cx(z0)+fr*hw(z0))}" y1="${f(y(z0))}" x2="${f(cx(z1)+fr*hw(z1))}" y2="${f(y(z1))}" stroke-width="3.4"/>`; }
  for(let d=0.3; d<ZMAX-1; d+=0.5){ const z0=1+d, z1=z0+0.22;
    g+=`<line class="dash" x1="${f(cx(z0))}" y1="${f(y(z0))}" x2="${f(cx(z1))}" y2="${f(y(z1))}" stroke-width="${f(1.8/Math.sqrt(z0))}"/>`; }
  // unlit edge lamps every two weeks, so the empty stretches still read as a runway
  const gap=z=>hw(z)+9/z;
  for(let d=0; d<=364; d+=14){ const z=zOf(d), r=f(2/Math.sqrt(z));
    g+=`<circle class="lamp-off" cx="${f(cx(z)-gap(z))}" cy="${f(y(z))}" r="${r}"/><circle class="lamp-off" cx="${f(cx(z)+gap(z))}" cy="${f(y(z))}" r="${r}"/>`; }
  // month marks on the right
  [[0,'today'],[30,'1 mo'],[90,'3 mo'],[365,'12 mo']].forEach(([d,t])=>{ const z=zOf(d), x=cx(z)+gap(z)+6/Math.sqrt(z);
    g+=`<line class="tick-l" x1="${f(x)}" y1="${f(y(z))}" x2="${f(x+7)}" y2="${f(y(z))}"/><text class="tick" x="${f(x+10)}" y="${f(y(z)+3)}">${t}</text>`; });
  // the lit lamps: each week's deadlines form one bar of lights across the runway, like approach lights
  const rows=pool().filter(r=>r.d && r.do>=0 && r.do<=365).sort((a,b)=>a.do-b.do);
  const maxA=Math.max(1,...rows.map(r=>r.amt||0));
  const COL={crit:'var(--crit)',soon:'var(--soon)',range:'var(--range)',later:'var(--accent-soft)'};
  const weeks={}; rows.forEach(r=>{ (weeks[Math.floor(r.do/7)] ||= []).push(r); });
  const placed=[];
  Object.keys(weeks).forEach(w=>{ const grp=weeks[w], m=grp.length, z=zOf(+w*7+3.5);
    const step=Math.min(0.24, 1.7/Math.max(m-1,1));
    grp.forEach((r,j)=>placed.push({r, z, fr:Math.max(-0.92,Math.min(0.92,(j-(m-1)/2)*step))})); });
  placed.forEach(({r,z,fr},i)=>{
    const x=cx(z)+fr*hw(z), yy=y(z);
    const rad=(2.2+3.2*Math.sqrt((r.amt||0)/maxA))/Math.pow(z,0.6), c=COL[band(r.do)]||'var(--accent-soft)';
    g+=`<g class="lamp" data-i="${r.idx}" style="--d:${(i*0.075).toFixed(2)}s"><title>${esc(r.s)} — ${esc(r.p)} · ${fmt(r.d)}${
        r.do===0?' (today)':` (in ${r.do} days)`}</title>
      <circle class="halo" cx="${f(x)}" cy="${f(yy)}" r="${f(rad*2.8)}" fill="${c}" filter="url(#lampglow)"/>
      <circle class="core" cx="${f(x)}" cy="${f(yy)}" r="${f(rad)}" fill="${c}"/></g>`;
  });
  const n=rows.length;
  g+=`<text class="cap" x="0" y="10">${n ? `${n} deadline${n===1?'':'s'} on the runway` : 'no posted deadlines in view'}</text>`;
  g+=`<text class="cap" x="0" y="24" style="letter-spacing:.06em;text-transform:none">next twelve months${q?' · matching your search':''}</text>`;
  el.innerHTML=`<svg viewBox="0 0 ${W} ${VH}" preserveAspectRatio="xMaxYMax meet" role="img" aria-label="${n} upcoming deadlines drawn as runway lights, nearest first">${g}</svg>`;
}

/* ---------- chips ---------- */
function chips(){
  const forCats=pool('cat'), forFoci=pool('focus');
  document.getElementById('cats').innerHTML = CATS.map(([k,l])=>
    `<button class="chip" data-cat="${k}" aria-pressed="${cats.has(k)}">${l}<span class="c">${forCats.filter(r=>r.c===k).length}</span></button>`).join('');
  if(aud==='fellow'){
    const forBs=pool('bs');
    document.getElementById('focus').innerHTML = TYPES.map(([k,l])=>
      `<button class="chip" data-type="${k}" aria-pressed="${types.has(k)}">${l}<span class="c">${forFoci.filter(r=>r.ty===k).length}</span></button>`).join('')
      + `<button class="chip" data-bs="1" aria-pressed="${bsOnly}">Breast-specific only<span class="c">${forBs.filter(r=>r.bs).length}</span></button>`;
    return;
  }
  document.getElementById('focus').innerHTML = FOCI.map(([k,l])=>
    `<button class="chip" data-focus="${k}" aria-pressed="${foci.has(k)}">${l}<span class="c">${forFoci.filter(r=>r.fo.includes(k)).length}</span></button>`).join('');
}

/* Every active filter gets a visible, removable token. Without this the runway's
   month filter is invisible and unclearable, and a search can silently return nothing. */
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const VLABEL={eligible:'clear','needs-check':'needs a check','track-gated':'track-gated',
              'ruled-out':'ruled out',retired:'retired programs',all:'everything'};
const TLABEL={'early-career':'early career','mid-size':'mid-size investigator','program-large':'program & team science'};
function activebar(){
  const el=document.getElementById('active'); if(!el) return;
  const t=[];
  if(q) t.push(['q','Search',q]);
  if(month) t.push(['month','Month',MON[+month.slice(5,7)-1]+' '+month.slice(0,4)]);
  if(urg) t.push(['urg','Urgency',BANDLABEL[urg]]);
  cats.forEach(c=>t.push(['cat:'+c,'Bucket',(CATS.find(x=>x[0]===c)||[])[1]||c]));
  foci.forEach(f=>t.push(['focus:'+f,'Angle',FLABEL[f]||f]));
  types.forEach(k=>t.push(['type:'+k,'Kind',TYLABEL[k]||k]));
  if(bsOnly) t.push(['bs','Scope','breast-specific']);
  if(tier) t.push(['tier','Tier',TLABEL[tier]||tier]);
  if(verd!=='live' && aud!=='fellow') t.push(['verd','Eligibility',VLABEL[verd]||verd]);
  el.hidden = !t.length;
  el.innerHTML = t.length ? '<span class="lab">Filtered by</span>' + t.map(([k,l,v])=>
      `<span class="tok"><span>${esc(l)}: <b>${esc(v)}</b></span>`+
      `<button data-clear="${esc(k)}" aria-label="Remove filter ${esc(l)} ${esc(v)}">&times;</button></span>`).join('')
    + '<button id="clearall">Clear all</button>' : '';
}
function clearAll(){
  /* The audience is a view, not a filter, so Clear all leaves it alone. */
  setQ(''); month=null; urg=null; tier=''; verd = aud==='fellow' ? 'all' : 'live';
  cats.clear(); foci.clear(); types.clear(); bsOnly=false;
  document.getElementById('q').value='';
  document.getElementById('tier').value='';
  document.getElementById('verd').value=verd;
  syncURL();
}
/* Keep the search, drop everything else: what "show the hidden matches" means. */
function clearFilters(){
  month=null; urg=null; tier=''; cats.clear(); foci.clear(); types.clear(); bsOnly=false;
  verd = 'all';
  document.getElementById('tier').value='';
  document.getElementById('verd').value=verd;
}
/* The view and the search live in the address, so a link opens the same list. */
function syncURL(){
  try {
    const p=new URLSearchParams(location.search);
    if(aud==='fellow') p.set('view','fellows'); else p.delete('view');
    if(q) p.set('q',q); else p.delete('q');
    const s=p.toString();
    history.replaceState(null,'',location.pathname+(s?'?'+s:'')+location.hash);
  } catch(e){}
}
/* The sort <select> and the clickable headers drive the same state; keep them in step. */
const ASC={date:1,sponsor:1};
function syncSort(){
  document.querySelectorAll('th[data-sort]').forEach(th=>{
    const on=th.dataset.sort===sortBy, ar=th.querySelector('.ar');
    if(ar) ar.textContent = on ? (ASC[sortBy]?'▴':'▾') : '';
    th.setAttribute('aria-sort', on ? (ASC[sortBy]?'ascending':'descending') : 'none');
  });
  const sel=document.getElementById('sort');
  if(sel && sel.value!==sortBy) sel.value=sortBy;
}
/* Re-rendering replaces the focused node, which strands keyboard users. Put focus back. */
function keepFocus(fn){
  const a=document.activeElement, d=a&&a.dataset||{};
  const sel = d.aud ? `[data-aud="${d.aud}"]`
    : d.urg ? `[data-urg="${d.urg}"]` : d.cat ? `[data-cat="${d.cat}"]`
    : d.focus ? `[data-focus="${d.focus}"]` : d.type ? `[data-type="${d.type}"]` : d.bs ? '[data-bs]'
    : d.act ? `#qsum [data-act="${d.act}"]`
    : (a&&a.classList&&a.classList.contains('row')) ? `tr.row[data-i="${d.i}"]` : null;
  fn();
  if(sel){ const n=document.querySelector(sel); if(n) n.focus(); }
}
const SUB = {
  faculty: n => `<b>${n} funding mechanisms</b> across foundations, trial funders, professional organizations, `
    + `BCM institutional, CPRIT, and federal sponsors — scored against ER+/HER2+ translational and clinical work, `
    + `screened against your career stage, and dated from each sponsor's own page.`,
  fellow: n => `<b>${n} opportunities open to fellows and trainees</b> — travel and meeting awards, research grants, `
    + `career development and young investigator awards, and fellowships, from breast cancer funders and from the `
    + `pan-cancer societies (ASCO, AACR, ASH, ESMO, SITC). A record appears if the sponsor lets a trainee apply, `
    + `and shows the sponsor's own stage rule. Fit and the appointment-track screen belong to one faculty profile, `
    + `so both are set aside here.`
};
function audienceChrome(){
  const fellows = aud==='fellow';
  document.querySelectorAll('[data-aud]').forEach(b=>
    b.setAttribute('aria-pressed', String(b.dataset.aud===aud)));
  /* Profile-bar items keep their space when hidden (pf-hold), so the bar does not reflow. */
  document.querySelectorAll('.pf-faculty').forEach(n=>{
    if(n.classList.contains('pf-hold')){ n.hidden=false; n.style.visibility = fellows ? 'hidden' : ''; }
    else n.hidden = fellows; });
  document.querySelectorAll('.pf-fellow').forEach(n=>{ n.hidden = !fellows; });
  const tw=document.querySelector('.tablewrap'); if(tw) tw.classList.toggle('fellows', fellows);
  const eh=document.getElementById('eligHead');
  if(eh) eh.textContent = fellows ? 'Who applies' : 'Eligibility';
  const vs=document.getElementById('verd');
  if(vs){ vs.disabled = fellows; vs.title = fellows
    ? 'The eligibility screen is scored for your own profile, so it does not apply to fellow opportunities.' : ''; }
  const so=document.querySelector('#sort option[value="fit"]');
  if(so) so.disabled = fellows;
  const vn=document.getElementById('viewnote');
  if(vn){ vn.hidden = !fellows;
    vn.innerHTML = 'Showing what a <b>fellow or other trainee</b> may apply for. '
      + 'Awards that admit both a trainee and a faculty applicant appear in both views; '
      + 'awards that bar faculty appear only here. '
      + 'Confirm the stage rule on the sponsor page before a fellow invests effort — several of '
      + 'these programs publish the year limits only in a PDF. '
      + 'Filter by kind of award below; the address bar link opens straight to this view.'; }
}
function setAudience(a){
  if(a===aud) return;
  aud = a;
  /* `verdict` and `fit` are the PI's; neither survives the switch, so reset both rather than
     carrying a filter that would silently hide fellow records (three are `ruled-out` for him). */
  if(aud==='fellow'){ verd='all'; sortBy='date'; }
  else { verd='live'; sortBy='fit'; }
  document.getElementById('verd').value=verd;
  document.getElementById('sort').value=sortBy;
  month=null; urg=null; tier=''; cats.clear(); foci.clear(); types.clear(); bsOnly=false;
  document.getElementById('tier').value='';
  audienceChrome(); syncSort(); syncURL(); redraw();
}
function redraw(){ strip(); chips(); runway(); wireRunway(); hero(); render(); newly(); }

/* What the search found, and where the matches it is not showing went. An empty table must
   never hide that the fellows view, a filter, or the newly surfaced list has the answer. */
function searchSummary(shown){
  const el=document.getElementById('qsum'), eh=document.getElementById('emptyhint');
  if(!q){
    if(el) el.innerHTML='<span class="hint">Press <code>/</code> to search. Try <code>ASH travel</code>, '
      + '<code>HER2</code> or <code>"young investigator"</code>; quotes keep a phrase together and a leading '
      + 'minus excludes a word (<code>-pediatric</code>).</span>';
    if(eh) eh.innerHTML='';
    return;
  }
  const other = aud==='fellow' ? 'faculty' : 'fellow';
  const live = r => r.st!=='retired' && matchQ(r);
  const inView = DATA.filter(r=>r.au.includes(aud) && live(r)).length;
  const hidden = verd==='retired' ? 0 : Math.max(0, inView-shown);
  const elsewhere = DATA.filter(r=>!r.au.includes(aud) && live(r)).length;
  const retired = verd==='retired' ? 0 : DATA.filter(r=>r.au.includes(aud) && r.st==='retired' && matchQ(r)).length;
  const cands = viewCands().filter(matchCand).length;
  const parts=[`<span><b>${shown}</b> match${shown===1?'':'es'} in ${aud==='fellow'?'the fellows view':'your faculty view'}</span>`];
  if(hidden) parts.push(`<button class="linkbtn" data-act="unfilter">${hidden} more hidden by filters</button>`);
  if(elsewhere) parts.push(`<button class="linkbtn" data-act="otherview">${elsewhere} only in the ${other==='fellow'?'fellows':'faculty'} view</button>`);
  if(cands) parts.push(`<button class="linkbtn" data-act="cands">${cands} newly surfaced</button>`);
  if(retired) parts.push(`<button class="linkbtn" data-act="retired">${retired} retired</button>`);
  const html=parts.join('<span class="hint">&middot;</span>');
  if(el) el.innerHTML=html;
  if(eh) eh.innerHTML = shown ? '' : parts.slice(1).join('<span class="hint">&middot;</span>');
}

/* ---------- table ---------- */
function render(){
  activebar();
  const rows=sortRows(pool());
  const universe=DATA.filter(r=>r.au.includes(aud)).length;
  document.getElementById('count').textContent = rows.length+' of '+universe;
  AUDS.forEach(([a])=>{ const el=document.getElementById('sub-'+a); if(!el) return;
    el.innerHTML=SUB[a](DATA.filter(r=>r.au.includes(a)).length);
    el.classList.toggle('off', a!==aud); el.setAttribute('aria-hidden', String(a!==aud)); });
  const tb=document.getElementById('tb');
  document.getElementById('empty').hidden = rows.length>0;
  searchSummary(rows.length);
  tb.innerHTML = rows.map(r=>{
    const i=r.idx, v=resolve(r), b=band(r.do);
    const stripe={crit:'var(--crit)',soon:'var(--soon)',range:'var(--range)',later:'var(--line-strong)',roll:'var(--ok)',past:'var(--line-strong)'}[b];
    // readable text colour; the stripe tint above is decorative and fails contrast at 11px
    const dcol={crit:'var(--crit)',soon:'var(--soon)',range:'var(--range)'}[b] || 'var(--muted)';
    const vpill={eligible:['p-ok','clear'],'needs-check':['p-later','check'],'track-gated':['p-soon','track-gated'],'ruled-out':['p-crit','ruled out']}[v]
      || ['p-later', v||'unknown'];
    const dl = r.d ? `<div class="dl">${fmt(r.d)}</div><div class="days" style="color:${dcol}">${
        r.do<0?Math.abs(r.do)+' days ago':r.do===0?'today':'in '+r.do+' days'}${r.loi&&r.loi===r.d?' · LOI':''}</div>`
      : `<div class="dl" style="color:var(--muted)">${r.cy==='rolling'?'rolling':'not posted'}</div>`;
    let html=`<tr class="row" data-i="${i}" tabindex="0" role="button" aria-expanded="${open.has(i)}">
      <td class="stripe" style="background:${stripe}"></td>
      <td><div class="fitbar"><div class="track"><div class="fill" style="width:${Math.min(100,r.f/1.4).toFixed(0)}%"></div></div><span class="num">${r.f.toFixed(0)}</span></div></td>
      <td class="prog"><div class="pname">${hl(r.p)}</div><div class="psponsor">${hl(r.sf)}</div>
        <div class="tags">${aud==='fellow'?`<span class="tag hi">${esc(TYLABEL[r.ty])}</span>${
          r.au.includes('faculty')?'':'<span class="tag">trainees only</span>'}`:''}${
          r.bs?'<span class="tag hi">breast-specific</span>':''}${
          r.fit==='high'?'<span class="tag hi">ER+/HER2+</span>':''}${
          r.fo.map(f=>`<span class="tag">${esc(FLABEL[f]||f)}</span>`).join('')}${
          r.lim?'<span class="tag">limited submission</span>':''}${
          r.cf!=='verified'?`<span class="tag">${esc(r.cf)}</span>`:''}</div></td>
      <td>${dl}</td>
      <td><div class="amt">${money(r.amt)}</div>${r.yr?`<div class="days" style="color:var(--faint)">${r.yr} yr</div>`:''}</td>
      <td><span class="pill p-later">${esc((CATS.find(c=>c[0]===r.c)||[])[1]||r.c)}</span></td>
      <td>${aud==='fellow'
        ? `<div class="who-cap">${esc(r.cap && r.cap!=='none' ? r.cap : 'no stage cap stated')}</div>`
        : `<span class="pill ${vpill[0]}">${vpill[1]}</span>`}</td></tr>`;
    if(open.has(i)) html+=detail(r,v);
    return html;
  }).join('');
}

function detail(r,v){
  const warn = r.cf!=='verified'
    ? `<div class="warn"><b>Date not confirmed.</b> ${r.cf==='projected'
        ? 'Only the previous cycle was found; this date is inferred from that pattern.'
        : 'The sponsor page could not be reached, usually a login wall. The mechanism is real, the timing is not established.'} Open the source before committing effort.</div>` : '';
  const gate = aud!=='fellow' && (v==='track-gated'||r.tg)
    ? `<div class="gate"><b>Gated on your appointment track.</b> This award ${esc(r.tg||'depends on track')}. ${
        track==='unknown'?'Set your track in the header to resolve it.':''}</div>` : '';
  const both = aud==='fellow' && r.au.includes('faculty')
    ? `<div class="gate"><b>Open to faculty too.</b> This one admits a faculty applicant as well as a trainee, so it also appears in your own view.</div>` : '';
  const dead = r.st==='retired'
    ? `<div class="warn"><b>This program appears to have stopped.</b> Marked retired on ${fmt(r.ro)||'an earlier refresh'}. ${esc(r.rr||'')} It is kept here rather than deleted so it is not researched again from scratch.</div>` : '';
  const ruled = r.rs.length
    ? `<div class="${v==='ruled-out'?'warn':'gate'}"><b>${v==='ruled-out'?'Screened out:':'Flag:'}</b> ${esc(r.rs.join('; '))}.</div>` : '';
  return `<tr class="detail"><td colspan="${aud==='fellow'?6:7}"><div class="dt"><div>
      ${dead}${warn}${gate}${both}${ruled}
      ${r.an?`<h4>Why a fellow can apply</h4><p>${hl(r.an)}</p>`:''}
      <h4>Eligibility</h4><p>${hl(r.el)}</p>
      ${r.n?`<h4>What to know</h4><p>${hl(r.n)}</p>`:''}
      ${r.ev?`<h4>Source line</h4><p class="ev">${esc(r.ev)}</p>`:''}
      ${r.u?`<h4>Sponsor page</h4><a class="src" href="${esc(r.u)}" target="_blank" rel="noopener">${esc(r.u)} ↗</a>`:''}
    </div><div class="facts"><dl>
      <dt>LOI due</dt><dd>${fmt(r.loi)||'none required'}</dd>
      <dt>Full app</dt><dd>${fmt(r.fa)||'—'}</dd>
      <dt>Award</dt><dd>${esc(r.amtx||money(r.amt))}</dd>
      <dt>Duration</dt><dd>${r.yr?r.yr+' years':'—'}</dd>
      <dt>Indirects</dt><dd>${esc(r.ic||'unstated')}</dd>
      <dt>Cycle</dt><dd>${esc(r.cy)}</dd>
      <dt>Stage cap</dt><dd>${esc(r.cap||'none')}</dd>
      ${aud==='fellow'?`<dt>Kind</dt><dd>${esc(TYLABEL[r.ty])}</dd>`:''}
      <dt>ER+/HER2+</dt><dd>${esc(r.fit)} fit</dd>
      <dt>Confidence</dt><dd>${esc(r.cf)}</dd>
      <dt>Last checked</dt><dd>${fmt(r.lv)||'—'}</dd>
    </dl></div></div></td></tr>`;
}

/* ---------- events ---------- */
document.addEventListener('click', e=>{
  const row=e.target.closest('tr.row');
  if(row && !e.target.closest('a')){ const i=+row.dataset.i; open.has(i)?open.delete(i):open.add(i); render(); return; }
  const st=e.target.closest('.st');
  if(st){ urg = urg===st.dataset.urg ? null : st.dataset.urg; redraw(); return; }
  const ch=e.target.closest('[data-cat]');
  if(ch){ cats.has(ch.dataset.cat)?cats.delete(ch.dataset.cat):cats.add(ch.dataset.cat); redraw(); return; }
  const lamp=e.target.closest('.mast-art .lamp');
  if(lamp){ const r=DATA[+lamp.dataset.i]; if(r&&r.d){ month=r.d.slice(0,7); redraw();
    document.querySelector('.tablewrap').scrollIntoView({behavior:'smooth',block:'start'}); } return; }
  const ty=e.target.closest('[data-type]');
  if(ty){ const k=ty.dataset.type; types.has(k)?types.delete(k):types.add(k); redraw(); return; }
  if(e.target.closest('[data-bs]')){ bsOnly=!bsOnly; redraw(); return; }
  if(e.target.closest('#themetoggle')){ toggleTheme(); return; }
  const act=e.target.closest('[data-act]');
  if(act){ const a=act.dataset.act;
    if(a==='unfilter'){ clearFilters(); redraw(); }
    else if(a==='otherview'){ setAudience(aud==='fellow'?'faculty':'fellow'); }
    else if(a==='retired'){ clearFilters(); verd='retired'; document.getElementById('verd').value=verd; redraw(); }
    else if(a==='cands'){ const pane=document.getElementById('newpane'), nt=document.getElementById('newtoggle');
      pane.hidden=false; nt.setAttribute('aria-expanded','true'); nt.textContent='Hide';
      document.getElementById('newbar').scrollIntoView({behavior:'smooth',block:'start'}); }
    return; }
  const cf=e.target.closest('[data-focus]');
  if(cf){ foci.has(cf.dataset.focus)?foci.delete(cf.dataset.focus):foci.add(cf.dataset.focus); redraw(); return; }
  const av=e.target.closest('[data-aud]');
  if(av){ setAudience(av.dataset.aud); return; }
  const tk=e.target.closest('[data-track]');
  if(tk){ track=tk.dataset.track; PROFILE.track=track; saveProfile(PROFILE);
    document.querySelectorAll('[data-track]').forEach(b=>b.setAttribute('aria-pressed', String(b===tk)));
    redraw(); return; }
  const cl=e.target.closest('#changetoggle');
  if(cl){ const pane=document.getElementById('changepane');
    pane.hidden=!pane.hidden; cl.setAttribute('aria-expanded', String(!pane.hidden)); return; }
  const th=e.target.closest('th[data-sort]');
  if(th){ sortBy=th.dataset.sort; syncSort(); render(); return; }
  const rm=e.target.closest('[data-clear]');
  if(rm){ const k=rm.dataset.clear;
    if(k==='q'){ setQ(''); document.getElementById('q').value=''; syncURL(); }
    else if(k==='month') month=null;
    else if(k==='urg') urg=null;
    else if(k==='tier'){ tier=''; document.getElementById('tier').value=''; }
    else if(k==='verd'){ verd='live'; document.getElementById('verd').value='live'; }
    else if(k.startsWith('cat:')) cats.delete(k.slice(4));
    else if(k.startsWith('focus:')) foci.delete(k.slice(6));
    else if(k.startsWith('type:')) types.delete(k.slice(5));
    else if(k==='bs') bsOnly=false;
    redraw(); return; }
  if(e.target.closest('#clearall')){ clearAll(); redraw(); return; }
  const nt=e.target.closest('#newtoggle');
  if(nt){ const pane=document.getElementById('newpane');
    pane.hidden=!pane.hidden; nt.setAttribute('aria-expanded', String(!pane.hidden));
    nt.textContent = pane.hidden ? 'Show them' : 'Hide'; return; }
});
document.addEventListener('keydown', e=>{
  if(e.key!=='Enter' && e.key!==' ') return;
  const el=e.target.closest('.st, tr.row, th[data-sort], [data-aud], .chip, #qsum [data-act]');
  if(!el) return;
  e.preventDefault();            // Space would otherwise scroll the page
  keepFocus(()=>el.click());
});
/* "/" or Ctrl/Cmd+K jumps to the search from anywhere that is not already a text field. */
document.addEventListener('keydown', e=>{
  const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
  if((e.key==='/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase()==='k' && (e.ctrlKey||e.metaKey))){
    e.preventDefault(); const i=document.getElementById('q'); i.focus(); i.select();
  }
});
let qTimer=null;
const qin=document.getElementById('q');
qin.addEventListener('input', e=>{
  clearTimeout(qTimer);
  qTimer=setTimeout(()=>{ setQ(e.target.value); syncURL(); redraw(); }, 120);
});
qin.addEventListener('keydown', e=>{
  if(e.key==='Escape'){ if(qin.value){ e.preventDefault(); qin.value=''; setQ(''); syncURL(); redraw(); } else qin.blur(); }
  else if(e.key==='Enter'){ e.preventDefault(); clearTimeout(qTimer); setQ(qin.value); syncURL(); redraw();
    document.querySelector('.tablewrap').scrollIntoView({behavior:'smooth',block:'start'}); }
});
document.getElementById('sort').addEventListener('change', e=>{ sortBy=e.target.value; syncSort(); render(); });
document.getElementById('verd').addEventListener('change', e=>{ verd=e.target.value; redraw(); });
document.getElementById('tier').addEventListener('change', e=>{ tier=e.target.value; redraw(); });

const tip=document.getElementById('tip');
function wireRunway(){
  const svg=document.getElementById('rw'); if(!svg) return;
  svg.addEventListener('mousemove', e=>{
    const c=e.target.closest('circle');
    if(!c){ tip.classList.remove('on'); return; }
    const r=DATA[+c.dataset.i];
    tip.innerHTML=`<b>${esc(r.s)}</b> — ${esc(r.p)}<span class="tm">${fmt(r.d)} · ${money(r.amt)} · fit ${r.f.toFixed(0)}</span>`;
    tip.classList.add('on');
    tip.style.left=Math.min(e.clientX+14, innerWidth-290)+'px';
    tip.style.top=(e.clientY+16)+'px';
  });
  svg.addEventListener('mouseleave', ()=>tip.classList.remove('on'));
  svg.addEventListener('click', e=>{
    const c=e.target.closest('circle'); if(!c) return;
    const m=DATA[+c.dataset.i].d.slice(0,7);
    month = month===m ? null : m; render();
    document.querySelector('.tablewrap').scrollIntoView({behavior:'smooth',block:'start'});
  });
}
/* Discovery finds wait here, visible, until a later run's refresh promotes them into the main set.
   Each view shows the finds its own reader could apply for, and the search narrows them too. */
const candAud = x => { const a=(x.record||{}).audience; return a && a.length ? a : ['faculty']; };
const viewCands = () => CANDIDATES.filter(x=>candAud(x).includes(aud));
function matchCand(x){
  if(!Q.length) return true;
  if(!x._hay){ const r=x.record||{};
    x._hay=nz([x.id,r.sponsor,r.sponsor_full,r.program,r.eligibility,r.notes,r.url,r.award_text,r.audience_note,
      r.career_cap,(r.focus||[]).join(' '),x.provides,(x.provenance||{}).lens].filter(Boolean).join(' ')); }
  return hit(x._hay);
}
function newly(){
  const bar=document.getElementById('newbar'), pane=document.getElementById('newpane');
  if(!bar||!pane) return;
  const list=viewCands().filter(matchCand), n=list.length;
  // blocked/unreachable pages recur on every run by design; only substantive signals earn a mention
  const pend=SIGNALS && SIGNALS.signals ? SIGNALS.signals.filter(s=>!['baseline','blocked','unreachable'].includes(s.kind)).length : 0;
  const sl=document.getElementById('sigline');
  if(sl) sl.innerHTML = pend ? `<span class="sigline">${pend} watch signal${pend===1?'':'s'} from the crawl on ${esc(fmt(SIGNALS.generated)||SIGNALS.generated)}, read by that run's refresh.</span>` : '';
  bar.hidden = !n && (!pend || aud==='fellow');   // the crawl's signals are about the faculty set
  document.getElementById('newcount').textContent=n;
  document.getElementById('newnoun').textContent = n===1?'mechanism':'mechanisms';
  const nm=document.getElementById('newmatch');
  if(nm) nm.textContent = q ? ' matching your search' : aud==='fellow' ? ' open to fellows' : '';
  if(!n){ pane.innerHTML=`<p style="color:var(--muted);font-size:13px;margin:10px 0">${q?'No newly surfaced find matches the search.':'Nothing new is waiting.'}</p>`; return; }
  pane.innerHTML = list.map(x=>{
    const r=x.record||{}, v=x.verification||{}, pv=x.provenance||{};
    const nd = r.next_deadline ? `${fmt(r.next_deadline)} (${days(r.next_deadline)} days)` : (r.deadline_status||'not posted');
    return `<div class="cand"><div>
      <div class="lens">${esc(pv.lens||'discovery')} &middot; found ${esc(fmt(pv.found_on)||pv.found_on||'')} &middot; ${esc(r.confidence||'unverified')}</div>
      <div class="name">${hl(r.program||x.id)}</div>
      <div class="who">${hl(r.sponsor_full||r.sponsor||'')}</div>
      ${aud==='fellow'&&r.audience_note?`<p><b>Why a fellow can apply.</b> ${hl(r.audience_note)}</p>`:''}
      ${r.notes?`<p>${hl(r.notes)}</p>`:''}
      ${r.url?`<a class="src" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)} &#8599;</a>`:''}
    </div><div class="facts"><dl>
      <dt>Next date</dt><dd>${esc(nd)}</dd>
      <dt>Award</dt><dd>${esc(r.award_text||money(r.award_usd))}</dd>
      <dt>Provides</dt><dd>${esc(x.provides||'funding')}</dd>
      <dt>Bucket</dt><dd>${esc((CATS.find(c=>c[0]===r.category)||[])[1]||r.category||'')}</dd>
      ${aud==='fellow'
        ? `<dt>Kind</dt><dd>${esc(TYLABEL[r.award_type]||TYLABEL[guessType(r)])}</dd>
      <dt>Verified</dt><dd>${v.real?'real':'?'} &middot; ${v.active?'active':'inactive?'} &middot; ${v.fellow_eligible_plausible?'a fellow can apply':'stage rule?'}</dd>`
        : `<dt>Screen</dt><dd>${esc(r.verdict||'needs-check')}</dd>
      <dt>Verified</dt><dd>${v.real?'real':'?'} &middot; ${v.active?'active':'inactive?'} &middot; ${v.eligible_plausible?'eligible':'eligibility?'}</dd>`}
    </dl></div></div>`; }).join('');
}

function changelog(){
  const el=document.getElementById('changepane'); if(!el) return;
  const e=CHANGELOG.entries||[];
  document.getElementById('changecount').textContent = e.length ? fmt(e[0].date) : '—';
  el.innerHTML = e.slice(0,14).map(x=>`<div class="cl">
      <div class="cl-d">${fmt(x.date)}</div>
      <div><div class="cl-s">${esc(x.summary)}</div>
      <div class="cl-m">${x.added?`+${x.added} added `:''}${x.changed?`· ${x.changed} changed `:''}${x.retired?`· ${x.retired} retired`:''}</div>
      ${(x.details||[]).length?`<ul class="cl-l">${x.details.map(d=>`<li>${esc(d)}</li>`).join('')}</ul>`:''}
      </div></div>`).join('') || '<p style="color:var(--muted);font-size:13px">No changes recorded yet.</p>';
}

function boot(){
  themeChrome();
  /* ?view=fellows and ?q= open the page on a shared list. */
  try {
    const p=new URLSearchParams(location.search), v=(p.get('view')||'').toLowerCase();
    if(v==='fellows'||v==='fellow'){ aud='fellow'; verd='all'; sortBy='date';
      document.getElementById('verd').value=verd; document.getElementById('sort').value=sortBy; }
    if(p.get('q')){ document.getElementById('q').value=p.get('q'); setQ(p.get('q')); }
  } catch(e){}
  document.querySelectorAll('[data-track]').forEach(b=>
    b.setAttribute('aria-pressed', String(b.dataset.track===PROFILE.track)));
  const g=document.getElementById('gen'); if(g) g.textContent=fmt(GENERATED)||GENERATED;
  audienceChrome();
  document.querySelectorAll('[data-generated]').forEach(n=>n.textContent=fmt(GENERATED)||GENERATED);
  syncSort(); redraw(); changelog();
}

/* no-cache forces revalidation, so a refresh lands immediately instead of sitting
   behind an edge-cached copy. Unchanged files still come back as a cheap 304. */
const GET = u => fetch(u, {cache:'no-cache'}).then(r=>{ if(!r.ok) throw new Error(u+' '+r.status); return r.json(); });
Promise.all([
  GET('data/grants.json'),
  GET('data/changelog.json').catch(()=>({entries:[]})),
  GET('data/candidates.json').catch(()=>({candidates:[]})),
  GET('data/signals.json').catch(()=>null)
]).then(([g,c,k,sg])=>{
  DATA=normalize(g.grants); GENERATED=g.generated; CHANGELOG=c;
  CANDIDATES=(k.candidates||[]).filter(x=>x.decision==='pending'||x.decision==='promote'); SIGNALS=sg; boot();
}).catch(err=>{
  document.getElementById('tb').innerHTML='';
  const e=document.getElementById('empty'); e.hidden=false;
  e.innerHTML='<div class="big">Could not load the dataset</div><div>data/grants.json did not load. If you are opening this file directly from disk, serve it over http instead: <code>python3 -m http.server</code></div>';
  console.error(err);
});

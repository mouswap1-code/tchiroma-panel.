// =================== CONFIG ===================
const SUPABASE_URL = 'https://qstexkucbgveakncwlmt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_7C1_MDH6qDhZQf8Cofhrbw_fIx2jbEX';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// =================== STATE ===================
const state = { user:null, role:null, page:'accueil', unsubs:[] };

// =================== UI HELPERS ===================
const $  = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const el = (tag,props={},...kids)=>{
  const n = document.createElement(tag);
  for(const [k,v] of Object.entries(props)){
    if(k==='class') n.className=v;
    else if(k==='html') n.innerHTML=v;
    else if(k==='text') n.textContent=v;
    else if(k.startsWith('on')) n[k]=v;
    else if(k==='dataset') Object.assign(n.dataset,v);
    else n.setAttribute(k,v);
  }
  kids.flat().forEach(k=>k!=null&&n.append(k));
  return n;
};
const toast = (msg,type='ok',ms=3200)=>{
  const t = el('div',{class:`toast ${type}`,role:'status'},msg);
  $('#toasts').append(t);
  setTimeout(()=>{t.style.opacity='0';t.style.transform='translateY(6px)';setTimeout(()=>t.remove(),200)},ms);
};
const fmtDate = iso=> iso? new Date(iso).toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'}) : '—';
const fmtDateTime = iso=> iso? new Date(iso).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}) : '—';
const fmtSize = gb=> gb==null? 'illimité' : `${gb} Go`;
const ago = iso=>{
  if(!iso) return 'jamais';
  const s = (Date.now()-new Date(iso))/1000;
  if(s<60) return 'à l’instant';
  if(s<3600) return `il y a ${Math.floor(s/60)} min`;
  if(s<86400) return `il y a ${Math.floor(s/3600)} h`;
  return `il y a ${Math.floor(s/86400)} j`;
};
const copy = async txt=>{ try{ await navigator.clipboard.writeText(txt); toast('Copié','ok',1500);}catch{ toast('Copie impossible','err'); } };
const confirmDialog = (msg)=>{
  return new Promise(res=>{
    const d = el('dialog',{class:'modal'},
      el('div',{class:'head'}, el('h3',{},'Confirmation')),
      el('div',{class:'body'}, msg),
      el('div',{class:'foot'},
        el('button',{class:'btn',onclick:()=>{d.close();res(false);}},'Annuler'),
        el('button',{class:'btn danger',onclick:()=>{d.close();res(true);}},'Confirmer')
      )
    );
    document.body.append(d); d.showModal();
    d.addEventListener('close',()=>d.remove());
  });
};
const download = (name,content,type='application/json')=>{
  const url = URL.createObjectURL(new Blob([content],{type}));
  const a = el('a',{href:url,download:name}); document.body.append(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
};

// =================== ROUTER / NAV ===================
const PAGES = {
  accueil:   {label:'Accueil',   icon:'🏠', staffOnly:false},
  clients:   {label:'Clients',   icon:'👥', staffOnly:false},
  codes:     {label:'Codes',     icon:'🎟️', staffOnly:false},
  serveurs:  {label:'Serveurs',  icon:'🌐', staffOnly:false},
  generateur:{label:'Générateur',icon:'⚙️', staffOnly:false},
  admins:    {label:'Admins',    icon:'🛡️', staffOnly:true}, // admin uniquement
};

function renderNav(){
  const page = state.page;
  const html = Object.entries(PAGES)
    .filter(([k,p])=> !p.staffOnly || state.role==='admin')
    .map(([k,p])=>`<a href="#${k}" ${k===page?'aria-current="page"':''}><span class="ico">${p.icon}</span>${p.label}</a>`)
    .join('');
  $('#nav-desktop').innerHTML = html + `<div class="sep"></div>
    <a href="#parametres" ${page==='parametres'?'aria-current="page"':''}><span class="ico">⚙️</span>Paramètres</a>
    <div class="foot">${state.role==='admin'?'Admin':'Revendeur'}</div>`;
  $('#nav-mobile').innerHTML = Object.entries(PAGES)
    .filter(([k,p])=> !p.staffOnly || state.role==='admin')
    .slice(0,5)
    .map(([k,p])=>`<a href="#${k}" ${k===page?'aria-current="page"':''}><span class="ico">${p.icon}</span>${p.label}</a>`)
    .join('');
}

async function router(){
  const key = location.hash.slice(1) || 'accueil';
  state.page = PAGES[key] || key==='parametres' ? key : 'accueil';
  if(PAGES[state.page]?.staffOnly && state.role!=='admin'){ location.hash='accueil'; return; }
  renderNav();
  const view = $('#view'); view.innerHTML='';
  // démonte les abonnements realtime
  state.unsubs.forEach(u=>u()); state.unsubs=[];
  const page = PAGES[state.page] ? pages[state.page] : (state.page==='parametres'?pages.parametres:pages.accueil);
  try { await page(view); } catch(e){ console.error(e); view.innerHTML=`<p class="empty">Erreur : ${e.message}</p>`; }
}

// =================== AUTH ===================
async function checkAuth(){
  const {data:{session}} = await db.auth.getSession();
  if(!session) return showLogin();
  const {data,error} = await db.from('admins').select('role').eq('user_id',session.user.id).maybeSingle();
  if(error || !data){ await db.auth.signOut(); return showLogin('Ce compte n’a pas d’accès.'); }
  state.user = session.user;
  state.role = data.role;
  $('#status').innerHTML = `<span style="color:var(--go)">●</span> ${state.role==='admin'?'Admin':'Revendeur'} — ${session.user.email}`;
  $('#live-dot').classList.remove('off');
  $('#login-wrap').hidden = true;
  $('#app').hidden = false;
  if(!location.hash) location.hash = 'accueil';
  router();
}
function showLogin(msg=''){
  state.user=null; state.role=null;
  $('#app').hidden=true; $('#login-wrap').hidden=false;
  $('#login-msg').textContent=msg;
}

// =================== REALTIME badge ===================
function startRealtime(){
  const ch = db.channel('live')
    .on('postgres_changes',{event:'*',schema:'public',table:'devices'},()=>{
      if(state.page==='accueil') router();
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'codes'},()=>{
      if(state.page==='accueil') router();
    })
    .subscribe();
  state.unsubs.push(()=>db.removeChannel(ch));
}

// =================== PAGES ===================
const pages = {};

// ---- Accueil ----
pages.accueil = async (view)=>{
  view.innerHTML = `<h1>Accueil</h1><p class="sub">Vue d’ensemble en temps réel</p>
    <div class="grid c2" id="kpis">
      ${['Clients inscrits','En ligne (5 min)','Comptes expirés','Codes actifs'].map(l=>`
        <div class="card kpi"><div class="label">${l}</div><div class="value"><span class="spin"></span></div></div>`).join('')}
    </div>
    <div class="form-actions">
      <a class="btn primary" href="#codes">＋ Créer un code</a>
      <a class="btn" href="#generateur">Générer une config</a>
    </div>
    <h2>Activité récente</h2><div id="activity" class="list"><div class="skel" style="height:60px"></div></div>`;
  const [d,c] = await Promise.all([
    db.from('devices').select('*,codes(code,expires_at)',{count:'exact'}).order('created_at',{ascending:false}).limit(5),
    db.from('codes').select('actif,expires_at')
  ]);
  if(d.error||c.error){ toast(d.error?.message||c.error.message,'err'); return; }
  const now = Date.now();
  const allDev = await db.from('devices').select('last_seen,codes(expires_at)',{count:'exact'});
  const n = [
    allDev.count ?? 0,
    (allDev.data||[]).filter(x=>x.last_seen && now-new Date(x.last_seen)<300000).length,
    (allDev.data||[]).filter(x=>x.codes?.expires_at && new Date(x.codes.expires_at)<now).length,
    (c.data||[]).filter(x=>x.actif && (!x.expires_at || new Date(x.expires_at)>now)).length,
  ];
  $$('#kpis .value').forEach((e,i)=>e.textContent = n[i]);
  const act = $('#activity'); act.innerHTML='';
  if(!d.data.length) act.innerHTML='<p class="empty">Aucune activité.</p>';
  d.data.forEach(x=>{
    act.append(el('div',{class:'row'},
      el('div',{class:'main'},
        el('div',{class:'title'}, x.nom || x.device_id),
        el('div',{class:'meta'},
          el('span',{},`code ${x.codes?.code || '—'}`),
          el('span',{},`vu ${ago(x.last_seen)}`))),
      el('span',{class:`badge ${x.bloque?'danger':'ok'}`}, x.bloque?'Bloqué':'Actif')
    ));
  });
};

// ---- Clients ----
pages.clients = async (view)=>{
  view.innerHTML = `<h1>Clients</h1><p class="sub">Recherche, filtres et gestion des appareils.</p>
    <div class="toolbar">
      <input type="search" id="q" placeholder="Rechercher nom, device, code…">
      <div class="seg" id="filters">
        <button data-f="all" aria-pressed="true">Tous</button>
        <button data-f="online">En ligne</button>
        <button data-f="expired">Expirés</button>
        <button data-f="blocked">Bloqués</button>
      </div>
    </div>
    <div id="clist" class="list"><div class="skel" style="height:60px"></div></div>`;
  const {data,error} = await db.from('devices').select('*,codes(code,expires_at)').order('created_at',{ascending:false});
  if(error){ view.innerHTML += `<p class="empty">Lecture impossible : ${error.message}</p>`; return; }
  let filter='all', q='';
  const draw = ()=>{
    const now = Date.now();
    const list = data.filter(x=>{
      const end = x.codes?.expires_at && new Date(x.codes.expires_at) < now;
      if(filter==='online' && !(x.last_seen && now-new Date(x.last_seen)<300000)) return false;
      if(filter==='expired' && !end) return false;
      if(filter==='blocked' && !x.bloque) return false;
      return `${x.nom||''} ${x.device_id} ${x.codes?.code||''}`.toLowerCase().includes(q);
    });
    const box = $('#clist'); box.innerHTML='';
    if(!list.length){ box.innerHTML='<p class="empty"><div class="ico">🔍</div>Aucun client.</p>'; return; }
    list.slice(0,200).forEach(x=>{
      box.append(el('div',{class:'row'},
        el('div',{class:'main'},
          el('div',{class:'title'}, x.nom || x.device_id),
          el('div',{class:'meta'},
            el('span',{},`code ${x.codes?.code||'—'}`),
            el('span',{},`exp. ${fmtDate(x.codes?.expires_at)}`),
            el('span',{},`vu ${ago(x.last_seen)}`))),
        el('div',{class:'actions'},
          el('span',{class:`badge ${x.bloque?'danger':'ok'}`}, x.bloque?'Bloqué':'Actif'),
          el('button',{class:'btn sm',onclick:async(e)=>{
            const b=e.currentTarget; b.disabled=true;
            const r = await db.from('devices').update({bloque:!x.bloque}).eq('id',x.id).select();
            if(r.error||!r.data.length){ b.disabled=false; toast('Échec','err'); return; }
            x.bloque=!x.bloque; draw();
          }}, x.bloque?'Débloquer':'Bloquer'))

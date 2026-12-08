const SUPABASE_URL = 'https://qstexkucbgveakncwlmt.supabase.co';
const SUPABASE_KEY = 'sb_publishable_7C1_MDH6qDhZQf8Cofhrbw_fIx2jbEX';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const state = { user:null, role:null, page:'accueil', unsubs:[] };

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

const PAGES = {
  accueil:   {label:'Accueil',   icon:'🏠', staffOnly:false},
  clients:   {label:'Clients',   icon:'👥', staffOnly:false},
  codes:     {label:'Codes',     icon:'🎟️', staffOnly:false},
  serveurs:  {label:'Serveurs',  icon:'🌐', staffOnly:false},
  generateur:{label:'Générateur',icon:'⚙️', staffOnly:false},
  admins:    {label:'Admins',    icon:'🛡️', staffOnly:true},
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
  state.unsubs.forEach(u=>u()); state.unsubs=[];
  
  if(state.page === 'parametres') return renderParametres(view);
  const page = pages[state.page] || pages.accueil;
  try { await page(view); } catch(e){ console.error(e); view.innerHTML=`<p class="empty">Erreur : ${e.message}</p>`; }
}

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
  startRealtime();
}

function showLogin(msg=''){
  state.user=null; state.role=null;
  $('#app').hidden=true; $('#login-wrap').hidden=false;
  $('#login-msg').textContent=msg;
}

function startRealtime(){
  const ch = db.channel('live')
    .on('postgres_changes',{event:'*',schema:'public',table:'devices'},()=>{ if(state.page==='accueil' || state.page==='clients') router(); })
    .on('postgres_changes',{event:'*',schema:'public',table:'codes'},()=>{ if(state.page==='accueil' || state.page==='codes') router(); })
    .subscribe();
  state.unsubs.push(()=>db.removeChannel(ch));
}

const pages = {};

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
  if(error){ $('#clist').innerHTML = `<p class="empty">Lecture impossible : ${error.message}</p>`; return; }
  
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
        ));
    });
  };
  
  $('#q').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  $$('#filters button').forEach(b=>{
    b.onclick = ()=>{
      $$('#filters button').forEach(x=>x.setAttribute('aria-pressed','false'));
      b.setAttribute('aria-pressed','true');
      filter = b.dataset.f; draw();
    };
  });
  draw();
};

pages.codes = async (view)=>{
  view.innerHTML = `<h1>Codes</h1><p class="sub">Génération et gestion des codes VIP.</p>
    <div class="card" style="margin-bottom:20px">
      <h2 style="margin-top:0">Nouveau code</h2>
      <form id="form-code" class="form-grid c2">
        <label class="field"><span>Nom du client (facultatif)</span><input name="nom"></label>
        <label class="field"><span>Durée en jours</span><input name="jours" type="number" min="1" value="30" required></label>
        <label class="field"><span>Quota en Go (vide = illimité)</span><input name="quota" type="number" min="1" step="any"></label>
        <label class="field"><span>Appareils autorisés</span><input name="max" type="number" min="1" value="1" required></label>
        <div class="form-actions" style="grid-column:1/-1">
          <button class="btn primary">Créer le code</button>
        </div>
      </form>
    </div>
    <div class="toolbar">
      <input type="search" id="q-code" placeholder="Rechercher un code ou un nom…">
    </div>
    <div id="clist-codes" class="list"><div class="skel" style="height:60px"></div></div>`;
    
  const form = $('#form-code');
  const {data, error} = await db.from('codes').select('*').order('created_at',{ascending:false}).limit(100);
  if(error){ $('#clist-codes').innerHTML = `<p class="empty">Erreur : ${error.message}</p>`; return; }
  
  let q='';
  const draw = ()=>{
    const list = data.filter(x=>`${x.code} ${x.nom||''}`.toLowerCase().includes(q));
    const box = $('#clist-codes'); box.innerHTML='';
    if(!list.length){ box.innerHTML='<p class="empty">Aucun code.</p>'; return; }
    list.forEach(x=>{
      box.append(el('div',{class:'row'},
        el('div',{class:'main'},
          el('div',{class:'title'}, x.code),
          el('div',{class:'meta'},
            el('span',{},x.nom || 'Sans nom'),
            el('span',{},`exp: ${x.expires_at?fmtDate(x.expires_at):x.jours+' j'}`),
            el('span',{},`${fmtSize(x.quota_go)} / ${x.max_appareils} app.`))),
        el('div',{class:'actions'},
          el('span',{class:`badge ${x.actif?'ok':'off'}`}, x.actif?'Actif':'Inactif'),
          el('button',{class:'btn sm',onclick:()=>copy(x.code)},'Copier'),
          el('button',{class:'btn sm',onclick:async(e)=>{
            const b = e.currentTarget; b.disabled=true;
            const r = await db.from('codes').update({actif:!x.actif}).eq('id',x.id).select();
            if(r.error||!r.data.length){ b.disabled=false; toast('Échec','err'); return; }
            x.actif=!x.actif; draw();
          }}, x.actif?'Désactiver':'Activer')
        ));
    });
  };
  
  $('#q-code').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = form.querySelector('button'); btn.disabled=true;
    const f = new FormData(form);
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = 'TCH-'+[...crypto.getRandomValues(new Uint8Array(12))].map(n=>abc[n%32]).join('');
    const r = await db.from('codes').insert({
      code,
      nom: f.get('nom').trim() || null,
      jours: +f.get('jours'),
      quota_go: f.get('quota') ? +f.get('quota') : null,
      max_appareils: +f.get('max'),
      created_by: state.user.id
    });
    btn.disabled = false;
    if(r.error) return toast('Erreur : '+r.error.message,'err');
    toast('Code créé : '+code);
    form.reset();
    router();
  };
  
  draw();
};

const TYPES = {
  D:['SSH direct','ServerIP ServerPort ServerUser ServerPass Payload'],
  H:['SSH + proxy','ServerIP ServerPort ServerUser ServerPass ProxyIP ProxyPort Payload'],
  S:['SSH + SSL/SNI','ServerIP ServerPort ServerUser ServerPass SSLPort SNI'],
  P:['SSH + SSL + payload','ServerIP ServerPort ServerUser ServerPass SSLPort SNI Payload'],
  L:['SlowDNS','ServerIP ServerPort ServerUser ServerPass SlowChave NameServer SlowDns'],
  U:['UDP','udpserver udpauth udpobfs udpbuffer udpdown udpup'],
  V:['V2Ray / Xray','v2rayJson'],
  Y:['Hysteria','hysteriaServer hysteriaAuth hysteriaSNI hysteriaReceiveWindow'],
  WS:['SSH WebSocket','ServerIP ServerPort ServerUser ServerPass wsHost wsPort wsPath wsBackend wsExtraHeaders wsPayload'],
  RT:['SSH request','ServerIP ServerPort ServerUser ServerPass rtHost rtPort rtPayload']
};

pages.serveurs = async (view)=>{
  view.innerHTML = `<h1>Serveurs</h1><p class="sub">Ajouter, modifier ou supprimer vos configurations VPN.</p>
    <div class="card" style="margin-bottom:20px">
      <form id="form-srv">
        <div class="form-grid c2" style="margin-bottom:14px">
          <label class="field"><span>Protocole</span><select name="type" id="srv-type"></select></label>
        </div>
        <div id="srv-fields" class="form-grid c2"></div>
        <div class="form-actions">
          <button class="btn primary" id="srv-submit">Enregistrer</button>
          <button type="button" class="btn" id="srv-cancel" hidden>Annuler</button>
        </div>
      </form>
    </div>
    <div id="srv-list" class="list"><div class="skel" style="height:60px"></div></div>`;
    
  const form = $('#form-srv'), select = $('#srv-type'), fields = $('#srv-fields'), list = $('#srv-list');
  let editing = null;
  
  Object.entries(TYPES).forEach(([k,t])=>select.add(new Option(t[0],k)));
  
  function drawFields(values={}){
    fields.innerHTML='';
    ['Name','MyServer','Flag',...TYPES[select.value][1].split(' ')].forEach(k=>{
      const label = document.createElement('label'), big = /ayload|Json|Headers/.test(k);
      const i = document.createElement(big?'textarea':'input');
      label.className = 'field';
      label.innerHTML = `<span>${k==='Name'?'Nom affiché':k==='MyServer'?'Pays ou description':k==='Flag'?'Drapeau':k} ${k==='Name'?'<span class="req">*</span>':''}</span>`;
      i.name = k; i.value = values[k] || ''; i.required = k==='Name'; i.autocomplete='off';
      if(k==='Flag') i.placeholder = 'ex: 🇫🇷';
      label.append(i);
      fields.append(label);
    });
  }
  
  select.onchange = () => drawFields(Object.fromEntries(new FormData(form))); 
  drawFields();
  
  async function load(){
    const {data,error} = await db.from('servers').select('*').order('id');
    if(error) return list.innerHTML = `<p class="empty">Erreur : ${error.message}</p>`;
    list.innerHTML = '';
    if(!data.length) return list.innerHTML = '<p class="empty">Aucun serveur configuré.</p>';
    data.forEach(x=>{
      list.append(el('div',{class:'row'},
        el('div',{class:'main'},
          el('div',{class:'title'}, `${x.data.Flag||''} ${x.nom}`),
          el('div',{class:'meta'}, `${TYPES[x.type]?.[0] || x.type} — ${x.data.MyServer||''}`)),
        el('div',{class:'actions'},
          el('button',{class:'btn sm',onclick:()=>{
            editing = x.id; select.value = x.type; drawFields(x.data); scrollTo(0,0);
            $('#srv-submit').textContent = 'Mettre à jour'; $('#srv-cancel').hidden = false;
          }},'Modifier'),
          el('button',{class:'btn sm danger',onclick:async()=>{
            if(!await confirmDialog('Supprimer ce serveur ?')) return;
            const r = await db.from('servers').delete().eq('id',x.id);
            if(r.error) return toast(r.error.message,'err');
            load(); toast('Serveur supprimé');
          }},'Suppr.')
        )));
    });
  }
  
  $('#srv-cancel').onclick = ()=>{
    editing = null; form.reset(); drawFields(); 
    $('#srv-submit').textContent = 'Enregistrer'; $('#srv-cancel').hidden = true;
  };
  
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = $('#srv-submit'); btn.disabled = true;
    const values = Object.fromEntries(new FormData(form));
    const type = values.type; delete values.type;
    
    if(type==='V'){ try{ JSON.parse(values.v2rayJson); }catch{ btn.disabled=false; return toast('JSON invalide pour V2Ray','err'); } }
    
    const row = { nom: values.Name, type, data: values, created_by: state.user.id };
    const r = await (editing ? db.from('servers').update(row).eq('id',editing) : db.from('servers').insert(row));
    btn.disabled = false;
    
    if(r.error) return toast('Échec : '+r.error.message,'err');
    editing = null; form.reset(); drawFields();
    $('#srv-submit').textContent = 'Enregistrer'; $('#srv-cancel').hidden = true;
    toast('Serveur enregistré'); load();
  };
  
  load();
};

pages.generateur = async (view)=>{
  view.innerHTML = `<h1>Générateur</h1><p class="sub">Créer le fichier JSON final de configuration.</p>
    <div class="card" style="margin-bottom:20px">
      <div class="form-grid c2">
        <label class="field"><span>Version</span><input id="gen-ver" value="1.0"></label>
        <label class="field"><span>Notes de mise à jour</span><input id="gen-notes" value="Mise à jour des serveurs"></label>
      </div>
      <div class="form-actions">
        <button class="btn primary" id="gen-btn">Générer le JSON</button>
        <button class="btn" id="gen-copy" disabled>Copier</button>
        <button class="btn" id="gen-dl" disabled>Télécharger</button>
        <button class="btn" id="gen-save" disabled>Sauvegarder dans l'historique</button>
      </div>
    </div>
    <textarea id="gen-out" rows="15" readonly style="width:100%" placeholder="Le résultat apparaîtra ici..."></textarea>`;
    
  const out = $('#gen-out'), btn = $('#gen-btn'), btnCopy = $('#gen-copy'), btnDl = $('#gen-dl'), btnSave = $('#gen-save');
  const REQUIRED = 'ServerIP ProxyIP ProxyPort ServerUser ServerPass ServerPort SSLPort Payload SNI SlowChave NameServer SlowDns udpserver udpauth udpobfs udpbuffer udpdown udpup v2rayJson hysteriaServer hysteriaAuth hysteriaSNI hysteriaReceiveWindow wsHost wsPort wsPath wsBackend wsExtraHeaders wsPayload rtHost rtPort rtPayload'.split(' ');
  let currentPayload = null;
  
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Génération...';
    const {data,error} = await db.from('servers').select('*').order('id');
    btn.disabled = false; btn.textContent = 'Générer le JSON';
    if(error) return toast(error.message,'err');
    if(!data.length) return toast('Ajoutez d’abord un serveur.','warn');
    
    const Servers = data.map(x=>{
      const o = {Name:'', MyServer:'', Flag:''};
      REQUIRED.forEach(k=>o[k]='');
      Object.entries(x.data).forEach(([k,v])=>{ if(v!=='') o[k]=v; });
      ['S','P','H','D','L','V','U','Y','WS','RT'].forEach(t=>o['ZacDevz'+t] = (x.type===t));
      return o;
    });
    
    currentPayload = {Version: $('#gen-ver').value, ReleaseNotes: $('#gen-notes').value, Servers};
    out.value = JSON.stringify(currentPayload, null, 2);
    btnCopy.disabled = false; btnDl.disabled = false; btnSave.disabled = false;
    toast('Configuration générée');
  };
  
  btnCopy.onclick = () => copy(out.value);
  btnDl.onclick = () => { download(`config-${$('#gen-ver').value}.json`, out.value); toast('Téléchargé'); };
  btnSave.onclick = async () => {
    if(!currentPayload) return;
    btnSave.disabled = true;
    const r = await db.from('releases').insert({
      version: currentPayload.Version,
      notes: currentPayload.ReleaseNotes,
      payload: currentPayload,
      created_by: state.user.id
    });
    btnSave.disabled = false;
    if(r.error) return toast(r.error.message,'err');
    toast('Sauvegardé dans l\'historique');
  };
};

pages.admins = async (view)=>{
  view.innerHTML = `<h1>Admins & Revendeurs</h1><p class="sub">Gérer les accès au panel (réservé aux admins).</p>
    <div class="card" style="margin-bottom:20px">
      <form id="form-adm">
        <label class="field"><span>User ID (UUID de l'utilisateur Supabase)</span><input name="uid" required></label>
        <label class="field"><span>Rôle</span>
          <select name="role">
            <option value="revendeur">Revendeur (lecture seule)</option>
            <option value="admin">Admin (accès total)</option>
          </select>
        </label>
        <div class="form-actions"><button class="btn primary">Ajouter l'accès</button></div>
      </form>
    </div>
    <div id="adm-list" class="list"></div>`;
    
  const list = $('#adm-list');
  const draw = async () => {
    const {data,error} = await db.from('admins').select('*');
    if(error) return list.innerHTML = `<p class="empty">${error.message}</p>`;
    list.innerHTML = '';
    data.forEach(x=>{
      list.append(el('div',{class:'row'},
        el('div',{class:'main'},
          el('div',{class:'title'}, x.user_id),
          el('div',{class:'meta'}, `Depuis le ${fmtDate(x.created_at)}`)),
        el('div',{class:'actions'},
          el('span',{class:'badge ok'}, x.role),
          el('button',{class:'btn sm danger',onclick:async()=>{
            if(x.user_id === state.user.id) return toast('Impossible de supprimer votre propre compte.','err');
            if(!await confirmDialog('Révoquer cet accès ?')) return;
            await db.from('admins').delete().eq('user_id',x.user_id);
            draw(); toast('Accès révoqué');
          }},'Suppr.')
        )));
    });
  };
  
  $('#form-adm').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const r = await db.from('admins').insert({user_id: f.get('uid'), role: f.get('role')});
    if(r.error) return toast(r.error.message, 'err');
    e.target.reset(); draw(); toast('Accès ajouté');
  };
  draw();
};

function renderParametres(view){
  view.innerHTML = `<h1>Paramètres</h1><p class="sub">Configuration de votre panel.</p>
    <div class="card" style="margin-bottom:20px">
      <h3>Thème</h3>
      <div class="seg" style="display:inline-flex;margin-top:10px">
        <button onclick="document.documentElement.dataset.theme='light'">Clair</button>
        <button onclick="document.documentElement.dataset.theme='dark'">Sombre</button>
        <button onclick="delete document.documentElement.dataset.theme">Auto</button>
      </div>
    </div>
    <div class="card">
      <h3>Session</h3>
      <p class="sub">Connecté en tant que <strong>${state.user.email}</strong> (${state.role})</p>
      <button class="btn danger" onclick="db.auth.signOut().then(()=>location.reload())">Se déconnecter</button>
    </div>`;
}

window.addEventListener('hashchange', router);

$('#login').onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('#login-btn'); btn.disabled = true; btn.textContent = 'Connexion...';
  const { error } = await db.auth.signInWithPassword({
    email: $('#email').value.trim(),
    password: $('#password').value
  });
  btn.disabled = false; btn.textContent = 'Se connecter';
  if(error) $('#login-msg').textContent = error.message;
  else checkAuth();
};

checkAuth();

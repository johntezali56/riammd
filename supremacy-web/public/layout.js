'use strict'

;(() => {
  const app = document.getElementById('app-screen')
  if (!app) return
  const find = id => document.getElementById(id)
  const legacyPanels = [...app.querySelectorAll('.action-panel')]
  const take = selector => {
    const node = app.querySelector(selector)
    if (node) node.remove()
    return node
  }
  const shell = document.createElement('div')
  shell.className = 'game-shell'
  const sidebar = document.createElement('aside')
  sidebar.className = 'sidebar'
  sidebar.innerHTML = '<div class="sidebar-brand"><span class="brand-crown">♛</span><div><strong>RIAM</strong><small>SUPREMACY 888</small></div></div><div class="nav-caption">COMMAND MENU</div><nav class="side-nav" aria-label="Game navigation"></nav><div class="sidebar-foot"><span class="online-dot"></span> MULTIPLAYER ONLINE</div>'
  const main = document.createElement('div')
  main.className = 'game-workspace'
  const top = document.createElement('header')
  top.className = 'game-topbar'
  top.innerHTML = '<button class="menu-toggle" type="button" aria-label="Open menu">☰</button><div class="top-brand"><strong>RIAM <b>· SUPREMACY 888</b></strong><small>GLOBAL STRATEGY · BUILD · CONQUER</small></div><div class="top-spacer"></div><div class="campaign-chip"><i></i><span>LIVE CAMPAIGN</span><small id="campaign-room-label">Connecting…</small></div><button class="account-toggle" type="button" aria-label="Account menu"><span class="account-avatar">♟</span><span class="account-toggle-label">ACCOUNT</span><b>⌄</b></button><div class="account-dropdown" hidden><div class="account-drop-head"><strong>Player account</strong><small id="account-user">Loading account…</small><span class="account-role">PLAYER PROFILE</span></div><button type="button" data-go="Account">◉ &nbsp; Account details</button><button type="button" data-go="Account">⚙ &nbsp; Preferences</button><button type="button" id="logout" class="logout-menu">⇥ &nbsp; Log out</button></div>'
  const content = document.createElement('main')
  content.className = 'page-content'
  const pageDefs = [
    ['Home','⌂','Campaign overview'],['World Map','◎','Territories and world control'],['My Nation','⚑','National overview and resources'],
    ['Construction','⚒','Build and upgrade infrastructure'],['Recruitment','♜','Train and manage your forces'],['Military','⚔','Move armies and manage wars'],
    ['Diplomacy','♧','Alliances and peace proposals'],['Trade & Loans','⇄','Exchange, share and lend resources'],
    ['Rewards & XP','✧','Progression, objectives and rewards'],['Campaign Chat','☷','Talk with other campaign players'],
    ['Activity','◷','Battle and campaign reports'],['Support','✉','Request help and resources'],['Admin Panel','♛','Owner controls and player support'],['Account','◉','Private account and browser settings']
  ]
  const pages = new Map()
  const nav = sidebar.querySelector('.side-nav')
  for (const [name,glyph,desc] of pageDefs) {
    const button=document.createElement('button'); button.type='button'; button.className='nav-item'; button.dataset.page=name
    button.innerHTML='<span class="nav-glyph">'+glyph+'</span><span>'+name+'</span>'; nav.append(button)
    const page=document.createElement('section'); page.className='game-page'; page.dataset.page=name; page.hidden=true
    page.innerHTML='<div class="page-heading"><div><div class="eyebrow">RIAM SUPREMACY 888</div><h1>'+name+'</h1><p>'+desc+'</p></div><span class="page-live"><i></i> LIVE</span></div>'
    pages.set(name,page); content.append(page)
  }
  const add=(page,node)=>{if(node)pages.get(page).append(node)}
  const card=(page,title,node)=>{if(!node)return;const wrap=document.createElement('section');wrap.className='panel game-card';const h=document.createElement('h2');h.textContent=title;wrap.append(h,node);pages.get(page).append(wrap)}
  const welcome=take('.welcome'); if(welcome) welcome.querySelector('#logout')?.remove()
  const stats=take('.stats')
  const columns=take('.columns')
  const world=columns?.children[0], nation=columns?.children[1]
  world?.remove(); nation?.remove()
  add('Home',welcome); add('Home',stats)
  const overview=document.createElement('section');overview.className='panel game-card home-overview';overview.innerHTML='<div class="home-overview-head"><div><div class="eyebrow">NATIONAL COMMAND</div><h2 id="home-nation-name">Your nation</h2><p id="home-nation-meta">Campaign overview</p></div><button type="button" class="quiet" id="home-open-nation">Open nation</button></div><div class="home-resource-strip" id="home-resource-strip"><div class="home-resource"><small>MONEY</small><strong>—</strong></div><div class="home-resource"><small>FOOD</small><strong>—</strong></div><div class="home-resource"><small>WOOD</small><strong>—</strong></div><div class="home-resource"><small>STEEL</small><strong>—</strong></div><div class="home-resource"><small>OIL</small><strong>—</strong></div></div><div class="home-metrics" id="home-metrics"><div><small>ONLINE PLAYERS</small><strong>—</strong></div><div><small>TERRITORIES HELD</small><strong>—</strong></div><div><small>ARMIES MOVING</small><strong>—</strong></div><div><small>GAME SPEED</small><strong>—</strong></div></div>';
  add('Home',overview)
  if(world){world.classList.add('panel','game-card','world-card');add('World Map',world)}
  if(nation){nation.classList.add('panel','game-card');add('My Nation',nation)}
  const build=take('#build-form'), recruit=take('#recruit-form'), trade=take('#trade-form'), actionMessage=take('#action-message')
  card('Construction','Construction orders',build); card('Recruitment','Recruitment orders',recruit); card('Trade & Loans','Resource exchange',trade); add('Trade & Loans',actionMessage)
  const progressPanel=take('.action-panel:has(#player-level)'); if(progressPanel){progressPanel.classList.add('game-card');add('Rewards & XP',progressPanel)}
  const requestPanel=take('.action-panel:has(#request-form)'); if(requestPanel){requestPanel.classList.add('game-card');add('Support',requestPanel)}
  const move=take('#move-form'), war=take('#war-form'), army=take('#army-list')?.parentElement, militaryMessage=take('#military-message')
  card('Military','Army movement',move); card('Military','Declare war',war); card('Military','Armies on the move',army); add('Military',militaryMessage)
  const diplomacyPanel=take('.action-panel:has(#diplomacy-form)'); if(diplomacyPanel){diplomacyPanel.classList.add('game-card');add('Diplomacy',diplomacyPanel)}
  const transfer=take('#transfer-form'), loan=take('#loan-form'), loans=take('#loan-list')?.parentElement, socialMessage=take('#social-message')
  card('Trade & Loans','Send resources',transfer); card('Trade & Loans','Offer a loan',loan); card('Trade & Loans','Loan records',loans); add('Trade & Loans',socialMessage)
  const eventPanel=take('.action-panel:has(#event-list)'); if(eventPanel){eventPanel.classList.add('game-card');add('Activity',eventPanel)}
  const chatPanel=take('.action-panel:has(#chat-messages)'); if(chatPanel){chatPanel.classList.add('game-card');add('Campaign Chat',chatPanel)}
  const ownerPanel=take('#owner-panel'); if(ownerPanel){ownerPanel.classList.add('game-card');add('Admin Panel',ownerPanel)}
  const preferences=take('.preferences'); if(preferences){preferences.classList.add('game-card');add('Account',preferences)}
  add('Home',take('#app-error'))
  const profile=document.createElement('section');profile.className='panel game-card account-summary'
  profile.innerHTML='<div class="eyebrow">SECURE PLAYER IDENTITY</div><h2>Account details</h2><p id="account-number">Your registered game identity will appear here.</p><p class="muted">Your account is private to your verified number. Log out when using a shared device.</p>'
  const logout=document.createElement('button');logout.type='button';logout.className='quiet account-logout';logout.textContent='Log out of this account';logout.addEventListener('click',()=>find('logout').click());profile.append(logout);add('Account',profile)
  legacyPanels.forEach(panel=>{if(!shell.contains(panel))panel.remove()})
  shell.append(sidebar,main);main.append(top,content);app.append(shell)
  const setPage=name=>{for(const [key,page] of pages)page.hidden=key!==name;nav.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===name));top.querySelector('.account-dropdown').hidden=true;sidebar.classList.remove('open');main.scrollTop=0;history.replaceState({},'',location.pathname+'#'+encodeURIComponent(name.toLowerCase().replaceAll(' ','-').replaceAll('&','and')))}
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)setPage(b.dataset.page)})
  top.querySelector('.menu-toggle').addEventListener('click',()=>sidebar.classList.toggle('open'))
  top.querySelector('.account-toggle').addEventListener('click',()=>{const d=top.querySelector('.account-dropdown');d.hidden=!d.hidden})
  top.querySelector('.account-dropdown').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)setPage(b.dataset.go)})
  document.addEventListener('click',e=>{if(!top.contains(e.target)&&!sidebar.contains(e.target))top.querySelector('.account-dropdown').hidden=true})
  find('home-open-nation').addEventListener('click',()=>setPage('My Nation'))
  window.riamNavigate=setPage
  window.riamSetDashboard=data=>{const game=data?.game||{};const player=game.player||{};const mine=(game.territories||[]).filter(t=>t.owner===data.user);const nation=player.capital||mine[0]?.key||'Unassigned';find('home-nation-name').textContent=String(nation).replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/\\b\\w/g,x=>x.toUpperCase());find('home-nation-meta').textContent=(data.isOwner?'GAME OWNER':'PLAYER')+' · Level '+(data.isOwner?'∞':(player.level||1))+' · '+mine.length+' territories';const res=player.res||{};find('home-resource-strip').innerHTML=['money','food','wood','steel','oil'].map(k=>'<div class="home-resource"><small>'+k.toUpperCase()+'</small><strong>'+(data.isOwner?'∞':new Intl.NumberFormat().format(Number(res[k]||0)))+'</strong></div>').join('');find('home-metrics').innerHTML=[['ONLINE PLAYERS',(game.onlinePlayers||0)+' / '+(game.players||0)],['TERRITORIES HELD',mine.length],['ARMIES MOVING',(game.armies||[]).length],['GAME SPEED',(game.speed||'—')+' h/min']].map(x=>'<div><small>'+x[0]+'</small><strong>'+x[1]+'</strong></div>').join('')}
  window.riamSetAccount=(user,isOwner,room)=>{const u=user||'Player';find('account-user').textContent=u;find('account-number').textContent='Registered game identity: '+u;find('campaign-room-label').textContent=room||'Shared campaign';top.querySelector('.account-role').textContent=isOwner?'GAME OWNER · ADMIN':'PLAYER ACCOUNT';top.querySelector('.account-avatar').textContent=isOwner?'♛':'♟';nav.querySelector('[data-page="Admin Panel"]').hidden=!isOwner;const p=find('owner-panel');if(p)p.hidden=!isOwner}
  const hash=decodeURIComponent(location.hash.slice(1));const initial=pageDefs.find(([n])=>n.toLowerCase().replaceAll(' ','-').replaceAll('&','and')===hash)?.[0]||'Home';setPage(initial)
})()

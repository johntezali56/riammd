'use strict'

;(() => {
  const app = document.getElementById('app-screen')
  if (!app || app.dataset.riamHudReady) return
  const $ = id => document.getElementById(id)
  const take = selector => {
    const node = app.querySelector(selector)
    if (node) node.remove()
    return node
  }
  const cleanMap = {
    nitedkingdom:['United Kingdom','gb'], rance:['France','fr'], spaln:['Spain','es'], spain:['Spain','es'],
    portgal:['Portugal','pt'], belgim:['Belgium','be'], kenya:['Kenya','ke'], italy:['Italy','it'],
    germany:['Germany','de'], netherlands:['Netherlands','nl'], unitedstates:['United States','us'],
    nitedstates:['United States','us'], unitedarabemirates:['United Arab Emirates','ae'], nitedarabemirates:['United Arab Emirates','ae'],
    austria:['Austria','at'], astria:['Austria','at'], switzerland:['Switzerland','ch'], luxembourg:['Luxembourg','lu'],
    lxemborg:['Luxembourg','lu'], portugal:['Portugal','pt'], finland:['Finland','fi'], inland:['Finland','fi'],
    lithuania:['Lithuania','lt'], lithania:['Lithuania','lt'], belarus:['Belarus','by'], belars:['Belarus','by'],
    ukraine:['Ukraine','ua'], kraine:['Ukraine','ua'], turkey:['Turkey','tr'], trkey:['Turkey','tr'],
    russia:['Russia','ru'], rssia:['Russia','ru'], saudiarabia:['Saudi Arabia','sa'], sadiarabia:['Saudi Arabia','sa'],
    afghanistan:['Afghanistan','af'], aghanistan:['Afghanistan','af'], southkorea:['South Korea','kr'], sothkorea:['South Korea','kr'],
    southafrica:['South Africa','za'], sotharica:['South Africa','za'], mozambique:['Mozambique','mz'], mozambiqe:['Mozambique','mz'],
    uganda:['Uganda','ug'], ganda:['Uganda','ug'], tunisia:['Tunisia','tn'], tnisia:['Tunisia','tn'],
    sudan:['Sudan','sd'], sdan:['Sudan','sd'], republicofthecongo:['Republic of the Congo','cg'], repblicothecongo:['Republic of the Congo','cg'],
    australia:['Australia','au'], astralia:['Australia','au'], peru:['Peru','pe'], per:['Peru','pe'],
    venezuela:['Venezuela','ve'], venezela:['Venezuela','ve'], cuba:['Cuba','cu'], cba:['Cuba','cu'],
    northmacedonia:['North Macedonia','mk'], bosniaandherzegovina:['Bosnia and Herzegovina','ba']
  }
  const title = key => {
    const raw = String(key || '').toLowerCase().replaceAll('_','').replaceAll('-','').replaceAll(' ','')
    if (cleanMap[raw]) return cleanMap[raw][0]
    return String(key || 'Unknown').replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase())
  }
  const iso = key => cleanMap[String(key||'').toLowerCase().replaceAll('_','').replaceAll('-','').replaceAll(' ','')]?.[1] || ''
  const shell=document.createElement('div'); shell.className='hud-shell'
  const top=document.createElement('header'); top.className='hud-topbar'
  top.innerHTML='<div class="hud-brand"><span class="hud-crown">♛</span><div><strong>RIAM <b>· SUPREMACY 888</b></strong><small>GLOBAL STRATEGY · BUILD · CONQUER</small></div></div><div class="hud-campaign"><i></i><span>LIVE CAMPAIGN</span><small id="campaign-room-label">Connecting…</small></div><button type="button" class="hud-bell" aria-label="Campaign activity" data-go="Activity">♧</button><button type="button" class="hud-account" aria-label="Open account menu"><span class="hud-flag" id="hud-player-flag">♟</span><span class="hud-account-label">PLAYER</span><b>⌄</b></button><div class="hud-account-menu" hidden><div class="hud-account-heading"><strong id="hud-account-name">Player Account</strong><small id="account-user">Loading account…</small><span id="hud-account-role">PLAYER</span><p>Level <b id="hud-account-level">1</b> · XP <b id="hud-account-xp">0</b></p></div><button type="button" data-go="Account">♙ &nbsp; Profile</button><button type="button" data-go="Account">⚙ &nbsp; Settings</button><button type="button" id="logout" class="hud-logout">⇥ &nbsp; Logout</button></div>'
  const resourceStrip=document.createElement('div');resourceStrip.className='hud-resource-strip';resourceStrip.id='hud-resource-strip'
  const resourceIcons={money:'▤',food:'♨',wood:'▥',steel:'⬟',oil:'▮'}
  for(const key of ['money','food','wood','steel','oil']){
    const el=document.createElement('button');el.type='button';el.className='hud-resource';el.dataset.go='Trade & Loans'
    el.innerHTML='<span class="hud-resource-icon">'+resourceIcons[key]+'</span><span class="hud-resource-copy"><small>'+key.toUpperCase()+'</small><strong data-resource="'+key+'">—</strong></span><i>＋</i>'
    resourceStrip.append(el)
  }
  const layout=document.createElement('div');layout.className='hud-layout'
  const drawer=document.createElement('aside');drawer.className='hud-drawer';drawer.innerHTML='<div class="hud-drawer-head"><span>♛</span><div><strong>COMMAND MENU</strong><small>RIAM SUPREMACY 888</small></div><button type="button" aria-label="Close menu">×</button></div><nav class="hud-drawer-nav"></nav><div class="hud-drawer-foot"><i></i> MULTIPLAYER CAMPAIGN</div>'
  const main=document.createElement('main');main.className='hud-main'
  const content=document.createElement('div');content.className='hud-pages'
  const navItems=[
    ['Home','⌂'],['World Map','◎'],['Military','⚔'],['Construction','♜'],['Trade & Loans','⇄'],
    ['My Nation','⚑'],['Recruitment','♟'],['Diplomacy','♧'],['Rewards & XP','✧'],['Campaign Chat','☷'],['Activity','◷'],['Support','✉'],['Admin Panel','♛'],['Account','◉']
  ]
  const pages=new Map(), nav=document.createElement('nav');nav.className='hud-bottom-nav'
  const makePage=(name,desc)=>{const page=document.createElement('section');page.className='hud-page';page.dataset.page=name;page.hidden=true;page.innerHTML='<div class="hud-page-heading"><div><small>RIAM · SUPREMACY 888</small><h1>'+name+'</h1><p>'+desc+'</p></div><span class="hud-live"><i></i> LIVE</span></div>';pages.set(name,page);content.append(page);return page}
  for(const [name,glyph] of navItems){
    const item=document.createElement('button');item.type='button';item.className='hud-drawer-item';item.dataset.page=name;item.innerHTML='<span>'+glyph+'</span>'+name;drawer.querySelector('nav').append(item)
  }
  const descriptions={'Home':'Your command overview','World Map':'Explore territories and campaign control','Military':'Army movement and war room','Construction':'Build, upgrade and recruit','Trade & Loans':'Exchange and share resources','My Nation':'National overview and economy','Recruitment':'Train and manage your forces','Diplomacy':'Alliances, peace and negotiations','Rewards & XP':'Progression, objectives and rewards','Campaign Chat':'Communicate with your campaign','Activity':'Live battle and campaign reports','Support':'Request resources from the owner','Admin Panel':'Owner controls and player administration','Account':'Your private player account'}
  for(const [name] of navItems)makePage(name,descriptions[name])
  for(const name of ['Home','World Map','Military','Construction','Trade & Loans','More']){
    const b=document.createElement('button');b.type='button';b.className='hud-tab';b.dataset.tab=name
    const glyph=navItems.find(x=>x[0]===name)?.[1]||'☰';b.innerHTML='<span>'+glyph+'</span><small>'+name+'</small>';nav.append(b)
  }
  const home=pages.get('Home')
  const welcome=take('.welcome');if(welcome){welcome.classList.add('hud-legacy-welcome');welcome.querySelector('#logout')?.remove();home.append(welcome)}
  const stats=take('.stats');if(stats){stats.classList.add('hud-legacy-stats');home.append(stats)}
  const columns=take('.columns')
  const world=columns?.children[0],nation=columns?.children[1];world?.remove();nation?.remove();columns?.remove()
  const mapPreview=document.createElement('section');mapPreview.className='hud-home-map-card'
  mapPreview.innerHTML='<div class="hud-card-heading"><div><small>TACTICAL OVERVIEW</small><h2>World Command Map</h2></div><button type="button" class="hud-outline" data-go="World Map">OPEN MAP ↗</button></div><div class="hud-map-preview"><div class="hud-map-art" aria-hidden="true"><svg viewBox="0 0 900 430" preserveAspectRatio="xMidYMid meet"><defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#17476b"/><stop offset="1" stop-color="#061b30"/></linearGradient><filter id="glow"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect width="900" height="430" rx="14" fill="url(#sea)"/><g fill="#47664e" stroke="#a9c49b" stroke-width="2" opacity=".96"><path d="M66 80 110 42 178 55 206 91 188 130 153 148 145 197 108 220 86 183 54 157Z"/><path d="M178 221 221 215 249 250 242 301 214 362 186 328 171 278Z"/><path d="M380 82 420 55 475 67 505 105 487 132 452 142 431 184 398 165 373 124Z"/><path d="M419 178 467 159 511 188 525 245 494 322 460 352 426 308 403 251Z"/><path d="M505 82 566 53 642 69 691 100 735 89 795 124 780 165 729 179 690 153 641 171 605 143 562 158 526 129Z"/><path d="M691 220 734 210 774 239 760 285 721 295 689 265Z"/><path d="M770 319 819 300 860 326 846 361 802 371 773 350Z"/></g><g stroke="#c7d7bd" stroke-width="1" opacity=".65" fill="none"><path d="M110 42 145 197M178 55 108 220M380 82 467 159M452 142 426 308M505 82 605 143M642 69 641 171M691 100 690 153"/></g><g class="hud-map-pin-layer" id="hud-home-map-pins"></g></svg></div><div class="hud-map-caption"><span>● YOUR TERRITORY</span><span>● OCCUPIED</span><span>● NEUTRAL</span></div></div>'
  mapPreview.addEventListener('click',()=>setPage('World Map'));home.append(mapPreview)
  const homeRight=document.createElement('div');homeRight.className='hud-home-side-grid'
  const overview=document.createElement('section');overview.className='hud-card hud-campaign-overview';overview.innerHTML='<h2>Campaign Overview</h2><div class="hud-overview-stats"><div><span>♟</span><small>Online Players</small><strong id="hud-online">—</strong></div><div><span>⚑</span><small>Territories Held</small><strong id="hud-held">—</strong></div><div><span>⚔</span><small>Armies Moving</small><strong id="hud-moving">—</strong></div><div><span>◷</span><small>Game Speed</small><strong id="hud-speed">—</strong></div></div>'
  const wars=document.createElement('section');wars.className='hud-card hud-war-card';wars.innerHTML='<h2>⚔ &nbsp;Active Wars</h2><div id="hud-wars">No active wars</div>'
  const reward=document.createElement('section');reward.className='hud-card hud-reward-card';reward.innerHTML='<div><span>🎁</span><div><strong>Next Reward</strong><small id="hud-reward-count">Loading timer…</small></div></div><button type="button" id="hud-claim-reward">Claim Reward</button>'
  homeRight.append(overview,wars,reward)
  const homeBottom=document.createElement('div');homeBottom.className='hud-home-bottom'
  const progression=take('.action-panel:has(#player-level)');if(progression){progression.classList.add('hud-card');const h=progression.querySelector('h2');if(h)h.textContent='Experience, Objectives & Rewards';pages.get('Rewards & XP').append(progression)}
  const quick=document.createElement('section');quick.className='hud-card hud-quick-card';quick.innerHTML='<h2>⚡ &nbsp;Quick Actions</h2><button type="button" data-go="Recruitment">♟ &nbsp; Train Units</button><button type="button" data-go="Construction">♜ &nbsp; Build Building</button><button type="button" data-go="Support">▣ &nbsp; Request Resources</button>'
  const exchange=document.createElement('section');exchange.className='hud-card hud-exchange-card';exchange.innerHTML='<h2>⇄ &nbsp;Resource Exchange</h2><button type="button" data-go="Trade & Loans">▤ &nbsp; Sell Resources</button><button type="button" data-go="Trade & Loans">▰ &nbsp; Buy Resources</button><button type="button" data-go="Trade & Loans" class="hud-emerald">⇄ &nbsp; Exchange</button>'
  const activity=document.createElement('section');activity.className='hud-card hud-recent-card';activity.innerHTML='<div class="hud-card-heading"><h2>Recent Activity</h2><button type="button" class="hud-text-link" data-go="Activity">View All →</button></div><div id="hud-recent-events"></div>'
  homeBottom.append(quick,exchange,activity)
  home.append(homeRight,homeBottom)
  const addPanel=(page,title,node)=>{if(!node)return;const card=document.createElement('section');card.className='hud-card hud-content-card';const h=document.createElement('h2');h.textContent=title;card.append(h,node);pages.get(page).append(card);return card}
  if(world){world.classList.add('hud-card','hud-content-card');const h=world.querySelector('h2');if(h)h.textContent='Territory Status · Live Data';pages.get('World Map').append(world)}
  const resources=take('#resources');const militaryOverview=take('#military');const diplomacyOverview=take('#diplomacy')
  const nationCard=document.createElement('section');nationCard.className='hud-card hud-content-card';nationCard.innerHTML='<div class="hud-card-heading"><div><small>YOUR NATION</small><h2>National Overview</h2></div><span class="hud-nation-badge" id="hud-nation-name">YOUR NATION</span></div>'
  if(resources)nationCard.append(resources);if(militaryOverview){const h=document.createElement('h3');h.textContent='Military';nationCard.append(h,militaryOverview)}if(diplomacyOverview){const h=document.createElement('h3');h.textContent='Diplomacy';nationCard.append(h,diplomacyOverview)}
  pages.get('My Nation').append(nationCard)
  const build=take('#build-form'),recruit=take('#recruit-form'),trade=take('#trade-form'),actionMessage=take('#action-message')
  addPanel('Construction','Build & Upgrade',build)
  if(recruit){const p=addPanel('Recruitment','Train Units',recruit);if(p)p.classList.add('hud-recruit-card')}
  const buildQueue=document.createElement('section');buildQueue.className='hud-card hud-content-card hud-build-queue'
  buildQueue.innerHTML='<h2>Construction Status</h2><div id="hud-build-queue-list" class="hud-build-queue-list"><p class="muted">Loading construction status…</p></div>'
  pages.get('Construction').append(buildQueue)
  if(trade)addPanel('Trade & Loans','Resource Exchange',trade)
  const transfer=take('#transfer-form'),loan=take('#loan-form'),loanList=$('loan-list'),loans=loanList?.parentElement,social=take('#social-message');if(loans)loans.remove()
  addPanel('Trade & Loans','Send Resources',transfer);addPanel('Trade & Loans','Loans & Repayments',loan);if(loans)addPanel('Trade & Loans','Loan Offers & Records',loans)
  if(social)pages.get('Trade & Loans').append(social);if(actionMessage)pages.get('Trade & Loans').append(actionMessage)
  const requestPanel=take('.action-panel:has(#request-form)');if(requestPanel){requestPanel.classList.add('hud-card');pages.get('Support').append(requestPanel)}
  const move=take('#move-form'),war=take('#war-form'),armyList=$('army-list'),army=armyList?.parentElement,militaryMessage=take('#military-message');if(army)army.remove()
  addPanel('Military','Army Movement',move);addPanel('Military','Active Wars & Declaration',war);if(army)addPanel('Military','Armies on the Move',army);if(militaryMessage)pages.get('Military').append(militaryMessage)
  const diplomacyPanel=take('.action-panel:has(#diplomacy-form)');if(diplomacyPanel){diplomacyPanel.classList.add('hud-card');pages.get('Diplomacy').append(diplomacyPanel)}
  const eventPanel=take('.action-panel:has(#event-list)');if(eventPanel){eventPanel.classList.add('hud-card');pages.get('Activity').append(eventPanel)}
  const chatPanel=take('.action-panel:has(#chat-messages)');if(chatPanel){chatPanel.classList.add('hud-card');pages.get('Campaign Chat').append(chatPanel)}
  const owner=take('#owner-panel');if(owner){owner.classList.add('hud-card');pages.get('Admin Panel').append(owner)}
  const preferences=take('.preferences');if(preferences){preferences.classList.add('hud-card');pages.get('Account').append(preferences)}
  const appError=take('#app-error');if(appError)pages.get('Home').append(appError)
  const accountCard=document.createElement('section');accountCard.className='hud-card hud-profile-card';accountCard.innerHTML='<small>SECURE PLAYER IDENTITY</small><h2>Account Details</h2><p id="account-number">Your registered number</p><p class="muted">This profile is private to your verified account.</p>';pages.get('Account').append(accountCard)
  const mapList=world?.querySelector('#territory-list')
  const mapScreen=document.createElement('section');mapScreen.className='hud-card hud-world-map-card';mapScreen.innerHTML='<div class="hud-card-heading"><div><small>GLOBAL THEATRE</small><h2>Interactive World Map</h2></div><span class="hud-nation-badge" id="hud-map-held">0 TERRITORIES</span></div><div class="hud-map-large"><svg viewBox="0 0 1000 480" role="img" aria-label="Tactical world map"><defs><linearGradient id="hud-ocean" x2="0" y2="1"><stop stop-color="#155078"/><stop offset="1" stop-color="#061b30"/></linearGradient><filter id="hud-map-glow"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect width="1000" height="480" rx="14" fill="url(#hud-ocean)"/><g fill="#385a4b" stroke="#a8c59d" stroke-width="2"><path d="M72 105 121 51 203 48 246 89 220 145 177 169 161 229 111 247 75 188Z"/><path d="M201 259 245 247 275 289 265 355 227 425 198 365 184 310Z"/><path d="M410 93 456 61 520 76 555 118 532 151 490 159 463 211 426 186 400 135Z"/><path d="M450 197 503 176 548 207 564 280 530 365 488 400 451 344 429 269Z"/><path d="M566 91 629 60 704 72 761 108 811 96 882 136 865 184 809 198 764 164 708 188 667 151 617 168 580 136Z"/><path d="M763 245 811 233 856 266 842 316 796 330 760 289Z"/><path d="M855 363 913 342 953 371 936 411 887 423 855 396Z"/></g><g stroke="#d1dfc8" opacity=".5" fill="none"><path d="M121 51 161 229M203 48 111 247M410 93 503 176M520 76 488 400M566 91 667 151M704 72 708 188M811 96 809 198"/></g><g id="hud-map-pins"></g></svg><div class="hud-map-key"><span class="own">● YOUR NATION</span><span class="occupied">● OCCUPIED</span><span class="neutral">● NEUTRAL</span></div></div><div class="hud-map-selected" id="hud-map-selected">Select a territory to inspect it.</div>'
  pages.get('World Map').prepend(mapScreen)
  if(mapList)mapList.classList.add('hud-map-territory-list')
  const mapPins=mapScreen.querySelector('#hud-map-pins')
  const mapHeld=mapScreen.querySelector('#hud-map-held')
  const homeMapPins=mapPreview.querySelector('#hud-home-map-pins')
  const positions={kenya:[555,300],uganda:[552,283],tanzania:[566,320],italy:[500,151],france:[477,146],germany:[500,126],spain:[457,167],unitedkingdom:[467,105],nitedkingdom:[467,105],china:[740,190],india:[665,236],brazil:[280,330],unitedstates:[205,170],nitedstates:[205,170],australia:[850,370],mozambique:[578,342],southafrica:[552,388],sotharica:[552,388]}
  const buildMap=()=>{if(!mapList||!mapPins||!mapHeld||!homeMapPins)return;mapPins.innerHTML='';const rows=[...mapList.querySelectorAll('.territory')];let own=0;rows.forEach((row,i)=>{const label=row.querySelector('span')?.textContent||'Territory';const status=row.querySelector('small')?.textContent||'NEUTRAL';if(status==='YOUR NATION')own++;const key=label.toLowerCase().replaceAll(' ','');const xy=positions[key]||[80+(i*83)%830,70+(i*47)%330];const color=status==='YOUR NATION'?'#35df8a':status==='OCCUPIED'?'#ed5555':'#c3d1df';const g=document.createElementNS('http://www.w3.org/2000/svg','g');g.setAttribute('transform','translate('+xy[0]+' '+xy[1]+')');g.setAttribute('class','hud-country-pin');g.dataset.country=label;g.innerHTML='<circle r="10" fill="'+color+'" stroke="#f6f1dc" stroke-width="2" filter="url(#hud-map-glow)"/><circle r="19" fill="'+color+'" opacity=".14"/>';g.addEventListener('click',()=>selectCountry(label,status));mapPins.append(g)});mapHeld.textContent=own+' TERRITORIES';homeMapPins.innerHTML=mapPins.innerHTML}
  const selectCountry=(name,status)=>{const selected=$('hud-map-selected');if(selected)selected.textContent=name+' · '+status;const n=pages.get('Military')?.querySelector('#move-destination');if(n){const option=[...n.options].find(o=>title(o.value)===name);if(option)n.value=option.value}const warSelect=$('war-player');if(warSelect){const opt=[...warSelect.options].find(o=>o.textContent.toLowerCase().includes(name.toLowerCase()));if(opt)warSelect.value=opt.value}}
  const decorateTerritoryRows=()=>{
    if(!mapList)return
    mapList.querySelectorAll('.territory').forEach(row=>{
      if(row.dataset.riamTerritoryDecorated==='1')return
      const nameNode=row.querySelector('span')
      if(!nameNode)return
      const rawName=nameNode.textContent.trim()
      const cleanName=title(rawName)
      const countryCode=iso(rawName)
      nameNode.textContent=cleanName
      row.dataset.riamTerritoryDecorated='1'
      if(countryCode){
        const flag=document.createElement('img')
        flag.className='hud-territory-flag'
        flag.src='https://flagcdn.com/'+countryCode+'.png'
        flag.alt=cleanName+' flag'
        flag.loading='lazy'
        flag.decoding='async'
        flag.width=24
        flag.height=16
        flag.style.cssText='width:24px;height:16px;object-fit:cover;border-radius:2px;flex:0 0 24px;display:inline-block;vertical-align:middle'
        row.prepend(flag)
      }
    })
  }
  if(mapList){
    decorateTerritoryRows()
    new MutationObserver(()=>{decorateTerritoryRows();buildMap()}).observe(mapList,{childList:true,subtree:true,characterData:true})
  }
  reward.querySelector('#hud-claim-reward')?.addEventListener('click',()=>$('claim-reward')?.click())
  const moreOverlay=document.createElement('div');moreOverlay.className='hud-drawer-scrim';moreOverlay.hidden=true
  const setPage=name=>{if(!pages.has(name))name='Home';for(const [key,page] of pages)page.hidden=key!==name;nav.querySelectorAll('.hud-tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));drawer.querySelectorAll('.hud-drawer-item').forEach(b=>b.classList.toggle('active',b.dataset.page===name));drawer.classList.remove('open');moreOverlay.hidden=true;main.scrollTop=0;history.replaceState({},'',location.pathname+'#'+encodeURIComponent(name.toLowerCase().replaceAll(' ','-').replaceAll('&','and')))}
  const openDrawer=()=>{drawer.classList.add('open');moreOverlay.hidden=false}
  drawer.querySelector('.hud-drawer-head button').addEventListener('click',()=>{drawer.classList.remove('open');moreOverlay.hidden=true})
  moreOverlay.addEventListener('click',()=>{drawer.classList.remove('open');moreOverlay.hidden=true})
  drawer.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)setPage(b.dataset.page)})
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;if(b.dataset.tab==='More')openDrawer();else setPage(b.dataset.tab)})
  top.querySelector('.hud-account').addEventListener('click',()=>{const m=top.querySelector('.hud-account-menu');m.hidden=!m.hidden})
  top.querySelector('.hud-account-menu').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)setPage(b.dataset.go)})
  top.querySelector('.hud-bell').addEventListener('click',()=>setPage('Activity'))
  document.addEventListener('click',e=>{if(!top.contains(e.target))top.querySelector('.hud-account-menu').hidden=true;const go=e.target.closest('[data-go]');if(go){e.preventDefault();setPage(go.dataset.go)}})
  const updateResources=data=>{const res=data?.game?.player?.res||{};for(const k of Object.keys(resourceIcons)){const target=resourceStrip.querySelector('[data-resource="'+k+'"]');if(target)target.textContent=data?.isOwner?'∞':new Intl.NumberFormat().format(Number(res[k]||0))}}
  const updateHome=data=>{const game=data?.game||{};const player=game.player||{};const mine=(game.territories||[]).filter(t=>t.owner===data?.user);const set=(id,value)=>{const node=$(id);if(node)node.textContent=value};const queue=$('hud-build-queue-list');if(queue){const active=mine.filter(t=>t.build&&t.build.type);queue.replaceChildren();if(!active.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No buildings are currently under construction.';queue.append(empty)}else{active.forEach(t=>{const item=document.createElement('div');item.className='hud-build-queue-item';const name=document.createElement('strong');name.textContent=title(t.key)+' · '+title(t.build.type)+' Level '+(t.build.level||1);const finish=document.createElement('small');finish.textContent='Expected completion: '+(Number(t.build.finishAt)?new Date(Number(t.build.finishAt)).toLocaleString():'Pending');item.append(name,finish);queue.append(item)})}}set('hud-online',(game.onlinePlayers||0)+' / '+(game.players||0));set('hud-held',mine.length);set('hud-moving',(game.armies||[]).length);set('hud-speed',(game.speed||'—')+' h/min');set('hud-nation-name',title(mine[0]?.key||player.capital||'Your nation'));set('hud-account-level',data?.isOwner?'∞':(player.level||1));set('hud-account-xp',data?.isOwner?'∞':new Intl.NumberFormat().format(player.xp||0));set('hud-account-name',data?.isOwner?'Admin Account':'Player Account');set('hud-account-role',data?.isOwner?'♛ GAME OWNER':'PLAYER');const role=$('hud-account-role');if(role)role.className=data?.isOwner?'owner':'player';set('hud-player-flag',iso(mine[0]?.key||player.capital)?'⚑':'♟');set('hud-wars',(game.wars||[]).length?((game.wars||[]).length+' active campaign wars'):'No active wars');set('hud-reward-count',$('reward-countdown')?.textContent||'Reward timer');const events=$('event-list'),recent=$('hud-recent-events');if(recent)recent.innerHTML=events?[...events.querySelectorAll('.event-item')].slice(0,3).map(e=>e.outerHTML).join(''):'No recent activity';updateResources(data);buildMap()}
  window.riamNavigate=setPage
  window.riamSetDashboard=data=>{updateHome(data)}
  window.riamSetAccount=(user,isOwner,room)=>{const set=(id,value)=>{const node=$(id);if(node)node.textContent=value};set('account-user',user||'Player');set('account-number','Registered game identity: '+(user||'Player'));set('campaign-room-label',room||'Shared campaign');set('hud-account-role',isOwner?'♛ GAME OWNER':'PLAYER');set('hud-account-name',isOwner?'Admin Account':'Player Account');set('hud-account-level',isOwner?'∞':'1');set('hud-account-xp',isOwner?'∞':'0');const admin=drawer.querySelector('[data-page="Admin Panel"]');if(admin)admin.hidden=!isOwner}

  const cyberTerritories={
    nitedkingdom:['United Kingdom','gb','826'],unitedkingdom:['United Kingdom','gb','826'],rance:['France','fr','250'],france:['France','fr','250'],spaln:['Spain','es','724'],spain:['Spain','es','724'],
    portgal:['Portugal','pt','620'],portugal:['Portugal','pt','620'],belgim:['Belgium','be','056'],belgium:['Belgium','be','056'],kenya:['Kenya','ke','404'],
    italy:['Italy','it','380'],germany:['Germany','de','276'],netherlands:['Netherlands','nl','528'],
    uganda:['Uganda','ug','800'],tanzania:['Tanzania','tz','834'],mozambique:['Mozambique','mz','508'],
    southafrica:['South Africa','za','710'],unitedstates:['United States','us','840'],nitedstates:['United States','us','840'],
    china:['China','cn','156'],india:['India','in','356'],russia:['Russia','ru','643'],brazil:['Brazil','br','076'],
    australia:['Australia','au','036'],japan:['Japan','jp','392'],canada:['Canada','ca','124'],ukraine:['Ukraine','ua','804'],
    turkey:['Turkey','tr','792'],poland:['Poland','pl','616'],sweden:['Sweden','se','752'],norway:['Norway','no','578'],
    finland:['Finland','fi','246'],egypt:['Egypt','eg','818'],nigeria:['Nigeria','ng','566'],ethiopia:['Ethiopia','et','231']
  };
  const cyberMeta=raw=>{const key=String(raw||'').toLowerCase().replace(/[^a-z0-9]/g,'');const x=cyberTerritories[key];return x?{name:x[0],iso2:x[1],isoNum:x[2]}:{name:title(raw),iso2:'',isoNum:''}};
  const cyberScript=(src,test)=>new Promise((resolve,reject)=>{if(test()){resolve();return}let s=[...document.scripts].find(x=>x.src===src);if(s){s.addEventListener('load',resolve,{once:true});s.addEventListener('error',reject,{once:true});return}s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s)});
  const renderCyberMaps=async()=>{
    const targets=[...document.querySelectorAll('.hud-map-large,.hud-map-art')];if(!targets.length)return;
    try{
      await Promise.all([
        cyberScript('https://cdn.jsdelivr.net/npm/d3@7',()=>!!window.d3),
        cyberScript('https://cdn.jsdelivr.net/npm/topojson-client@3',()=>!!window.topojson),
        cyberScript('https://code.iconify.design/iconify-icon/2.1.0/iconify-icon.min.js',()=>!!customElements.get('iconify-icon'))
      ]);
      const d3=window.d3,topo=window.topojson,res=await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
      if(!res.ok)throw new Error('World map fetch failed');
      const world=await res.json(),features=topo.feature(world,world.objects.countries).features;
      const draw=(host,index)=>{
        host.innerHTML='';
        const w=1000,h=480,svg=d3.select(host).append('svg').attr('viewBox','0 0 '+w+' '+h).attr('role','img').attr('aria-label','Touch interactive world map');
        const defs=svg.append('defs'),grad=defs.append('linearGradient').attr('id','cyber-grad-'+index);
        grad.append('stop').attr('offset','0%').attr('stop-color','#38bdf8');grad.append('stop').attr('offset','55%').attr('stop-color','#a855f7');grad.append('stop').attr('offset','100%').attr('stop-color','#ec4899');
        const filter=defs.append('filter').attr('id','cyber-glow-'+index).attr('x','-60%').attr('y','-60%').attr('width','220%').attr('height','220%');
        filter.append('feDropShadow').attr('dx',0).attr('dy',0).attr('stdDeviation',3).attr('flood-color','#38bdf8').attr('flood-opacity',.85);
        svg.append('rect').attr('width',w).attr('height',h).attr('fill','#061426');
        const projection=d3.geoNaturalEarth1().fitExtent([[8,8],[w-8,h-8]],{type:'FeatureCollection',features}),path=d3.geoPath(projection);
        const zoom=svg.append('g'),group=zoom.append('g'),rows=mapList?[...mapList.querySelectorAll('.territory')]:[];
        const state=new Map();
        rows.forEach(row=>{const m=cyberMeta(row.dataset.key||row.querySelector('span')?.textContent);if(m.isoNum)state.set(m.isoNum,row.querySelector('small')?.textContent||'NEUTRAL')});
        const fill=s=>s==='YOUR NATION'?'rgba(34,197,94,.55)':s==='OCCUPIED'?'rgba(239,68,68,.55)':'rgba(15,23,42,.75)';
        const stroke=s=>s==='YOUR NATION'?'#4ade80':s==='OCCUPIED'?'#f87171':'url(#cyber-grad-'+index+')';
        const paths=group.selectAll('path').data(features).join('path').attr('d',path).attr('class','riam-country')
          .attr('data-iso-num',d=>String(d.id).padStart(3,'0'))
          .attr('fill',d=>fill(state.get(String(d.id).padStart(3,'0'))||'NEUTRAL'))
          .attr('stroke',d=>stroke(state.get(String(d.id).padStart(3,'0'))||'NEUTRAL'))
          .attr('stroke-width',.75).attr('filter','url(#cyber-glow-'+index+')')
          .on('click',(ev,d)=>{const id=String(d.id).padStart(3,'0'),row=rows.find(r=>cyberMeta(r.dataset.key||r.querySelector('span')?.textContent).isoNum===id),name=row?.querySelector('span')?.textContent||d.properties?.name||'Territory',status=state.get(id)||'NEUTRAL';selectCountry(name,status);const meta=cyberMeta(name),panel=$('hud-map-selected');if(panel)panel.innerHTML='<strong>'+meta.name+'</strong><span>'+status+'</span>'+(meta.iso2?'<img alt="" src="https://flagcdn.com/w40/'+meta.iso2+'.png">':'')});
        const own=features.find(f=>state.get(String(f.id).padStart(3,'0'))==='YOUR NATION'),enemy=features.find(f=>state.get(String(f.id).padStart(3,'0'))==='OCCUPIED');
        if(own&&enemy){const a=path.centroid(own),b=path.centroid(enemy);zoom.append('path').attr('class','riam-trajectory').attr('d','M'+a[0]+','+a[1]+' Q'+((a[0]+b[0])/2)+','+((a[1]+b[1])/2-55)+' '+b[0]+','+b[1])}
        svg.call(d3.zoom().scaleExtent([1,8]).on('zoom',ev=>zoom.attr('transform',ev.transform)));
        return {paths,fill,stroke};
      };
      const maps=targets.map(draw);
      const refresh=()=>{const rows=mapList?[...mapList.querySelectorAll('.territory')]:[],state=new Map();rows.forEach(row=>{const m=cyberMeta(row.dataset.key||row.querySelector('span')?.textContent);if(m.isoNum)state.set(m.isoNum,row.querySelector('small')?.textContent||'NEUTRAL')});maps.forEach(m=>m.paths.attr('fill',d=>m.fill(state.get(String(d.id).padStart(3,'0'))||'NEUTRAL')).attr('stroke',d=>m.stroke(state.get(String(d.id).padStart(3,'0'))||'NEUTRAL')))};
      if(mapList)new MutationObserver(refresh).observe(mapList,{childList:true,subtree:true,characterData:true});refresh();
    }catch(e){targets.forEach(t=>t.innerHTML='<div class="hud-map-fallback">HOLOGRAPHIC MAP OFFLINE · LIVE TERRITORY DATA BELOW</div>')}
    const resourceIcons={money:'game-icons:cash',food:'game-icons:wheat',wood:'game-icons:wood-pile',steel:'game-icons:metal-bar',oil:'game-icons:oil-drum'};
    document.querySelectorAll('.hud-crown,.hud-drawer-head>span').forEach(el=>el.innerHTML='<iconify-icon icon="game-icons:crown"></iconify-icon>');
    document.querySelectorAll('[data-resource]').forEach(el=>{const host=el.closest('.hud-resource'),key=el.dataset.resource;if(host&&!host.querySelector('iconify-icon')){const icon=document.createElement('iconify-icon');icon.setAttribute('icon',resourceIcons[key]||'game-icons:cash');icon.className='hud-metal-icon';host.querySelector('.hud-resource-icon')?.replaceWith(icon)}});
  };

  const hash=decodeURIComponent(location.hash.slice(1));const initial=navItems.find(([name])=>name.toLowerCase().replaceAll(' ','-').replaceAll('&','and')===hash)?.[0]||'Home'
  main.append(content);layout.append(drawer,main);shell.append(top,resourceStrip,layout,nav,moreOverlay);app.querySelectorAll('.action-panel').forEach(el=>el.remove());app.append(shell)
  app.dataset.riamHudReady='1'
  setPage(initial)
  buildMap()
  renderCyberMaps()
  app.querySelectorAll('.hud-card').forEach(card=>{const parent=card.parentElement;if(!parent||parent.classList.contains('hud-frame-wrap'))return;const wrap=document.createElement('div');wrap.className='hud-frame-wrap';parent.insertBefore(wrap,card);wrap.append(card)})
})()

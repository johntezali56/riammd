'use strict'

;(() => {
  const app = document.getElementById('app-screen')
  if (!app || app.dataset.riamHudReady) return
  app.dataset.riamHudReady = '1'
  const $ = id => document.getElementById(id)
  const legacyPanels = [...app.querySelectorAll('.action-panel')]
  const take = selector => {
    const node = app.querySelector(selector)
    if (node) node.remove()
    return node
  }

  const cleanMap = {
    nitedkingdom: ['United Kingdom', 'gb', '826'],
    unitedkingdom: ['United Kingdom', 'gb', '826'],
    rance: ['France', 'fr', '250'],
    france: ['France', 'fr', '250'],
    spaln: ['Spain', 'es', '724'],
    spain: ['Spain', 'es', '724'],
    portgal: ['Portugal', 'pt', '620'],
    portugal: ['Portugal', 'pt', '620'],
    belgim: ['Belgium', 'be', '056'],
    belgium: ['Belgium', 'be', '056'],
    kenya: ['Kenya', 'ke', '404'],
    italy: ['Italy', 'it', '380'],
    germany: ['Germany', 'de', '276'],
    netherlands: ['Netherlands', 'nl', '528'],
    unitedstates: ['United States', 'us', '840'],
    nitedstates: ['United States', 'us', '840'],
    unitedarabemirates: ['United Arab Emirates', 'ae', '784'],
    nitedarabemirates: ['United Arab Emirates', 'ae', '784'],
    austria: ['Austria', 'at', '040'],
    astria: ['Austria', 'at', '040'],
    switzerland: ['Switzerland', 'ch', '756'],
    luxembourg: ['Luxembourg', 'lu', '442'],
    lxemborg: ['Luxembourg', 'lu', '442'],
    finland: ['Finland', 'fi', '246'],
    inland: ['Finland', 'fi', '246'],
    lithuania: ['Lithuania', 'lt', '440'],
    lithania: ['Lithuania', 'lt', '440'],
    belarus: ['Belarus', 'by', '112'],
    belars: ['Belarus', 'by', '112'],
    ukraine: ['Ukraine', 'ua', '804'],
    kraine: ['Ukraine', 'ua', '804'],
    turkey: ['Turkey', 'tr', '792'],
    trkey: ['Turkey', 'tr', '792'],
    russia: ['Russia', 'ru', '643'],
    rssia: ['Russia', 'ru', '643'],
    saudiarabia: ['Saudi Arabia', 'sa', '682'],
    sadiarabia: ['Saudi Arabia', 'sa', '682'],
    afghanistan: ['Afghanistan', 'af', '004'],
    aghanistan: ['Afghanistan', 'af', '004'],
    southkorea: ['South Korea', 'kr', '410'],
    sothkorea: ['South Korea', 'kr', '410'],
    southafrica: ['South Africa', 'za', '710'],
    sotharica: ['South Africa', 'za', '710'],
    mozambique: ['Mozambique', 'mz', '508'],
    mozambiqe: ['Mozambique', 'mz', '508'],
    uganda: ['Uganda', 'ug', '800'],
    ganda: ['Uganda', 'ug', '800'],
    tanzania: ['Tanzania', 'tz', '834'],
    tunisia: ['Tunisia', 'tn', '788'],
    tnisia: ['Tunisia', 'tn', '788'],
    sudan: ['Sudan', 'sd', '729'],
    sdan: ['Sudan', 'sd', '729'],
    republicofthecongo: ['Republic of the Congo', 'cg', '178'],
    repblicothecongo: ['Republic of the Congo', 'cg', '178'],
    australia: ['Australia', 'au', '036'],
    astralia: ['Australia', 'au', '036'],
    peru: ['Peru', 'pe', '604'],
    per: ['Peru', 'pe', '604'],
    venezuela: ['Venezuela', 've', '862'],
    venezela: ['Venezuela', 've', '862'],
    cuba: ['Cuba', 'cu', '192'],
    cba: ['Cuba', 'cu', '192'],
    northmacedonia: ['North Macedonia', 'mk', '807'],
    bosniaandherzegovina: ['Bosnia and Herzegovina', 'ba', '070'],
    china: ['China', 'cn', '156'],
    india: ['India', 'in', '356'],
    brazil: ['Brazil', 'br', '076'],
    japan: ['Japan', 'jp', '392'],
    canada: ['Canada', 'ca', '124'],
    poland: ['Poland', 'pl', '616'],
    sweden: ['Sweden', 'se', '752'],
    norway: ['Norway', 'no', '578'],
    egypt: ['Egypt', 'eg', '818'],
    nigeria: ['Nigeria', 'ng', '566'],
    ethiopia: ['Ethiopia', 'et', '231']
  }

  const normKey = key => String(key || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const title = key => {
    const raw = normKey(key)
    if (cleanMap[raw]) return cleanMap[raw][0]
    return String(key || 'Unknown')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replaceAll('_', ' ')
      .replaceAll('-', ' ')
      .replace(/\b\w/g, c => c.toUpperCase())
  }
  const iso = key => cleanMap[normKey(key)]?.[1] || ''
  const isoNum = key => cleanMap[normKey(key)]?.[2] || ''

  const shell = document.createElement('div')
  shell.className = 'hud-shell'

  const top = document.createElement('header')
  top.className = 'hud-topbar'
  top.innerHTML =
    '<div class="hud-brand"><span class="hud-crown">♛</span><div><strong>RIAM <b>· SUPREMACY 888</b></strong><small>GLOBAL STRATEGY · BUILD · CONQUER</small></div></div>' +
    '<div class="hud-campaign"><i></i><span>LIVE CAMPAIGN</span><small id="campaign-room-label">Connecting…</small></div>' +
    '<button type="button" class="hud-bell" aria-label="Campaign activity" data-go="Activity">♧</button>' +
    '<button type="button" class="hud-account" aria-label="Open account menu"><span class="hud-flag" id="hud-player-flag">♟</span><span class="hud-account-label">PLAYER</span><b>⌄</b></button>' +
    '<div class="hud-account-menu" hidden>' +
      '<div class="hud-account-heading"><strong id="hud-account-name">Player Account</strong><small id="account-user">Loading account…</small><span id="hud-account-role">PLAYER</span><p>Level <b id="hud-account-level">1</b> · XP <b id="hud-account-xp">0</b></p></div>' +
      '<button type="button" data-go="Account">♙ &nbsp; Profile</button>' +
      '<button type="button" data-go="Account">⚙ &nbsp; Settings</button>' +
      '<button type="button" id="logout" class="hud-logout">⇥ &nbsp; Logout</button>' +
    '</div>'

  const resourceStrip = document.createElement('div')
  resourceStrip.className = 'hud-resource-strip'
  resourceStrip.id = 'hud-resource-strip'
  const resourceIcons = { money: '▤', food: '♨', wood: '▥', steel: '⬟', oil: '▮' }
  for (const key of ['money', 'food', 'wood', 'steel', 'oil']) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'hud-resource'
    el.dataset.go = 'Trade & Loans'
    el.innerHTML =
      '<span class="hud-resource-icon">' + resourceIcons[key] + '</span>' +
      '<span class="hud-resource-copy"><small>' + key.toUpperCase() + '</small><strong data-resource="' + key + '">—</strong></span>' +
      '<i>＋</i>'
    resourceStrip.append(el)
  }

  const layout = document.createElement('div')
  layout.className = 'hud-layout'

  const drawer = document.createElement('aside')
  drawer.className = 'hud-drawer'
  drawer.innerHTML =
    '<div class="hud-drawer-head"><span>♛</span><div><strong>COMMAND MENU</strong><small>RIAM SUPREMACY 888</small></div><button type="button" aria-label="Close menu">×</button></div>' +
    '<nav class="hud-drawer-nav"></nav>' +
    '<div class="hud-drawer-foot"><i></i> MULTIPLAYER CAMPAIGN</div>'

  const main = document.createElement('main')
  main.className = 'hud-main'

  const content = document.createElement('div')
  content.className = 'hud-pages'

  const navItems = [
    ['Home', '⌂'], ['World Map', '◎'], ['Military', '⚔'], ['Construction', '♜'], ['Trade & Loans', '⇄'],
    ['My Nation', '⚑'], ['Recruitment', '♟'], ['Diplomacy', '♧'], ['Rewards & XP', '✧'],
    ['Campaign Chat', '☷'], ['Activity', '◷'], ['Support', '✉'], ['Admin Panel', '♛'], ['Account', '◉']
  ]

  const pages = new Map()
  const nav = document.createElement('nav')
  nav.className = 'hud-bottom-nav'

  const makePage = (name, desc) => {
    const page = document.createElement('section')
    page.className = 'hud-page'
    page.dataset.page = name
    page.hidden = true
    page.innerHTML =
      '<div class="hud-page-heading"><div><small>RIAM · SUPREMACY 888</small><h1>' + name + '</h1><p>' + desc + '</p></div><span class="hud-live"><i></i> LIVE</span></div>'
    pages.set(name, page)
    content.append(page)
    return page
  }

  for (const [name, glyph] of navItems) {
    const item = document.createElement('button')
    item.type = 'button'
    item.className = 'hud-drawer-item'
    item.dataset.page = name
    item.innerHTML = '<span>' + glyph + '</span>' + name
    drawer.querySelector('nav').append(item)
  }

  const descriptions = {
    Home: 'Your command overview',
    'World Map': 'Explore territories and campaign control',
    Military: 'Army movement and war room',
    Construction: 'Build, upgrade and recruit',
    'Trade & Loans': 'Exchange and share resources',
    'My Nation': 'National overview and economy',
    Recruitment: 'Train and manage your forces',
    Diplomacy: 'Alliances, peace and negotiations',
    'Rewards & XP': 'Progression, objectives and rewards',
    'Campaign Chat': 'Communicate with your campaign',
    Activity: 'Live battle and campaign reports',
    Support: 'Request resources from the owner',
    'Admin Panel': 'Owner controls and player administration',
    Account: 'Your private player account'
  }

  for (const [name] of navItems) makePage(name, descriptions[name])

  for (const name of ['Home', 'World Map', 'Military', 'Construction', 'Trade & Loans', 'More']) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'hud-tab'
    b.dataset.tab = name
    const glyph = navItems.find(x => x[0] === name)?.[1] || '☰'
    b.innerHTML = '<span>' + glyph + '</span><small>' + name + '</small>'
    nav.append(b)
  }

  const home = pages.get('Home')
  const welcome = take('.welcome')
  if (welcome) {
    welcome.classList.add('hud-legacy-welcome')
    welcome.querySelector('#logout')?.remove()
    home.append(welcome)
  }
  const stats = take('.stats')
  if (stats) {
    stats.classList.add('hud-legacy-stats')
    home.append(stats)
  }

  const columns = take('.columns')
  const world = columns?.children[0]
  const nation = columns?.children[1]
  world?.remove()
  nation?.remove()
  columns?.remove()

  const mapPreview = document.createElement('section')
  mapPreview.className = 'hud-home-map-card'
  mapPreview.innerHTML =
    '<div class="hud-card-heading"><div><small>TACTICAL OVERVIEW</small><h2>World Command Map</h2></div><button type="button" class="hud-outline" data-go="World Map">OPEN MAP ↗</button></div>' +
    '<div class="hud-map-preview"><div class="hud-map-art" aria-hidden="true"></div><div class="hud-map-caption"><span>● YOUR TERRITORY</span><span>● OCCUPIED</span><span>● NEUTRAL</span></div></div>'
  mapPreview.addEventListener('click', () => setPage('World Map'))
  home.append(mapPreview)

  const homeRight = document.createElement('div')
  homeRight.className = 'hud-home-side-grid'

  const overview = document.createElement('section')
  overview.className = 'hud-card hud-campaign-overview'
  overview.innerHTML =
    '<h2>Campaign Overview</h2><div class="hud-overview-stats">' +
    '<div><span>♟</span><small>Online Players</small><strong id="hud-online">—</strong></div>' +
    '<div><span>⚑</span><small>Territories Held</small><strong id="hud-held">—</strong></div>' +
    '<div><span>⚔</span><small>Armies Moving</small><strong id="hud-moving">—</strong></div>' +
    '<div><span>◷</span><small>Game Speed</small><strong id="hud-speed">—</strong></div></div>'

  const wars = document.createElement('section')
  wars.className = 'hud-card hud-war-card'
  wars.innerHTML = '<h2>⚔ &nbsp;Active Wars</h2><div id="hud-wars">No active wars</div>'

  const reward = document.createElement('section')
  reward.className = 'hud-card hud-reward-card'
  reward.innerHTML =
    '<div><span>🎁</span><div><strong>Next Reward</strong><small id="hud-reward-count">Loading timer…</small></div></div>' +
    '<button type="button" id="hud-claim-reward">Claim Reward</button>'

  homeRight.append(overview, wars, reward)

  const homeBottom = document.createElement('div')
  homeBottom.className = 'hud-home-bottom'

  const panelByChild = id => {
    const el = app.querySelector('#' + id)
    if (!el) return null
    const panel = el.closest('.action-panel, .progress-card, section') || el.parentElement
    if (panel && panel !== app) panel.remove()
    return panel
  }

  const progression = panelByChild('player-level')
  if (progression) {
    progression.classList.add('hud-card')
    const h = progression.querySelector('h2')
    if (h) h.textContent = 'Player Progression'
    pages.get('Rewards & XP').append(progression)
  }

  const quick = document.createElement('section')
  quick.className = 'hud-card hud-quick-card'
  quick.innerHTML =
    '<h2>⚡ &nbsp;Quick Actions</h2>' +
    '<button type="button" data-go="Recruitment">♟ &nbsp; Train Units</button>' +
    '<button type="button" data-go="Construction">♜ &nbsp; Build Building</button>' +
    '<button type="button" data-go="Support">▣ &nbsp; Request Resources</button>'

  const exchange = document.createElement('section')
  exchange.className = 'hud-card hud-exchange-card'
  exchange.innerHTML =
    '<h2>⇄ &nbsp;Resource Exchange</h2>' +
    '<button type="button" data-go="Trade & Loans">▤ &nbsp; Sell Resources</button>' +
    '<button type="button" data-go="Trade & Loans">▰ &nbsp; Buy Resources</button>' +
    '<button type="button" data-go="Trade & Loans" class="hud-emerald">⇄ &nbsp; Exchange</button>'

  const activity = document.createElement('section')
  activity.className = 'hud-card hud-recent-card'
  activity.innerHTML =
    '<div class="hud-card-heading"><h2>Recent Activity</h2><button type="button" class="hud-text-link" data-go="Activity">View All →</button></div>' +
    '<div id="hud-recent-events"></div>'

  homeBottom.append(quick, exchange, activity)
  home.append(homeRight, homeBottom)

  const addPanel = (page, heading, node) => {
    if (!node) return null
    const card = document.createElement('section')
    card.className = 'hud-card hud-content-card'
    const h = document.createElement('h2')
    h.textContent = heading
    card.append(h, node)
    pages.get(page).append(card)
    return card
  }

  if (world) {
    world.classList.add('hud-card', 'hud-content-card')
    const h = world.querySelector('h2')
    if (h) h.textContent = 'Territory Status · Live Data'
    pages.get('World Map').append(world)
  }

  const resources = take('#resources')
  const militaryOverview = take('#military')
  const diplomacyOverview = take('#diplomacy')
  const nationCard = document.createElement('section')
  nationCard.className = 'hud-card hud-content-card'
  nationCard.innerHTML =
    '<div class="hud-card-heading"><div><small>YOUR NATION</small><h2>National Overview</h2></div><span class="hud-nation-badge" id="hud-nation-name">YOUR NATION</span></div>'
  if (resources) nationCard.append(resources)
  if (militaryOverview) {
    const h = document.createElement('h3')
    h.textContent = 'Military'
    nationCard.append(h, militaryOverview)
  }
  if (diplomacyOverview) {
    const h = document.createElement('h3')
    h.textContent = 'Diplomacy'
    nationCard.append(h, diplomacyOverview)
  }
  pages.get('My Nation').append(nationCard)

  const build = take('#build-form')
  const recruit = take('#recruit-form')
  const trade = take('#trade-form')
  const actionMessage = take('#action-message')
  addPanel('Construction', 'Build & Upgrade Structures', build)
  if (recruit) {
    const p = addPanel('Recruitment', 'Train & Deploy Units', recruit)
    if (p) p.classList.add('hud-recruit-card')
  }
  if (trade) addPanel('Trade & Loans', 'Resource Exchange', trade)

  const transfer = take('#transfer-form')
  const loan = take('#loan-form')
  const loanList = app.querySelector('#loan-list') || $('loan-list')
  const loans = loanList?.parentElement
  const social = take('#social-message')
  if (loans) loans.remove()
  addPanel('Trade & Loans', 'Send Resources', transfer)
  addPanel('Trade & Loans', 'Loans & Repayments', loan)
  if (loans) addPanel('Trade & Loans', 'Loan Offers & Records', loans)
  if (social) pages.get('Trade & Loans').append(social)
  if (actionMessage) pages.get('Construction').append(actionMessage)

  const requestPanel = panelByChild('request-form')
  if (requestPanel) {
    requestPanel.classList.add('hud-card')
    pages.get('Support').append(requestPanel)
  }

  const move = take('#move-form')
  const war = take('#war-form')
  const armyList = app.querySelector('#army-list') || $('army-list')
  const army = armyList?.parentElement
  const militaryMessage = take('#military-message')
  if (army) army.remove()
  addPanel('Military', 'Army Movement', move)
  addPanel('Military', 'Active Wars & Declaration', war)
  if (army) addPanel('Military', 'Armies on the Move', army)
  if (militaryMessage) pages.get('Military').append(militaryMessage)

  const diplomacyPanel = panelByChild('diplomacy-form')
  if (diplomacyPanel) {
    diplomacyPanel.classList.add('hud-card')
    pages.get('Diplomacy').append(diplomacyPanel)
  }

  const eventPanel = panelByChild('event-list')
  if (eventPanel) {
    eventPanel.classList.add('hud-card')
    pages.get('Activity').append(eventPanel)
  }

  const chatPanel = panelByChild('chat-messages')
  if (chatPanel) {
    chatPanel.classList.add('hud-card')
    pages.get('Campaign Chat').append(chatPanel)
  }

  const owner = take('#owner-panel')
  if (owner) {
    owner.classList.add('hud-card')
    owner.hidden = false
    pages.get('Admin Panel').append(owner)
  }

  const preferences = take('.preferences')
  if (preferences) {
    preferences.classList.add('hud-card')
    pages.get('Account').append(preferences)
  }

  const appError = take('#app-error')
  if (appError) pages.get('Home').append(appError)

  const accountCard = document.createElement('section')
  accountCard.className = 'hud-card hud-profile-card'
  accountCard.innerHTML =
    '<small>SECURE PLAYER IDENTITY</small><h2>Account Details</h2><p id="account-number">Your registered number</p><p class="muted">This profile is private to your verified account.</p>'
  pages.get('Account').append(accountCard)

  const quick = document.createElement('section')
  quick.className = 'hud-card hud-quick-card'
  quick.innerHTML =
    '<h2>⚡ &nbsp;Quick Actions</h2>' +
    '<button type="button" data-go="Recruitment">♟ &nbsp; Train Units</button>' +
    '<button type="button" data-go="Construction">♜ &nbsp; Build Building</button>' +
    '<button type="button" data-go="Support">▣ &nbsp; Request Resources</button>'

  const exchange = document.createElement('section')
  exchange.className = 'hud-card hud-exchange-card'
  exchange.innerHTML =
    '<h2>⇄ &nbsp;Resource Exchange</h2>' +
    '<button type="button" data-go="Trade & Loans">▤ &nbsp; Sell Resources</button>' +
    '<button type="button" data-go="Trade & Loans">▰ &nbsp; Buy Resources</button>' +
    '<button type="button" data-go="Trade & Loans" class="hud-emerald">⇄ &nbsp; Exchange</button>'

  const activity = document.createElement('section')
  activity.className = 'hud-card hud-recent-card'
  activity.innerHTML =
    '<div class="hud-card-heading"><h2>Recent Activity</h2><button type="button" class="hud-text-link" data-go="Activity">View All →</button></div>' +
    '<div id="hud-recent-events"></div>'

  homeBottom.append(quick, exchange, activity)
  home.append(homeRight, homeBottom)

  const addPanel = (page, heading, node) => {
    if (!node) return null
    const card = document.createElement('section')
    card.className = 'hud-card hud-content-card'
    const h = document.createElement('h2')
    h.textContent = heading
    card.append(h, node)
    pages.get(page).append(card)
    return card
  }

  if (world) {
    world.classList.add('hud-card', 'hud-content-card')
    const h = world.querySelector('h2')
    if (h) h.textContent = 'Territory Status · Live Data'
    pages.get('World Map').append(world)
  }

  const resources = take('#resources')
  const militaryOverview = take('#military')
  const diplomacyOverview = take('#diplomacy')
  const nationCard = document.createElement('section')
  nationCard.className = 'hud-card hud-content-card'
  nationCard.innerHTML =
    '<div class="hud-card-heading"><div><small>YOUR NATION</small><h2>National Overview</h2></div><span class="hud-nation-badge" id="hud-nation-name">YOUR NATION</span></div>'
  if (resources) nationCard.append(resources)
  if (militaryOverview) {
    const h = document.createElement('h3')
    h.textContent = 'Military'
    nationCard.append(h, militaryOverview)
  }
  if (diplomacyOverview) {
    const h = document.createElement('h3')
    h.textContent = 'Diplomacy'
    nationCard.append(h, diplomacyOverview)
  }
  pages.get('My Nation').append(nationCard)

  const build = take('#build-form')
  const recruit = take('#recruit-form')
  const trade = take('#trade-form')
  const actionMessage = take('#action-message')
  addPanel('Construction', 'Construction & Recruitment', build)
  if (recruit) {
    const p = addPanel('Construction', 'Train Units', recruit)
    if (p) p.classList.add('hud-recruit-card')
  }
  if (trade) addPanel('Trade & Loans', 'Resource Exchange', trade)

  const transfer = take('#transfer-form')
  const loan = take('#loan-form')
  const loanList = app.querySelector('#loan-list') || $('loan-list')
  const loans = loanList?.parentElement
  const social = take('#social-message')
  if (loans) loans.remove()
  addPanel('Trade & Loans', 'Send Resources', transfer)
  addPanel('Trade & Loans', 'Loans & Repayments', loan)
  if (loans) addPanel('Trade & Loans', 'Loan Offers & Records', loans)
  if (social) pages.get('Trade & Loans').append(social)
  if (actionMessage) pages.get('Trade & Loans').append(actionMessage)

  const requestPanel = take('.action-panel:has(#request-form)')
  if (requestPanel) {
    requestPanel.classList.add('hud-card')
    pages.get('Support').append(requestPanel)
  }

  const move = take('#move-form')
  const war = take('#war-form')
  const armyList = app.querySelector('#army-list') || $('army-list')
  const army = armyList?.parentElement
  const militaryMessage = take('#military-message')
  if (army) army.remove()
  addPanel('Military', 'Army Movement', move)
  addPanel('Military', 'Active Wars & Declaration', war)
  if (army) addPanel('Military', 'Armies on the Move', army)
  if (militaryMessage) pages.get('Military').append(militaryMessage)

  const diplomacyPanel = take('.action-panel:has(#diplomacy-form)')
  if (diplomacyPanel) {
    diplomacyPanel.classList.add('hud-card')
    pages.get('Diplomacy').append(diplomacyPanel)
  }

  const eventPanel = take('.action-panel:has(#event-list)')
  if (eventPanel) {
    eventPanel.classList.add('hud-card')
    pages.get('Activity').append(eventPanel)
  }

  const chatPanel = take('.action-panel:has(#chat-messages)')
  if (chatPanel) {
    chatPanel.classList.add('hud-card')
    pages.get('Campaign Chat').append(chatPanel)
  }

  const owner = take('#owner-panel')
  if (owner) {
    owner.classList.add('hud-card')
    pages.get('Admin Panel').append(owner)
  }

  const preferences = take('.preferences')
  if (preferences) {
    preferences.classList.add('hud-card')
    pages.get('Account').append(preferences)
  }

  const appError = take('#app-error')
  if (appError) pages.get('Home').append(appError)

  const accountCard = document.createElement('section')
  accountCard.className = 'hud-card hud-profile-card'
  accountCard.innerHTML =
    '<small>SECURE PLAYER IDENTITY</small><h2>Account Details</h2><p id="account-number">Your registered number</p><p class="muted">This profile is private to your verified account.</p>'
  pages.get('Account').append(accountCard)

  // Clean up any leftover empty .action-panel wrappers so nothing pushes the HUD off-screen
  legacyPanels.forEach(panel => {
    if (!shell.contains(panel)) panel.remove()
  })
  app.querySelectorAll('.action-panel').forEach(panel => {
    if (!shell.contains(panel)) panel.remove()
  })

  const mapList = world?.querySelector('#territory-list')
  const mapScreen = document.createElement('section')
  mapScreen.className = 'hud-card hud-world-map-card'
  mapScreen.innerHTML =
    '<div class="hud-card-heading"><div><small>GLOBAL THEATRE</small><h2>Interactive World Map</h2></div><span class="hud-nation-badge" id="hud-map-held">0 TERRITORIES</span></div>' +
    '<div class="hud-map-large"></div>' +
    '<div class="hud-map-key"><span class="own">● YOUR NATION</span><span class="occupied">● OCCUPIED</span><span class="neutral">● NEUTRAL</span></div>' +
    '<div class="hud-map-selected" id="hud-map-selected">Tap any country on the map to inspect it.</div>'
  pages.get('World Map').prepend(mapScreen)

  if (mapList) mapList.classList.add('hud-map-territory-list')

  const selectCountry = (rawName, status) => {
    const clean = title(rawName)
    const code = iso(rawName)
    const selectedEl = mapScreen.querySelector('#hud-map-selected')
    if (selectedEl) {
      selectedEl.innerHTML =
        (code ? '<img alt="" src="https://flagcdn.com/w40/' + code + '.png" style="height:14px;vertical-align:middle;margin-right:7px;border-radius:2px">' : '') +
        '<strong>' + clean + '</strong> · ' + status
    }
    const moveDest = pages.get('Military').querySelector('#move-destination')
    if (moveDest) {
      const option = [...moveDest.options].find(o => title(o.value) === clean)
      if (option) moveDest.value = option.value
    }
    const warSelect = pages.get('Military').querySelector('#war-player')
    if (warSelect) {
      const opt = [...warSelect.options].find(o => o.textContent.toLowerCase().includes(clean.toLowerCase()))
      if (opt) warSelect.value = opt.value
    }
  }

  let isDecoratingList = false
  const decorateTerritoryRows = () => {
    if (!mapList || isDecoratingList) return
    isDecoratingList = true
    try {
      const rows = [...mapList.querySelectorAll('.territory')]
      let ownCount = 0
      rows.forEach(row => {
        const span = row.querySelector('span')
        const small = row.querySelector('small')
        const status = (small?.textContent || 'NEUTRAL').trim()
        if (status === 'YOUR NATION') ownCount++
        const rawKey = row.dataset.rawKey || span?.textContent || ''
        if (!row.dataset.rawKey && rawKey) row.dataset.rawKey = rawKey
        const cleanName = title(row.dataset.rawKey)
        const code = iso(row.dataset.rawKey)
        if (span && span.dataset.cleaned !== '1') {
          span.dataset.cleaned = '1'
          span.innerHTML =
            (code ? '<img alt="" src="https://flagcdn.com/w40/' + code + '.png" style="width:20px;height:14px;object-fit:cover;border-radius:2px;margin-right:8px;vertical-align:middle">' : '') +
            cleanName
        }
        if (small) {
          small.style.color = status === 'YOUR NATION' ? '#4ade80' : status === 'OCCUPIED' ? '#f87171' : '#9fb3c8'
          small.style.border = status === 'YOUR NATION' ? '1px solid #22c55e' : status === 'OCCUPIED' ? '1px solid #ef4444' : '1px solid #334155'
        }
      })
      const badge = mapScreen.querySelector('#hud-map-held')
      if (badge) badge.textContent = ownCount + ' TERRITORIES'
    } finally {
      isDecoratingList = false
    }
  }

  const moreOverlay = document.createElement('div')
  moreOverlay.className = 'hud-drawer-scrim'
  moreOverlay.hidden = true

  const setPage = name => {
    if (!pages.has(name)) name = 'Home'
    for (const [key, page] of pages) page.hidden = key !== name
    nav.querySelectorAll('.hud-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name))
    drawer.querySelectorAll('.hud-drawer-item').forEach(b => b.classList.toggle('active', b.dataset.page === name))
    drawer.classList.remove('open')
    moreOverlay.hidden = true
    main.scrollTop = 0
    history.replaceState({}, '', location.pathname + '#' + encodeURIComponent(name.toLowerCase().replaceAll(' ', '-').replaceAll('&', 'and')))
  }

  const openDrawer = () => {
    drawer.classList.add('open')
    moreOverlay.hidden = false
  }

  drawer.querySelector('.hud-drawer-head button').addEventListener('click', () => {
    drawer.classList.remove('open')
    moreOverlay.hidden = true
  })
  moreOverlay.addEventListener('click', () => {
    drawer.classList.remove('open')
    moreOverlay.hidden = true
  })
  drawer.addEventListener('click', e => {
    const b = e.target.closest('[data-page]')
    if (b) setPage(b.dataset.page)
  })
  nav.addEventListener('click', e => {
    const b = e.target.closest('[data-tab]')
    if (!b) return
    if (b.dataset.tab === 'More') openDrawer()
    else setPage(b.dataset.tab)
  })
  top.querySelector('.hud-account').addEventListener('click', () => {
    const m = top.querySelector('.hud-account-menu')
    m.hidden = !m.hidden
  })
  top.querySelector('.hud-account-menu').addEventListener('click', e => {
    const b = e.target.closest('[data-go]')
    if (b) setPage(b.dataset.go)
  })
  top.querySelector('.hud-bell').addEventListener('click', () => setPage('Activity'))
  reward.querySelector('#hud-claim-reward').addEventListener('click', () => $('claim-reward')?.click())

  document.addEventListener('click', e => {
    if (!top.contains(e.target)) top.querySelector('.hud-account-menu').hidden = true
    const go = e.target.closest('[data-go]')
    if (go) {
      e.preventDefault()
      setPage(go.dataset.go)
    }
  })

  const updateResources = data => {
    const res = data?.game?.player?.res || {}
    for (const k of Object.keys(resourceIcons)) {
      const target = resourceStrip.querySelector('[data-resource="' + k + '"]')
      if (target) target.textContent = data?.isOwner ? '∞' : new Intl.NumberFormat().format(Number(res[k] || 0))
    }
  }

  const updateHome = data => {
    const game = data?.game || {}
    const player = game.player || {}
    const mine = (game.territories || []).filter(t => t.owner === data.user)
    const level = data.isOwner ? '∞' : (player.level || 1)
    const nationKey = mine[0]?.key || player.capital || ''
    const nationIso = iso(nationKey)

    if ($('hud-online')) $('hud-online').textContent = (game.onlinePlayers || 0) + ' / ' + (game.players || 0)
    if ($('hud-held')) $('hud-held').textContent = mine.length
    if ($('hud-moving')) $('hud-moving').textContent = (game.armies || []).length
    if ($('hud-speed')) $('hud-speed').textContent = (game.speed || '—') + ' h/min'
    if ($('hud-nation-name')) $('hud-nation-name').textContent = title(nationKey || 'Your nation')
    if ($('hud-account-level')) $('hud-account-level').textContent = level
    if ($('hud-account-xp')) $('hud-account-xp').textContent = data.isOwner ? '∞' : new Intl.NumberFormat().format(player.xp || 0)
    if ($('hud-account-name')) $('hud-account-name').textContent = data.isOwner ? 'Admin Account' : 'Player Account'
    if ($('hud-account-role')) {
      $('hud-account-role').textContent = data.isOwner ? '♛ GAME OWNER' : 'PLAYER'
      $('hud-account-role').className = data.isOwner ? 'owner' : 'player'
    }
    const flagEl = $('hud-player-flag')
    if (flagEl) {
      flagEl.innerHTML = nationIso
        ? '<img alt="" src="https://flagcdn.com/w40/' + nationIso + '.png" style="width:22px;height:16px;object-fit:cover;border-radius:3px">'
        : '♟'
    }
    if ($('hud-wars')) $('hud-wars').textContent = (game.wars || []).length ? ((game.wars || []).length + ' active campaign wars') : 'No active wars'
    if ($('hud-reward-count')) $('hud-reward-count').textContent = $('reward-countdown')?.textContent || 'Reward timer'

    const events = $('event-list')
    if ($('hud-recent-events')) {
      $('hud-recent-events').innerHTML = events
        ? [...events.querySelectorAll('.event-item')].slice(0, 3).map(e => e.outerHTML).join('')
        : 'No recent activity'
    }
    updateResources(data)
    decorateTerritoryRows()
  }

  window.riamNavigate = setPage
  window.riamSetDashboard = data => updateHome(data)
  window.riamSetAccount = (user, isOwner, room) => {
    if ($('account-user')) $('account-user').textContent = user || 'Player'
    if ($('account-number')) $('account-number').textContent = 'Registered game identity: ' + (user || 'Player')
    if ($('campaign-room-label')) $('campaign-room-label').textContent = room || 'Shared campaign'
    if ($('hud-account-role')) $('hud-account-role').textContent = isOwner ? '♛ GAME OWNER' : 'PLAYER'
    if ($('hud-account-name')) $('hud-account-name').textContent = isOwner ? 'Admin Account' : 'Player Account'
    if ($('hud-account-level')) $('hud-account-level').textContent = isOwner ? '∞' : '1'
    if ($('hud-account-xp')) $('hud-account-xp').textContent = isOwner ? '∞' : '0'
    const admin = drawer.querySelector('[data-page="Admin Panel"]')
    if (admin) admin.hidden = !isOwner
  }

  const cyberScript = (src, test) => new Promise((resolve, reject) => {
    if (test()) { resolve(); return }
    let s = [...document.scripts].find(x => x.src === src)
    if (s) {
      s.addEventListener('load', resolve, { once: true })
      s.addEventListener('error', reject, { once: true })
      return
    }
    s = document.createElement('script')
    s.src = src
    s.onload = resolve
    s.onerror = reject
    document.head.append(s)
  })

  const renderCyberMaps = async () => {
    const targets = [...shell.querySelectorAll('.hud-map-large, .hud-map-art')]
    if (!targets.length) return
    try {
      await Promise.all([
        cyberScript('https://cdn.jsdelivr.net/npm/d3@7', () => !!window.d3),
        cyberScript('https://cdn.jsdelivr.net/npm/topojson-client@3', () => !!window.topojson),
        cyberScript('https://code.iconify.design/iconify-icon/2.1.0/iconify-icon.min.js', () => !!customElements.get('iconify-icon'))
      ])
      const d3 = window.d3
      const topo = window.topojson
      const res = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json')
      if (!res.ok) throw new Error('World map fetch failed')
      const worldData = await res.json()
      const features = topo.feature(worldData, worldData.objects.countries).features

      const getStateMap = () => {
        const rows = mapList ? [...mapList.querySelectorAll('.territory')] : []
        const state = new Map()
        rows.forEach(row => {
          const raw = row.dataset.rawKey || row.querySelector('span')?.textContent || ''
          const num = isoNum(raw)
          if (num) state.set(num, (row.querySelector('small')?.textContent || 'NEUTRAL').trim())
        })
        return { rows, state }
      }

      const draw = (host, index) => {
        host.innerHTML = ''
        const w = 1000
        const h = 480
        const svg = d3.select(host).append('svg').attr('viewBox', '0 0 ' + w + ' ' + h).attr('role', 'img').attr('aria-label', 'Tactical world map')
        const defs = svg.append('defs')
        const grad = defs.append('linearGradient').attr('id', 'cyber-grad-' + index)
        grad.append('stop').attr('offset', '0%').attr('stop-color', '#38bdf8')
        grad.append('stop').attr('offset', '55%').attr('stop-color', '#a855f7')
        grad.append('stop').attr('offset', '100%').attr('stop-color', '#ec4899')

        const filter = defs.append('filter').attr('id', 'cyber-glow-' + index).attr('x', '-60%').attr('y', '-60%').attr('width', '220%').attr('height', '220%')
        filter.append('feDropShadow').attr('dx', 0).attr('dy', 0).attr('stdDeviation', 3).attr('flood-color', '#38bdf8').attr('flood-opacity', 0.85)

        svg.append('rect').attr('width', w).attr('height', h).attr('fill', '#061426')
        const projection = d3.geoNaturalEarth1().fitExtent([[8, 8], [w - 8, h - 8]], { type: 'FeatureCollection', features })
        const path = d3.geoPath(projection)
        const zoom = svg.append('g')
        const group = zoom.append('g')
        const { rows, state } = getStateMap()

        const fill = s => s === 'YOUR NATION' ? 'rgba(34,197,94,.55)' : s === 'OCCUPIED' ? 'rgba(239,68,68,.55)' : 'rgba(15,23,42,.75)'
        const stroke = s => s === 'YOUR NATION' ? '#4ade80' : s === 'OCCUPIED' ? '#f87171' : 'url(#cyber-grad-' + index + ')'

        const paths = group.selectAll('path')
          .data(features)
          .join('path')
          .attr('d', path)
          .attr('class', 'riam-country')
          .attr('data-iso-num', d => String(d.id).padStart(3, '0'))
          .attr('fill', d => fill(state.get(String(d.id).padStart(3, '0')) || 'NEUTRAL'))
          .attr('stroke', d => stroke(state.get(String(d.id).padStart(3, '0')) || 'NEUTRAL'))
          .attr('stroke-width', 0.75)
          .attr('filter', 'url(#cyber-glow-' + index + ')')
          .on('click', (ev, d) => {
            const id = String(d.id).padStart(3, '0')
            const row = rows.find(r => isoNum(r.dataset.rawKey || r.querySelector('span')?.textContent) === id)
            const rawName = row?.dataset.rawKey || d.properties?.name || 'Territory'
            const status = state.get(id) || 'NEUTRAL'
            selectCountry(rawName, status)
          })

        const arcLayer = zoom.append('g')
        const drawArc = st => {
          arcLayer.selectAll('*').remove()
          const own = features.find(f => st.get(String(f.id).padStart(3, '0')) === 'YOUR NATION')
          const enemy = features.find(f => st.get(String(f.id).padStart(3, '0')) === 'OCCUPIED')
          if (own && enemy) {
            const a = path.centroid(own)
            const b = path.centroid(enemy)
            arcLayer.append('path')
              .attr('class', 'riam-trajectory')
              .attr('d', 'M' + a[0] + ',' + a[1] + ' Q' + ((a[0] + b[0]) / 2) + ',' + ((a[1] + b[1]) / 2 - 55) + ' ' + b[0] + ',' + b[1])
          }
        }
        drawArc(state)

        svg.call(d3.zoom().scaleExtent([1, 8]).on('zoom', ev => zoom.attr('transform', ev.transform)))
        return { paths, fill, stroke, drawArc }
      }

      const maps = targets.map(draw)
      const refresh = () => {
        decorateTerritoryRows()
        const { state } = getStateMap()
        maps.forEach(m => {
          m.paths
            .attr('fill', d => m.fill(state.get(String(d.id).padStart(3, '0')) || 'NEUTRAL'))
            .attr('stroke', d => m.stroke(state.get(String(d.id).padStart(3, '0')) || 'NEUTRAL'))
          m.drawArc(state)
        })
      }

      if (mapList) {
        new MutationObserver(refresh).observe(mapList, { childList: true, subtree: true, characterData: true })
      }
      refresh()
    } catch (e) {
      targets.forEach(t => {
        t.innerHTML = '<div class="hud-map-fallback">HOLOGRAPHIC MAP OFFLINE · LIVE TERRITORY DATA BELOW</div>'
      })
    }

    const iconMap = {
      money: 'game-icons:cash',
      food: 'game-icons:wheat',
      wood: 'game-icons:wood-pile',
      steel: 'game-icons:metal-bar',
      oil: 'game-icons:oil-drum'
    }
    shell.querySelectorAll('.hud-crown, .hud-drawer-head > span').forEach(el => {
      el.innerHTML = '<iconify-icon icon="game-icons:crown"></iconify-icon>'
    })
    shell.querySelectorAll('[data-resource]').forEach(el => {
      const host = el.closest('.hud-resource')
      const key = el.dataset.resource
      if (host && !host.querySelector('iconify-icon')) {
        const icon = document.createElement('iconify-icon')
        icon.setAttribute('icon', iconMap[key] || 'game-icons:cash')
        icon.className = 'hud-metal-icon'
        host.querySelector('.hud-resource-icon')?.replaceWith(icon)
      }
    })
  }

  main.append(content)
  layout.append(drawer, main)
  shell.append(top, resourceStrip, layout, nav, moreOverlay)
  app.append(shell)

  shell.querySelectorAll('.hud-card').forEach(card => {
    if (card.parentElement?.classList.contains('hud-frame-wrap')) return
    const wrap = document.createElement('div')
    wrap.className = 'hud-frame-wrap'
    card.parentNode.insertBefore(wrap, card)
    wrap.append(card)
  })

  if (mapList) {
    new MutationObserver(decorateTerritoryRows).observe(mapList, { childList: true, subtree: true })
    decorateTerritoryRows()
  }

  const hash = decodeURIComponent(location.hash.slice(1))
  const initial = navItems.find(([name]) => name.toLowerCase().replaceAll(' ', '-').replaceAll('&', 'and') === hash)?.[0] || 'Home'
  setPage(initial)
  renderCyberMaps()
})()

'use strict'

const $ = id => document.getElementById(id)
let catalog = null
let eventSource = null
let currentUser = null
let currentGame = null

function number(value) {
  return new Intl.NumberFormat().format(Number(value || 0))
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}

function titleCase(value) {
  return String(value || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replaceAll('-', ' ')
    .replace(/\b\w/g, char => char.toUpperCase())
}

function setOptions(id, items, emptyLabel) {
  const select = $(id)
  if (!select) return
  if (!items.length) {
    select.innerHTML = `<option value="">${escapeHtml(emptyLabel)}</option>`
    select.disabled = true
    return
  }
  select.disabled = false
  select.innerHTML = items.map(item => `<option value="${escapeHtml(item.value)}">${escapeHtml(item.label)}</option>`).join('')
}

const FALLBACK_CATALOG = {
  buildings: [
    { key: 'barracks', name: 'Barracks', hours: 6, cost: { money: 80, wood: 60 }, info: 'Unlocks cavalry; training -15%/lvl' },
    { key: 'workshop', name: 'Workshop', hours: 10, cost: { money: 150, wood: 80, steel: 60 }, info: 'Unlocks armored cars, artillery, tanks' },
    { key: 'airport', name: 'Airport', hours: 14, cost: { money: 300, steel: 150, oil: 80 }, info: 'Unlocks fighters & bombers' },
    { key: 'shipyard', name: 'Shipyard', hours: 14, cost: { money: 300, wood: 150, steel: 120 }, info: 'Coastal only: unlocks naval fleet' },
    { key: 'industry', name: 'Industry', hours: 8, cost: { money: 200, wood: 100, steel: 50 }, info: '+25% resource production/lvl' },
    { key: 'fortress', name: 'Fortress', hours: 12, cost: { money: 250, steel: 120 }, info: '+20% territory defense/lvl' }
  ],
  units: [
    { key: 'infantry', name: 'Infantry', branch: 'land', att: 2, dif: 3, vel: 4, cost: { money: 10, food: 5 } },
    { key: 'cavalry', name: 'Cavalry', branch: 'land', att: 4, dif: 2, vel: 12, cost: { money: 25, food: 10 } },
    { key: 'armored_car', name: 'Armored Car', branch: 'land', att: 5, dif: 5, vel: 20, cost: { money: 40, steel: 15, oil: 5 } },
    { key: 'artillery', name: 'Artillery', branch: 'land', att: 10, dif: 3, vel: 3, cost: { money: 60, steel: 30 } },
    { key: 'tank', name: 'Tank', branch: 'land', att: 12, dif: 10, vel: 8, cost: { money: 100, steel: 50, oil: 20 } },
    { key: 'fighter', name: 'Fighter', branch: 'air', att: 8, dif: 8, vel: 90, cost: { money: 90, steel: 30, oil: 30 } },
    { key: 'bomber', name: 'Bomber', branch: 'air', att: 20, dif: 4, vel: 70, cost: { money: 150, steel: 60, oil: 40 } },
    { key: 'submarine', name: 'Submarine', branch: 'sea', att: 16, dif: 5, vel: 35, cost: { money: 140, steel: 60, oil: 40 } },
    { key: 'destroyer', name: 'Destroyer', branch: 'sea', att: 9, dif: 7, vel: 55, cost: { money: 120, steel: 50, oil: 30 } },
    { key: 'cruiser', name: 'Cruiser', branch: 'sea', att: 14, dif: 12, vel: 45, cost: { money: 200, steel: 90, oil: 50 } },
    { key: 'battleship', name: 'Battleship', branch: 'sea', att: 30, dif: 25, vel: 30, cost: { money: 400, steel: 180, oil: 90 } }
  ]
}

async function loadCatalog() {
  if (!catalog) {
    try {
      const res = await request('/api/catalog')
      catalog = (res?.buildings?.length && res?.units?.length) ? res : FALLBACK_CATALOG
    } catch {
      catalog = FALLBACK_CATALOG
    }
  }
  return catalog
}

function renderActions(mine = []) {
  const territoryItems = mine.map(t => ({ value: t.key, label: titleCase(t.key) }))
  setOptions('build-territory', territoryItems, 'No owned territory available')
  setOptions('recruit-territory', territoryItems, 'No owned territory available')
  if (catalog) {
    setOptions('build-type', catalog.buildings.map(b => ({
      value: b.key,
      label: `${b.name || titleCase(b.key)} (${Number(b.hours ?? b.time ?? 0)}h)`
    })), 'No buildings')
    setOptions('recruit-type', catalog.units.map(u => {
      const key = String(u.key || '')
      const branch = u.branch || (['fighter', 'bomber'].includes(key) ? 'air' : ['submarine', 'destroyer', 'cruiser', 'battleship'].includes(key) ? 'sea' : 'land')
      return { value: key, label: `${u.name || titleCase(key)} (${branch})` }
    }), 'No units')
  }
  const enabled = mine.length > 0
  for (const id of ['build-territory', 'build-type', 'recruit-territory', 'recruit-type']) {
    const el = $(id)
    if (el) el.disabled = !enabled
  }
  const buildBtn = document.querySelector('#build-form button')
  const recruitBtn = document.querySelector('#recruit-form button')
  if (buildBtn) buildBtn.disabled = !enabled
  if (recruitBtn) recruitBtn.disabled = !enabled
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`)
  return data
}

function showAuth() {
  if ($('auth-screen')) $('auth-screen').hidden = false
  if ($('app-screen')) $('app-screen').hidden = true
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
}

function showApp() {
  if ($('auth-screen')) $('auth-screen').hidden = true
  if ($('app-screen')) $('app-screen').hidden = false
}

function render(data) {
  if ($('connection')) $('connection').innerHTML = '<i></i> Connected'
  if ($('room-title')) $('room-title').textContent = 'Campaign room'
  currentUser = data.user
  if ($('player-label')) $('player-label').textContent = data.phone || data.user
  window.riamSetAccount?.(data.phone || data.user, data.isOwner, 'Shared campaign')
  window.riamSetDashboard?.(data)

  const game = data.game
  currentGame = game
  const profile = game?.player || null
  if (profile) {
    const level = Number(profile.level || 1)
    const xp = Number(profile.xp || 0)
    const target = Number(profile.nextLevelXp || level * 250)
    if ($('player-level')) $('player-level').textContent = data.isOwner ? 'Level ∞' : 'Level ' + level
    if ($('player-xp')) $('player-xp').textContent = data.isOwner ? '∞ XP' : number(xp) + ' / ' + number(target) + ' XP'
    if ($('xp-bar')) $('xp-bar').style.width = data.isOwner ? '100%' : Math.min(100, target ? xp / target * 100 : 0) + '%'
    if ($('objectives-list')) $('objectives-list').innerHTML = (profile.objectives?.tasks || []).map(task => '<div class="objective-item"><div><strong>' + escapeHtml(task.title) + '</strong><small>' + number(task.progress) + ' / ' + number(task.target) + '</small></div><button type="button" data-objective-id="' + escapeHtml(task.id) + '" ' + (task.claimed || task.progress < task.target ? 'disabled' : '') + '>' + (task.claimed ? 'Claimed' : 'Claim reward') + '</button></div>').join('') || '<p class="muted">No objectives available.</p>'
    if ($('inventory-list')) $('inventory-list').innerHTML = Object.entries(profile.inventory || {}).filter(([, amount]) => Number(amount) > 0).map(([item, amount]) => '<div class="inventory-item"><span>' + escapeHtml(item.replaceAll('_', ' ')) + ' × ' + number(amount) + '</span><button type="button" data-use-item="' + escapeHtml(item) + '">Use</button></div>').join('') || '<p class="muted">No special items yet.</p>'
    if ($('claim-reward')) $('claim-reward').dataset.availableAt = String(profile.rewardAvailableAt || 0)
    if ($('hud-reward-btn')) $('hud-reward-btn').dataset.availableAt = String(profile.rewardAvailableAt || 0)
  }

  if ($('owner-panel')) $('owner-panel').hidden = !data.isOwner
  if (data.isOwner) loadAdminPanel().catch(error => { if ($('admin-message')) $('admin-message').textContent = error.message })
  loadSocialPanel().catch(error => { if ($('social-message')) $('social-message').textContent = error.message })
  loadChat().catch(error => { if ($('chat-messages')) $('chat-messages').textContent = error.message })

  if (!game) {
    if ($('players')) $('players').textContent = number(data.onlinePlayers || 0)
    if ($('territories')) $('territories').textContent = '0'
    if ($('armies')) $('armies').textContent = '0'
    if ($('speed')) $('speed').textContent = 'No game yet'
    if ($('territory-list')) $('territory-list').innerHTML = '<p class="muted">No active game was found yet.</p>'
    if ($('resources')) $('resources').innerHTML = '<p class="muted">No player profile yet.</p>'
    renderActions()
    return
  }

  const nationPicker = $('nation-picker')
  const showPicker = Boolean(game && !profile && !data.isOwner)
  if (nationPicker) nationPicker.hidden = !showPicker
  if (showPicker) loadCountryPicker().catch(error => { if ($('country-message')) $('country-message').textContent = error.message })

  let mine = game.territories.filter(t => t.owner === data.user)
  if (data.isOwner && !mine.length) mine = game.territories

  setOptions('move-origin', mine.map(t => ({ value: t.key, label: titleCase(t.key) })), 'No owned territory')
  setOptions('move-destination', game.territories.map(t => ({ value: t.key, label: titleCase(t.key) })), 'No territories')

  if ($('army-list')) $('army-list').innerHTML = game.armies.length ? game.armies.map(a => '<div class="loan-entry">Army #' + number(a.id) + ': ' + escapeHtml(titleCase(a.from)) + ' → ' + escapeHtml(titleCase(a.to)) + '<br>Arrives ' + new Date(a.arriveAt).toLocaleString() + '</div>').join('') : '<p class="muted">No moving armies.</p>'
  if ($('players')) $('players').textContent = `${game.onlinePlayers || 0} / ${game.players}`
  if ($('territories')) $('territories').textContent = mine.length
  if ($('armies')) $('armies').textContent = game.armies.length
  if ($('speed')) $('speed').textContent = `${game.speed} h/min`
  if ($('territory-list')) $('territory-list').innerHTML = game.territories.map(t => {
    const own = t.owner === data.user
    return `<div class="territory" data-raw-key="${escapeHtml(t.key)}"><span>${escapeHtml(titleCase(t.key))}</span><small>${own ? 'YOUR NATION' : t.owner ? 'OCCUPIED' : 'NEUTRAL'}</small></div>`
  }).join('') || '<p class="muted">No territories recorded yet.</p>'

  const resources = game.player?.res || {}
  if ($('resources')) $('resources').innerHTML = ['money', 'food', 'wood', 'steel', 'oil'].map(r => `<div class="resource"><span>${r.toUpperCase()}</span><strong>${data.isOwner ? '∞' : number(resources[r])}</strong></div>`).join('')

  const troops = mine.reduce((all, t) => {
    for (const [unit, count] of Object.entries(t.troops || {})) all[unit] = (all[unit] || 0) + count
    return all
  }, {})
  const queues = mine.flatMap(t => {
    const list = []
    if (t.build) list.push(`🏗️ ${titleCase(t.build.type)} Lvl ${t.build.level} in ${titleCase(t.key)} (${new Date(t.build.finishAt).toLocaleTimeString()})`)
    for (const q of t.queue || []) list.push(`🪖 ${q.n} ${titleCase(q.unit)} in ${titleCase(t.key)} (${new Date(q.finishAt).toLocaleTimeString()})`)
    return list
  })
  const troopSummary = Object.keys(troops).length ? Object.entries(troops).map(([k, v]) => `${number(v)} ${k.replaceAll('_', ' ')}`).join(' · ') : 'No stationed troops.'
  if ($('military')) $('military').innerHTML = escapeHtml(troopSummary) + (queues.length ? '<br><small style="color:#38bdf8">' + queues.map(escapeHtml).join(' · ') + '</small>' : '')

  const scores = {}
  for (const t of game.territories) {
    if (!t.owner) continue
    scores[t.owner] = (scores[t.owner] || 0) + 1
  }
  const topBoard = Object.entries(scores).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([u, count], i) => `#${i + 1} ${u.split('@')[0]} (${count})`).join(' · ')
  if ($('diplomacy')) $('diplomacy').innerHTML = `${game.alliances.length} alliances · ${game.wars.length} active wars` + (topBoard ? `<br><small style="color:#c084fc">🏆 Leaderboard: ${escapeHtml(topBoard)}</small>` : '')
  if ($('event-list')) $('event-list').innerHTML = (game.events || []).slice(-20).reverse().map(e => '<div class="event-item"><small>' + new Date(e.at).toLocaleString() + '</small><p>' + escapeHtml(e.text) + '</p></div>').join('') || '<p class="muted">No recent events.</p>'
  if ($('app-error')) $('app-error').textContent = ''
  renderActions(mine)
  window.riamSetDashboard?.(data)
}

async function loadCountryPicker() {
  const data = await request('/api/countries')
  const host = $('country-options')
  if (!host) return
  host.innerHTML = data.countries.map(c => {
    const flag = c.code ? `<img alt="" src="https://flagcdn.com/w40/${escapeHtml(c.code)}.png">` : ''
    return `<button type="button" class="country-choice" data-country="${escapeHtml(c.name)}" ${c.available ? '' : 'disabled'}>${flag}<span>${escapeHtml(c.name)}</span><small>${c.available ? 'Available' : 'Unavailable'}</small></button>`
  }).join('')
}

async function loadSocialPanel() {
  const data = await request('/api/social')
  for (const [id, list] of [['transfer-player', data.players], ['loan-player', data.players], ['war-player', data.warTargets], ['diplomacy-player', data.diplomacyTargets]]) {
    const select = $(id)
    if (!select) continue
    const current = select.value
    setOptions(id, (list || []).map(p => ({ value: p.id, label: `${p.name} (${p.territories} territories)` })), 'No other players available')
    if ([...select.options].some(o => o.value === current)) select.value = current
  }
  const incoming = (data.incomingLoans || []).map(l => `<div class="loan-entry"><strong>Loan offer</strong> from ${escapeHtml(l.fromName)}: ${number(l.amount)} money (repay ${number(l.repayAmount)} by ${new Date(l.dueAt).toLocaleString()})<div class="loan-buttons"><button type="button" data-loan-action="accept" data-loan-id="${escapeHtml(l.id)}">Accept</button><button type="button" data-loan-action="decline" data-loan-id="${escapeHtml(l.id)}">Decline</button></div></div>`).join('')
  const outgoing = (data.outgoingLoans || []).map(l => `<div class="loan-entry"><strong>Loan offer sent</strong> to ${escapeHtml(l.toName)}: ${number(l.amount)} money · ${escapeHtml(l.status)}</div>`).join('')
  const active = (data.activeLoans || []).map(l => `<div class="loan-entry"><strong>Active loan</strong> (${escapeHtml(l.fromName)} → ${escapeHtml(l.toName)}): repay ${number(l.remaining)} money · due ${new Date(l.dueAt).toLocaleString()}${l.to === data.user ? `<div class="loan-buttons"><button type="button" data-loan-action="repay" data-loan-id="${escapeHtml(l.id)}">Repay now</button></div>` : ''}</div>`).join('')
  const history = (data.loanHistory || []).map(l => `<div class="loan-entry">Loan (${escapeHtml(l.fromName)} → ${escapeHtml(l.toName)}): ${escapeHtml(l.status)}</div>`).join('')
  if ($('loan-list')) $('loan-list').innerHTML = [incoming, outgoing, active, history].filter(Boolean).join('') || '<p class="muted">No loans yet.</p>'

  const wars = (data.wars || []).map(w => `<div class="loan-entry"><strong>Active war</strong>: ${escapeHtml(w.aName)} vs ${escapeHtml(w.bName)}</div>`).join('')
  const proposals = (data.proposals || []).map(p => `<div class="loan-entry"><strong>${escapeHtml(titleCase(p.type))} proposal</strong> from ${escapeHtml(p.fromName)}${p.to === data.user ? `<div class="loan-buttons"><button type="button" data-diplomacy-action="accept" data-proposal-id="${escapeHtml(p.id)}">Accept</button><button type="button" data-diplomacy-action="decline" data-proposal-id="${escapeHtml(p.id)}">Decline</button></div>` : ''}</div>`).join('')
  const alliances = (data.alliances || []).map(a => `<div class="loan-entry"><strong>Alliance</strong>: ${escapeHtml(a.aName)} & ${escapeHtml(a.bName)}</div>`).join('')
  if ($('diplomacy-list')) $('diplomacy-list').innerHTML = [wars, proposals, alliances].filter(Boolean).join('') || '<p class="muted">No active wars or proposals.</p>'
}

async function loadChat() {
  const data = await request('/api/chat')
  if ($('chat-messages')) {
    $('chat-messages').innerHTML = (data.messages || []).map(m => `<div class="chat-message ${m.sender === currentUser ? 'mine' : ''}"><strong>${escapeHtml(m.senderName)}</strong><p>${escapeHtml(m.text)}</p><small>${new Date(m.at).toLocaleTimeString()}</small></div>`).join('') || '<p class="muted">No campaign messages yet.</p>'
    $('chat-messages').scrollTop = $('chat-messages').scrollHeight
  }
}

async function loadAdminPanel() {
  const data = await request('/api/admin/overview')
  const items = (data.players || []).map(p => ({ value: p.id, label: `${p.name} (${p.territories} territories)` }))
  setOptions('grant-player', items, 'No players available')
  setOptions('level-player', items, 'No players available')
  const reqHost = $('admin-requests')
  if (reqHost) {
    reqHost.innerHTML = (data.requests || []).length
      ? data.requests.map(r => `<div class="request-item"><div><strong>${escapeHtml(r.playerName)}</strong>: ${escapeHtml(r.message)}<small>${new Date(r.at).toLocaleString()}</small></div><button type="button" data-resolve-request="${number(r.id)}">Mark handled</button></div>`).join('')
      : '<p class="muted">No pending requests.</p>'
  }
}

function connectLiveUpdates() {
  if (eventSource) return
  eventSource = new EventSource('/api/events')
  eventSource.addEventListener('update', () => load().catch(() => {}))
  eventSource.onerror = () => {
    eventSource?.close()
    eventSource = null
  }
}

async function load() {
  try {
    const data = await request('/api/me')
    await loadCatalog()
    render(data)
    connectLiveUpdates()
  } catch (error) {
    if (/pair|session|expired|login/i.test(error.message)) return showAuth()
    if ($('app-error')) $('app-error').textContent = error.message
  }
}
window.load = load

function switchAuthMode(mode) {
  const login = mode !== 'register'
  if ($('login-form')) $('login-form').hidden = !login
  if ($('register-form')) $('register-form').hidden = login
  if ($('auth-error')) $('auth-error').textContent = ''
  if ($('auth-message')) $('auth-message').textContent = ''
}

$('show-login')?.addEventListener('click', () => switchAuthMode('login'))
$('show-register')?.addEventListener('click', () => switchAuthMode('register'))

$('login-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('auth-error')) $('auth-error').textContent = ''
  try {
    await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone: $('login-phone')?.value || '', password: $('login-password')?.value || '' })
    })
    showApp()
    await load()
  } catch (error) {
    if ($('auth-error')) $('auth-error').textContent = error.message
  }
})

$('register-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('auth-error')) $('auth-error').textContent = ''
  try {
    await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone: $('register-phone')?.value || '', password: $('register-password')?.value || '' })
    })
    showApp()
    await load()
  } catch (error) {
    if ($('auth-error')) $('auth-error').textContent = error.message
  }
})

document.addEventListener('click', async e => {
  if (!e.target.closest('#logout')) return
  await request('/api/logout', { method: 'POST' }).catch(() => {})
  showAuth()
})

$('country-options')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-country]')
  if (!button) return
  button.disabled = true
  if ($('country-message')) $('country-message').textContent = ''
  try {
    const result = await request('/api/actions/choose-country', {
      method: 'POST',
      body: JSON.stringify({ country: button.dataset.country })
    })
    if ($('country-message')) $('country-message').textContent = result.message || 'Country claimed.'
    await load()
  } catch (error) {
    if ($('country-message')) $('country-message').textContent = error.message
    button.disabled = false
  }
})

function updateRewardCountdown() {
  const btn = $('claim-reward')
  if (!btn) return
  const at = Number(btn.dataset.availableAt || 0)
  const left = at - Date.now()
  btn.disabled = left > 0
  const msg = left <= 0
    ? 'A reward is ready to claim.'
    : 'Next reward in ' + Math.floor(Math.ceil(left / 1000) / 60) + 'm ' + String(Math.ceil(left / 1000) % 60).padStart(2, '0') + 's'
  if ($('reward-countdown')) $('reward-countdown').textContent = msg
  if ($('hud-reward-count')) $('hud-reward-count').textContent = msg
}

$('claim-reward')?.addEventListener('click', async () => {
  try {
    const result = await request('/api/actions/claim-reward', { method: 'POST', body: '{}' })
    if ($('reward-countdown')) $('reward-countdown').textContent = result.message || 'Reward claimed.'
    await load()
  } catch (error) {
    if ($('reward-countdown')) $('reward-countdown').textContent = error.message
  }
})

$('objectives-list')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-objective-id]')
  if (!button) return
  try {
    await request('/api/actions/claim-objective', { method: 'POST', body: JSON.stringify({ id: button.dataset.objectiveId }) })
    await load()
  } catch (error) {
    if ($('app-error')) $('app-error').textContent = error.message
  }
})

$('inventory-list')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-use-item]')
  if (!button) return
  try {
    await request('/api/actions/use-item', { method: 'POST', body: JSON.stringify({ item: button.dataset.useItem }) })
    await load()
  } catch (error) {
    if ($('app-error')) $('app-error').textContent = error.message
  }
})

$('build-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('action-message')) $('action-message').textContent = ''
  try {
    const result = await request('/api/actions/build', {
      method: 'POST',
      body: JSON.stringify({ territory: $('build-territory')?.value, building: $('build-type')?.value })
    })
    if ($('action-message')) $('action-message').textContent = result.message || 'Construction started.'
    await load()
  } catch (error) {
    if ($('action-message')) $('action-message').textContent = error.message
  }
})

$('recruit-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('action-message')) $('action-message').textContent = ''
  try {
    const result = await request('/api/actions/recruit', {
      method: 'POST',
      body: JSON.stringify({ territory: $('recruit-territory')?.value, unit: $('recruit-type')?.value, count: Number($('recruit-count')?.value || 1) })
    })
    if ($('action-message')) $('action-message').textContent = result.message || 'Training started.'
    await load()
  } catch (error) {
    if ($('action-message')) $('action-message').textContent = error.message
  }
})

$('trade-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('action-message')) $('action-message').textContent = ''
  try {
    const result = await request('/api/actions/trade', {
      method: 'POST',
      body: JSON.stringify({ give: $('trade-give')?.value, get: $('trade-get')?.value, amount: Number($('trade-amount')?.value || 0) })
    })
    if ($('action-message')) $('action-message').textContent = result.message || 'Trade completed.'
    await load()
  } catch (error) {
    if ($('action-message')) $('action-message').textContent = error.message
  }
})

$('transfer-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('social-message')) $('social-message').textContent = ''
  try {
    const result = await request('/api/actions/transfer', {
      method: 'POST',
      body: JSON.stringify({ toUser: $('transfer-player')?.value, resource: $('transfer-resource')?.value, amount: Number($('transfer-amount')?.value || 0) })
    })
    if ($('social-message')) $('social-message').textContent = result.message || 'Resources sent.'
    await load()
  } catch (error) {
    if ($('social-message')) $('social-message').textContent = error.message
  }
})

$('loan-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('social-message')) $('social-message').textContent = ''
  try {
    const result = await request('/api/actions/loan', {
      method: 'POST',
      body: JSON.stringify({ toUser: $('loan-player')?.value, amount: Number($('loan-amount')?.value || 0), repayment: Number($('loan-interest')?.value || 0), dueHours: Number($('loan-hours')?.value || 24) })
    })
    if ($('social-message')) $('social-message').textContent = result.message || 'Loan offer sent.'
    await load()
  } catch (error) {
    if ($('social-message')) $('social-message').textContent = error.message
  }
})

$('loan-list')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-loan-action]')
  if (!button) return
  try {
    const action = button.dataset.loanAction
    const result = await request(action === 'repay' ? '/api/actions/loan/repay' : '/api/actions/loan/respond', {
      method: 'POST',
      body: JSON.stringify(action === 'repay'
        ? { loanId: button.dataset.loanId }
        : { offerId: button.dataset.loanId, accept: action === 'accept' })
    })
    if ($('social-message')) $('social-message').textContent = result.message || 'Loan updated.'
    await load()
  } catch (error) {
    if ($('social-message')) $('social-message').textContent = error.message
  }
})

$('move-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('military-message')) $('military-message').textContent = ''
  try {
    const troops = {}
    document.querySelectorAll('#move-units input[data-unit]').forEach(inp => {
      const n = Number(inp.value || 0)
      if (n > 0) troops[inp.dataset.unit] = n
    })
    const result = await request('/api/actions/move', {
      method: 'POST',
      body: JSON.stringify({ from: $('move-origin')?.value, to: $('move-destination')?.value, troops })
    })
    if ($('military-message')) $('military-message').textContent = result.message || 'Army dispatched.'
    await load()
  } catch (error) {
    if ($('military-message')) $('military-message').textContent = error.message
  }
})

$('war-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('military-message')) $('military-message').textContent = ''
  try {
    const result = await request('/api/actions/war', {
      method: 'POST',
      body: JSON.stringify({ target: $('war-player')?.value })
    })
    if ($('military-message')) $('military-message').textContent = result.message || 'War declared.'
    await load()
  } catch (error) {
    if ($('military-message')) $('military-message').textContent = error.message
  }
})

$('diplomacy-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('diplomacy-message')) $('diplomacy-message').textContent = ''
  try {
    const result = await request('/api/actions/diplomacy', {
      method: 'POST',
      body: JSON.stringify({ target: $('diplomacy-player')?.value, action: $('diplomacy-action')?.value })
    })
    if ($('diplomacy-message')) $('diplomacy-message').textContent = result.message || 'Proposal sent.'
    await load()
  } catch (error) {
    if ($('diplomacy-message')) $('diplomacy-message').textContent = error.message
  }
})

$('diplomacy-list')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-diplomacy-action]')
  if (!button) return
  try {
    const result = await request('/api/actions/diplomacy/respond', {
      method: 'POST',
      body: JSON.stringify({ proposalId: button.dataset.proposalId, accept: button.dataset.diplomacyAction === 'accept' })
    })
    if ($('diplomacy-message')) $('diplomacy-message').textContent = result.message || 'Diplomacy updated.'
    await load()
  } catch (error) {
    if ($('diplomacy-message')) $('diplomacy-message').textContent = error.message
  }
})

$('request-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  try {
    const result = await request('/api/actions/request', {
      method: 'POST',
      body: JSON.stringify({ message: $('request-message')?.value || '' })
    })
    if ($('request-status')) $('request-status').textContent = result.message || 'Request submitted.'
    if ($('request-message')) $('request-message').value = ''
  } catch (error) {
    if ($('request-status')) $('request-status').textContent = error.message
  }
})

$('chat-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  const input = $('chat-input')
  if (!input?.value.trim()) return
  try {
    await request('/api/chat', { method: 'POST', body: JSON.stringify({ message: input.value.trim() }) })
    input.value = ''
    await loadChat()
  } catch (error) {
    if ($('app-error')) $('app-error').textContent = error.message
  }
})

$('grant-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('admin-message')) $('admin-message').textContent = ''
  try {
    const result = await request('/api/admin/grant', {
      method: 'POST',
      body: JSON.stringify({
        player: $('grant-player')?.value,
        kind: $('grant-kind')?.value,
        item: $('grant-item')?.value,
        amount: Number($('grant-amount')?.value || 0)
      })
    })
    if ($('admin-message')) $('admin-message').textContent = result.message || 'Grant sent.'
    await load()
  } catch (error) {
    if ($('admin-message')) $('admin-message').textContent = error.message
  }
})

$('level-form')?.addEventListener('submit', async event => {
  event.preventDefault()
  if ($('admin-message')) $('admin-message').textContent = ''
  try {
    const result = await request('/api/admin/level', {
      method: 'POST',
      body: JSON.stringify({ player: $('level-player')?.value, level: Number($('level-value')?.value || 1) })
    })
    if ($('admin-message')) $('admin-message').textContent = result.message || 'Player level updated.'
    await load()
  } catch (error) {
    if ($('admin-message')) $('admin-message').textContent = error.message
  }
})

$('admin-requests')?.addEventListener('click', async event => {
  const button = event.target.closest('[data-resolve-request]')
  if (!button) return
  try {
    await request('/api/admin/requests/resolve', { method: 'POST', body: JSON.stringify({ id: Number(button.dataset.resolveRequest) }) })
    await loadAdminPanel()
  } catch (error) {
    if ($('admin-message')) $('admin-message').textContent = error.message
  }
})

setInterval(updateRewardCountdown, 1000)
setInterval(() => { if (!$('app-screen')?.hidden) load().catch(() => {}) }, 20000)
load().then(() => showApp()).catch(() => showAuth())

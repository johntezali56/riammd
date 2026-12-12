'use strict'

const $ = id => document.getElementById(id)
const pairScreen = $('auth-screen')
const appScreen = $('app-screen')
const number = value => new Intl.NumberFormat().format(Math.floor(Number(value || 0)))
let catalog = null
let currentGame = null
let currentUser = ''
let liveEvents = null

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...options })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

function showPair(error = '') {
  if (liveEvents) { liveEvents.close(); liveEvents = null }
  pairScreen.hidden = false
  appScreen.hidden = true
  $('auth-error').textContent = error
}

function titleCase(value) {
  return String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_',' ').replace(/\\b\\w/g, c => c.toUpperCase())
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
}

function setOptions(id, items, selected) {
  const select = $(id)
  if (!select) {
    console.warn('[RIAM] Missing select element:', id)
    return false
  }
  const previous = selected || select.value
  select.innerHTML = items.map(item => `<option value="${escapeHtml(item.value)}">${escapeHtml(item.label)}</option>`).join('')
  if (items.some(item => item.value === previous)) select.value = previous
  return true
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

function renderActions(mine) {
  const territories = mine.map(t => ({ value: t.key, label: titleCase(t.key) }))
  for (const id of ['build-territory','recruit-territory']) {
    setOptions(id, territories)
    const select = $(id)
    if (!select) continue
    if (!territories.length) {
      select.innerHTML = '<option value="">No owned territory available</option>'
      select.disabled = true
    } else select.disabled = false
  }
  if (catalog) {
    setOptions('build-type', catalog.buildings.map(b => ({ value: b.key, label: titleCase(b.key) })))
    setOptions('recruit-type', catalog.units.map(u => ({ value: u.key, label: titleCase(u.key) })))
  }
  const enabled = mine.length > 0
  for (const id of ['build-type','recruit-type']) { const select = $(id); if (select) select.disabled = !catalog }
  for (const id of ['build-form','recruit-form']) { const form = $(id); const button = form?.querySelector('button[type="submit"]'); if (button) button.disabled = !enabled }
  for (const id of ['recruit-amount']) { const input = $(id); if (input) input.disabled = !enabled }
  if (!enabled && $('action-message')) $('action-message').textContent = 'No territory is assigned to this account yet. Choose an available country first; building types remain visible.'
}

function render(data) {
  pairScreen.hidden = true
  appScreen.hidden = false
  if ($('connection')) $('connection').innerHTML = '<i></i> Connected'
  if ($('room-title')) $('room-title').textContent = 'Campaign room'
  currentUser = data.user
  if ($('player-label')) $('player-label').textContent = data.phone || data.user
  window.riamSetAccount?.(data.phone || data.user, data.isOwner, data.room)
  window.riamSetDashboard?.(data)
  const game = data.game
  currentGame = game
  const profile = game?.player
  const nationPicker = $('nation-picker')
  const showPicker = Boolean(game && !profile && !data.isOwner)
  if (nationPicker) nationPicker.hidden = !showPicker
  if (showPicker) loadCountryPicker().catch(error => { if ($('country-message')) $('country-message').textContent = error.message })
  if (profile) {
    const level = Number(profile.level || 1)
    const xp = Number(profile.xp || 0)
    const target = Number(profile.nextLevelXp || level * 250)
    if ($('player-level')) $('player-level').textContent = data.isOwner ? 'Level ∞' : 'Level ' + level
    if ($('player-xp')) $('player-xp').textContent = data.isOwner ? '∞ XP' : number(xp) + ' / ' + number(target) + ' XP'
    if ($('xp-bar')) $('xp-bar').style.width = data.isOwner ? '100%' : Math.min(100, target ? xp / target * 100 : 0) + '%'
    if ($('objectives-list')) $('objectives-list').innerHTML = (profile.objectives?.tasks || []).map(task => '<div class="objective-item"><div><strong>' + escapeHtml(task.title) + '</strong><small>' + number(task.progress) + ' / ' + number(task.target) + '</small></div><button type="button" data-objective-id="' + escapeHtml(task.id) + '" ' + (task.claimed || task.progress < task.target ? 'disabled' : '') + '>' + (task.claimed ? 'Claimed' : 'Claim reward') + '</button></div>').join('') || '<p class="muted">No objectives available.</p>'
    if ($('inventory-list')) $('inventory-list').innerHTML = Object.entries(profile.inventory || {}).filter(([,amount]) => Number(amount) > 0).map(([item,amount]) => '<div class="inventory-item"><span>' + escapeHtml(item.replaceAll('_',' ')) + ' × ' + number(amount) + '</span><button type="button" data-use-item="' + escapeHtml(item) + '">Use</button></div>').join('') || '<p class="muted">No special items yet.</p>'
    if ($('claim-reward')) $('claim-reward').dataset.availableAt = String(profile.rewardAvailableAt || 0)
    if ($('hud-reward-btn')) $('hud-reward-btn').dataset.availableAt = String(profile.rewardAvailableAt || 0)
  }
  if ($('owner-panel')) $('owner-panel').hidden = !data.isOwner
  if (data.isOwner) loadAdminPanel().catch(error => { if ($('admin-message')) $('admin-message').textContent = error.message })
  loadSocialPanel().catch(error => { if ($('social-message')) $('social-message').textContent = error.message })
  loadChat().catch(error => { if ($('chat-messages')) $('chat-messages').textContent = error.message })
  if (!game) {
    $('players').textContent = '0'
    $('territories').textContent = '0'
    $('armies').textContent = '0'
    $('speed').textContent = '—'
    $('territory-list').innerHTML = '<p class="muted">The campaign has not been initialized in this group yet.</p>'
    $('resources').innerHTML = '<p class="muted">Choose a country above to establish your nation.</p>'
    renderActions([])
    return
  }
  let mine = game.territories.filter(t => t.owner === data.user)
  if (data.isOwner && !mine.length) mine = game.territories
  const originOptions = mine.map(t => ({ value: t.key, label: titleCase(t.key) }))
  const destinationOptions = game.territories.map(t => ({ value: t.key, label: titleCase(t.key) + (t.owner ? ' · occupied' : ' · neutral') }))
  setOptions('move-origin', originOptions)
  setOptions('move-destination', destinationOptions)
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
  if ($('resources')) $('resources').innerHTML = ['money','food','wood','steel','oil'].map(r => `<div class="resource"><span>${r.toUpperCase()}</span><strong>${data.isOwner ? '∞' : number(resources[r])}</strong></div>`).join('')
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
  const troopSummary = Object.keys(troops).length ? Object.entries(troops).map(([k,v]) => `${number(v)} ${k.replaceAll('_',' ')}`).join(' · ') : 'No stationed troops.'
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
  host.innerHTML = data.countries.map(country => {
    const flag = country.iso2 ? '<img src="https://flagcdn.com/w40/' + country.iso2 + '.png" alt="" width="24" height="18" loading="lazy">' : ''
    return '<button type="button" class="country-choice" data-country="' + escapeHtml(country.key) + '" ' + (!country.available ? 'disabled' : '') + '>' + flag + '<span>' + escapeHtml(country.name) + '</span>' + (!country.available ? '<small>' + (country.selected ? 'YOUR NATION' : 'UNAVAILABLE') + '</small>' : '') + '</button>'
  }).join('')
}
$('country-options')?.addEventListener('click', async event => {
  const button = event.target.closest('button[data-country]')
  if (!button || button.disabled) return
  button.disabled = true
  $('country-message').textContent = 'Establishing your nation…'
  try {
    const result = await request('/api/actions/choose-country', { method: 'POST', body: JSON.stringify({ country: button.dataset.country }) })
    $('country-message').textContent = result.message
    await load()
  } catch (error) {
    $('country-message').textContent = error.message
    button.disabled = false
    await loadCountryPicker().catch(() => {})
  }
})

function connectLiveUpdates() {
  if (liveEvents) return
  liveEvents = new EventSource('/api/events')
  liveEvents.addEventListener('campaign', () => load())
  liveEvents.onerror = () => { $('connection').innerHTML = '<i></i> Reconnecting…' }
  liveEvents.addEventListener('ready', () => { $('connection').innerHTML = '<i></i> Live connection' })
}

async function load() {
  try {
    const data = await request('/api/me')
    await loadCatalog()
    render(data)
    connectLiveUpdates()
  } catch (error) {
    if (/pair|session|expired/i.test(error.message)) return showPair()
    if ($('app-error')) $('app-error').textContent = error.message
  }
}
window.load = load

async function submitAction(formId, endpoint, payload) {
  const form = $(formId)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const button = form.querySelector('button')
    const message = $('action-message')
    button.disabled = true
    message.textContent = 'Applying command…'
    try {
      const result = await request(endpoint, { method: 'POST', body: JSON.stringify(payload()) })
      message.textContent = result.message + ' Refreshing campaign…'
      await load()
      message.textContent = result.message
    } catch (error) {
      message.textContent = error.message
    } finally {
      button.disabled = false
    }
  })
}


function authMessage(message='',error='') { $('auth-message').textContent=message; $('auth-error').textContent=error }
$('show-login').addEventListener('click',()=>{ $('login-form').hidden=false; $('register-form').hidden=true; authMessage() })
$('show-register').addEventListener('click',()=>{ $('login-form').hidden=true; $('register-form').hidden=false; authMessage() })
$('register-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button[type="submit"]');b.disabled=true;try{await request('/api/auth/register',{method:'POST',body:JSON.stringify({phone:$('register-phone').value,password:$('register-password').value,invite:new URLSearchParams(location.search).get('invite')||''})});history.replaceState({},'',location.pathname);await load()}catch(x){authMessage('',x.message)}finally{b.disabled=false}})
$('login-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;try{await request('/api/auth/login',{method:'POST',body:JSON.stringify({phone:$('login-phone').value,password:$('login-password').value})});history.replaceState({},'',location.pathname);await load()}catch(x){authMessage('',x.message)}finally{b.disabled=false}})

document.addEventListener('click', async e => {
  if (!e.target.closest('#logout')) return
  await request('/api/logout', { method: 'POST' }).catch(() => {})
  showPair()
})

submitAction('build-form','/api/actions/build',() => ({ territory:$('build-territory').value, building:$('build-type').value }))
submitAction('recruit-form','/api/actions/recruit',() => ({ territory:$('recruit-territory').value, unit:$('recruit-type').value, amount:Number($('recruit-amount').value) }))
submitAction('trade-form','/api/actions/trade',() => ({ from:$('trade-from').value, to:$('trade-to').value, amount:Number($('trade-amount').value) }))



async function loadSocialPanel() {
  const data = await request('/api/social')
  const options = data.players.map(p => ({ value: p.user, label: (p.capital || 'Unassigned') + ' · L' + p.level + ' · ' + (p.capital || p.user) }))
  for (const id of ['transfer-player','loan-player','war-player','diplomacy-player']) {
    const select = $(id)
    const previous = select.value
    select.innerHTML = options.map(o => '<option value="' + escapeHtml(o.value) + '">' + escapeHtml(o.label) + '</option>').join('')
    if (options.some(o => o.value === previous)) select.value = previous
    select.disabled = !options.length
  }
  const lines = []
  for (const offer of data.offers || []) {
    const incoming = offer.to === currentUser
    lines.push('<div class="loan-entry"><strong>' + (incoming ? 'Incoming loan offer' : 'Loan offer sent') + '</strong><br>' +
      number(offer.amount) + ' money · repay ' + number(offer.repayment) + ' · status ' + escapeHtml(offer.status) +
      (incoming && offer.status === 'pending' ? '<br><button data-loan-id="' + escapeHtml(offer.id) + '" data-accept="true">Accept</button><button data-loan-id="' + escapeHtml(offer.id) + '" data-accept="false">Decline</button>' : '') + '</div>')
  }
  for (const loan of data.loans || []) lines.push('<div class="loan-entry">Loan ' + number(loan.amount) + ' · repayment ' + number(loan.repayment) + ' · ' + escapeHtml(loan.status) + (loan.borrower === currentUser && loan.status === 'open' ? '<br><button data-repay-loan="' + escapeHtml(loan.id) + '">Repay loan</button>' : '') + '</div>')
  $('loan-list').innerHTML = lines.join('') || '<p class="muted">No loan offers or active loans.</p>'
  $('diplomacy-list').innerHTML = (data.diplomacy || []).map(p => '<div class="loan-entry"><strong>' + escapeHtml(p.type) + '</strong><br>' + escapeHtml(p.from) + ' → ' + escapeHtml(p.to) + '<br>' + (p.to === currentUser ? '<button data-proposal-id="' + escapeHtml(p.id) + '" data-accept="true">Accept</button><button data-proposal-id="' + escapeHtml(p.id) + '" data-accept="false">Decline</button>' : 'Awaiting response') + '</div>').join('') || '<p class="muted">No pending proposals.</p>'
}
async function loadChat() {
  const data = await request('/api/chat')
  $('chat-messages').innerHTML = (data.messages || []).map(m =>
    '<div class="chat-message ' + (m.user === currentUser ? 'mine' : '') + '"><strong>' + escapeHtml(m.nation || m.user) + '</strong><p>' + escapeHtml(m.message) + '</p></div>'
  ).join('') || '<p class="muted">No campaign messages yet.</p>'
  $('chat-messages').scrollTop = $('chat-messages').scrollHeight
}

async function loadAdminPanel() {
  const data = await request('/api/admin/players')
  const options = data.players.map(p => ({ value: p.user, label: (p.capital || 'Unassigned') + ' · L' + p.level + ' · ' + (p.capital || p.user) }))
  for (const id of ['admin-player','level-player']) {
    const select = $(id)
    const previous = select.value
    select.innerHTML = options.map(o => '<option value="' + escapeHtml(o.value) + '">' + escapeHtml(o.label) + '</option>').join('')
    if (options.some(o => o.value === previous)) select.value = previous
  }
  const pending = await request('/api/admin/requests')
  $('pending-requests').innerHTML = pending.requests.length ? pending.requests.map(item =>
    '<div class="request-item"><strong>' + escapeHtml(item.resource) + ' × ' + number(item.amount) + '</strong><br>' +
    escapeHtml(item.user) + '<br>' + escapeHtml(item.reason || 'No reason provided') +
    '<button type="button" data-request-id="' + escapeHtml(item.id) + '" data-request-user="' + escapeHtml(item.user) + '" data-request-resource="' + escapeHtml(item.resource) + '" data-request-amount="' + escapeHtml(item.amount) + '">Approve request</button></div>'
  ).join('') : '<p class="muted">No pending requests.</p>'
}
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

$('move-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  const units = {}
  for (const unit of ['infantry','cavalry','artillery','tank','fighter','bomber','armored_car','submarine','destroyer','cruiser','battleship']) units[unit] = Number($('move-' + unit).value || 0)
  try {
    const result = await request('/api/actions/move', { method: 'POST', body: JSON.stringify({
      origin: $('move-origin').value, destination: $('move-destination').value, units
    }) })
    $('military-message').textContent = result.message + ' Distance: ' + result.army.distanceKm + ' km.'
    await load()
  } catch (error) { $('military-message').textContent = error.message }
  finally { button.disabled = false }
})
$('war-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const result = await request('/api/actions/war', { method: 'POST', body: JSON.stringify({ targetUser: $('war-player').value }) })
    $('military-message').textContent = result.message
    await load()
  } catch (error) { $('military-message').textContent = error.message }
  finally { button.disabled = false }
})
$('transfer-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const result = await request('/api/actions/transfer', { method: 'POST', body: JSON.stringify({
      toUser: $('transfer-player').value, resource: $('transfer-resource').value, amount: Number($('transfer-amount').value)
    }) })
    $('social-message').textContent = result.message
    await load()
  } catch (error) { $('social-message').textContent = error.message }
  finally { button.disabled = false }
})
$('loan-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const result = await request('/api/actions/loan', { method: 'POST', body: JSON.stringify({
      toUser: $('loan-player').value, amount: Number($('loan-amount').value),
      repayment: Number($('loan-repayment').value), dueHours: Number($('loan-hours').value)
    }) })
    $('social-message').textContent = result.message
    await loadSocialPanel()
  } catch (error) { $('social-message').textContent = error.message }
  finally { button.disabled = false }
})
$('loan-list').addEventListener('click', async event => {
  const btn = event.target.closest('button[data-loan-id]')
  if (!btn) return
  btn.disabled = true
  try {
    const result = await request('/api/actions/loan/respond', { method: 'POST', body: JSON.stringify({
      offerId: btn.dataset.loanId, accept: btn.dataset.accept === 'true'
    }) })
    $('social-message').textContent = result.message
    await loadSocialPanel()
    await load()
  } catch (error) { $('social-message').textContent = error.message; btn.disabled = false }
})
$('diplomacy-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const result = await request('/api/actions/diplomacy/propose', { method: 'POST', body: JSON.stringify({
      toUser: $('diplomacy-player').value, type: $('diplomacy-type').value
    }) })
    $('diplomacy-message').textContent = result.message
    await loadSocialPanel()
  } catch (error) { $('diplomacy-message').textContent = error.message }
  finally { button.disabled = false }
})
$('diplomacy-list').addEventListener('click', async event => {
  const button = event.target.closest('button[data-proposal-id]')
  if (!button) return
  button.disabled = true
  try {
    const result = await request('/api/actions/diplomacy/respond', { method: 'POST', body: JSON.stringify({
      proposalId: button.dataset.proposalId, accept: button.dataset.accept === 'true'
    }) })
    $('diplomacy-message').textContent = result.message
    await loadSocialPanel()
    await load()
  } catch (error) { $('diplomacy-message').textContent = error.message; button.disabled = false }
})
$('loan-list').addEventListener('click', async event => {
  const button = event.target.closest('button[data-repay-loan]')
  if (!button) return
  button.disabled = true
  try {
    const result = await request('/api/actions/loan/repay', { method: 'POST', body: JSON.stringify({ loanId: button.dataset.repayLoan }) })
    $('social-message').textContent = result.message
    await loadSocialPanel()
    await load()
  } catch (error) { $('social-message').textContent = error.message; button.disabled = false }
})
$('chat-form').addEventListener('submit', async event => {
  event.preventDefault()
  const input = $('chat-input')
  const button = event.currentTarget.querySelector('button')
  const message = input.value.trim()
  if (!message) return
  button.disabled = true
  try {
    await request('/api/chat', { method: 'POST', body: JSON.stringify({ message }) })
    input.value = ''
    await loadChat()
  } catch (error) { $('chat-messages').textContent = error.message }
  finally { button.disabled = false }
})
$('inventory-list').addEventListener('click', async event => {
  const button = event.target.closest('button[data-use-item]')
  if (!button) return
  button.disabled = true
  try {
    const result = await request('/api/actions/inventory/use', { method: 'POST', body: JSON.stringify({ item: button.dataset.useItem }) })
    $('reward-message').textContent = result.message
    await load()
  } catch (error) { $('reward-message').textContent = error.message; button.disabled = false }
})
$('objectives-list').addEventListener('click', async event => {
  const button = event.target.closest('button[data-objective-id]')
  if (!button || button.disabled) return
  button.disabled = true
  try {
    const result = await request('/api/actions/objective/claim', { method: 'POST', body: JSON.stringify({ objectiveId: button.dataset.objectiveId }) })
    $('reward-message').textContent = result.message + ' Reward: ' + JSON.stringify(result.reward)
    await load()
  } catch (error) { $('reward-message').textContent = error.message; button.disabled = false }
})
$('claim-reward').addEventListener('click', async () => {
  const btn = $('claim-reward')
  btn.disabled = true
  $('reward-message').textContent = 'Claiming reward…'
  try {
    const result = await request('/api/actions/reward/claim', { method: 'POST', body: '{}' })
    const base = result.reward.base.type === 'resource'
      ? number(result.reward.base.amount) + ' ' + result.reward.base.resource
      : result.reward.base.type === 'unit'
        ? number(result.reward.base.amount) + ' ' + result.reward.base.unit
        : result.reward.base.type === 'building'
          ? result.reward.base.building + ' upgrade × ' + result.reward.base.amount
          : number(result.reward.base.amount) + ' XP'
    $('reward-message').textContent = 'Received ' + base + ' and special reward: ' + result.reward.special.item.replaceAll('_',' ') + ' × ' + result.reward.special.amount + '.'
    await load()
  } catch (error) { $('reward-message').textContent = error.message; btn.disabled = false }
})
$('request-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  $('request-message').textContent = 'Sending request…'
  try {
    const result = await request('/api/actions/request', { method: 'POST', body: JSON.stringify({
      resource: $('request-resource').value, amount: Number($('request-amount').value), reason: $('request-reason').value
    }) })
    $('request-message').textContent = result.message
    $('request-reason').value = ''
    if (document.getElementById('owner-panel') && !$('owner-panel').hidden) await loadAdminPanel()
  } catch (error) { $('request-message').textContent = error.message }
  finally { button.disabled = false }
})
$('grant-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const result = await request('/api/admin/grant', { method: 'POST', body: JSON.stringify({
      user: $('admin-player').value, resource: $('admin-resource').value, amount: Number($('admin-amount').value)
    }) })
    $('admin-message').textContent = result.message
    await load()
  } catch (error) { $('admin-message').textContent = error.message }
  finally { button.disabled = false }
})
$('level-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  try {
    const result = await request('/api/admin/level', { method: 'POST', body: JSON.stringify({
      user: $('level-player').value, level: Number($('admin-level').value)
    }) })
    $('admin-message').textContent = result.message
    await load()
  } catch (error) { $('admin-message').textContent = error.message }
  finally { button.disabled = false }
})
$('pending-requests').addEventListener('click', async event => {
  const btn = event.target.closest('button[data-request-id]')
  if (!btn) return
  btn.disabled = true
  try {
    const result = await request('/api/admin/grant', { method: 'POST', body: JSON.stringify({
      user: btn.dataset.requestUser, resource: btn.dataset.requestResource,
      amount: Number(btn.dataset.requestAmount), requestId: btn.dataset.requestId
    }) })
    $('admin-message').textContent = result.message
    await loadAdminPanel()
    await load()
  } catch (error) { $('admin-message').textContent = error.message; btn.disabled = false }
})
$('refresh-requests').addEventListener('click', () => loadAdminPanel().catch(error => { $('admin-message').textContent = error.message }))
setInterval(updateRewardCountdown, 1000)

load()
setInterval(load, 20000)

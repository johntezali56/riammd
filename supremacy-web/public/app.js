'use strict'

const $ = id => document.getElementById(id)
const pairScreen = $('pair-screen')
const appScreen = $('app-screen')
const number = value => new Intl.NumberFormat().format(Math.floor(Number(value || 0)))
let catalog = null
let currentGame = null

async function request(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...options })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

function showPair(error = '') {
  pairScreen.hidden = false
  appScreen.hidden = true
  $('pair-error').textContent = error
}

function titleCase(value) {
  return String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_',' ').replace(/\\b\\w/g, c => c.toUpperCase())
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
}

function setOptions(id, items, selected) {
  const select = $(id)
  const previous = selected || select.value
  select.innerHTML = items.map(item => `<option value="${escapeHtml(item.value)}">${escapeHtml(item.label)}</option>`).join('')
  if (items.some(item => item.value === previous)) select.value = previous
}

async function loadCatalog() {
  if (!catalog) catalog = await request('/api/catalog')
  return catalog
}

function renderActions(mine) {
  const territories = mine.map(t => ({ value: t.key, label: titleCase(t.key) }))
  for (const id of ['build-territory','recruit-territory']) setOptions(id, territories)
  if (catalog) {
    setOptions('build-type', catalog.buildings.map(b => ({ value: b.key, label: titleCase(b.key) })))
    setOptions('recruit-type', catalog.units.map(u => ({ value: u.key, label: titleCase(u.key) })))
  }
  const enabled = mine.length > 0
  document.querySelectorAll('.action-form select,.action-form input,.action-form button').forEach(el => { el.disabled = !enabled })
  if (!enabled) $('action-message').textContent = 'Choose a country in the WhatsApp group before using nation controls.'
}

function render(data) {
  pairScreen.hidden = true
  appScreen.hidden = false
  $('connection').innerHTML = '<i></i> Connected'
  $('room-title').textContent = 'Campaign room'
  $('player-label').textContent = data.user
  const game = data.game
  currentGame = game
  if (!game) {
    $('players').textContent = '0'
    $('territories').textContent = '0'
    $('armies').textContent = '0'
    $('speed').textContent = '—'
    $('territory-list').innerHTML = '<p class="muted">The campaign has not been initialized in this group yet.</p>'
    $('resources').innerHTML = '<p class="muted">Choose a country in WhatsApp to establish your nation.</p>'
    renderActions([])
    return
  }
  const mine = game.territories.filter(t => t.owner === data.user)
  $('players').textContent = game.players
  $('territories').textContent = mine.length
  $('armies').textContent = game.armies.length
  $('speed').textContent = `${game.speed} h/min`
  $('territory-list').innerHTML = game.territories.map(t => {
    const own = t.owner === data.user
    return `<div class="territory"><span>${escapeHtml(titleCase(t.key))}</span><small>${own ? 'YOUR NATION' : t.owner ? 'OCCUPIED' : 'NEUTRAL'}</small></div>`
  }).join('') || '<p class="muted">No territories recorded yet.</p>'
  const resources = game.player?.res || {}
  $('resources').innerHTML = ['money','food','wood','steel','oil'].map(r => `<div class="resource"><span>${r.toUpperCase()}</span><strong>${number(resources[r])}</strong></div>`).join('')
  const troops = mine.reduce((all, t) => {
    for (const [unit, count] of Object.entries(t.troops || {})) all[unit] = (all[unit] || 0) + count
    return all
  }, {})
  $('military').textContent = Object.keys(troops).length ? Object.entries(troops).map(([k,v]) => `${number(v)} ${k.replaceAll('_',' ')}`).join(' · ') : 'No stationed troops.'
  $('diplomacy').textContent = `${game.alliances.length} alliances · ${game.wars.length} active wars`
  renderActions(mine)
}

async function load() {
  try {
    const data = await request('/api/me')
    await loadCatalog()
    render(data)
  } catch (error) {
    if (/pair|session|expired/i.test(error.message)) return showPair()
    $('app-error').textContent = error.message
  }
}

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

$('pair-form').addEventListener('submit', async event => {
  event.preventDefault()
  const button = event.currentTarget.querySelector('button')
  button.disabled = true
  button.textContent = 'Connecting…'
  try {
    await request('/api/pair', { method: 'POST', body: JSON.stringify({ code: $('pair-code').value.trim() }) })
    await load()
  } catch (error) {
    $('pair-error').textContent = error.message
  } finally {
    button.disabled = false
    button.textContent = 'Connect to campaign'
  }
})

$('logout').addEventListener('click', async () => {
  await request('/api/logout', { method: 'POST' }).catch(() => {})
  showPair()
})

submitAction('build-form','/api/actions/build',() => ({ territory:$('build-territory').value, building:$('build-type').value }))
submitAction('recruit-form','/api/actions/recruit',() => ({ territory:$('recruit-territory').value, unit:$('recruit-type').value, amount:Number($('recruit-amount').value) }))
submitAction('trade-form','/api/actions/trade',() => ({ from:$('trade-from').value, to:$('trade-to').value, amount:Number($('trade-amount').value) }))

const suppliedCode = new URLSearchParams(location.search).get('code')
if (suppliedCode) {
  $('pair-code').value = suppliedCode
  history.replaceState({}, '', location.pathname)
  $('pair-form').requestSubmit()
}

load()
setInterval(load, 15000)

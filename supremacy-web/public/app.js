'use strict'

const $ = id => document.getElementById(id)
const pairScreen = $('pair-screen')
const appScreen = $('app-screen')
const number = value => new Intl.NumberFormat().format(Math.floor(Number(value || 0)))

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

function render(data) {
  pairScreen.hidden = true
  appScreen.hidden = false
  $('connection').innerHTML = '<i></i> Connected'
  $('room-title').textContent = 'Campaign room'
  $('player-label').textContent = data.user
  const game = data.game
  if (!game) {
    $('players').textContent = '0'
    $('territories').textContent = '0'
    $('armies').textContent = '0'
    $('speed').textContent = '—'
    $('territory-list').innerHTML = '<p class="muted">The campaign has not been initialized in this group yet.</p>'
    $('resources').innerHTML = '<p class="muted">Choose a country in WhatsApp to establish your nation.</p>'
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
}

function titleCase(value) {
  return String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase())
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
}

async function load() {
  try {
    const data = await request('/api/me')
    render(data)
  } catch (error) {
    if (/pair|session|expired/i.test(error.message)) return showPair()
    $('app-error').textContent = error.message
  }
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

const suppliedCode = new URLSearchParams(location.search).get('code')
if (suppliedCode) {
  $('pair-code').value = suppliedCode
  history.replaceState({}, '', location.pathname)
  $('pair-form').requestSubmit()
}

load()
setInterval(load, 15000)

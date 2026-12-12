//Plugin by Elixir, Punisher & 888 staff

const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const axios = require('axios')
const crypto = require('crypto')
const mongoose = require('mongoose')

const DB_PATH = path.join(process.cwd(), 'supgame.json')
const WORLD_PATH = path.join(process.cwd(), 'supgame-world.json')
const WORLD_URLS = [
  'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json',
  'https://unpkg.com/world-atlas@2.0.2/countries-110m.json'
]
const MAX_TIMEOUT = 2 ** 31 - 1

const RES = ['money', 'food', 'wood', 'steel', 'oil']
const RES_EMOJI = { money: '💰', food: '🌾', wood: '🪵', steel: '⚙️', oil: '🛢️' }
const RES_VALUE = { money: 1, food: 1.5, wood: 1.2, steel: 2.5, oil: 3 }
const BASE_PROD = { money: 10, food: 6, wood: 5, steel: 4, oil: 3 }
const START_RES = { money: 800, food: 400, wood: 300, steel: 200, oil: 100 }
const START_TROOPS = { infantry: 20, artillery: 2 }
const START_BUILDINGS = { barracks: 1 }
const RES_CAP = 50000
const DEFAULT_SPEED = 6
const BATCH = 5
const MAX_LEVEL = 3
const GAME_OWNER_PHONE = String(process.env.SUPREMACY_OWNER_PHONE || '').replace(/\D/g, '')

const UNITS = {
  infantry: { name: 'Infantry', branch: 'land', att: 2, dif: 3, vel: 4, train: 2, req: null, cost: { money: 10, food: 5 } },
  cavalry: { name: 'Cavalry', branch: 'land', att: 4, dif: 2, vel: 12, train: 4, req: ['barracks', 1], cost: { money: 25, food: 10 } },
  armored_car: { name: 'Armored car', branch: 'land', att: 5, dif: 5, vel: 20, train: 6, req: ['workshop', 1], cost: { money: 40, steel: 15, oil: 5 } },
  artillery: { name: 'Artillery', branch: 'land', att: 10, dif: 3, vel: 3, train: 8, req: ['workshop', 1], cost: { money: 60, steel: 30 } },
  tank: { name: 'Tank', branch: 'land', att: 12, dif: 10, vel: 8, train: 12, req: ['workshop', 2], cost: { money: 100, steel: 50, oil: 20 } },
  fighter: { name: 'Fighter', branch: 'air', att: 8, dif: 8, vel: 90, train: 10, req: ['airport', 1], cost: { money: 90, steel: 30, oil: 30 } },
  bomber: { name: 'Bomber', branch: 'air', att: 20, dif: 4, vel: 70, train: 14, req: ['airport', 2], cost: { money: 150, steel: 60, oil: 40 } },
  submarine: { name: 'Submarine', branch: 'sea', att: 16, dif: 5, vel: 35, train: 14, req: ['shipyard', 1], cost: { money: 140, steel: 60, oil: 40 } },
  destroyer: { name: 'Destroyer', branch: 'sea', att: 9, dif: 7, vel: 55, train: 12, req: ['shipyard', 1], cost: { money: 120, steel: 50, oil: 30 } },
  cruiser: { name: 'Cruiser', branch: 'sea', att: 14, dif: 12, vel: 45, train: 18, req: ['shipyard', 2], cost: { money: 200, steel: 90, oil: 50 } },
  battleship: { name: 'Battleship', branch: 'sea', att: 30, dif: 25, vel: 30, train: 26, req: ['shipyard', 3], cost: { money: 400, steel: 180, oil: 90 } }
}

const BUILDINGS = {
  barracks: { name: 'Barracks', hours: 6, cost: { money: 80, wood: 60 }, info: 'Unlocks cavalry; training time -15% per level' },
  workshop: { name: 'Workshop', hours: 10, cost: { money: 150, wood: 80, steel: 60 }, info: 'Unlocks armored cars and artillery (level 1), tanks (level 2)' },
  airport: { name: 'Airport', hours: 14, cost: { money: 300, steel: 150, oil: 80 }, info: 'Unlocks fighters (level 1) and bombers (level 2)' },
  shipyard: { name: 'Shipyard', hours: 14, cost: { money: 300, wood: 150, steel: 120 }, info: 'Coastal countries only: submarines and destroyers (level 1), cruisers (level 2), battleships (level 3)' },
  industry: { name: 'Industry', hours: 8, cost: { money: 200, wood: 100, steel: 50 }, info: '+25% production per level' },
  fortress: { name: 'Fortress', hours: 12, cost: { money: 250, steel: 120 }, info: '+20% defense per level' }
}

const LANDLOCKED = new Set([
  'Switzerland', 'Austria', 'Hungary', 'Czechia', 'Slovakia', 'Luxembourg', 'Belarus', 'Moldova', 'Serbia',
  'North Macedonia', 'Uganda', 'Kazakhstan', 'Uzbekistan', 'Afghanistan', 'Nepal', 'Mongolia', 'Mali', 'Bolivia', 'Ethiopia'
])

const COUNTRIES = [
  ['United Kingdom', 51.5, -0.1, 826], ['Ireland', 53.3, -6.3, 372], ['France', 48.9, 2.4, 250], ['Spain', 40.4, -3.7, 724],
  ['Portugal', 38.7, -9.1, 620], ['Italy', 41.9, 12.5, 380], ['Germany', 52.5, 13.4, 276], ['Belgium', 50.8, 4.4, 56],
  ['Netherlands', 52.4, 4.9, 528], ['Luxembourg', 49.6, 6.1, 442], ['Switzerland', 46.9, 7.4, 756], ['Austria', 48.2, 16.4, 40],
  ['Hungary', 47.5, 19.0, 348], ['Czechia', 50.1, 14.4, 203], ['Slovakia', 48.1, 17.1, 703], ['Poland', 52.2, 21.0, 616],
  ['Denmark', 55.7, 12.6, 208], ['Norway', 59.9, 10.7, 578], ['Sweden', 59.3, 18.1, 752], ['Finland', 60.2, 24.9, 246],
  ['Iceland', 64.1, -21.9, 352], ['Estonia', 59.4, 24.8, 233], ['Latvia', 56.9, 24.1, 428], ['Lithuania', 54.7, 25.3, 440],
  ['Belarus', 53.9, 27.6, 112], ['Ukraine', 50.5, 30.5, 804], ['Moldova', 47.0, 28.9, 498], ['Romania', 44.4, 26.1, 642],
  ['Bulgaria', 42.7, 23.3, 100], ['Serbia', 44.8, 20.5, 688], ['Croatia', 45.8, 16.0, 191], ['Slovenia', 46.1, 14.5, 705],
  ['Bosnia and Herzegovina', 43.9, 18.4, 70], ['Montenegro', 42.4, 19.3, 499], ['North Macedonia', 42.0, 21.4, 807], ['Albania', 41.3, 19.8, 8],
  ['Greece', 38.0, 23.7, 300], ['Turkey', 39.9, 32.9, 792], ['Russia', 55.8, 37.6, 643],
  ['Saudi Arabia', 24.7, 46.7, 682], ['Iraq', 33.3, 44.4, 368], ['Iran', 35.7, 51.4, 364], ['Syria', 33.5, 36.3, 760],
  ['Israel', 31.8, 35.2, 376], ['Egypt', 30.0, 31.2, 818], ['Yemen', 15.4, 44.2, 887], ['Oman', 23.6, 58.4, 512],
  ['United Arab Emirates', 24.5, 54.4, 784],
  ['Afghanistan', 34.5, 69.2, 4], ['Pakistan', 33.7, 73.1, 586], ['India', 28.6, 77.2, 356], ['Bangladesh', 23.8, 90.4, 50],
  ['Sri Lanka', 6.9, 79.9, 144], ['Nepal', 27.7, 85.3, 524], ['China', 39.9, 116.4, 156], ['Japan', 35.7, 139.7, 392],
  ['South Korea', 37.6, 127.0, 410], ['North Korea', 39.0, 125.8, 408], ['Mongolia', 47.9, 106.9, 496],
  ['Kazakhstan', 51.2, 71.4, 398], ['Uzbekistan', 41.3, 69.2, 860], ['Thailand', 13.8, 100.5, 764], ['Vietnam', 21.0, 105.8, 704],
  ['Indonesia', -6.2, 106.8, 360], ['Philippines', 14.6, 121.0, 608], ['Malaysia', 3.1, 101.7, 458], ['Myanmar', 19.8, 96.1, 104],
  ['Morocco', 34.0, -6.8, 504], ['Algeria', 36.8, 3.1, 12], ['Tunisia', 36.8, 10.2, 788], ['Libya', 32.9, 13.2, 434],
  ['Sudan', 15.6, 32.5, 729], ['Ethiopia', 9.0, 38.7, 231], ['Kenya', -1.3, 36.8, 404], ['Uganda', 0.3, 32.6, 800], ['Tanzania', -6.8, 39.3, 834],
  ['Nigeria', 9.1, 7.5, 566], ['Ghana', 5.6, -0.2, 288], ["Ivory Coast", 6.8, -5.3, 384], ['Senegal', 14.7, -17.5, 686],
  ['Mali', 12.6, -8.0, 466], ['Republic of the Congo', -4.3, 15.3, 180], ['Angola', -8.8, 13.2, 24], ['South Africa', -25.7, 28.2, 710],
  ['Mozambique', -25.97, 32.6, 508], ['Madagascar', -18.9, 47.5, 450], ['Cameroon', 3.9, 11.5, 120], ['Somalia', 2.0, 45.3, 706],
  ['United States', 38.9, -77.0, 840], ['Canada', 45.4, -75.7, 124], ['Mexico', 19.4, -99.1, 484], ['Cuba', 23.1, -82.4, 192],
  ['Brazil', -15.8, -47.9, 76], ['Argentina', -34.6, -58.4, 32], ['Chile', -33.4, -70.7, 152], ['Peru', -12.0, -77.0, 604],
  ['Colombia', 4.7, -74.1, 170], ['Venezuela', 10.5, -66.9, 862], ['Bolivia', -16.5, -68.1, 68],
  ['Australia', -35.3, 149.1, 36], ['New Zealand', -41.3, 174.8, 554]
]

const NAME_FALLBACK = { France: 250, Norway: 578, Somalia: 706, Macedonia: 807, 'North Macedonia': 807 }
const PALETTE = ['#e63946', '#f4a261', '#4361ee', '#b5179e', '#ffd166', '#06d6a0', '#ef476f', '#8338ec', '#118ab2', '#fb8500', '#90be6d', '#c77dff']

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')

function hashString(value) {
  let hash = 2166136261
  for (const ch of String(value)) {
    hash ^= ch.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const COUNTRY_MAP = {}
for (const [name, lat, lon, iso] of COUNTRIES) {
  const key = norm(name)
  COUNTRY_MAP[key] = { key, name, lat, lon, iso, landlocked: LANDLOCKED.has(name), richness: 0.7 + (hashString(key) % 81) / 100 }
}
const COUNTRY_KEYS = Object.keys(COUNTRY_MAP)

function findCountry(query) {
  const k = norm(query)
  if (!k) return {}
  if (COUNTRY_MAP[k]) return { country: COUNTRY_MAP[k] }
  let hits = COUNTRY_KEYS.filter((x) => x.startsWith(k))
  if (!hits.length) hits = COUNTRY_KEYS.filter((x) => x.includes(k))
  if (hits.length === 1) return { country: COUNTRY_MAP[hits[0]] }
  return { matches: hits.map((x) => COUNTRY_MAP[x].name) }
}

const findUnit = (q) => {
  const k = norm(q)
  if (!k) return null
  return Object.keys(UNITS).find((x) => norm(x) === k || norm(x).startsWith(k)) || null
}

const findBuilding = (q) => {
  const k = norm(q)
  if (!k) return null
  return Object.keys(BUILDINGS).find((x) => norm(x) === k || norm(x).startsWith(k)) || null
}

function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

let db = { games: {} }
if (fs.existsSync(DB_PATH)) {
  try {
    db.games = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')).games || {}
  } catch (e) {
    console.error('[sup] database load error:', e.message)
  }
}

const mongoGameSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  state: { type: mongoose.Schema.Types.Mixed, required: true },
  updatedAt: { type: Date, default: Date.now }
}, { collection: 'games', versionKey: false })
const mongoConn = mongoose.createConnection()
const SupGame = mongoConn.model('SupGame', mongoGameSchema)

const pairTokenSchema = new mongoose.Schema({
  hash: { type: String, required: true, unique: true },
  room: { type: String, required: true },
  user: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  usedAt: { type: Date, default: null }
}, { collection: 'sup_pair_tokens', versionKey: false })
const SupPairToken = mongoConn.model('SupPairToken', pairTokenSchema)

const inviteSchema = new mongoose.Schema({ token:String, tokenHash:String, room:String, active:Boolean }, {collection:'sup_campaign_invites',versionKey:false})
const verificationSchema = new mongoose.Schema({ phone:String, room:String, codeHash:String, codeToSend:String, expiresAt:Date, deliveryStatus:String, sentAt:Date, verifiedAt:Date, attempts:Number }, {collection:'sup_phone_verifications',versionKey:false})
const SupCampaignInvite = mongoConn.model('SupCampaignInvite',inviteSchema)
const SupPhoneVerification = mongoConn.model('SupPhoneVerification',verificationSchema)

const aliasSchema = new mongoose.Schema({ phone:String, jid:String, room:String }, {collection:'sup_phone_aliases',versionKey:false})
const SupPhoneAlias = mongoConn.model('SupPhoneAlias',aliasSchema)
let verificationPoller=null, verificationPolling=false
async function deliverPhoneVerifications() {
 if(verificationPolling||!activeSupremacyConn||mongoConn.readyState!==1)return
 verificationPolling=true
 try {
  const pending=await SupPhoneVerification.find({deliveryStatus:'pending',codeToSend:{$ne:null},expiresAt:{$gt:new Date()}}).limit(5).lean()
  for(const item of pending) {
   try {
    await activeSupremacyConn.sendMessage(item.phone+'@s.whatsapp.net',{text:'🔐 RIAM SUPREMACY 888 verification code: *'+item.codeToSend+'*\\n\\nThis code expires in 5 minutes. Do not share it with anyone.'})
    await SupPhoneVerification.updateOne({_id:item._id,deliveryStatus:'pending'},{$set:{deliveryStatus:'sent',sentAt:new Date(),codeToSend:null}})
   } catch(error) {
    console.error('[sup] WhatsApp verification delivery failed:',error.message)
    const tries=Number(item.attempts||0)+1
    await SupPhoneVerification.updateOne({_id:item._id},{$set:tries>=5?{deliveryStatus:'failed',codeToSend:null}:{deliveryStatus:'pending'},$inc:{attempts:1}})
   }
  }
 } catch(error) { console.error('[sup] verification queue error:',error.message) }
 finally { verificationPolling=false }
}
function startVerificationPoller() {
 if(verificationPoller)return
 verificationPoller=setInterval(deliverPhoneVerifications,4000); verificationPoller.unref?.(); deliverPhoneVerifications().catch(()=>{})
}

let mongoReady = null
let mongoWatchStarted = false
let activeSupremacyConn = null
const ensureMongo = async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not configured on the bot server')
  if (mongoConn.readyState === 1) return
  if (!mongoReady) mongoReady = mongoConn.openUri(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 })
  try { await mongoReady } catch (e) { mongoReady = null; throw e }
  if (!mongoWatchStarted) {
    mongoWatchStarted = true
    try {
      const stream = SupGame.watch([], { fullDocument: 'updateLookup' })
      stream.on('change', async change => {
        const room = String(change.documentKey?._id || '')
        if (!room) return
        try {
          const latest = await SupGame.findById(room).lean()
          if (latest?.state) {
            db.games[room] = latest.state
            loadedMongoRooms.add(room)
            if (activeSupremacyConn) rearm(activeSupremacyConn, room)
          }
        } catch (error) { console.error('[sup] live game refresh failed:', error.message) }
      })
      stream.on('error', error => { console.error('[sup] MongoDB game watch:', error.message); mongoWatchStarted = false })
    } catch (error) { mongoWatchStarted = false; console.error('[sup] MongoDB live watch unavailable:', error.message) }
  }
}
const saveDB = () => {
  if (mongoConn.readyState === 1) {
    return Promise.all(Object.entries(db.games).map(([chat, state]) =>
      SupGame.updateOne({ _id: chat }, { $set: { state, updatedAt: new Date() } }, { upsert: true })
    )).catch(e => console.error('[sup] MongoDB save failed:', e.message))
  }
  try { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)) } catch (e) { console.error('[sup] save failed:', e.message) }
}
const loadedMongoRooms = new Set()
async function ensureMongoGame(chat) {
  await ensureMongo()
  const doc = await SupGame.findById(chat).lean()
  if (doc && doc.state) db.games[chat] = doc.state
  else if (db.games[chat]) await SupGame.create({ _id: chat, state: db.games[chat], updatedAt: new Date() })
  loadedMongoRooms.add(chat)
}

function getGame(chat) {
  if (!db.games[chat]) {
    db.games[chat] = { speed: DEFAULT_SPEED, players: {}, territories: {}, armies: [], nextArmy: 1, alliances: [], wars: [], proposals: [] }
  }
  const g = db.games[chat]
  g.wars ||= []
  g.alliances ||= []
  g.proposals ||= []
  g.armies ||= []
  return g
}

function getTerritory(game, key) {
  let t = game.territories[key]
  if (!t) t = game.territories[key] = { owner: null, troops: { infantry: 10 + (hashString(key) % 21) } }
  t.buildings ||= {}
  t.queue ||= []
  if (t.build === undefined) t.build = null
  return t
}

const owned = (game, jid) => Object.keys(game.territories).filter((k) => game.territories[k].owner === jid)
const tag = (jid) => `@${String(jid).split('@')[0]}`
const pairHas = (list, a, b) => list.some((p) => p.includes(a) && p.includes(b))
const allied = (game, a, b) => pairHas(game.alliances, a, b)
const atWar = (game, a, b) => pairHas(game.wars, a, b)
const level = (t, type) => (t.buildings && t.buildings[type]) || 0

function addUnits(target, units) {
  for (const [u, n] of Object.entries(units)) target[u] = (target[u] || 0) + n
}

function removeUnits(target, units) {
  for (const [u, n] of Object.entries(units)) {
    target[u] = (target[u] || 0) - n
    if (target[u] <= 0) delete target[u]
  }
}

const totalUnits = (units) => Object.values(units).reduce((a, b) => a + b, 0)
const fmtUnits = (units) => Object.entries(units).map(([u, n]) => `${n} ${UNITS[u]?.name || u}`).join(', ') || 'no troops'
const power = (units, field) => Object.entries(units).reduce((sum, [u, n]) => sum + n * (UNITS[u]?.[field] || 0), 0)
const RESOURCE_NAMES = { money: 'Money', food: 'Food', wood: 'Wood', steel: 'Steel', oil: 'Oil' }
const fmtRes = (obj) => Object.entries(obj).map(([r, v]) => `${RES_EMOJI[r] || ''}${v} ${RESOURCE_NAMES[r] || r}`).join(' · ')
const gameMs = (game, hours) => (hours / game.speed) * 60000

function formatMs(ms) {
  const totalMin = Math.max(0, Math.ceil(ms / 60000))
  if (totalMin < 1) return '<1m'
  const d = Math.floor(totalMin / 1440)
  const h = Math.floor((totalMin % 1440) / 60)
  const m = totalMin % 60
  return [d ? `${d}d` : '', h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ')
}

function addPlayerXp(game, jid, amount) {
  const player = game.players?.[jid]
  if (!player) return
  player.level = Math.max(1, Number(player.level || 1))
  player.xp = Math.max(0, Number(player.xp || 0)) + Math.max(0, Math.floor(amount))
  while (player.level < 50 && player.xp >= player.level * 250) {
    player.xp -= player.level * 250
    player.level += 1
  }
}
function trackPlayerObjective(player, type, amount) {
  const day = new Date().toISOString().slice(0, 10)
  if (!player.stats || player.stats.day !== day) player.stats = { day, buildings: 0, units: 0, traded: 0 }
  if (!player.objectives || player.objectives.day !== day) player.objectives = { day, tasks: [
    { id: 'train', title: 'Train 10 units', target: 10, progress: 0, reward: { money: 250, xp: 80 }, claimed: false },
    { id: 'build', title: 'Start 1 construction', target: 1, progress: 0, reward: { steel: 50, xp: 100 }, claimed: false },
    { id: 'trade', title: 'Trade 100 resources', target: 100, progress: 0, reward: { money: 300, xp: 60 }, claimed: false }
  ] }
  if (type === 'train') player.stats.units += amount
  if (type === 'build') player.stats.buildings += amount
  if (type === 'trade') player.stats.traded += amount
  for (const task of player.objectives.tasks) {
    const stat = task.id === 'train' ? player.stats.units : task.id === 'build' ? player.stats.buildings : player.stats.traded
    task.progress = Math.min(task.target, stat)
  }
}

function accrue(game, jid) {
  const player = game.players[jid]
  if (!player) return
  const now = Date.now()
  const gameHours = ((now - (player.last || now)) / 60000) * game.speed
  player.last = now
  if (gameHours <= 0) return
  for (const key of owned(game, jid)) {
    const t = getTerritory(game, key)
    const rich = (COUNTRY_MAP[key]?.richness || 1) * (1 + 0.25 * level(t, 'industry'))
    for (const r of RES) player.res[r] = Math.min(RES_CAP, (player.res[r] || 0) + BASE_PROD[r] * rich * gameHours)
  }
}

const resView = (player) => Object.fromEntries(RES.map((r) => [r, Math.floor(player.res[r] || 0)]))

function armySpeed(units) {
  const speeds = Object.keys(units).filter((u) => units[u] > 0).map((u) => UNITS[u].vel)
  return speeds.length ? Math.min(...speeds) : 0
}

function travelMs(game, fromKey, toKey, units) {
  const km = distanceKm(COUNTRY_MAP[fromKey], COUNTRY_MAP[toKey])
  return gameMs(game, km / armySpeed(units))
}

function survivors(units, lossFrac) {
  const out = {}
  const entries = Object.entries(units)
  for (const [u, n] of entries) {
    const s = Math.round(n * (1 - lossFrac))
    if (s > 0) out[u] = s
  }
  if (!Object.keys(out).length && entries.length) {
    const biggest = entries.sort((a, b) => b[1] - a[1])[0]
    out[biggest[0]] = 1
  }
  return out
}

function battle(att, def, fort = 0) {
  const A = power(att, 'att') * (0.85 + Math.random() * 0.3)
  const D = power(def, 'dif') * 1.2 * (1 + 0.2 * fort) * (0.85 + Math.random() * 0.3)
  if (A > D) {
    const loss = A > 0 ? Math.min(0.9, (0.8 * D) / A) : 0
    return { attWins: true, attSurv: survivors(att, loss), defSurv: {}, A: Math.round(A), D: Math.round(D) }
  }
  const loss = D > 0 ? Math.min(0.9, (0.8 * A) / D) : 0
  return { attWins: false, attSurv: {}, defSurv: survivors(def, loss), A: Math.round(A), D: Math.round(D) }
}

function bombard(att, def, fort = 0) {
  const A = power(att, 'att') * (0.85 + Math.random() * 0.3)
  const D = power(def, 'dif') * 1.2 * (1 + 0.2 * fort) * (0.85 + Math.random() * 0.3)
  if (A > D) {
    const defLoss = D > 0 ? Math.min(0.9, (0.6 * A) / D) : 0.9
    const attLoss = A > 0 ? Math.min(0.5, (0.4 * D) / A) : 0
    return { win: true, attSurv: survivors(att, attLoss), defSurv: Object.keys(def).length ? survivors(def, defLoss) : {}, A: Math.round(A), D: Math.round(D) }
  }
  const defLoss = D > 0 ? Math.min(0.5, (0.3 * A) / D) : 0
  return { win: false, attSurv: {}, defSurv: survivors(def, defLoss), A: Math.round(A), D: Math.round(D) }
}

function seize(t, newOwner, troops) {
  t.owner = newOwner
  t.troops = troops
  t.queue = []
  t.build = null
  for (const b of Object.keys(t.buildings)) {
    t.buildings[b] -= 1
    if (t.buildings[b] <= 0) delete t.buildings[b]
  }
}

function resolveArmy(game, army) {
  const dest = COUNTRY_MAP[army.to]
  const owner = army.owner
  const mentions = [owner]
  const player = game.players[owner]
  const homeKey = () => (owned(game, owner).includes(army.from) ? army.from : owned(game, owner)[0])

  if (!player || !homeKey()) {
    return { text: `💀 The army of ${tag(owner)} heading to *${dest.name}* has disbanded: it no longer controls any territories.`, mentions }
  }

  const t = getTerritory(game, army.to)
  const goHome = (why) => {
    const home = homeKey()
    addUnits(getTerritory(game, home).troops, army.units)
    return { text: `↩️ ${tag(owner)}: ${why} The army returned to *${COUNTRY_MAP[home].name}*.`, mentions }
  }

  if (t.owner === owner) {
    addUnits(t.troops, army.units)
    return { text: `✅ ${tag(owner)}: reinforcements arrived in *${dest.name}* (${fmtUnits(army.units)}).`, mentions }
  }

  if (t.owner && allied(game, owner, t.owner)) return goHome(`*${dest.name}* belongs to an ally.`)
  if (t.owner && !atWar(game, owner, t.owner)) return goHome(`you are not at war with ${tag(t.owner)}.`)

  const defender = t.owner
  if (defender) mentions.push(defender)
  const who = defender ? tag(defender) : 'the local garrison'
  const fort = level(t, 'fortress')
  const navalOnly = Object.keys(army.units).every((u) => UNITS[u].branch === 'sea')

  if (navalOnly) {
    const r = bombard(army.units, t.troops, fort)
    t.troops = r.defSurv
    const stats = `⚔️ Attack ${r.A} vs Defense ${r.D}`
    if (r.win) {
      addUnits(getTerritory(game, homeKey()).troops, r.attSurv)
      return {
        text: `🚢 Naval bombardment of *${dest.name}* by ${tag(owner)} against ${who}!\n${stats}\nDefenders remaining: ${fmtUnits(r.defSurv)}\nThe fleet returned (${fmtUnits(r.attSurv)}). Ground troops are required to capture territory.`,
        mentions
      }
    }
    return { text: `🌊 The fleet of ${tag(owner)} was repelled by *${dest.name}* and destroyed.\n${stats}`, mentions }
  }

  const result = battle(army.units, t.troops, fort)
  const stats = `⚔️ Attack ${result.A} vs Defense ${result.D}${fort ? ` (fortress lvl. ${fort})` : ''}`

  if (result.attWins) {
    seize(t, owner, result.attSurv)
    addPlayerXp(game, owner, 100)
    if (defender) addPlayerXp(game, defender, 20)
    let extra = ''
    if (defender) {
      const left = owned(game, defender)
      if (!left.length) extra = `\n💀 ${tag(defender)} has lost all territories and has been eliminated.`
      else if (game.players[defender].capital === army.to) game.players[defender].capital = left[0]
    }
    return {
      text: `🏴 *${dest.name}* captured by ${tag(owner)} against ${who}!\n${stats}\nSurvivors: ${fmtUnits(result.attSurv)}\nBuildings lost one level.${extra}`,
      mentions
    }
  }

  t.troops = result.defSurv
  return {
    text: `🛡️ ${tag(owner)} failed to attack *${dest.name}* against ${who}.\n${stats}\nThe army was destroyed. Defenders remaining: ${fmtUnits(result.defSurv)}`,
    mentions
  }
}


const LEGACY_COUNTRY_KEYS = {
  "regnounito": "unitedkingdom",
  "irlanda": "ireland",
  "francia": "france",
  "spagna": "spain",
  "portogallo": "portugal",
  "italia": "italy",
  "germania": "germany",
  "belgio": "belgium",
  "paesibassi": "netherlands",
  "lussemburgo": "luxembourg",
  "svizzera": "switzerland",
  "ungheria": "hungary",
  "cechia": "czechia",
  "slovacchia": "slovakia",
  "polonia": "poland",
  "danimarca": "denmark",
  "norvegia": "norway",
  "svezia": "sweden",
  "finlandia": "finland",
  "islanda": "iceland",
  "lettonia": "latvia",
  "lituania": "lithuania",
  "bielorussia": "belarus",
  "ucraina": "ukraine",
  "moldavia": "moldova",
  "croazia": "croatia",
  "bosnia": "bosniaandherzegovina",
  "macedoniadelnord": "northmacedonia",
  "grecia": "greece",
  "turchia": "turkey",
  "arabiasaudita": "saudiarabia",
  "siria": "syria",
  "israele": "israel",
  "egitto": "egypt",
  "emiratiarabi": "unitedarabemirates",
  "cina": "china",
  "giappone": "japan",
  "coreadelsud": "southkorea",
  "coreadelnord": "northkorea",
  "kazakistan": "kazakhstan",
  "thailandia": "thailand",
  "filippine": "philippines",
  "malesia": "malaysia",
  "birmania": "myanmar",
  "marocco": "morocco",
  "libia": "libya",
  "etiopia": "ethiopia",
  "costadavorio": "ivorycoast",
  "sudafrica": "southafrica",
  "mozambico": "mozambique",
  "camerun": "cameroon",
  "statiuniti": "unitedstates",
  "messico": "mexico",
  "brasile": "brazil",
  "cile": "chile",
  "peru": "peru",
  "congo": "republicofthecongo",
  "nuovazelanda": "newzealand"
}
const LEGACY_UNIT_KEYS = { fanteria: 'infantry', cavalleria: 'cavalry', autoblindo: 'armored_car', artiglieria: 'artillery', carroarmato: 'tank', caccia: 'fighter', bombardiere: 'bomber', sottomarino: 'submarine', cacciatorpediniere: 'destroyer', incrociatore: 'cruiser', corazzata: 'battleship' }
const LEGACY_BUILDING_KEYS = { caserma: 'barracks', officina: 'workshop', aeroporto: 'airport', cantiere: 'shipyard', industria: 'industry', fortezza: 'fortress' }
const LEGACY_RESOURCE_KEYS = { denaro: 'money', cibo: 'food', legno: 'wood', acciaio: 'steel', petrolio: 'oil' }
function remapKeys(source, mapping) {
  const result = {}
  for (const [key, value] of Object.entries(source || {})) result[mapping[key] || key] = value
  return result
}
function migrateLegacySave() {
  let changed = false
  for (const game of Object.values(db.games || {})) {
    const territories = {}
    for (const [oldKey, territory] of Object.entries(game.territories || {})) {
      const key = LEGACY_COUNTRY_KEYS[oldKey] || oldKey
      if (key !== oldKey) changed = true
      const oldTroops = JSON.stringify(territory.troops || {})
      const oldBuildings = JSON.stringify(territory.buildings || {})
      territory.troops = remapKeys(territory.troops, LEGACY_UNIT_KEYS)
      territory.buildings = remapKeys(territory.buildings, LEGACY_BUILDING_KEYS)
      if (oldTroops !== JSON.stringify(territory.troops) || oldBuildings !== JSON.stringify(territory.buildings)) changed = true
      for (const item of territory.queue || []) if (LEGACY_UNIT_KEYS[item.unit]) { item.unit = LEGACY_UNIT_KEYS[item.unit]; changed = true }
      if (territory.build && LEGACY_BUILDING_KEYS[territory.build.type]) { territory.build.type = LEGACY_BUILDING_KEYS[territory.build.type]; changed = true }
      territories[key] = territory
    }
    game.territories = territories
    for (const player of Object.values(game.players || {})) {
      const oldResources = JSON.stringify(player.res || {})
      player.res = remapKeys(player.res, LEGACY_RESOURCE_KEYS)
      if (oldResources !== JSON.stringify(player.res)) changed = true
      if (LEGACY_COUNTRY_KEYS[player.capital]) { player.capital = LEGACY_COUNTRY_KEYS[player.capital]; changed = true }
    }
    for (const army of game.armies || []) {
      if (LEGACY_COUNTRY_KEYS[army.from]) { army.from = LEGACY_COUNTRY_KEYS[army.from]; changed = true }
      if (LEGACY_COUNTRY_KEYS[army.to]) { army.to = LEGACY_COUNTRY_KEYS[army.to]; changed = true }
      const oldUnits = JSON.stringify(army.units || {})
      army.units = remapKeys(army.units, LEGACY_UNIT_KEYS)
      if (oldUnits !== JSON.stringify(army.units)) changed = true
    }
  }
  if (changed) saveDB()
}
migrateLegacySave()

const gameActionLocks = new Map()
async function withGameActionLock(room, task) {
  const prior = gameActionLocks.get(room) || Promise.resolve()
  let release
  const gate = new Promise(resolve => { release = resolve })
  const tail = prior.then(() => gate)
  gameActionLocks.set(room, tail)
  await prior
  try { return await task() } finally { release(); if (gameActionLocks.get(room) === tail) gameActionLocks.delete(room) }
}

const timers = new Map()
let restored = false

function dueEvents(game, now) {
  const events = []
  for (const [key, t0] of Object.entries(game.territories)) {
    const t = getTerritory(game, key)
    if (t.build && t.build.finishAt <= now) events.push({ at: t.build.finishAt, type: 'build', key })
    for (const q of t.queue) if (q.finishAt <= now) events.push({ at: q.finishAt, type: 'train', key, q })
  }
  for (const a of game.armies) if (a.arriveAt <= now) events.push({ at: a.arriveAt, type: 'army', army: a })
  return events.sort((a, b) => a.at - b.at)
}

async function settle(conn, chat) {
  try { await ensureMongoGame(chat) } catch (e) { console.error('[sup] settle refresh failed:', e.message); return }
  const game = db.games[chat]
  if (!game) return
  const now = Date.now()
  const events = dueEvents(game, now)
  const messages = []

  for (const ev of events) {
    if (ev.type === 'build') {
      const t = getTerritory(game, ev.key)
      if (!t.build) continue
      const { type, level: lv } = t.build
      t.buildings[type] = lv
      t.build = null
      if (t.owner) messages.push({ text: `🏗️ ${tag(t.owner)}: *${BUILDINGS[type].name}* level ${lv} completed in *${COUNTRY_MAP[ev.key].name}*.`, mentions: [t.owner] })
    } else if (ev.type === 'train') {
      const t = getTerritory(game, ev.key)
      const idx = t.queue.indexOf(ev.q)
      if (idx < 0) continue
      t.queue.splice(idx, 1)
      addUnits(t.troops, { [ev.q.unit]: ev.q.n })
      if (t.owner) messages.push({ text: `🪖 ${tag(t.owner)}: trained *${ev.q.n} ${UNITS[ev.q.unit].name}* in *${COUNTRY_MAP[ev.key].name}*.`, mentions: [t.owner] })
    } else if (ev.type === 'army') {
      const idx = game.armies.indexOf(ev.army)
      if (idx < 0) continue
      game.armies.splice(idx, 1)
      messages.push(resolveArmy(game, ev.army))
    }
  }

  if (messages.length) {
    game.events ||= []
    for (const msg of messages) game.events.push({ type: 'game', text: msg.text, at: Date.now() })
    game.events = game.events.slice(-100)
  }
  if (events.length) await saveDB()
  for (const msg of messages) {
    try { await conn.sendMessage(chat, { text: msg.text, mentions: msg.mentions }) } catch (e) { console.error('[sup] message delivery failed:', e.message) }
  }
  rearm(conn, chat)
}

function rearm(conn, chat) {
  const old = timers.get(chat)
  if (old) clearTimeout(old)
  timers.delete(chat)
  const game = db.games[chat]
  if (!game) return
  const times = game.armies.map((a) => a.arriveAt)
  for (const t of Object.values(game.territories)) {
    if (t.build) times.push(t.build.finishAt)
    for (const q of t.queue || []) times.push(q.finishAt)
  }
  if (!times.length) return
  const delay = Math.min(MAX_TIMEOUT, Math.max(500, Math.min(...times) - Date.now() + 500))
  timers.set(chat, setTimeout(() => settle(conn, chat), delay))
}

function restoreAll(conn) {
  if (restored) return
  restored = true
  for (const chat of Object.keys(db.games)) settle(conn, chat)
}

// ---------------- Rendering immagini (Browserless) ----------------

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
let workingEndpoint = null

function endpoints() {
  const list = [
    global.browserlessUrl,
    'https://chrome.browserless.io',
    'https://production-sfo.browserless.io',
    'https://production-lon.browserless.io',
    'https://production-ams.browserless.io'
  ].filter(Boolean).map((u) => String(u).replace(/\/+$/, ''))
  const uniq = [...new Set(list)]
  if (workingEndpoint) return [workingEndpoint, ...uniq.filter((u) => u !== workingEndpoint)]
  return uniq
}

let browserlessDownUntil = 0
let browserlessDownReason = ''

async function renderHtml(html, width, height) {
  const key = global.browserless
  if (!key || typeof key !== 'string') throw new Error('global.browserless must be an API key string')
  if (Date.now() < browserlessDownUntil) throw new Error(browserlessDownReason)

  const errors = []
  const statuses = []
  for (const base of endpoints()) {
    try {
      const response = await axios.post(
        `${base}/screenshot?token=${key}`,
        { html, options: { type: 'jpeg', quality: 90 }, viewport: { width, height } },
        { responseType: 'arraybuffer', timeout: 40000 }
      )
      const buffer = Buffer.from(response.data)
      if (buffer.length) {
        workingEndpoint = base
        return buffer
      }
      errors.push(`${base.replace('https://', '')}: risposta vuota`)
    } catch (e) {
      const status = e?.response?.status
      statuses.push(status)
      errors.push(`${base.replace('https://', '')}: ${status || e.message}`)
    }
  }

  console.error('[sup] Browserless unavailable:\n' + errors.join('\n'))
  const all401 = statuses.length && statuses.every((x) => x === 401 || x === 403)
  browserlessDownReason = all401
    ? 'Invalid or expired Browserless API key (401): obtain a new token from browserless.io'
    : errors.join(' | ').slice(0, 300)
  browserlessDownUntil = Date.now() + 10 * 60 * 1000
  throw new Error(browserlessDownReason)
}

function cardHtml({ title, sub, rows }) {
  const body = rows.map(([k, v]) => `<div class="row"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join('')
  return `<html><head><meta charset="utf-8"/><style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 800px; background: #121418; font-family: 'Segoe UI', Arial, sans-serif; color: #fff; }
    .wrap { padding: 36px 44px; background: linear-gradient(135deg, #1b2028, #0e1014); min-height: 100%; }
    .tag { display: inline-block; padding: 6px 14px; border-radius: 14px; background: rgba(201,162,39,0.18); color: #c9a227; font-size: 13px; font-weight: 700; letter-spacing: 1px; }
    h1 { margin-top: 14px; font-size: 38px; }
    .sub { margin-top: 6px; color: #9aa3ad; font-size: 16px; }
    .rows { margin-top: 22px; }
    .row { display: flex; justify-content: speace-between; padding: 11px 0; border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 20px; }
    .k { color: #b9c0c8; }
    .v { font-weight: 700; text-align: right; max-width: 480px; }
    .foot { margin-top: 20px; color: #6f7882; font-size: 13px; font-weight: 600; }
  </style></head><body><div class="wrap">
    <span class="tag">SUPREMACY 888</span>
    <h1>${esc(title)}</h1>
    <div class="sub">${esc(sub || '')}</div>
    <div class="rows">${body}</div>
    <div class="foot">888 BOT</div>
  </div></body></html>`
}

async function sendCard(conn, m, card, mentions = []) {
  let reason = ''
  try {
    const buffer = await renderHtml(cardHtml(card), 800, Math.min(1600, 250 + card.rows.length * 50))
    return conn.sendMessage(m.chat, { image: buffer, caption: `🎖️ ${card.title}` }, { quoted: m })
  } catch (e) {
    reason = e?.message || String(e)
  }
  const text = `🎖️ *${card.title}*${card.sub ? `\n_${card.sub}_` : ''}\n\n` + card.rows.map(([k, v]) => `• ${k}: *${v}*`).join('\n') + `\n\n⚠️ _Image unavailable: ${reason.slice(0, 160)}_`
  return conn.sendMessage(m.chat, { text, mentions }, { quoted: m })
}

// ---------------- World map (rendered by the bot without Browserless) ----------------

const MAP_W = 1600
const LAT_MAX = 84
const LAT_MIN = -58
const MAP_H = Math.round((MAP_W * (LAT_MAX - LAT_MIN)) / 360)
const HEAD_H = 64

const project = (lon, lat) => [
  ((lon + 180) / 360) * MAP_W,
  Math.max(0, Math.min(MAP_H, ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * MAP_H))
]

let world = undefined

function decodeTopology(topo) {
  const [sx, sy] = topo.transform.scale
  const [tx, ty] = topo.transform.translate
  const arcs = topo.arcs.map((arc) => {
    let x = 0
    let y = 0
    return arc.map(([dx, dy]) => {
      x += dx
      y += dy
      return [x * sx + tx, y * sy + ty]
    })
  })

  const toRing = (indexes) => {
    const pts = []
    for (const i of indexes) {
      const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]
      for (let k = pts.length ? 1 : 0; k < a.length; k++) pts.push(a[k])
    }
    const ring = []
    for (const [lon, lat] of pts) {
      const [x, y] = project(lon, lat)
      const last = ring[ring.length - 1]
      if (!last || Math.abs(last[0] - x) > 0.05 || Math.abs(last[1] - y) > 0.05) ring.push([x, y])
    }
    return ring.length >= 3 ? ring : null
  }

  const geomRings = (g) => {
    if (g.type === 'Polygon') return g.arcs.map(toRing).filter(Boolean)
    if (g.type === 'MultiPolygon') return g.arcs.flatMap((poly) => poly.map(toRing)).filter(Boolean)
    return []
  }

  const playable = new Set(COUNTRIES.map((c) => c[3]))
  const byIso = new Map()
  const other = []
  for (const g of topo.objects.countries.geometries) {
    let iso = Number(g.id)
    if (!Number.isFinite(iso) || iso < 0) iso = NAME_FALLBACK[g.properties?.name]
    if (iso === 10) continue
    const rings = geomRings(g)
    if (!rings.length) continue
    if (playable.has(iso)) byIso.set(iso, (byIso.get(iso) || []).concat(rings))
    else other.push(...rings)
  }
  return { byIso, other }
}

async function loadWorld() {
  if (world !== undefined) return world
  let topo = null
  try {
    if (fs.existsSync(WORLD_PATH)) topo = JSON.parse(fs.readFileSync(WORLD_PATH, 'utf-8'))
  } catch {
    topo = null
  }
  if (!topo) {
    for (const url of WORLD_URLS) {
      try {
        const res = await axios.get(url, { timeout: 20000 })
        if (res.data?.objects?.countries) {
          topo = res.data
          try { fs.writeFileSync(WORLD_PATH, JSON.stringify(topo)) } catch {}
          break
        }
      } catch (e) {
        console.error('[sup] map download failed:', url, e.message)
      }
    }
  }
  try {
    world = topo ? decodeTopology(topo) : null
  } catch (e) {
    console.error('[sup] map could not be decoded:', e.message)
    world = null
  }
  return world
}

const FONT_ROWS = {
  A: '01110,10001,10001,11111,10001,10001,10001', B: '11110,10001,10001,11110,10001,10001,11110',
  C: '01110,10001,10000,10000,10000,10001,01110', D: '11110,10001,10001,10001,10001,10001,11110',
  E: '11111,10000,10000,11110,10000,10000,11111', F: '11111,10000,10000,11110,10000,10000,10000',
  G: '01110,10001,10000,10111,10001,10001,01111', H: '10001,10001,10001,11111,10001,10001,10001',
  I: '01110,00100,00100,00100,00100,00100,01110', J: '00111,00010,00010,00010,00010,10010,01100',
  K: '10001,10010,10100,11000,10100,10010,10001', L: '10000,10000,10000,10000,10000,10000,11111',
  M: '10001,11011,10101,10101,10001,10001,10001', N: '10001,11001,10101,10011,10001,10001,10001',
  O: '01110,10001,10001,10001,10001,10001,01110', P: '11110,10001,10001,11110,10000,10000,10000',
  Q: '01110,10001,10001,10001,10101,10010,01101', R: '11110,10001,10001,11110,10100,10010,10001',
  S: '01111,10000,10000,01110,00001,00001,11110', T: '11111,00100,00100,00100,00100,00100,00100',
  U: '10001,10001,10001,10001,10001,10001,01110', V: '10001,10001,10001,10001,10001,01010,00100',
  W: '10001,10001,10001,10101,10101,11011,10001', X: '10001,10001,01010,00100,01010,10001,10001',
  Y: '10001,10001,01010,00100,00100,00100,00100', Z: '11111,00001,00010,00100,01000,10000,11111',
  0: '01110,10001,10011,10101,11001,10001,01110', 1: '00100,01100,00100,00100,00100,00100,01110',
  2: '01110,10001,00001,00010,00100,01000,11111', 3: '11110,00001,00001,01110,00001,00001,11110',
  4: '00010,00110,01010,10010,11111,00010,00010', 5: '11111,10000,11110,00001,00001,10001,01110',
  6: '00110,01000,10000,11110,10001,10001,01110', 7: '11111,00001,00010,00100,01000,01000,01000',
  8: '01110,10001,10001,01110,10001,10001,01110', 9: '01110,10001,10001,01111,00001,00010,01100',
  '.': '00000,00000,00000,00000,00000,01100,01100', ':': '00000,01100,01100,00000,01100,01100,00000',
  '-': '00000,00000,00000,11111,00000,00000,00000', '/': '00001,00010,00010,00100,01000,01000,10000',
  '+': '00000,00100,00100,11111,00100,00100,00000', '(': '00010,00100,01000,01000,01000,00100,00010',
  ')': '01000,00100,00010,00010,00010,00100,01000', '%': '11001,11010,00010,00100,01000,01011,10011'
}

const hexRgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

class Canvas {
  constructor(w, h, bg) {
    this.w = w
    this.h = h
    this.oy = 0
    this.d = Buffer.alloc(w * h * 3)
    for (let i = 0; i < w * h; i++) {
      this.d[i * 3] = bg[0]
      this.d[i * 3 + 1] = bg[1]
      this.d[i * 3 + 2] = bg[2]
    }
  }

  set(x, y, c) {
    x = Math.round(x)
    y = Math.round(y) + this.oy
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const i = (y * this.w + x) * 3
    this.d[i] = c[0]
    this.d[i + 1] = c[1]
    this.d[i + 2] = c[2]
  }

  rect(x, y, w, h, c) {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) this.set(x + xx, y + yy, c)
  }

  circle(cx, cy, r, fill, border) {
    for (let y = -r - 1; y <= r + 1; y++) {
      for (let x = -r - 1; x <= r + 1; x++) {
        const dist = Math.hypot(x, y)
        if (dist <= r) this.set(cx + x, cy + y, fill)
        else if (border && dist <= r + 1.5) this.set(cx + x, cy + y, border)
      }
    }
  }

  line(x1, y1, x2, y2, c, dash = 0, thick = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))))
    for (let i = 0; i <= steps; i++) {
      if (dash && Math.floor(i / dash) % 2 === 1) continue
      const x = x1 + ((x2 - x1) * i) / steps
      const y = y1 + ((y2 - y1) * i) / steps
      for (let t = 0; t < thick; t++) this.set(x, y + t, c)
    }
  }

  polygon(rings, fill, border) {
    let minY = Infinity
    let maxY = -Infinity
    for (const r of rings) for (const p of r) {
      if (p[1] < minY) minY = p[1]
      if (p[1] > maxY) maxY = p[1]
    }
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(MAP_H, Math.ceil(maxY)); y++) {
      const yc = y + 0.5
      const xs = []
      for (const r of rings) {
        for (let i = 0, n = r.length; i < n; i++) {
          const a = r[i]
          const b = r[(i + 1) % n]
          if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
        }
      }
      xs.sort((p, q) => p - q)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, fill)
      }
    }
    if (border) {
      for (const r of rings) for (let i = 0, n = r.length; i < n; i++) {
        const a = r[i]
        const b = r[(i + 1) % n]
        this.line(a[0], a[1], b[0], b[1], border)
      }
    }
  }

  text(str, x, y, scale, color, outline) {
    const clean = String(str ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9.:\-/+()%]/g, ' ')
    const draw = (ox, oy, col) => {
      let cx = x + ox
      for (const ch of clean) {
        const rows = FONT_ROWS[ch]
        if (rows) {
          rows.split(',').forEach((row, ry) => {
            for (let rx = 0; rx < 5; rx++) {
              if (row[rx] === '1') this.rect(cx + rx * scale, y + oy + ry * scale, scale, scale, col)
            }
          })
        }
        cx += 6 * scale
      }
    }
    if (outline) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) draw(ox, oy, outline)
    draw(0, 0, color)
    return clean.length * 6 * scale
  }

  png() {
    const stride = this.w * 3
    const raw = Buffer.alloc((stride + 1) * this.h)
    for (let y = 0; y < this.h; y++) {
      raw[y * (stride + 1)] = 0
      this.d.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
    }
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(this.w, 0)
    ihdr.writeUInt32BE(this.h, 4)
    ihdr[8] = 8
    ihdr[9] = 2
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk('IHDR', ihdr),
      pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
      pngChunk('IEND', Buffer.alloc(0))
    ])
  }
}

function playerColor(game, jid) {
  const p = game.players[jid]
  if (p && p.ci === undefined) p.ci = Object.keys(game.players).indexOf(jid)
  return PALETTE[(((p?.ci ?? hashString(jid)) % PALETTE.length) + PALETTE.length) % PALETTE.length]
}

async function displayName(conn, jid) {
  try {
    const n = await conn.getName?.(jid)
    if (n && typeof n === 'string' && !n.includes('@')) return n
  } catch {}
  return `+${String(jid).split('@')[0]}`
}

async function buildMapImage(conn, game) {
  const w = await loadWorld()
  const activePlayers = Object.keys(game.players).filter((id) => owned(game, id).length)
  const colorOf = {}
  for (const id of activePlayers) colorOf[id] = hexRgb(playerColor(game, id))

  const names = {}
  for (const id of activePlayers) names[id] = await displayName(conn, id)

  const legendRows = Math.max(1, Math.ceil(activePlayers.length / 4))
  const footH = 56 + legendRows * 34
  const cv = new Canvas(MAP_W, HEAD_H + MAP_H + footH, hexRgb('#0b1520'))

  const taken = COUNTRIES.filter((c) => game.territories[norm(c[0])]?.owner).length
  cv.rect(0, 0, MAP_W, HEAD_H, hexRgb('#121821'))
  cv.text('SUPREMACY 888 - WORLD MAP', 28, 20, 3, [255, 255, 255])
  const right = `${taken}/${COUNTRIES.length} COUNTRIES OCCUPIED`
  cv.text(right, MAP_W - 28 - right.length * 18, 20, 3, hexRgb('#c9a227'))

  cv.oy = HEAD_H
  cv.rect(0, 0, MAP_W, MAP_H, hexRgb('#0f2233'))

  const border = hexRgb('#0f1722')
  if (w) {
    cv.polygon(w.other, hexRgb('#2b3340'), border)
    for (const c of COUNTRIES) {
      const rings = w.byIso.get(c[3])
      if (!rings) continue
      const t = game.territories[norm(c[0])]
      cv.polygon(rings, t?.owner ? colorOf[t.owner] || [136, 136, 136] : hexRgb('#2f9e5b'), border)
    }
  }

  for (const a of game.armies) {
    const from = COUNTRY_MAP[a.from]
    const to = COUNTRY_MAP[a.to]
    if (!from || !to) continue
    const [x1, y1] = project(from.lon, from.lat)
    const [x2, y2] = project(to.lon, to.lat)
    const col = colorOf[a.owner] || [255, 255, 255]
    cv.line(x1, y1, x2, y2, col, 7, 3)
    cv.circle(x2, y2, 6, col, [255, 255, 255])
  }

  for (const c of COUNTRIES) {
    const [x, y] = project(c[2], c[1])
    const t = game.territories[norm(c[0])]
    if (t?.owner) {
      cv.circle(x, y, 5, colorOf[t.owner] || [255, 255, 255], [255, 255, 255])
      cv.text(c[0], x + 9, y - 7, 2, [255, 255, 255], [11, 15, 20])
    } else {
      cv.circle(x, y, w ? 2 : 4, hexRgb('#9be7b6'), hexRgb('#0b1520'))
    }
  }

  cv.oy = HEAD_H + MAP_H
  cv.rect(0, 0, MAP_W, footH, hexRgb('#121821'))
  let kx = 28
  for (const [label, col] of [['AVAILABLE', '#2f9e5b'], ['OCCUPIED', '#e63946'], ['UNPLAYABLE', '#2b3340']]) {
    cv.rect(kx, 12, 16, 16, hexRgb(col))
    kx += 26 + cv.text(label, kx + 26, 14, 2, [195, 203, 211]) + 24
  }
  cv.line(kx, 20, kx + 40, 20, [255, 255, 255], 7, 3)
  cv.text('ARMY ON THE MOVE', kx + 52, 14, 2, [195, 203, 211])

  if (!activePlayers.length) cv.text('NO PLAYERS: USE .SUP CHOOSE', 28, 56, 2, [141, 151, 161])
  activePlayers.forEach((id, i) => {
    const x = 28 + (i % 4) * 392
    const y = 52 + Math.floor(i / 4) * 34
    cv.circle(x + 8, y + 9, 8, colorOf[id], [255, 255, 255])
    const label = `${String(names[id]).slice(0, 14)} ${owned(game, id).length}`
    cv.text(label, x + 26, y + 2, 2, [255, 255, 255])
  })

  return { buffer: cv.png(), taken, hasShapes: Boolean(w), activePlayers }
}

function helpText(p) {
  return `🌍 *SUPREMACY 888 — HELP*

*Choose a country*
• ${p}sup countries
• ${p}sup choose kenya
• ${p}sup kenya info

*Country commands*
• ${p}sup kenya status (private; paired owner only)
• ${p}sup kenya troops
• ${p}sup kenya build workshop
• ${p}sup kenya recruit infantry 20
• ${p}sup kenya move infantry 10 | France
• ${p}sup kenya trade food money 100

*Diplomacy*
• ${p}sup war @player
• ${p}sup alliance @player
• ${p}sup accept
• ${p}sup peace @player
• ${p}sup break @player

*Web app*
• ${p}sup link — public campaign invite link (pin it in the group)

*Game*
• ${p}sup map
• ${p}sup list
• ${p}sup leaderboard
• ${p}sup units
• ${p}sup buildings
• ${p}sup armies
• ${p}sup queue
• ${p}sup reset (admin)

Use country names in English. Example: ${p}sup kenya info.`
}

const runSupremacy = async (m, { conn, text, usedPrefix, isAdmin, isOwner }) => {
  activeSupremacyConn = conn
  const p = usedPrefix || '.'
  const chat = m.chat
  const jid = m.sender
  try {
    await ensureMongoGame(chat)
    if (m.senderPhone && m.senderLid) await SupPhoneAlias.updateOne({ phone: m.senderPhone, room: chat }, { $set: { jid: m.senderLid } }, { upsert: true })
  } catch (e) {
    console.error('[sup] MongoDB unavailable:', e.message)
    return conn.sendMessage(chat, { text: '❌ Supremacy shared database is unavailable. The bot administrator must configure MONGODB_URI.' }, { quoted: m })
  }
  restoreAll(conn)
  const game = getGame(chat)
  const reply = (t, mentions = []) => conn.sendMessage(chat, { text: t, mentions }, { quoted: m })
  const isGameOwner = Boolean(GAME_OWNER_PHONE) && String(jid).split('@')[0].split(':')[0].replace(/\D/g, '') === GAME_OWNER_PHONE
  const canAdmin = Boolean(isAdmin || isOwner || isGameOwner)

  await settle(conn, chat)

  const raw = String(text || '').trim()
  const tokens = raw.split(/\s+/).filter(Boolean)
  const commandAliases = {
    countries: 'countries', map: 'map', list: 'list', units: 'units',
    buildings: 'buildings', constructions: 'constructions', choose: 'choose', leaderboard: 'leaderboard',
    speed: 'speed', status: 'status', troops: 'troops', armies: 'armies',
    queue: 'queue', build: 'build', recruit: 'recruit', trade: 'trade',
    move: 'move', attack: 'attack', alliance: 'alliance', accept: 'accept',
    break: 'break', war: 'war', peace: 'peace'
  }
  let sub = ''
  let selectedCountry = null
  let countryTokenCount = 0
  for (let count = Math.min(tokens.length, 4); count > 0; count--) {
    const candidate = findCountry(tokens.slice(0, count).join(' '))
    if (candidate.country) {
      selectedCountry = candidate.country
      countryTokenCount = count
      break
    }
  }
  if (selectedCountry) {
    tokens.splice(0, countryTokenCount)
    const requestedSub = (tokens.shift() || 'info').toLowerCase()
    if (requestedSub === 'status') sub = 'country-status'
    else if (requestedSub === 'info') sub = 'info'
    else sub = commandAliases[requestedSub] || requestedSub
  } else {
    sub = (tokens.shift() || '').toLowerCase()
    sub = commandAliases[sub] || sub
  }
  const arg = selectedCountry && (sub === 'choose' || sub === 'info') ? selectedCountry.name : tokens.join(' ')
  let parts = tokens.join(' ').split('|').map((s) => s.trim())
  if (!selectedCountry) parts = raw.replace(/^\S+\s*/, '').split('|').map((s) => s.trim())
  const player = game.players[jid]
  const hasEmpire = Boolean(player && owned(game, jid).length)
  if (isGameOwner && player && Number(player.level || 1) !== 50) { player.level = 50; player.xp = 0; await saveDB() }
  const target = m.mentionedJid?.[0] || m.quoted?.sender

  // Global .sup info: show the player's empire overview, or help before choosing a country.
  if (sub === 'info' && !selectedCountry && !arg) sub = hasEmpire ? 'status' : 'help'

  if (player) accrue(game, jid)

  const capitalOf = () => (owned(game, jid).includes(player.capital) ? player.capital : owned(game, jid)[0])
  const resolveTerritory = (q) => {
    if (!q) return { key: selectedCountry?.key || capitalOf() }
    const r = findCountry(q)
    if (!r.country) return { error: r.matches?.length ? `❓ Did you mean: ${r.matches.slice(0, 8).join(', ')}?` : '❌ Territory not found.' }
    if (game.territories[r.country.key]?.owner !== jid) return { error: `❌ ${r.country.name} is not yours.` }
    return { key: r.country.key }
  }

  if (!sub || ['help', 'menu'].includes(sub)) return reply(helpText(p))

  if (sub === 'link') {
    const configuredWebUrl = String(process.env.SUPREMACY_WEB_URL || '').trim()
    const baseMatch = configuredWebUrl.match(/https?:\/\/[^\s"'\\]+/i)
    const base = baseMatch ? baseMatch[0].replace(/\/+$/, '') : ''
    if (!base) return reply('❌ The web app URL is not configured on the bot server (SUPREMACY_WEB_URL).')
    await SupCampaignInvite.updateMany({ room: chat, active: true }, { $set: { active: false } })
    const token = crypto.randomBytes(24).toString('base64url')
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
    const invite = await SupCampaignInvite.create({ token, tokenHash, room: chat, active: true })
    startVerificationPoller()
    return reply(`🌐 *RIAM SUPREMACY 888 — CAMPAIGN INVITE*\n\nEveryone in this campaign uses the same public link:\n${base}/?invite=${invite.token}\n\nPlayers create an account with their WhatsApp number, verify it through this bot, then set a password. Pin this link in the group.`)
  }

  if (sub === 'map') {
    await conn.sendMessage(chat, { react: { text: '🗺️', key: m.key } }).catch(() => {})
    try {
      const map = await buildMapImage(conn, game)
      const note = map.hasShapes ? '' : '\n(country borders could not be loaded; showing capital locations)'
      return conn.sendMessage(chat, { image: map.buffer, caption: `🗺️ ${map.taken}/${COUNTRIES.length} countries occupied${note}` }, { quoted: m })
    } catch (e) {
      console.error('[sup] map failed:', e)
      const ids = Object.keys(game.players).filter((id) => owned(game, id).length)
      const lines = ids.map((id) => `${tag(id)}: ${owned(game, id).map((k) => COUNTRY_MAP[k].name).join(', ')}`)
      return reply(`🗺️ Map unavailable (${String(e.message).slice(0, 120)}).\n\n${lines.join('\n') || 'No players.'}\n\nUse ${p}sup list to see the list.`, ids)
    }
  }

  if (sub === 'list' || sub === 'countries') {
    const perPage = 25
    const pages = Math.ceil(COUNTRIES.length / perPage)
    const page = Math.min(pages, Math.max(1, parseInt(tokens[0], 10) || 1))
    const list = COUNTRIES.slice((page - 1) * perPage, page * perPage).map(([name], i) => {
      const t = game.territories[norm(name)]
      return `${(page - 1) * perPage + i + 1}. ${t?.owner ? '🔴' : '🟢'} ${name}`
    })
    return reply(`🌍 *Countries* (${page}/${pages})\n\n${list.join('\n')}\n\nNext page: ${p}sup list ${page < pages ? page + 1 : 1}`)
  }

  if (sub === 'units') {
    const lines = Object.values(UNITS).map((u) => {
      const req = u.req ? `${BUILDINGS[u.req[0]].name} lvl. ${u.req[1]}` : 'none'
      return `*${u.name}* (${u.branch})\n⚔️ ${u.att} · 🛡️ ${u.dif} · 🚶 ${u.vel} km/h · ⏱️ ${u.train}h per batch of ${BATCH}\nRequires: ${req}\n${fmtRes(u.cost)}`
    })
    return reply(`📖 *Units*\n\n${lines.join('\n\n')}\n\n_Minigame stats, not official values. Costs are per unit._`)
  }

  if (sub === 'buildings') {
    if (selectedCountry) {
      const territory = getTerritory(game, selectedCountry.key)
      if (territory.owner !== jid) return reply(`❌ You do not own ${selectedCountry.name}.`)
      const built = Object.entries(territory.buildings).map(([key, lv]) => `${BUILDINGS[key].name}: level ${lv}`)
      if (territory.build) built.push(`${BUILDINGS[territory.build.type].name}: building level ${territory.build.level}, ready in ${formatMs(territory.build.finishAt - Date.now())}`)
      return reply(`🏗️ *${selectedCountry.name} buildings*\\n\\n${built.join('\\n') || 'No buildings built yet.'}`)
    }
    const lines = Object.values(BUILDINGS).map((b) => `*${b.name}* — ${b.info}\\nCost level 1: ${fmtRes(b.cost)} (×level) · ⏱️ ${b.hours}h (×level)`)
    return reply(`🏗️ *Buildings* (max level ${MAX_LEVEL})\\n\\n${lines.join('\\n\\n')}\\n\\nUse ${p}sup build <building> [| territory]`)
  }

  if (sub === 'choose') {
    return withGameActionLock(chat, async () => {
      if (isGameOwner && norm(arg) !== 'kenya') return reply('👑 The Game Owner account is reserved for Kenya.')
      if (owned(game, jid).length) return reply(`❌ You already have a country. Use ${p}sup status to view it.`)
    const { country, matches } = findCountry(arg)
    if (!country) return reply(matches?.length ? `❓ Did you mean: ${matches.slice(0, 8).join(', ')}?` : `❌ Country not found. Use ${p}sup countries.`)
    const t = getTerritory(game, country.key)
      if (t.owner) return reply(`❌ *${country.name}* is already occupied by ${tag(t.owner)}.`, [t.owner])

      t.owner = jid
      t.troops = { ...START_TROOPS }
      t.buildings = { ...START_BUILDINGS }
      t.queue = []
      t.build = null
      game.players[jid] = { capital: country.key, res: { ...START_RES }, last: Date.now(), ci: Object.keys(game.players).length, level: 1, xp: 0, inventory: {} }
      await saveDB()
      return reply(`🎖️ ${tag(jid)} now leads *${country.name}*!\nStarting troops: ${fmtUnits(START_TROOPS)}\nBuildings: Barracks level 1\nResources: ${fmtRes(START_RES)}\n\nUse ${p}sup status for a summary.`, [jid])
    })
  }

  if (sub === 'country-status') {
    const territory = getTerritory(game, selectedCountry.key)
    if (territory.owner !== jid) return reply(`❌ You are not the owner of *${selectedCountry.name}*. Only its paired WhatsApp number can view its private status.`)
    const ownPlayer = game.players[jid]
    const res = resView(ownPlayer)
    return sendCard(conn, m, {
      title: selectedCountry.name,
      sub: 'Private national status · paired owner verified',
      rows: [
        ...RES.map((r) => [`${RES_EMOJI[r]} ${RESOURCE_NAMES[r] || r}`, res[r]]),
        ['Level · XP', `${ownPlayer.level || 1} · ${ownPlayer.xp || 0} XP`],
        ['Troops', fmtUnits(territory.troops)],
        ['Buildings', Object.entries(territory.buildings || {}).map(([b, lv]) => `${BUILDINGS[b]?.name || b} ${lv}`).join(', ') || 'None'],
        ['Training', (territory.queue || []).reduce((n, q) => n + q.n, 0)],
        ['Construction', territory.build ? BUILDINGS[territory.build.type]?.name || territory.build.type : 'None']
      ]
    }, [jid])
  }

  if (sub === 'info') {
    const { country, matches } = findCountry(arg)
    if (!country) return reply(matches?.length ? `❓ Did you mean: ${matches.slice(0, 8).join(', ')}?` : '❌ Country not found.')
    const t = getTerritory(game, country.key)
    const prod = Object.fromEntries(RES.map((r) => [r, Math.round(BASE_PROD[r] * country.richness * 10) / 10]))
    let line = `🌍 *${country.name}*${country.landlocked ? ' (landlocked)' : ''}\nOwner: ${t.owner ? tag(t.owner) : 'None (neutral garrison)'}\nProduction per game hour: ${fmtRes(prod)}`
    if (!t.owner) line += `\nGarrison: ${fmtUnits(t.troops)}`
    if (t.owner === jid) line += `\nBuildings: ${Object.entries(t.buildings).map(([b, l]) => `${BUILDINGS[b].name} ${l}`).join(', ') || 'none'}`
    if (hasEmpire) {
      const from = COUNTRY_MAP[capitalOf()]
      const km = Math.round(distanceKm(from, country))
      line += `\n\nFrom your capital: ${km} km\nInfantry: ${formatMs(travelMs(game, from.key, country.key, { infantry: 1 }))} · Cavalry: ${formatMs(travelMs(game, from.key, country.key, { cavalry: 1 }))} · Fighter: ${formatMs(travelMs(game, from.key, country.key, { fighter: 1 }))}`
    }
    return reply(line, t.owner ? [t.owner] : [])
  }

  if (sub === 'leaderboard') {
    const rows = Object.keys(game.players)
      .map((id) => {
        const keys = owned(game, id)
        const troops = keys.reduce((s, k) => s + totalUnits(game.territories[k].troops), 0)
        return { id, territories: keys.length, troops }
      })
      .filter((x) => x.territories)
      .sort((a, b) => b.territories - a.territories || b.troops - a.troops)
    if (!rows.length) return reply(`ℹ️ No players. Start with ${p}sup <country> choose`)
    const medals = ['🥇', '🥈', '🥉']
    const lines = rows.slice(0, 10).map((r, i) => `${medals[i] || `${i + 1}.`} ${tag(r.id)} — ${r.territories} territories, ${r.troops} troops`)
    return reply(`🏆 *Leaderboard*\n\n${lines.join('\n')}`, rows.map((r) => r.id))
  }

  if (sub === 'speed') {
    if (!canAdmin) return reply('👑 Only admins can use this command.')
    const value = parseFloat(String(tokens[0] || '').replace(',', '.'))
    if (!Number.isFinite(value) || value <= 0 || value > 1000) return reply(`❌ Usage: ${p}sup speed <game hours per real minute> (now: ${game.speed})`)
    for (const id of Object.keys(game.players)) accrue(game, id)
    game.speed = value
    await saveDB()
    return reply(`⏩ Game speed set to *${value}* game hours per real minute.`)
  }

  if (sub === 'reset') {
    if (!canAdmin) return reply('👑 Only admins can use this command.')
    delete db.games[chat]
    const timer = timers.get(chat)
    if (timer) clearTimeout(timer)
    timers.delete(chat)
    await saveDB()
    return reply('🗑️ Game has been reset.')
  }

  if (!hasEmpire) return reply(`❌ You do not own a country. Choose one with ${p}sup choose <country>`)

  if (['alliance', 'accept', 'break', 'war', 'peace'].includes(sub)) {
    if (sub === 'accept') {
      const idx = game.proposals.findIndex((x) => x.to === jid)
      if (idx < 0) return reply('ℹ️ You have no pending proposals.')
      const [prop] = game.proposals.splice(idx, 1)
      if (prop.type === 'peace') {
        game.wars = game.wars.filter((x) => !(x.includes(prop.from) && x.includes(prop.to)))
        await saveDB()
        return reply(`🕊️ Peace signed between ${tag(prop.from)} and ${tag(prop.to)}.`, [prop.from, prop.to])
      }
      game.wars = game.wars.filter((x) => !(x.includes(prop.from) && x.includes(prop.to)))
      game.alliances.push([prop.from, prop.to])
      await saveDB()
      return reply(`🤝 Alliance formed between ${tag(prop.from)} and ${tag(prop.to)}!`, [prop.from, prop.to])
    }

    if (!target || target === jid || !game.players[target] || !owned(game, target).length) {
      return reply(`❌ Mention a player who owns a country: ${p}sup ${sub} @player`)
    }

    if (sub === 'war') {
      if (allied(game, jid, target)) return reply(`❌ You are allies: first use ${p}sup break @player.`)
      if (atWar(game, jid, target)) return reply('ℹ️ You are already at war.')
      game.wars.push([jid, target])
      await saveDB()
      return reply(`⚔️ *WAR!* ${tag(jid)} declares war on ${tag(target)}!`, [jid, target])
    }

    if (sub === 'peace') {
      if (!atWar(game, jid, target)) return reply('ℹ️ You are not at war.')
      game.proposals = game.proposals.filter((x) => !(x.from === jid && x.to === target && x.type === 'peace'))
      game.proposals.push({ from: jid, to: target, type: 'peace' })
      await saveDB()
      return reply(`🕊️ ${tag(jid)} proposes peace to ${tag(target)}.\n${tag(target)} write ${p}sup accept.`, [jid, target])
    }

    if (sub === 'break') {
      const before = game.alliances.length
      game.alliances = game.alliances.filter((x) => !(x.includes(jid) && x.includes(target)))
      await saveDB()
      return reply(before === game.alliances.length ? 'ℹ️ You are not allies.' : `💔 Alliance broken with ${tag(target)}.`, [target])
    }

    if (allied(game, jid, target)) return reply('ℹ️ You are already allies.')
    if (atWar(game, jid, target)) return reply('❌ You are at war: make peace first.')
    game.proposals = game.proposals.filter((x) => !(x.from === jid && x.to === target && x.type === 'alliance'))
    game.proposals.push({ from: jid, to: target, type: 'alliance' })
    await saveDB()
    return reply(`📨 ${tag(jid)} proposes an alliance to ${tag(target)}.\n${tag(target)} write ${p}sup accept.`, [jid, target])
  }

  if (sub === 'status') {
    const keys = owned(game, jid)
    const troops = keys.reduce((s, k) => s + totalUnits(game.territories[k].troops), 0)
    const training = keys.reduce((s, k) => s + getTerritory(game, k).queue.reduce((a, q) => a + q.n, 0), 0)
    const mine = game.armies.filter((a) => a.owner === jid)
    const wars = game.wars.filter((x) => x.includes(jid)).length
    const allies = game.alliances.filter((x) => x.includes(jid)).length
    const res = resView(player)
    return sendCard(conn, m, {
      title: COUNTRY_MAP[capitalOf()].name,
      sub: `Capital · ${keys.length} ${keys.length === 1 ? 'territory' : 'territories'}`,
      rows: [
        ...RES.map((r) => [`${RES_EMOJI[r]} ${RESOURCE_NAMES[r] || r}`, res[r]]),
        ['Troops in territories', troops],
        ['In training', training],
        ['Armies on the move', mine.length],
        ['Wars · Alliances', `${wars} · ${allies}`],
        ['Player level · XP', `${player.level || 1} · ${player.xp || 0} XP`],
        ['Game speed', `${game.speed} h/min`]
      ]
    }, [jid])
  }

  if (sub === 'troops') {
    if (selectedCountry) {
      const territory = getTerritory(game, selectedCountry.key)
      return reply(`🪖 *${selectedCountry.name} troops*\\n\\nOwner: ${territory.owner ? tag(territory.owner) : 'Neutral'}\\n${fmtUnits(territory.troops)}`, territory.owner ? [territory.owner] : [])
    }
    const lines = owned(game, jid).map((k) => `*${COUNTRY_MAP[k].name}*${k === player.capital ? ' 🏛️' : ''}\\n${fmtUnits(game.territories[k].troops)}`)
    return reply(`🪖 *Your troops*\\n\\n${lines.join('\\n\\n')}`)
  }

  if (sub === 'armies') {
    const mine = game.armies.filter((a) => a.owner === jid)
    if (!mine.length) return reply('ℹ️ No armies are marching.')
    const lines = mine.map((a) => `#${a.id} ${fmtUnits(a.units)}\n${COUNTRY_MAP[a.from].name} → *${COUNTRY_MAP[a.to].name}* · arrives in ${formatMs(a.arriveAt - Date.now())}`)
    return reply(`🚩 *Armies on the move*\n\n${lines.join('\n\n')}`)
  }

  if (sub === 'constructions') {
    const lines = owned(game, jid).map((k) => {
      const t = getTerritory(game, k)
      const built = Object.entries(t.buildings).map(([b, l]) => `${BUILDINGS[b].name} ${l}`).join(', ') || 'no buildings'
      const prog = t.build ? `\n🏗️ ${BUILDINGS[t.build.type].name} lvl. ${t.build.level}: ready in ${formatMs(t.build.finishAt - Date.now())}` : ''
      return `*${COUNTRY_MAP[k].name}*\n${built}${prog}`
    })
    return reply(`🏗️ *Buildings*\n\n${lines.join('\n\n')}`)
  }

  if (sub === 'queue') {
    const lines = []
    for (const k of owned(game, jid)) {
      const t = getTerritory(game, k)
      for (const q of t.queue) lines.push(`*${COUNTRY_MAP[k].name}*: ${q.n} ${UNITS[q.unit].name} · ready in ${formatMs(q.finishAt - Date.now())}`)
    }
    return reply(lines.length ? `⏱️ *Training*\n\n${lines.join('\n')}` : 'ℹ️ No units are training.')
  }

  if (sub === 'build') {
    const bKey = findBuilding(parts[0])
    if (!bKey) return reply(`❌ Use: ${p}sup build <building> [| territory]\nBuildings: ${Object.keys(BUILDINGS).join(', ')}`)
    const where = resolveTerritory(parts[1])
    if (where.error) return reply(where.error)
    const t = getTerritory(game, where.key)
    const b = BUILDINGS[bKey]
    if (bKey === 'shipyard' && COUNTRY_MAP[where.key].landlocked) return reply(`❌ ${COUNTRY_MAP[where.key].name} has no sea access.`)
    if (t.build) return reply(`❌ A construction is already in progress in ${COUNTRY_MAP[where.key].name} (${formatMs(t.build.finishAt - Date.now())}).`)
    const next = level(t, bKey) + 1
    if (next > MAX_LEVEL && !isGameOwner) return reply(`❌ ${b.name} is already at maximum level (${MAX_LEVEL}).`)

    const cost = Object.fromEntries(Object.entries(b.cost).map(([r, v]) => [r, v * next]))
    const missing = isGameOwner ? [] : Object.entries(cost).filter(([r, v]) => (player.res[r] || 0) < v).map(([r, v]) => `${r} (${Math.floor(player.res[r] || 0)}/${v})`)
    if (missing.length) return reply(`❌ Insufficient resources: ${missing.join(', ')}`)

    if (!isGameOwner) for (const [r, v] of Object.entries(cost)) player.res[r] -= v
    addPlayerXp(game, jid, 20)
    trackPlayerObjective(player, 'build', 1)
    const ms = gameMs(game, b.hours * next)
    t.build = { type: bKey, level: next, finishAt: Date.now() + ms }
    await saveDB()
    rearm(conn, chat)
    return reply(`🏗️ Construction of *${b.name}* level ${next} started in *${COUNTRY_MAP[where.key].name}*.\nCost: ${fmtRes(cost)}\nReady in *${formatMs(ms)}*`)
  }

  if (sub === 'recruit') {
    const words = parts[0].split(/\s+/).filter(Boolean)
    const n = parseInt(words.pop(), 10)
    const unitKey = findUnit(words.join(' '))
    if (!unitKey || !Number.isFinite(n) || n < 1 || n > 1000) return reply(`❌ Use: ${p}sup recruit <units> <amount> [| territory]\nExample: ${p}sup recruit infantry 20`)
    const where = resolveTerritory(parts[1])
    if (where.error) return reply(where.error)
    const t = getTerritory(game, where.key)
    const unit = UNITS[unitKey]

    if (!isGameOwner && unit.req && level(t, unit.req[0]) < unit.req[1]) {
      return reply(`❌ ${unit.name} requires *${BUILDINGS[unit.req[0]].name} level ${unit.req[1]}* in ${COUNTRY_MAP[where.key].name}.\nBuild it with ${p}sup build ${unit.req[0]}`)
    }

    const cost = Object.fromEntries(Object.entries(unit.cost).map(([r, v]) => [r, v * n]))
    const missing = isGameOwner ? [] : Object.entries(cost).filter(([r, v]) => (player.res[r] || 0) < v).map(([r, v]) => `${r} (${Math.floor(player.res[r] || 0)}/${v})`)
    if (missing.length) return reply(`❌ Insufficient resources: ${missing.join(', ')}`)

    if (!isGameOwner) for (const [r, v] of Object.entries(cost)) player.res[r] -= v
    addPlayerXp(game, jid, 10)
    trackPlayerObjective(player, 'train', n)
    const bonusLevel = unit.req ? level(t, unit.req[0]) : level(t, 'barracks')
    const factor = Math.max(0.4, 1 - 0.15 * bonusLevel)
    const hours = Math.ceil(n / BATCH) * unit.train * factor
    const ms = gameMs(game, hours)
    const start = Math.max(Date.now(), ...t.queue.map((q) => q.finishAt))
    t.queue.push({ unit: unitKey, n, finishAt: start + ms })
    await saveDB()
    rearm(conn, chat)
    return reply(`🪖 Training started: *${n} ${unit.name}* in *${COUNTRY_MAP[where.key].name}*\nCost: ${fmtRes(cost)}\nReady in *${formatMs(start + ms - Date.now())}*`)
  }

  if (sub === 'trade') {
    const qty = parseFloat(String(tokens[2] || '').replace(',', '.'))
    const from = RES.find((r) => r.startsWith(norm(tokens[0])))
    const to = RES.find((r) => r.startsWith(norm(tokens[1])))
    if (!from || !to || from === to || !Number.isFinite(qty) || qty <= 0) {
      return reply(`❌ Usage: ${p}sup trade <from> <to> <amount>\nResources: ${RES.join(', ')}\nExample: ${p}sup trade food money 100`)
    }
    if (!isGameOwner && (player.res[from] || 0) < qty) return reply(`❌ You only have ${Math.floor(player.res[from] || 0)} ${from}.`)
    const gained = Math.floor(((qty * RES_VALUE[from]) / RES_VALUE[to]) * 0.9)
    if (gained < 1) return reply('❌ Amount is too low.')
    if (!isGameOwner) player.res[from] -= qty
    player.res[to] = Math.min(RES_CAP, (player.res[to] || 0) + gained)
    addPlayerXp(game, jid, 5)
    await saveDB()
    return reply(`🏛️ Exchanged ${qty} ${from} → *${gained} ${to}* (fee 10%).`)
  }

  if (sub === 'move' || sub === 'attack') {
    const [unitsPart, destPart, originPart] = parts
    if (!unitsPart || !destPart) return reply(`❌ Use: ${p}sup move infantry 10, cavalry 5 | France\nOr: ${p}sup move infantry 10 | France | Germany`)

    const units = {}
    for (const item of unitsPart.split(',').map((s) => s.trim()).filter(Boolean)) {
      const words = item.split(/\s+/)
      const n = parseInt(words.pop(), 10)
      const key = findUnit(words.join(' '))
      if (!key || !Number.isFinite(n) || n < 1) return reply(`❌ Invalid unit: "${item}". Example: infantry 10`)
      units[key] = (units[key] || 0) + n
    }

    const dest = findCountry(destPart)
    if (!dest.country) return reply(dest.matches?.length ? `❓ Destination: did you mean ${dest.matches.slice(0, 8).join(', ')}?` : '❌ Destination country not found.')

    const where = resolveTerritory(originPart)
    if (where.error) return reply(where.error)
    const originKey = where.key
    if (originKey === dest.country.key) return reply('❌ Origin and destination are the same.')

    const hasShips = Object.keys(units).some((u) => UNITS[u].branch === 'sea')
    if (hasShips && (COUNTRY_MAP[originKey].landlocked || dest.country.landlocked)) {
      return reply('❌ Ships can only depart from and arrive in coastal countries.')
    }

    const available = getTerritory(game, originKey).troops
    const lacking = Object.entries(units).filter(([u, n]) => (available[u] || 0) < n).map(([u, n]) => `${UNITS[u].name} (${available[u] || 0}/${n})`)
    if (lacking.length) return reply(`❌ Insufficient troops in ${COUNTRY_MAP[originKey].name}: ${lacking.join(', ')}`)

    const destTerritory = getTerritory(game, dest.country.key)
    const defender = destTerritory.owner
    if (defender && defender !== jid) {
      if (allied(game, jid, defender)) return reply(`🤝 *${dest.country.name}* belongs to your ally.`)
      if (!atWar(game, jid, defender)) return reply(`❌ You are not at war with ${tag(defender)}. Declare war with ${p}sup war @player`, [defender])
    }

    const duration = travelMs(game, originKey, dest.country.key, units)
    removeUnits(available, units)
    const army = { id: game.nextArmy++, owner: jid, from: originKey, to: dest.country.key, units, departAt: Date.now(), arriveAt: Date.now() + duration }
    game.armies.push(army)
    await saveDB()
    rearm(conn, chat)

    const hostile = destTerritory.owner !== jid
    const km = Math.round(distanceKm(COUNTRY_MAP[originKey], dest.country))
    return reply(`${hostile ? '⚔️' : '🚚'} Army #${army.id} on the move\n${fmtUnits(units)}\n${COUNTRY_MAP[originKey].name} → *${dest.country.name}* (${km} km)\nArrives in *${formatMs(duration)}*`)
  }

  return reply(helpText(p))
}

async function handler(conn, chat, message, args, query, context = {}) {
  const senderAlt = message?.key?.participantAlt || message?.key?.remoteJidAlt || context.senderIdAlt || ''
  const sender = /@s\.whatsapp\.net$/.test(String(senderAlt)) ? senderAlt : (context.senderId || message?.key?.participant || message?.key?.remoteJid || '')
  const rawMessage = message?.message || {}
  const messageContent = rawMessage.extendedTextMessage || rawMessage.imageMessage || rawMessage.videoMessage || {}
  const contextInfo = messageContent.contextInfo || rawMessage.extendedTextMessage?.contextInfo || {}
  const m = {
    ...(message || {}),
    chat,
    sender,
    senderPhone: /@s\\.whatsapp\\.net$/.test(String(senderAlt)) ? String(senderAlt).split('@')[0].replace(/\\D/g,'') : '',
    senderLid: String(message?.key?.participant || '').endsWith('@lid') ? message.key.participant : '',
    key: message?.key,
    mentionedJid: context.mentionedJids || contextInfo.mentionedJid || [],
    quoted: contextInfo.participant ? { sender: contextInfo.participant } : null
  }
  let isAdmin = Boolean(context.isOwner)
  if (!isAdmin && String(chat).endsWith('@g.us')) {
    try {
      const metadata = await conn.groupMetadata(chat)
      const member = (metadata.participants || []).find(p => p.id === sender || p.jid === sender)
      isAdmin = Boolean(member && (member.admin === 'admin' || member.admin === 'superadmin'))
    } catch (_) {}
  }
  return runSupremacy(m, {
    conn,
    text: query || (Array.isArray(args) ? args.join(' ') : String(args || '')),
    usedPrefix: context.effectivePrefix || '.',
    isAdmin,
    isOwner: Boolean(context.isOwner)
  })
}

handler.command = /^(sup|sg|supgame)$/i
handler.tags = ['fun']
handler.group = true

if (typeof global.bot === 'function') {
  global.bot({ command: 'sup', description: 'Supremacy 888 country strategy game', category: 'games' }, handler)
}
module.exports = handler

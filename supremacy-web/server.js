'use strict'

const crypto = require('node:crypto')
const path = require('node:path')
const express = require('express')
const mongoose = require('mongoose')

const app = express()
const PORT = Number(process.env.PORT || 3000)
const MONGODB_URI = process.env.MONGODB_URI
const SESSION_SECRET = process.env.SESSION_SECRET

const OWNER_PHONE = String(process.env.SUPREMACY_OWNER_PHONE || '').replace(/\D/g, '')
const REWARD_INTERVAL_MS = 20 * 60 * 1000
const MAX_PLAYER_LEVEL = 50

if (!MONGODB_URI) throw new Error('MONGODB_URI environment variable is required')
if (!SESSION_SECRET || SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters')

app.disable('x-powered-by')
app.use(express.json({ limit: '32kb' }))
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Pragma', 'no-cache')
  next()
})
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }))

const gameSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  state: { type: mongoose.Schema.Types.Mixed, required: true },
  updatedAt: { type: Date, default: Date.now }
}, { collection: 'games', versionKey: false })

const tokenSchema = new mongoose.Schema({
  hash: { type: String, required: true, unique: true },
  room: { type: String, required: true },
  user: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  usedAt: { type: Date, default: null }
}, { collection: 'sup_pair_tokens', versionKey: false })

const sessionSchema = new mongoose.Schema({
  hash: { type: String, required: true, unique: true },
  room: { type: String, required: true },
  user: { type: String, required: true },
  phone: { type: String, default: '' },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  lastSeenAt: { type: Date, default: Date.now }
}, { collection: 'sup_web_sessions', versionKey: false })

const Game = mongoose.model('SupGame', gameSchema)
const PairToken = mongoose.model('SupPairToken', tokenSchema)
const WebSession = mongoose.model('SupWebSession', sessionSchema)

const accountSchema = new mongoose.Schema({ phone:{type:String,required:true,unique:true}, room:{type:String,required:true}, user:{type:String,required:true}, salt:{type:String,required:true}, passwordHash:{type:String,required:true}, createdAt:{type:Date,default:Date.now} }, {collection:'sup_web_accounts',versionKey:false})
const inviteSchema = new mongoose.Schema({ tokenHash:{type:String,required:true,unique:true}, room:{type:String,required:true}, active:{type:Boolean,default:true} }, {collection:'sup_campaign_invites',versionKey:false})
const Account = mongoose.model('SupWebAccount', accountSchema)
const CampaignInvite = mongoose.model('SupCampaignInvite', inviteSchema)

const aliasSchema = new mongoose.Schema({ phone:String, jid:String, room:String }, {collection:'sup_phone_aliases',versionKey:false})
const PhoneAlias = mongoose.model('SupPhoneAlias',aliasSchema)

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex')

const scrypt = (password,salt) => new Promise((resolve,reject) => crypto.scrypt(password,salt,64,(err,key) => err ? reject(err) : resolve(key.toString('hex'))))
const cleanPhone = value => String(value || '').replace(/\D/g,'')
const TEST_PHONE = String(process.env.SUPREMACY_TEST_PHONE || '').replace(/\D/g, '')
const authAttempts = new Map()
function allowAuthAttempt(key,limit=6) { const now=Date.now(), recent=(authAttempts.get(key)||[]).filter(t=>now-t<600000); if(recent.length>=limit)return false; recent.push(now); authAttempts.set(key,recent); return true }
async function createWebSession(res,account) {
 const value=crypto.randomBytes(36).toString('base64url')
 await WebSession.create({hash:sha256(value),room:account.room,user:account.user,phone:account.phone,expiresAt:new Date(Date.now()+604800000),lastSeenAt:new Date()})
 res.setHeader('Set-Cookie',sessionCookie(value))
}
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

function sessionCookie(value) {
  return `sup_session=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
}

async function requireSession(req, res, next) {
  try {
    const raw = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('sup_session='))?.slice(12)
    if (!raw) return res.status(401).json({ error: 'Pair this browser with WhatsApp first.' })
    const session = await WebSession.findOne({ hash: sha256(raw), expiresAt: { $gt: new Date() } }).lean()
    if (!session) return res.status(401).json({ error: 'Session expired. Generate a new link in WhatsApp.' })
    req.sup = { room: session.room, user: session.user, phone: session.phone || cleanPhone(session.user), sessionHash: sha256(raw), isOwner: (session.phone || cleanPhone(session.user)) === OWNER_PHONE }
    next()
  } catch (error) {
    console.error('[sup-web] session error:', error.message)
    res.status(500).json({ error: 'Authentication service unavailable.' })
  }
}

const liveClients = new Set()
app.get('/api/events', requireSession, (req, res) => {
  res.status(200)
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.flushHeaders?.()
  const client = { room: req.sup.room, user: req.sup.user, res }
  liveClients.add(client)
  res.write('event: ready\ndata: {}\n\n')
  req.on('close', () => liveClients.delete(client))
})

app.get('/healthz', (_req, res) => res.json({ ok: true, service: 'riam-supremacy-web' }))


app.post('/api/auth/register', async (req,res) => {
 try {
  const phone=cleanPhone(req.body?.phone), password=String(req.body?.password||''), token=String(req.body?.invite||'')
  if(!/^\d{10,15}$/.test(phone)) return actionError(res,400,'Enter a valid phone number with country code.')
  if(password.length<4||password.length>6) return actionError(res,400,'Password must be 4 to 6 characters.')
  if(!allowAuthAttempt('register:'+phone,6)) return actionError(res,429,'Too many registration attempts. Try again later.')
   const invite = await CampaignInvite.findOne({ active: true }).sort({ _id: -1 }).lean()
   if(!invite) return actionError(res,503,'No campaign is configured yet. Ask the game administrator to initialize the campaign in WhatsApp first.')
  if(phone===TEST_PHONE && phone!==OWNER_PHONE) {
   const prior=await Account.findOne({phone}).lean()
   const aliases=await PhoneAlias.find({phone,room:invite.room}).lean()
   const keys=[...new Set([prior?.user,phone+'@s.whatsapp.net',...aliases.map(a=>a.jid)].filter(Boolean))]
   await Account.deleteOne({phone})
   await WebSession.deleteMany({$or:[{phone},{user:{$in:keys}}]})
   const doc=await Game.findById(invite.room).lean()
   if(doc?.state) {
    const state=doc.state
    for(const key of keys) {
     if(state.players) delete state.players[key]
     for(const t of Object.values(state.territories||{})) if(t.owner===key) { t.owner=null; t.troops={infantry:10}; t.buildings={}; t.queue=[]; t.build=null }
     state.armies=(state.armies||[]).filter(a=>a.owner!==key)
     state.alliances=(state.alliances||[]).filter(x=>!x.includes(key))
     state.wars=(state.wars||[]).filter(x=>!x.includes(key))
     state.proposals=(state.proposals||[]).filter(x=>x.from!==key&&x.to!==key)
    }
    await Game.updateOne({_id:invite.room},{$set:{state,updatedAt:new Date()}})
   }
  }
  if(await Account.exists({phone})) return actionError(res,409,'This number already has an account. Use Login.')

  const salt=crypto.randomBytes(16).toString('hex'), passwordHash=await scrypt(password,salt)
  const user=phone+'@s.whatsapp.net'
  const aliases=await PhoneAlias.find({phone,room:invite.room}).lean()
  if(aliases.length) {
   const doc=await Game.findById(invite.room).lean()
   if(doc?.state) {
    const state=doc.state
    for(const alias of aliases) {
     const old=alias.jid
     if(!old||old===user) continue
     if(state.players?.[old]&&!state.players[user]) state.players[user]=state.players[old]
     if(state.players) delete state.players[old]
     for(const t of Object.values(state.territories||{})) if(t.owner===old) t.owner=user
     for(const army of state.armies||[]) if(army.owner===old) army.owner=user
     for(const listName of ['alliances','wars']) for(const pair of state[listName]||[]) for(let i=0;i<pair.length;i++) if(pair[i]===old) pair[i]=user
     for(const proposal of state.proposals||[]) { if(proposal.from===old) proposal.from=user; if(proposal.to===old) proposal.to=user }
    }
    await Game.updateOne({_id:invite.room},{$set:{state,updatedAt:new Date()}})
   }
  }
  const account=await Account.create({phone,room:invite.room,user,salt,passwordHash})
  await createWebSession(res,account)
  res.json({ok:true})
 } catch(error) {
  if(error?.code===11000) return actionError(res,409,'This number already has an account. Use Login.')
  console.error('[sup-web] registration:',error.message)
  res.status(500).json({error:'Could not create the account.'})
 }
})
app.post('/api/auth/login', async (req,res) => {
 try {
  const phone=cleanPhone(req.body?.phone), password=String(req.body?.password||'')
  if(!/^\d{10,15}$/.test(phone)||password.length>6||!allowAuthAttempt('login:'+phone,8)) return actionError(res,429,'Login details invalid or too many attempts.')
  const account=await Account.findOne({phone}).lean()
  if(!account) return actionError(res,401,'Number or password is incorrect.')
  const candidate=await scrypt(password,account.salt)
  if(!safeEqual(candidate,account.passwordHash)) return actionError(res,401,'Number or password is incorrect.')
  await createWebSession(res,account); res.json({ok:true})
 } catch(error) { console.error('[sup-web] login:',error.message); res.status(500).json({error:'Could not log in.'}) }
})

app.post('/api/pair', (_req, res) => {
  res.status(410).json({ error: 'Private pairing links are disabled. Use the campaign invite and phone/password login.' })
})

app.post('/api/logout', async (req, res) => {
  const raw = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('sup_session='))?.slice(12)
  if (raw) await WebSession.deleteOne({ hash: sha256(raw) }).catch(() => {})
  res.setHeader('Set-Cookie', 'sup_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0')
  res.json({ ok: true })
})

app.get('/api/me', requireSession, async (req, res) => {
  try {
    await WebSession.updateOne({ hash: req.sup.sessionHash }, { $set: { lastSeenAt: new Date() } })
    const onlineUsers = await WebSession.distinct('user', { room: req.sup.room, expiresAt: { $gt: new Date() }, lastSeenAt: { $gt: new Date(Date.now() - 60000) } })
    const doc = await Game.findById(req.sup.room).lean()
    if (!doc) return res.json({ room: req.sup.room, user: req.sup.user, onlinePlayers: onlineUsers.length, game: null })
    const state = doc.state || {}
    if (req.sup.isOwner && !state.players?.[req.sup.user]) {
      state.players ||= {}
      const kenya = ensureWorldTerritory(state, 'kenya')
      kenya.owner = req.sup.user
      kenya.troops ||= { infantry: 50, tank: 10, fighter: 5 }
      kenya.buildings ||= { barracks: 3, workshop: 3, airport: 3, shipyard: 3, industry: 3, fortress: 3 }
      state.players[req.sup.user] = {
        capital: 'kenya',
        res: { money: 999999999, food: 999999999, wood: 999999999, steel: 999999999, oil: 999999999 },
        last: Date.now(),
        ci: 1,
        level: MAX_PLAYER_LEVEL,
        xp: 0,
        inventory: {}
      }
      await Game.updateOne({ _id: req.sup.room }, { $set: { state, updatedAt: new Date() } })
    }
    const storedPlayer = state.players?.[req.sup.user] || null
    const player = storedPlayer ? {
      capital: storedPlayer.capital || null,
      level: Math.max(1, Number(storedPlayer.level || 1)),
      xp: Math.max(0, Number(storedPlayer.xp || 0)),
      nextLevelXp: Math.max(250, Number(storedPlayer.level || 1) * 250),
      inventory: storedPlayer.inventory || {},
      objectives: (playerProgress(storedPlayer), storedPlayer.objectives),
      rewardAvailableAt: Number(storedPlayer.lastRewardAt || 0) + REWARD_INTERVAL_MS,
      res: Object.fromEntries(RESOURCES.map(resource => [resource, Number(storedPlayer.res?.[resource] || 0)]))
    } : null
    // Show the world map, but never disclose another player's garrison or building details.
    const territories = countryNames.map(name => {
      const key = normalize(name)
      const t = state.territories?.[key] || {}
      const own = t.owner === req.sup.user
      return {
        key,
        owner: t.owner || null,
        troops: own ? (t.troops || {}) : {},
        buildings: own ? (t.buildings || {}) : {},
        build: own ? (t.build || null) : null,
        queue: own ? (t.queue || []) : []
      }
    })
    res.json({
      room: req.sup.room,
      user: req.sup.user,
      phone: req.sup.phone,
      isOwner: req.sup.isOwner,
      game: {
        speed: state.speed || 6,
        onlinePlayers: onlineUsers.length,
        player,
        players: Object.keys(state.players || {}).length,
        territories,
        armies: (state.armies || []).map(a => ({ id: a.id, owner: a.owner, from: a.from, to: a.to, departAt: a.departAt, arriveAt: a.arriveAt, units: a.owner === req.sup.user ? (a.units || {}) : {} })),
        events: (state.events || []).slice(-25),
        alliances: (state.alliances || []).filter(x => x.includes(req.sup.user)),
        wars: (state.wars || []).filter(x => x.includes(req.sup.user))
      }
    })
  } catch (error) {
    console.error('[sup-web] game read error:', error.message)
    res.status(500).json({ error: 'Could not load the game.' })
  }
})


const RESOURCES = ['money', 'food', 'wood', 'steel', 'oil']
const RESOURCE_VALUE = { money: 1, food: 1.5, wood: 1.2, steel: 2.5, oil: 3 }
const BUILDINGS = {
  barracks: { hours: 6, cost: { money: 80, wood: 60 } },
  workshop: { hours: 10, cost: { money: 150, wood: 80, steel: 60 } },
  airport: { hours: 14, cost: { money: 300, steel: 150, oil: 80 } },
  shipyard: { hours: 14, cost: { money: 300, wood: 150, steel: 120 } },
  industry: { hours: 8, cost: { money: 200, wood: 100, steel: 50 } },
  fortress: { hours: 12, cost: { money: 250, steel: 120 } }
}
const UNITS = {
  infantry: { train: 2, req: null, cost: { money: 10, food: 5 } },
  cavalry: { train: 4, req: ['barracks', 1], cost: { money: 25, food: 10 } },
  armored_car: { train: 6, req: ['workshop', 1], cost: { money: 40, steel: 15, oil: 5 } },
  artillery: { train: 8, req: ['workshop', 1], cost: { money: 60, steel: 30 } },
  tank: { train: 12, req: ['workshop', 2], cost: { money: 100, steel: 50, oil: 20 } },
  fighter: { train: 10, req: ['airport', 1], cost: { money: 90, steel: 30, oil: 30 } },
  bomber: { train: 14, req: ['airport', 2], cost: { money: 150, steel: 60, oil: 40 } },
  submarine: { train: 14, req: ['shipyard', 1], cost: { money: 140, steel: 60, oil: 40 } },
  destroyer: { train: 12, req: ['shipyard', 1], cost: { money: 120, steel: 50, oil: 30 } },
  cruiser: { train: 18, req: ['shipyard', 2], cost: { money: 200, steel: 90, oil: 50 } },
  battleship: { train: 26, req: ['shipyard', 3], cost: { money: 400, steel: 180, oil: 90 } }
}
const LANDLOCKED = new Set(['Switzerland','Austria','Hungary','Czechia','Slovakia','Luxembourg','Belarus','Moldova','Serbia','North Macedonia','Uganda','Kazakhstan','Uzbekistan','Afghanistan','Nepal','Mongolia','Mali','Bolivia','Ethiopia'])
const UNIT_MOBILITY = { infantry:{vel:4,branch:'land'}, cavalry:{vel:12,branch:'land'}, armored_car:{vel:20,branch:'land'}, artillery:{vel:3,branch:'land'}, tank:{vel:8,branch:'land'}, fighter:{vel:90,branch:'air'}, bomber:{vel:70,branch:'air'}, submarine:{vel:35,branch:'sea'}, destroyer:{vel:55,branch:'sea'}, cruiser:{vel:45,branch:'sea'}, battleship:{vel:30,branch:'sea'} }
const normalize = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]/g, '')
const COUNTRY_COORDS = {"unitedkingdom":{"lat":51.5,"lon":-0.1},"ireland":{"lat":53.3,"lon":-6.3},"france":{"lat":48.9,"lon":2.4},"spain":{"lat":40.4,"lon":-3.7},"portugal":{"lat":38.7,"lon":-9.1},"italy":{"lat":41.9,"lon":12.5},"germany":{"lat":52.5,"lon":13.4},"belgium":{"lat":50.8,"lon":4.4},"netherlands":{"lat":52.4,"lon":4.9},"luxembourg":{"lat":49.6,"lon":6.1},"switzerland":{"lat":46.9,"lon":7.4},"austria":{"lat":48.2,"lon":16.4},"hungary":{"lat":47.5,"lon":19},"czechia":{"lat":50.1,"lon":14.4},"slovakia":{"lat":48.1,"lon":17.1},"poland":{"lat":52.2,"lon":21},"denmark":{"lat":55.7,"lon":12.6},"norway":{"lat":59.9,"lon":10.7},"sweden":{"lat":59.3,"lon":18.1},"finland":{"lat":60.2,"lon":24.9},"iceland":{"lat":64.1,"lon":-21.9},"estonia":{"lat":59.4,"lon":24.8},"latvia":{"lat":56.9,"lon":24.1},"lithuania":{"lat":54.7,"lon":25.3},"belarus":{"lat":53.9,"lon":27.6},"ukraine":{"lat":50.5,"lon":30.5},"moldova":{"lat":47,"lon":28.9},"romania":{"lat":44.4,"lon":26.1},"bulgaria":{"lat":42.7,"lon":23.3},"serbia":{"lat":44.8,"lon":20.5},"croatia":{"lat":45.8,"lon":16},"slovenia":{"lat":46.1,"lon":14.5},"bosniaandherzegovina":{"lat":43.9,"lon":18.4},"montenegro":{"lat":42.4,"lon":19.3},"northmacedonia":{"lat":42,"lon":21.4},"albania":{"lat":41.3,"lon":19.8},"greece":{"lat":38,"lon":23.7},"turkey":{"lat":39.9,"lon":32.9},"russia":{"lat":55.8,"lon":37.6},"saudiarabia":{"lat":24.7,"lon":46.7},"iraq":{"lat":33.3,"lon":44.4},"iran":{"lat":35.7,"lon":51.4},"syria":{"lat":33.5,"lon":36.3},"israel":{"lat":31.8,"lon":35.2},"egypt":{"lat":30,"lon":31.2},"yemen":{"lat":15.4,"lon":44.2},"oman":{"lat":23.6,"lon":58.4},"unitedarabemirates":{"lat":24.5,"lon":54.4},"afghanistan":{"lat":34.5,"lon":69.2},"pakistan":{"lat":33.7,"lon":73.1},"india":{"lat":28.6,"lon":77.2},"bangladesh":{"lat":23.8,"lon":90.4},"srilanka":{"lat":6.9,"lon":79.9},"nepal":{"lat":27.7,"lon":85.3},"china":{"lat":39.9,"lon":116.4},"japan":{"lat":35.7,"lon":139.7},"southkorea":{"lat":37.6,"lon":127},"northkorea":{"lat":39,"lon":125.8},"mongolia":{"lat":47.9,"lon":106.9},"kazakhstan":{"lat":51.2,"lon":71.4},"uzbekistan":{"lat":41.3,"lon":69.2},"thailand":{"lat":13.8,"lon":100.5},"vietnam":{"lat":21,"lon":105.8},"indonesia":{"lat":-6.2,"lon":106.8},"philippines":{"lat":14.6,"lon":121},"malaysia":{"lat":3.1,"lon":101.7},"myanmar":{"lat":19.8,"lon":96.1},"morocco":{"lat":34,"lon":-6.8},"algeria":{"lat":36.8,"lon":3.1},"tunisia":{"lat":36.8,"lon":10.2},"libya":{"lat":32.9,"lon":13.2},"sudan":{"lat":15.6,"lon":32.5},"ethiopia":{"lat":9,"lon":38.7},"kenya":{"lat":-1.3,"lon":36.8},"uganda":{"lat":0.3,"lon":32.6},"tanzania":{"lat":-6.8,"lon":39.3},"nigeria":{"lat":9.1,"lon":7.5},"ghana":{"lat":5.6,"lon":-0.2},"ivorycoast":{"lat":6.8,"lon":-5.3},"senegal":{"lat":14.7,"lon":-17.5},"mali":{"lat":12.6,"lon":-8},"republicofthecongo":{"lat":-4.3,"lon":15.3},"angola":{"lat":-8.8,"lon":13.2},"southafrica":{"lat":-25.7,"lon":28.2},"mozambique":{"lat":-25.97,"lon":32.6},"madagascar":{"lat":-18.9,"lon":47.5},"cameroon":{"lat":3.9,"lon":11.5},"somalia":{"lat":2,"lon":45.3},"unitedstates":{"lat":38.9,"lon":-77},"canada":{"lat":45.4,"lon":-75.7},"mexico":{"lat":19.4,"lon":-99.1},"cuba":{"lat":23.1,"lon":-82.4},"brazil":{"lat":-15.8,"lon":-47.9},"argentina":{"lat":-34.6,"lon":-58.4},"chile":{"lat":-33.4,"lon":-70.7},"peru":{"lat":-12,"lon":-77},"colombia":{"lat":4.7,"lon":-74.1},"venezuela":{"lat":10.5,"lon":-66.9},"bolivia":{"lat":-16.5,"lon":-68.1},"australia":{"lat":-35.3,"lon":149.1},"newzealand":{"lat":-41.3,"lon":174.8}}

const countryNames = [
'United Kingdom','Ireland','France','Spain','Portugal','Italy','Germany','Belgium','Netherlands','Luxembourg','Switzerland','Austria','Hungary','Czechia','Slovakia','Poland','Denmark','Norway','Sweden','Finland','Iceland','Estonia','Latvia','Lithuania','Belarus','Ukraine','Moldova','Romania','Bulgaria','Serbia','Croatia','Slovenia','Bosnia and Herzegovina','Montenegro','North Macedonia','Albania','Greece','Turkey','Russia','Saudi Arabia','Iraq','Iran','Syria','Israel','Egypt','Yemen','Oman','United Arab Emirates','Afghanistan','Pakistan','India','Bangladesh','Sri Lanka','Nepal','China','Japan','South Korea','North Korea','Mongolia','Kazakhstan','Uzbekistan','Thailand','Vietnam','Indonesia','Philippines','Malaysia','Myanmar','Morocco','Algeria','Tunisia','Libya','Sudan','Ethiopia','Kenya','Uganda','Tanzania','Nigeria','Ghana','Ivory Coast','Senegal','Mali','Republic of the Congo','Angola','South Africa','Mozambique','Madagascar','Cameroon','Somalia','United States','Canada','Mexico','Cuba','Brazil','Argentina','Chile','Peru','Colombia','Venezuela','Bolivia','Australia','New Zealand'
]
const countryKey = value => normalize(value)
function countryHash(value) { let hash = 2166136261; for (const ch of String(value)) { hash ^= ch.charCodeAt(0); hash = Math.imul(hash, 16777619) } return hash >>> 0 }
function ensureWorldTerritory(state, key) { state.territories ||= {}; if (!state.territories[key]) state.territories[key] = { owner: null, troops: { infantry: 10 + (countryHash(key) % 21) }, buildings: {}, queue: [], build: null }; return state.territories[key] }

const COUNTRY_ISO2 = {"United Kingdom":"gb","Ireland":"ie","France":"fr","Spain":"es","Portugal":"pt","Italy":"it","Germany":"de","Belgium":"be","Netherlands":"nl","Luxembourg":"lu","Switzerland":"ch","Austria":"at","Hungary":"hu","Czechia":"cz","Slovakia":"sk","Poland":"pl","Denmark":"dk","Norway":"no","Sweden":"se","Finland":"fi","Iceland":"is","Estonia":"ee","Latvia":"lv","Lithuania":"lt","Belarus":"by","Ukraine":"ua","Moldova":"md","Romania":"ro","Bulgaria":"bg","Serbia":"rs","Croatia":"hr","Slovenia":"si","Bosnia and Herzegovina":"ba","Montenegro":"me","North Macedonia":"mk","Albania":"al","Greece":"gr","Turkey":"tr","Russia":"ru","Saudi Arabia":"sa","Iraq":"iq","Iran":"ir","Syria":"sy","Israel":"il","Egypt":"eg","Yemen":"ye","Oman":"om","United Arab Emirates":"ae","Afghanistan":"af","Pakistan":"pk","India":"in","Bangladesh":"bd","Sri Lanka":"lk","Nepal":"np","China":"cn","Japan":"jp","South Korea":"kr","North Korea":"kp","Mongolia":"mn","Kazakhstan":"kz","Uzbekistan":"uz","Thailand":"th","Vietnam":"vn","Indonesia":"id","Philippines":"ph","Malaysia":"my","Myanmar":"mm","Morocco":"ma","Algeria":"dz","Tunisia":"tn","Libya":"ly","Sudan":"sd","Ethiopia":"et","Kenya":"ke","Uganda":"ug","Tanzania":"tz","Nigeria":"ng","Ghana":"gh","Ivory Coast":"ci","Senegal":"sn","Mali":"ml","Republic of the Congo":"cg","Angola":"ao","South Africa":"za","Mozambique":"mz","Madagascar":"mg","Cameroon":"cm","Somalia":"so","United States":"us","Canada":"ca","Mexico":"mx","Cuba":"cu","Brazil":"br","Argentina":"ar","Chile":"cl","Peru":"pe","Colombia":"co","Venezuela":"ve","Bolivia":"bo","Australia":"au","New Zealand":"nz"}
app.get('/api/countries', requireSession, async (req, res) => {
  try {
    const doc = await Game.findById(req.sup.room).lean()
    if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
    const state = doc.state
    const existing = state.players?.[req.sup.user]
    const countries = countryNames.map(name => {
      const key = countryKey(name)
      const territory = state.territories?.[key]
      const ownerReserved = name === 'Kenya' && !req.sup.isOwner
      const ownerOnly = req.sup.isOwner && name !== 'Kenya'
      return { key, name, iso2: COUNTRY_ISO2[name] || '', available: !existing && !territory?.owner && !ownerReserved && !ownerOnly, selected: existing?.capital === key }
    })
    res.json({ countries, selected: existing?.capital || null, isOwner: req.sup.isOwner })
  } catch (error) {
    console.error('[sup-web] country list:', error.message)
    actionError(res, 500, 'Could not load available countries.')
  }
})
app.post('/api/actions/choose-country', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      state.players ||= {}
      if (state.players[req.sup.user]) return actionError(res, 409, 'Your account already has a country.')
      const requested = countryKey(req.body?.country)
      const name = countryNames.find(item => countryKey(item) === requested)
      if (!name) return actionError(res, 400, 'Choose a country from the available list.')
      if (req.sup.isOwner && name !== 'Kenya') return actionError(res, 403, 'The game owner account is reserved for Kenya.')
      if (!req.sup.isOwner && name === 'Kenya') return actionError(res, 403, 'Kenya is reserved for the game owner.')
      const key = countryKey(name)
      const territory = ensureWorldTerritory(state, key)
      if (territory.owner) return actionError(res, 409, 'That country has already been selected by another player.')
      territory.owner = req.sup.user
      territory.troops = { infantry: 20, artillery: 2 }
      territory.buildings = { barracks: 1 }
      territory.queue = []
      territory.build = null
      state.players[req.sup.user] = {
        capital: key,
        res: { money: 800, food: 400, wood: 300, steel: 200, oil: 100 },
        last: Date.now(),
        ci: Object.keys(state.players).length,
        level: 1,
        xp: 0,
        inventory: {}
      }
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: name + ' is now your nation.', country: key })
    })
  } catch (error) {
    console.error('[sup-web] choose country:', error.message)
    if (!res.headersSent) actionError(res, 500, 'Could not select that country.')
  }
})
const MAX_LEVEL = 3
const BATCH = 5
const gameDuration = (speed, hours) => (hours / speed) * 60000
const actionLocks = new Map()
async function withRoomLock(room, task) {
  const prior = actionLocks.get(room) || Promise.resolve()
  let release
  const gate = new Promise(resolve => { release = resolve })
  const tail = prior.then(() => gate)
  actionLocks.set(room, tail)
  await prior
  try { return await task() } finally { release(); if (actionLocks.get(room) === tail) actionLocks.delete(room) }
}
function actionError(res, status, error) { return res.status(status).json({ error }) }
async function saveActionState(room, doc, state, res) {
  const result = await Game.updateOne(
    { _id: room, updatedAt: doc.updatedAt },
    { $set: { state, updatedAt: new Date() } }
  )
  if (!result.modifiedCount) return actionError(res, 409, 'The campaign changed in another session. Refresh and try again.')
  return null
}
app.get('/api/catalog', requireSession, (_req, res) => {
  res.json({
    buildings: Object.entries(BUILDINGS).map(([key, value]) => ({ key, ...value })),
    units: Object.entries(UNITS).map(([key, value]) => ({ key, ...value })),
    resources: RESOURCES
  })
})
app.post('/api/actions/build', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const player = state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country from the country list before using game actions.')
      const key = countryKey(req.body?.territory)
      const territory = state.territories?.[key]
      if (!territory || territory.owner !== req.sup.user) return actionError(res, 403, 'You can only build in your own territory.')
      const type = String(req.body?.building || '')
      const rule = BUILDINGS[type]
      if (!rule) return actionError(res, 400, 'Unknown building.')
      if (type === 'shipyard' && LANDLOCKED.has(countryNames.find(n => countryKey(n) === key))) return actionError(res, 400, 'Shipyards require a coastal territory.')
      territory.buildings ||= {}
      territory.queue ||= []
      if (territory.build) return actionError(res, 409, 'A construction is already in progress in this territory.')
      const level = Number(territory.buildings[type] || 0) + 1
      if (level > MAX_LEVEL && !req.sup.isOwner) return actionError(res, 400, 'This building is already at maximum level.')
      const cost = Object.fromEntries(Object.entries(rule.cost).map(([r,v]) => [r, v * level]))
      const missing = req.sup.isOwner ? [] : Object.entries(cost).filter(([r,v]) => Number(player.res?.[r] || 0) < v)
      if (missing.length) return actionError(res, 400, 'Insufficient resources: ' + missing.map(([r,v]) => `${r} (${Math.floor(player.res?.[r] || 0)}/${v})`).join(', '))
      if (!req.sup.isOwner) for (const [r,v] of Object.entries(cost)) player.res[r] -= v
      addXp(player, 20)
      trackObjective(player, 'build', 1)
      const finishAt = Date.now() + gameDuration(Number(state.speed || 6), rule.hours * level)
      territory.build = { type, level, finishAt }
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: `${type} level ${level} construction started.`, finishAt, resources: player.res })
    })
  } catch (error) { console.error('[sup-web] build action:', error); if (!res.headersSent) actionError(res, 500, 'Could not start construction.') }
})
app.post('/api/actions/recruit', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const player = state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country from the country list before recruiting.')
      const key = countryKey(req.body?.territory)
      const territory = state.territories?.[key]
      if (!territory || territory.owner !== req.sup.user) return actionError(res, 403, 'You can only recruit in your own territory.')
      const unitKey = String(req.body?.unit || '')
      const rule = UNITS[unitKey]
      const amount = Number(req.body?.amount)
      if (!rule || !Number.isInteger(amount) || amount < 1 || amount > 1000) return actionError(res, 400, 'Choose a valid unit and an amount from 1 to 1000.')
      territory.buildings ||= {}
      territory.queue ||= []
      if (!req.sup.isOwner && rule.req && Number(territory.buildings[rule.req[0]] || 0) < rule.req[1]) return actionError(res, 400, `${unitKey} requires ${rule.req[0]} level ${rule.req[1]} in this territory.`)
      const cost = Object.fromEntries(Object.entries(rule.cost).map(([r,v]) => [r, v * amount]))
      const missing = req.sup.isOwner ? [] : Object.entries(cost).filter(([r,v]) => Number(player.res?.[r] || 0) < v)
      if (missing.length) return actionError(res, 400, 'Insufficient resources: ' + missing.map(([r,v]) => `${r} (${Math.floor(player.res?.[r] || 0)}/${v})`).join(', '))
      if (!req.sup.isOwner) for (const [r,v] of Object.entries(cost)) player.res[r] -= v
      addXp(player, 10)
      trackObjective(player, 'train', amount)
      const bonusLevel = rule.req ? Number(territory.buildings[rule.req[0]] || 0) : Number(territory.buildings.barracks || 0)
      const factor = Math.max(0.4, 1 - 0.15 * bonusLevel)
      const hours = Math.ceil(amount / BATCH) * rule.train * factor
      const start = Math.max(Date.now(), ...territory.queue.map(q => Number(q.finishAt) || 0))
      const finishAt = start + gameDuration(Number(state.speed || 6), hours)
      territory.queue.push({ unit: unitKey, n: amount, finishAt })
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: `${amount} ${unitKey} training started.`, finishAt, resources: player.res })
    })
  } catch (error) { console.error('[sup-web] recruit action:', error); if (!res.headersSent) actionError(res, 500, 'Could not start recruitment.') }
})
app.post('/api/actions/trade', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const player = state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country from the country list before trading.')
      const from = String(req.body?.from || '')
      const to = String(req.body?.to || '')
      const amount = Number(req.body?.amount)
      if (!RESOURCES.includes(from) || !RESOURCES.includes(to) || from === to || !Number.isFinite(amount) || amount <= 0 || amount > 50000) return actionError(res, 400, 'Enter two different resources and a valid amount.')
      if (Number(player.res?.[from] || 0) < amount) return actionError(res, 400, `Not enough ${from}.`)
      const gained = Math.floor((amount * RESOURCE_VALUE[from] / RESOURCE_VALUE[to]) * 0.9)
      if (gained < 1) return actionError(res, 400, 'Amount is too small to trade.')
      if (!req.sup.isOwner) player.res[from] -= amount
      player.res[to] = Math.min(50000, Number(player.res[to] || 0) + gained)
      addXp(player, 5)
      trackObjective(player, 'trade', amount)
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: `Exchanged ${amount} ${from} for ${gained} ${to} (10% fee).`, resources: player.res })
    })
  } catch (error) { console.error('[sup-web] trade action:', error); if (!res.headersSent) actionError(res, 500, 'Could not complete trade.') }
})


function isOwnerSession(req) {
  return Boolean(req.sup?.isOwner)
}
function playerProgress(player) {
  player.level = Math.max(1, Number(player.level || 1))
  player.xp = Math.max(0, Number(player.xp || 0))
  player.res ||= {}
  player.inventory ||= {}
  const day = new Date().toISOString().slice(0, 10)
  if (!player.stats || player.stats.day !== day) player.stats = { day, buildings: 0, units: 0, traded: 0 }
  if (!player.objectives || player.objectives.day !== day) {
    player.objectives = { day, tasks: [
      { id: 'train', title: 'Train 10 units', target: 10, progress: 0, reward: { money: 250, xp: 80 }, claimed: false },
      { id: 'build', title: 'Start 1 construction', target: 1, progress: 0, reward: { steel: 50, xp: 100 }, claimed: false },
      { id: 'trade', title: 'Trade 100 resources', target: 100, progress: 0, reward: { money: 300, xp: 60 }, claimed: false }
    ] }
  }
  for (const task of player.objectives.tasks) {
    if (task.id === 'train') task.progress = Math.max(task.progress || 0, Math.min(task.target, player.stats.units || 0))
    if (task.id === 'build') task.progress = Math.max(task.progress || 0, Math.min(task.target, player.stats.buildings || 0))
    if (task.id === 'trade') task.progress = Math.max(task.progress || 0, Math.min(task.target, player.stats.traded || 0))
  }
}
function trackObjective(player, type, amount) {
  playerProgress(player)
  if (type === 'train') player.stats.units += amount
  if (type === 'build') player.stats.buildings += amount
  if (type === 'trade') player.stats.traded += amount
  playerProgress(player)
}
function addXp(player, amount) {
  playerProgress(player)
  player.xp += Math.max(0, Math.floor(amount))
  while (player.level < MAX_PLAYER_LEVEL && player.xp >= player.level * 250) {
    player.xp -= player.level * 250
    player.level += 1
  }
}
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}
function makeReward(player) {
  playerProgress(player)
  const level = player.level
  const scale = Math.max(1, Math.ceil(level / 3))
  const pool = [
    { type: 'resource', resource: 'money', amount: randomInt(150, 500) * scale },
    { type: 'resource', resource: 'food', amount: randomInt(100, 350) * scale },
    { type: 'resource', resource: 'wood', amount: randomInt(75, 250) * scale },
    { type: 'resource', resource: 'steel', amount: randomInt(40, 150) * scale },
    { type: 'resource', resource: 'oil', amount: randomInt(25, 100) * scale },
    { type: 'unit', unit: 'infantry', amount: randomInt(3, 10) * scale },
    { type: 'building', building: 'barracks', amount: 1 },
    { type: 'xp', amount: randomInt(20, 60) * scale }
  ]
  const base = pool[randomInt(0, pool.length - 1)]
  const specialPool = level < 5
    ? [{ type: 'special', item: 'recruitment_voucher', amount: 1 }, { type: 'special', item: 'building_materials', amount: 1 }]
    : level < 15
      ? [{ type: 'special', item: 'elite_recruitment_voucher', amount: 1 }, { type: 'special', item: 'advanced_materials', amount: 1 }]
      : [{ type: 'special', item: 'elite_recruitment_voucher', amount: 2 }, { type: 'special', item: 'rare_materials', amount: 1 }, { type: 'special', item: 'command_token', amount: 1 }]
  return { base, special: specialPool[randomInt(0, specialPool.length - 1)], xp: randomInt(15, 35) * scale }
}
app.post('/api/actions/request', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      if (!state.players?.[req.sup.user]) return actionError(res, 403, 'Choose a country from the country list before requesting resources.')
      const resource = String(req.body?.resource || '').toLowerCase()
      const amount = Number(req.body?.amount)
      const allowed = [...RESOURCES, 'infantry', 'cavalry', 'artillery', 'fighter', 'building']
      if (!allowed.includes(resource) || !Number.isInteger(amount) || amount < 1 || amount > 1000000) return actionError(res, 400, 'Enter a valid resource and amount.')
      state.resourceRequests ||= []
      const requestItem = { id: crypto.randomUUID(), user: req.sup.user, resource, amount, reason: String(req.body?.reason || '').slice(0, 240), status: 'pending', createdAt: Date.now() }
      state.resourceRequests.push(requestItem)
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Request sent to the game owner for approval.' })
    })
  } catch (error) { console.error('[sup-web] resource request:', error); if (!res.headersSent) actionError(res, 500, 'Could not submit request.') }
})
app.get('/api/admin/players', requireSession, async (req, res) => {
  if (!isOwnerSession(req)) return actionError(res, 403, 'Owner access required.')
  const doc = await Game.findById(req.sup.room).lean()
  const state = doc?.state || {}
  const players = Object.entries(state.players || {}).map(([user, p]) => ({
    user, capital: p.capital || null, level: Math.max(1, Number(p.level || 1)),
    xp: Math.max(0, Number(p.xp || 0)), resources: Object.fromEntries(RESOURCES.map(r => [r, Number(p.res?.[r] || 0)]))
  }))
  res.json({ players })
})
app.get('/api/admin/requests', requireSession, async (req, res) => {
  if (!isOwnerSession(req)) return actionError(res, 403, 'Owner access required.')
  const doc = await Game.findById(req.sup.room).lean()
  const requests = (doc?.state?.resourceRequests || []).filter(x => x.status === 'pending')
  res.json({ requests })
})
app.post('/api/admin/grant', requireSession, async (req, res) => {
  if (!isOwnerSession(req)) return actionError(res, 403, 'Owner access required.')
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const target = String(req.body?.user || '')
      const resource = String(req.body?.resource || '').toLowerCase()
      const amount = Number(req.body?.amount)
      const allowed = [...RESOURCES, 'xp', 'infantry', 'cavalry', 'armored_car', 'artillery', 'tank', 'fighter', 'bomber', 'submarine', 'destroyer', 'cruiser', 'battleship', 'building', 'building_barracks', 'building_workshop', 'building_airport', 'building_shipyard', 'building_industry', 'building_fortress']
      const player = state.players?.[target]
      if (!player) return actionError(res, 404, 'Player not found in this campaign.')
      if (!allowed.includes(resource) || !Number.isInteger(amount) || amount < 1 || amount > 1000000000) return actionError(res, 400, 'Invalid grant amount or resource.')
      playerProgress(player)
      if (RESOURCES.includes(resource)) player.res[resource] = Number(player.res?.[resource] || 0) + amount
      else if (resource === 'xp') addXp(player, amount)
      else if (resource === 'building' || resource.startsWith('building_')) {
        const capital = player.capital
        const territory = state.territories?.[capital]
        if (!territory || territory.owner !== target) return actionError(res, 409, 'Player capital is unavailable.')
        const building = resource === 'building' ? 'barracks' : resource.slice(9)
        if (!BUILDINGS[building]) return actionError(res, 400, 'Unknown building type.')
        territory.buildings ||= {}
        territory.buildings[building] = Math.min(3, Number(territory.buildings[building] || 0) + amount)
      } else {
        const capital = player.capital
        const territory = state.territories?.[capital]
        if (!territory || territory.owner !== target) return actionError(res, 409, 'Player capital is unavailable.')
        territory.troops ||= {}
        territory.troops[resource] = Number(territory.troops[resource] || 0) + amount
      }
      const requestId = String(req.body?.requestId || '')
      if (requestId) {
        state.resourceRequests ||= []
        const item = state.resourceRequests.find(x => x.id === requestId && x.user === target && x.status === 'pending')
        if (item) { item.status = 'approved'; item.approvedAt = Date.now(); item.approvedBy = req.sup.user }
      }
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Grant applied to the selected player.' })
    })
  } catch (error) { console.error('[sup-web] admin grant:', error); if (!res.headersSent) actionError(res, 500, 'Could not apply grant.') }
})
app.post('/api/admin/level', requireSession, async (req, res) => {
  if (!isOwnerSession(req)) return actionError(res, 403, 'Owner access required.')
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const target = String(req.body?.user || '')
      const level = Number(req.body?.level)
      const player = doc.state.players?.[target]
      if (!player) return actionError(res, 404, 'Player not found.')
      if (!Number.isInteger(level) || level < 1 || level > MAX_PLAYER_LEVEL) return actionError(res, 400, 'Level must be between 1 and 50.')
      player.level = level
      player.xp = 0
      playerProgress(player)
      const conflict = await saveActionState(req.sup.room, doc, doc.state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Player level updated.' })
    })
  } catch (error) { console.error('[sup-web] admin level:', error); if (!res.headersSent) actionError(res, 500, 'Could not update level.') }
})
app.post('/api/actions/reward/claim', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const player = doc.state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country from the country list before claiming rewards.')
      playerProgress(player)
      const now = Date.now()
      const availableAt = Number(player.lastRewardAt || 0) + REWARD_INTERVAL_MS
      if (now < availableAt) return actionError(res, 429, 'Your next reward is not ready yet.')
      const reward = makeReward(player)
      player.lastRewardAt = now
      if (reward.base.type === 'resource') player.res[reward.base.resource] = Number(player.res?.[reward.base.resource] || 0) + reward.base.amount
      else if (reward.base.type === 'unit') {
        const capital = doc.state.territories?.[player.capital]
        if (capital && capital.owner === req.sup.user) { capital.troops ||= {}; capital.troops[reward.base.unit] = Number(capital.troops[reward.base.unit] || 0) + reward.base.amount }
        else player.inventory[reward.base.unit] = Number(player.inventory[reward.base.unit] || 0) + reward.base.amount
      } else if (reward.base.type === 'building') {
        const capital = doc.state.territories?.[player.capital]
        if (capital && capital.owner === req.sup.user) { capital.buildings ||= {}; capital.buildings[reward.base.building] = Math.min(3, Number(capital.buildings[reward.base.building] || 0) + reward.base.amount) }
        else player.inventory[reward.base.building + '_upgrade'] = Number(player.inventory[reward.base.building + '_upgrade'] || 0) + reward.base.amount
      } else addXp(player, reward.base.amount)
      player.inventory[reward.special.item] = Number(player.inventory[reward.special.item] || 0) + reward.special.amount
      addXp(player, reward.xp)
      const conflict = await saveActionState(req.sup.room, doc, doc.state, res)
      if (conflict) return
      res.json({ ok: true, reward, level: player.level, xp: player.xp, nextRewardAt: now + REWARD_INTERVAL_MS })
    })
  } catch (error) { console.error('[sup-web] reward claim:', error); if (!res.headersSent) actionError(res, 500, 'Could not claim reward.') }
})


app.get('/api/social', requireSession, async (req, res) => {
  const doc = await Game.findById(req.sup.room).lean()
  const state = doc?.state || {}
  const playerName = user => {
    const player = state.players?.[user]
    return player?.capital || cleanPhone(user) || 'Unknown player'
  }
  const territoryCount = user => Object.values(state.territories || {}).filter(t => t?.owner === user).length
  const players = Object.entries(state.players || {}).filter(([user]) => user !== req.sup.user).map(([user, p]) => ({
    id: user, user, name: playerName(user), capital: p.capital || null,
    level: Math.max(1, Number(p.level || 1)), territories: territoryCount(user)
  }))
  const offers = (state.loanOffers || []).filter(x => x.to === req.sup.user || x.from === req.sup.user)
  const loans = (state.loans || []).filter(x => x.lender === req.sup.user || x.borrower === req.sup.user)
  const diplomacy = (state.proposals || []).filter(x => x.to === req.sup.user || x.from === req.sup.user).map(x => ({ ...x, id: x.id || sha256(`${x.from}|${x.to}|${x.type}|${x.createdAt || 0}`) }))
  const namedOffers = offers.map(x => ({ ...x, fromName: playerName(x.from), toName: playerName(x.to), repayAmount: x.repayment, hours: Math.max(1, Math.ceil((Number(x.dueAt || Date.now()) - Date.now()) / 3600000)) }))
  const namedLoans = loans.map(x => ({ ...x, from: x.lender, to: x.borrower, fromName: playerName(x.lender), toName: playerName(x.borrower), remaining: x.repayment, dueAt: x.dueAt }))
  const wars = (state.wars || []).map(pair => ({ aName: playerName(pair[0]), bName: playerName(pair[1]) }))
  const alliances = (state.alliances || []).map(pair => ({ aName: playerName(pair[0]), bName: playerName(pair[1]) }))
  const targets = players.map(p => ({ id: p.id, name: p.name, territories: p.territories }))
  res.json({
    user: req.sup.user, players: targets, warTargets: targets, diplomacyTargets: targets,
    incomingLoans: namedOffers.filter(x => x.to === req.sup.user && x.status === 'pending'),
    outgoingLoans: namedOffers.filter(x => x.from === req.sup.user),
    activeLoans: namedLoans.filter(x => x.status === 'open'),
    loanHistory: namedLoans.filter(x => x.status !== 'open'),
    wars, alliances,
    proposals: diplomacy.map(x => ({ ...x, fromName: playerName(x.from) }))
  })
})
app.post('/api/actions/transfer', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const from = state.players?.[req.sup.user]
      const targetId = String(req.body?.toUser || '')
      const target = state.players?.[targetId]
      const resource = String(req.body?.resource || '').toLowerCase()
      const amount = Number(req.body?.amount)
      if (!from || !target || targetId === req.sup.user) return actionError(res, 404, 'Select another player in this campaign.')
      if (!RESOURCES.includes(resource) || !Number.isInteger(amount) || amount < 1 || amount > 100000000) return actionError(res, 400, 'Invalid resource or amount.')
      if (!req.sup.isOwner && Number(from.res?.[resource] || 0) < amount) return actionError(res, 400, 'Not enough resources to transfer.')
      if (!req.sup.isOwner) from.res[resource] -= amount
      target.res ||= {}
      target.res[resource] = Number(target.res[resource] || 0) + amount
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Resources transferred successfully.' })
    })
  } catch (error) { console.error('[sup-web] transfer:', error); if (!res.headersSent) actionError(res, 500, 'Could not transfer resources.') }
})
app.post('/api/actions/loan', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const lender = state.players?.[req.sup.user]
      const targetId = String(req.body?.toUser || '')
      const borrower = state.players?.[targetId]
      const amount = Number(req.body?.amount)
      const repayment = Number(req.body?.repayment)
      const dueHours = Number(req.body?.dueHours || 24)
      if (!lender || !borrower || targetId === req.sup.user) return actionError(res, 404, 'Select another player in this campaign.')
      if (!Number.isInteger(amount) || amount < 1 || amount > 100000000 || !Number.isInteger(repayment) || repayment < amount || repayment > amount * 3 || !Number.isInteger(dueHours) || dueHours < 1 || dueHours > 720) return actionError(res, 400, 'Invalid loan terms. Repayment must be between 100% and 300% of the loan.')
      if (!req.sup.isOwner && Number(lender.res?.money || 0) < amount) return actionError(res, 400, 'You do not have enough money to offer this loan.')
      state.loanOffers ||= []
      state.loanOffers.push({ id: crypto.randomUUID(), from: req.sup.user, to: targetId, amount, repayment, dueAt: Date.now() + dueHours * 3600000, status: 'pending', createdAt: Date.now() })
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Loan offer sent. The other player must accept it.' })
    })
  } catch (error) { console.error('[sup-web] loan offer:', error); if (!res.headersSent) actionError(res, 500, 'Could not create loan offer.') }
})
app.post('/api/actions/loan/respond', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      state.loanOffers ||= []
      state.loans ||= []
      const offer = state.loanOffers.find(x => x.id === String(req.body?.offerId || '') && x.to === req.sup.user && x.status === 'pending')
      if (!offer) return actionError(res, 404, 'Pending loan offer not found.')
      const accept = req.body?.accept === true
      offer.status = accept ? 'accepted' : 'declined'
      offer.respondedAt = Date.now()
      if (accept) {
        const lender = state.players?.[offer.from]
        const borrower = state.players?.[offer.to]
        const lenderIsOwner = cleanPhone(offer.from) === OWNER_PHONE
        if (!lender || !borrower || (!lenderIsOwner && Number(lender.res?.money || 0) < offer.amount)) return actionError(res, 409, 'The lender no longer has enough money.')
        if (!lenderIsOwner) lender.res.money -= offer.amount
        borrower.res ||= {}
        borrower.res.money = Number(borrower.res.money || 0) + offer.amount
        state.loans.push({ id: offer.id, lender: offer.from, borrower: offer.to, amount: offer.amount, repayment: offer.repayment, dueAt: offer.dueAt, status: 'open' })
      }
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: accept ? 'Loan accepted and money transferred.' : 'Loan offer declined.' })
    })
  } catch (error) { console.error('[sup-web] loan response:', error); if (!res.headersSent) actionError(res, 500, 'Could not respond to loan offer.') }
})

app.post('/api/actions/diplomacy/propose', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const to = String(req.body?.toUser || '')
      const type = String(req.body?.type || '')
      if (!state.players?.[req.sup.user] || !state.players?.[to] || to === req.sup.user) return actionError(res, 404, 'Choose another player in this campaign.')
      if (!['alliance','peace'].includes(type)) return actionError(res, 400, 'Unsupported diplomatic proposal.')
      if (type === 'alliance' && pairContains(state.wars, req.sup.user, to)) return actionError(res, 409, 'You must make peace before forming an alliance.')
      if (type === 'peace' && !pairContains(state.wars, req.sup.user, to)) return actionError(res, 409, 'You are not at war with this player.')
      state.proposals ||= []
      if (state.proposals.some(x => x.from === req.sup.user && x.to === to && x.type === type)) return actionError(res, 409, 'You already sent this proposal.')
      state.proposals.push({ id: crypto.randomUUID(), from: req.sup.user, to, type, createdAt: Date.now() })
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: type === 'alliance' ? 'Alliance invitation sent.' : 'Peace proposal sent.' })
    })
  } catch (error) { console.error('[sup-web] diplomacy proposal:', error); if (!res.headersSent) actionError(res, 500, 'Could not send proposal.') }
})
app.post('/api/actions/diplomacy/respond', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      state.proposals ||= []
      const index = state.proposals.findIndex(x => (x.id || sha256(`${x.from}|${x.to}|${x.type}|${x.createdAt || 0}`)) === String(req.body?.proposalId || '') && x.to === req.sup.user)
      const proposal = index >= 0 ? state.proposals[index] : null
      if (!proposal) return actionError(res, 404, 'Diplomatic proposal not found.')
      const accept = req.body?.accept === true
      state.proposals.splice(index, 1)
      if (accept && proposal.type === 'alliance') {
        state.alliances ||= []
        if (!pairContains(state.alliances, proposal.from, proposal.to)) state.alliances.push([proposal.from, proposal.to])
      } else if (accept && proposal.type === 'peace') {
        state.wars = (state.wars || []).filter(x => !(x.includes(proposal.from) && x.includes(proposal.to)))
      }
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: accept ? 'Diplomatic proposal accepted.' : 'Proposal declined.' })
    })
  } catch (error) { console.error('[sup-web] diplomacy response:', error); if (!res.headersSent) actionError(res, 500, 'Could not respond to proposal.') }
})
app.post('/api/actions/loan/repay', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const loan = (state.loans || []).find(x => x.id === String(req.body?.loanId || '') && x.borrower === req.sup.user && x.status === 'open')
      if (!loan) return actionError(res, 404, 'Open loan not found.')
      const borrower = state.players?.[loan.borrower]
      const lender = state.players?.[loan.lender]
      if (!borrower || !lender) return actionError(res, 409, 'Loan participant is unavailable.')
      if (Number(borrower.res?.money || 0) < loan.repayment) return actionError(res, 400, 'Not enough money to repay this loan.')
      borrower.res.money -= loan.repayment
      lender.res ||= {}
      lender.res.money = Number(lender.res.money || 0) + loan.repayment
      loan.status = 'repaid'
      loan.repaidAt = Date.now()
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Loan repaid in full.' })
    })
  } catch (error) { console.error('[sup-web] loan repayment:', error); if (!res.headersSent) actionError(res, 500, 'Could not repay loan.') }
})

app.get('/api/chat', requireSession, async (req, res) => {
  const doc = await Game.findById(req.sup.room).lean()
  const state = doc?.state || {}
  const messages = (state.chat || []).slice(-100).map(m => ({
    sender: m.user,
    senderName: state.players?.[m.user]?.capital || cleanPhone(m.user) || 'Player',
    text: m.message || m.text || '',
    at: Number(m.at || Date.now()),
    nation: state.players?.[m.user]?.capital || null
  }))
  res.json({ messages })
})
app.post('/api/chat', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state?.players?.[req.sup.user]) return actionError(res, 403, 'Choose a country before using campaign chat.')
      const message = String(req.body?.message || '').trim()
      if (!message || message.length > 500) return actionError(res, 400, 'Message must contain 1–500 characters.')
      doc.state.chat ||= []
      doc.state.chat.push({ user: req.sup.user, message, at: Date.now() })
      doc.state.chat = doc.state.chat.slice(-200)
      const conflict = await saveActionState(req.sup.room, doc, doc.state, res)
      if (conflict) return
      res.json({ ok: true })
    })
  } catch (error) { console.error('[sup-web] chat:', error); if (!res.headersSent) actionError(res, 500, 'Could not send message.') }
})


const SPECIAL_ITEM_EFFECTS = {
  recruitment_voucher: { unit: 'infantry', amount: 5 },
  building_materials: { resource: 'wood', amount: 150 },
  elite_recruitment_voucher: { unit: 'artillery', amount: 5 },
  advanced_materials: { resource: 'steel', amount: 250 },
  rare_materials: { resource: 'oil', amount: 200 },
  command_token: { xp: 250 }
}
app.post('/api/actions/inventory/use', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const player = doc.state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country first.')
      playerProgress(player)
      const item = String(req.body?.item || '')
      const effect = SPECIAL_ITEM_EFFECTS[item]
      if (!effect || Number(player.inventory[item] || 0) < 1) return actionError(res, 400, 'Special item is not available.')
      if (effect.unit) {
        const territory = doc.state.territories?.[player.capital]
        if (!territory || territory.owner !== req.sup.user) return actionError(res, 409, 'Your capital is unavailable.')
        territory.troops ||= {}
        territory.troops[effect.unit] = Number(territory.troops[effect.unit] || 0) + effect.amount
      }
      if (effect.resource) player.res[effect.resource] = Number(player.res[effect.resource] || 0) + effect.amount
      if (effect.xp) addXp(player, effect.xp)
      player.inventory[item] -= 1
      const conflict = await saveActionState(req.sup.room, doc, doc.state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Special item used successfully.' })
    })
  } catch (error) { console.error('[sup-web] inventory use:', error); if (!res.headersSent) actionError(res, 500, 'Could not use special item.') }
})

app.post('/api/actions/objective/claim', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const player = doc.state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country first.')
      playerProgress(player)
      const task = player.objectives.tasks.find(x => x.id === String(req.body?.objectiveId || ''))
      if (!task) return actionError(res, 404, 'Objective not found.')
      if (task.claimed) return actionError(res, 409, 'Objective reward already claimed.')
      if (task.progress < task.target) return actionError(res, 400, 'Objective is not complete yet.')
      task.claimed = true
      for (const [resource, amount] of Object.entries(task.reward)) {
        if (resource === 'xp') addXp(player, amount)
        else player.res[resource] = Number(player.res[resource] || 0) + amount
      }
      const conflict = await saveActionState(req.sup.room, doc, doc.state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Objective reward claimed.', reward: task.reward })
    })
  } catch (error) { console.error('[sup-web] objective claim:', error); if (!res.headersSent) actionError(res, 500, 'Could not claim objective.') }
})


function gameDistanceKm(a, b) {
  const rad = value => value * Math.PI / 180
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
function pairContains(list, a, b) {
  return (list || []).some(pair => Array.isArray(pair) && pair.includes(a) && pair.includes(b))
}
app.post('/api/actions/war', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const target = String(req.body?.targetUser || '')
      if (!state.players?.[req.sup.user] || !state.players?.[target] || target === req.sup.user) return actionError(res, 404, 'Choose another player in this campaign.')
      if (pairContains(state.alliances, req.sup.user, target)) return actionError(res, 409, 'You must end your alliance before declaring war.')
      state.wars ||= []
      if (pairContains(state.wars, req.sup.user, target)) return actionError(res, 409, 'You are already at war.')
      state.wars.push([req.sup.user, target])
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'War declared. Both players will see the campaign update.' })
    })
  } catch (error) { console.error('[sup-web] declare war:', error); if (!res.headersSent) actionError(res, 500, 'Could not declare war.') }
})
app.post('/api/actions/move', requireSession, async (req, res) => {
  try {
    await withRoomLock(req.sup.room, async () => {
      const doc = await Game.findById(req.sup.room).lean()
      if (!doc?.state) return actionError(res, 404, 'Campaign not found.')
      const state = doc.state
      const player = state.players?.[req.sup.user]
      if (!player) return actionError(res, 403, 'Choose a country before moving armies.')
      const origin = normalize(req.body?.origin)
      const destination = normalize(req.body?.destination)
      const fromTerritory = state.territories?.[origin]
      const fromCoords = COUNTRY_COORDS[origin], toCoords = COUNTRY_COORDS[destination]
      if (!fromTerritory || fromTerritory.owner !== req.sup.user) return actionError(res, 403, 'You can only send armies from your own territory.')
      if (!toCoords || !fromCoords || origin === destination) return actionError(res, 400, 'Choose a valid, different destination.')
      const toTerritory = ensureWorldTerritory(state, destination)
      if (toTerritory.owner && toTerritory.owner !== req.sup.user) {
        if (pairContains(state.alliances, req.sup.user, toTerritory.owner)) return actionError(res, 403, 'You cannot attack an ally.')
        if (!pairContains(state.wars, req.sup.user, toTerritory.owner)) return actionError(res, 403, 'Declare war on the territory owner first.')
      }
      const units = req.body?.units
      if (!units || typeof units !== 'object' || Array.isArray(units)) return actionError(res, 400, 'Select units to move.')
      const selected = {}
      for (const [unit, rawAmount] of Object.entries(units)) {
        const amount = Number(rawAmount)
        if (!UNITS[unit] || !Number.isInteger(amount) || amount < 0 || amount > 100000) return actionError(res, 400, 'Invalid unit quantity.')
        if (amount > 0) selected[unit] = amount
      }
      if (!Object.keys(selected).length) return actionError(res, 400, 'Select at least one unit.')
      const ships = Object.keys(selected).some(unit => UNIT_MOBILITY[unit].branch === 'sea')
      const landlocked = new Set(['Switzerland','Austria','Hungary','Czechia','Slovakia','Luxembourg','Belarus','Moldova','Serbia','North Macedonia','Kazakhstan','Uzbekistan','Afghanistan','Nepal','Mongolia','Mali','Bolivia','Ethiopia'].map(normalize))
      if (ships && (landlocked.has(origin) || landlocked.has(destination))) return actionError(res, 400, 'Ships require coastal origin and destination territories.')
      for (const [unit, amount] of Object.entries(selected)) if (Number(fromTerritory.troops?.[unit] || 0) < amount) return actionError(res, 400, 'Not enough ' + unit + ' stationed in ' + origin + '.')
      const speed = Math.min(...Object.keys(selected).map(unit => UNIT_MOBILITY[unit].vel))
      const distance = gameDistanceKm(fromCoords, toCoords)
      const travelHours = distance / speed
      const arriveAt = Date.now() + gameDuration(Number(state.speed || 6), travelHours)
      fromTerritory.troops ||= {}
      for (const [unit, amount] of Object.entries(selected)) {
        fromTerritory.troops[unit] -= amount
        if (fromTerritory.troops[unit] <= 0) delete fromTerritory.troops[unit]
      }
      state.armies ||= []
      const id = Number(state.nextArmy || 1)
      state.nextArmy = id + 1
      state.armies.push({ id, owner: req.sup.user, from: origin, to: destination, units: selected, departAt: Date.now(), arriveAt })
      const conflict = await saveActionState(req.sup.room, doc, state, res)
      if (conflict) return
      res.json({ ok: true, message: 'Army #' + id + ' is moving to ' + destination + '.', army: { id, from: origin, to: destination, arriveAt, distanceKm: Math.round(distance) } })
    })
  } catch (error) { console.error('[sup-web] army movement:', error); if (!res.headersSent) actionError(res, 500, 'Could not move army.') }
})

app.get('/api/preferences', requireSession, async (req, res) => {
  res.json({ preferences: { mapLabels: true, compactNumbers: false, notifications: true } })
})

app.put('/api/preferences', requireSession, async (_req, res) => {
  res.status(501).json({ error: 'Preferences storage will be enabled with the player profile migration.' })
})

async function start() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 15000 })
  console.log('[sup-web] MongoDB connected')
  try {
    const stream = Game.watch([], { fullDocument: 'updateLookup' })
    stream.on('change', change => {
      const room = String(change.documentKey?._id || '')
      if (!room) return
      for (const client of liveClients) if (client.room === room) client.res.write('event: campaign\\ndata: {"updated":true}\\n\\n')
    })
    stream.on('error', error => console.error('[sup-web] live update stream:', error.message))
  } catch (error) { console.error('[sup-web] live updates unavailable; browser polling remains enabled:', error.message) }
  app.listen(PORT, '0.0.0.0', () => console.log(`[sup-web] listening on ${PORT}`))
}

start().catch(error => {
  console.error('[sup-web] startup failed:', error)
  process.exit(1)
})

'use strict'

const crypto = require('node:crypto')
const path = require('node:path')
const express = require('express')
const mongoose = require('mongoose')

const app = express()
const PORT = Number(process.env.PORT || 3000)
const MONGODB_URI = process.env.MONGODB_URI
const SESSION_SECRET = process.env.SESSION_SECRET

if (!MONGODB_URI) throw new Error('MONGODB_URI environment variable is required')
if (!SESSION_SECRET || SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters')

app.disable('x-powered-by')
app.use(express.json({ limit: '32kb' }))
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
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { collection: 'sup_web_sessions', versionKey: false })

const Game = mongoose.model('SupGame', gameSchema)
const PairToken = mongoose.model('SupPairToken', tokenSchema)
const WebSession = mongoose.model('SupWebSession', sessionSchema)

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex')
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
    req.sup = { room: session.room, user: session.user }
    next()
  } catch (error) {
    console.error('[sup-web] session error:', error.message)
    res.status(500).json({ error: 'Authentication service unavailable.' })
  }
}

app.get('/healthz', (_req, res) => res.json({ ok: true, service: 'riam-supremacy-web' }))

app.post('/api/pair', async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim()
    if (!/^[A-Za-z0-9_-]{32,100}$/.test(code)) return res.status(400).json({ error: 'Invalid pairing code.' })
    const pair = await PairToken.findOneAndUpdate(
      { hash: sha256(code), usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { new: true }
    ).lean()
    if (!pair) return res.status(400).json({ error: 'Pairing code is invalid or expired. Generate a new one in WhatsApp.' })
    const sessionValue = crypto.randomBytes(36).toString('base64url')
    await WebSession.create({
      hash: sha256(sessionValue),
      room: pair.room,
      user: pair.user,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    })
    res.setHeader('Set-Cookie', sessionCookie(sessionValue))
    res.json({ ok: true })
  } catch (error) {
    console.error('[sup-web] pairing error:', error.message)
    res.status(500).json({ error: 'Could not pair this browser.' })
  }
})

app.post('/api/logout', async (req, res) => {
  const raw = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('sup_session='))?.slice(12)
  if (raw) await WebSession.deleteOne({ hash: sha256(raw) }).catch(() => {})
  res.setHeader('Set-Cookie', 'sup_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0')
  res.json({ ok: true })
})

app.get('/api/me', requireSession, async (req, res) => {
  try {
    const doc = await Game.findById(req.sup.room).lean()
    if (!doc) return res.json({ room: req.sup.room, user: req.sup.user, game: null })
    const state = doc.state || {}
    const player = state.players?.[req.sup.user] || null
    const territories = Object.entries(state.territories || {}).map(([key, t]) => ({
      key, owner: t.owner || null, troops: t.troops || {}, buildings: t.buildings || {}
    }))
    res.json({
      room: req.sup.room,
      user: req.sup.user,
      game: {
        speed: state.speed || 6,
        player,
        players: Object.keys(state.players || {}).length,
        territories,
        armies: (state.armies || []).filter(a => a.owner === req.sup.user),
        alliances: (state.alliances || []).filter(x => x.includes(req.sup.user)),
        wars: (state.wars || []).filter(x => x.includes(req.sup.user))
      }
    })
  } catch (error) {
    console.error('[sup-web] game read error:', error.message)
    res.status(500).json({ error: 'Could not load the game.' })
  }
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
  app.listen(PORT, '0.0.0.0', () => console.log(`[sup-web] listening on ${PORT}`))
}

start().catch(error => {
  console.error('[sup-web] startup failed:', error)
  process.exit(1)
})

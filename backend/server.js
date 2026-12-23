import { randomBytes, timingSafeEqual, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
const derive = promisify(scrypt)
import cors from 'cors'
import 'dotenv/config'
import express from 'express'
import mongoose from 'mongoose'

const app = express()
const port = process.env.PORT || 5000

// Production trusts only a local reverse proxy that authenticates the operator.
const production = process.env.NODE_ENV === "production";
const operatorKey = process.env.OPERATOR_KEY;
const siteOrigin = process.env.SITE_ORIGIN;
if (production && (!operatorKey || !/^[A-Za-z0-9_-]{32,}$/.test(operatorKey) ||
    !siteOrigin?.startsWith("https://") || new URL(siteOrigin).origin !== siteOrigin ||
    !process.env.MONGODB_URI?.trim())) {
  throw new Error("Configure OPERATOR_KEY, HTTPS SITE_ORIGIN and MONGODB_URI before startup.");
}
app.disable("x-powered-by");
const allowedOrigins = new Set(production ? [siteOrigin] :
  [3000, 4173, 5173, 5500, 8000, 8080].flatMap(port =>
    ["localhost", "127.0.0.1"].map(host => 'http://' + host + ':' + port))
);
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Content-Type-Options", "nosniff");
  const origin = req.get("origin");
  if (production && (req.get("x-operator-key") !== operatorKey ||
      (!["GET", "HEAD"].includes(req.method) && origin !== siteOrigin))) {
    return res.status(403).json({ message: "Operator access required." });
  }
  if (!["localhost", "127.0.0.1"].includes(req.hostname) ||
      (origin && !allowedOrigins.has(origin))) {
    return res.status(403).json({ message: "Invalid host or origin." });
  }
  if (["POST", "PUT", "PATCH"].includes(req.method) && !req.is("application/json")) {
    return res.status(415).json({ message: "Send a JSON request." });
  }
  next();
});
app.use(cors({ origin: [...allowedOrigins] }));
app.use(express.json({ limit: "32kb" }));
app.use((err, _req, res, _next) => {
  res.status(err.status === 413 ? 413 : 400).json({ message: "Check JSON format and request size." });
});
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    const body = req.body;
    if (body && ("pin" in body || "idProof" in body)) {
      return res.status(400).json({ message: "Identity credentials cannot be stored." });
    }
    if (!body || Array.isArray(body) || Object.keys(body).length === 0 ||
        Object.entries(body).some(([key, value]) =>
          !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(key) ||
          (value !== null && typeof value === "object") ||
          (typeof value === "string" && value.length > 1024))) {
      return res.status(400).json({ message: "Invalid record fields." });
    }
    if (body.amount !== undefined && (!["string", "number"].includes(typeof body.amount) ||
        !Number.isFinite(Number(body.amount)) || Number(body.amount) <= 0)) {
      return res.status(400).json({ message: "Enter a positive amount." });
    }
  }
  next();
});

const userSchema = new mongoose.Schema({ name: String, email: { type: String, unique: true }, passwordHash: { type: String, required: true, select: false } }, { timestamps: true })
const customerSchema = new mongoose.Schema({ id: { type: String, unique: true }, name: { type: String, required: true }, email: String, phone: String, checkin: Date, gender: String, room: String, address: String }, { timestamps: true })
const roomSchema = new mongoose.Schema({ number: { type: String, unique: true }, type: String, price: Number, status: { type: String, default: 'Available' } }, { timestamps: true })
const bookingSchema = new mongoose.Schema({ customer: String, room: String, checkIn: Date, checkOut: Date, status: { type: String, default: 'Active' } }, { timestamps: true })
const paymentSchema = new mongoose.Schema({ customer: { type: String, required: true }, room: { type: String, required: true }, amount: { type: Number, required: true }, paymentDate: { type: Date, required: true }, status: { type: String, enum: ['Paid', 'Pending'], required: true } }, { timestamps: true })

const User = mongoose.model('User', userSchema)
const Customer = mongoose.model('Customer', customerSchema)
const Room = mongoose.model('Room', roomSchema)
const Booking = mongoose.model('Booking', bookingSchema)
const Payment = mongoose.model('Payment', paymentSchema)

function createCrudApi(path, Model) {
  // Explicitly project schema fields so old database columns cannot enter responses.
  const writable = Object.keys(Model.schema.paths).filter(
    key => !["_id", "__v", "createdAt", "updatedAt"].includes(key)
  )
  const projection = writable.join(" ")
  function fieldsOnly(req, res, next) {
    if (Object.keys(req.body).some(key => !writable.includes(key))) {
      return res.status(400).json({ message: "Unexpected record field." })
    }
    next()
  }
  app.get(path, async (_req, res, next) => { try { res.json(await Model.find().select(projection).sort({ createdAt: -1 })) } catch (error) { next(error) } })
  app.get(`${path}/:id`, async (req, res, next) => { try { const item = await Model.findById(req.params.id).select(projection); item ? res.json(item) : res.status(404).json({ message: 'Record not found' }) } catch (error) { next(error) } })
  app.post(path, fieldsOnly, async (req, res, next) => { try { res.status(201).json(await Model.create(req.body)) } catch (error) { next(error) } })
  app.put(`${path}/:id`, fieldsOnly, async (req, res, next) => { try { const item = await Model.findByIdAndUpdate(req.params.id, req.body, { returnDocument: "after", runValidators: true }).select(projection); item ? res.json(item) : res.status(404).json({ message: 'Record not found' }) } catch (error) { next(error) } })
  app.delete(`${path}/:id`, async (req, res, next) => { try { const item = await Model.findByIdAndDelete(req.params.id); item ? res.status(204).send() : res.status(404).json({ message: 'Record not found' }) } catch (error) { next(error) } })
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))

function credentials(req, res, next) {
  const { email, password } = req.body
  if (typeof email !== 'string' || !/^[^@\s]+@[^@\s]+$/.test(email.trim()) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return res.status(400).json({ message: 'Use a valid email and a 12–128 character password.' })
  }
  req.body.email = email.trim().toLowerCase()
  next()
}

// Standalone credential exercises cannot establish production sessions.
if (production) app.use('/api/auth', (_req, res) => res.sendStatus(404))

app.post('/api/auth/register', credentials, async (req, res, next) => {
  try {
    const { name, email, password } = req.body
    const salt = randomBytes(16).toString('hex')
    const hash = await derive(password, salt, 64)
    const user = await User.create({ name, email, passwordHash: salt + ':' + hash.toString('hex') })
    res.status(201).json({ id: user.id, name: user.name, email: user.email })
  } catch (error) { next(error) }
})
app.post('/api/auth/login', credentials, async (req, res, next) => {
  try {
    const { email, password } = req.body
    const user = await User.findOne({ email }).select('+passwordHash')
    const [salt, encoded] = (user?.passwordHash || ':').split(':')
    const candidate = await derive(password, salt, 64)
    const hash = Buffer.from(encoded || '', 'hex')
    if (!user || hash.length !== candidate.length || !timingSafeEqual(candidate, hash)) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }
    res.json({ message: 'Login successful', user: { id: user.id, email, name: user.name } })
  } catch (error) { next(error) }
})
createCrudApi('/api/customers', Customer)
createCrudApi('/api/rooms', Room)
createCrudApi('/api/bookings', Booking)
createCrudApi('/api/payments', Payment)

app.get('/api/reports/dashboard', async (_req, res, next) => {
  try {
    const [customers, payments] = await Promise.all([Customer.countDocuments(), Payment.find()])
    const totalRevenue = payments.filter(p => p.status === "Paid").reduce((total, payment) => total + payment.amount, 0)
    res.json({ customers, payments: payments.length, totalRevenue, paid: payments.filter(item => item.status === 'Paid').length, pending: payments.filter(item => item.status === 'Pending').length })
  } catch (error) { next(error) }
})

app.use((error, _req, res, _next) => res.status(error.name === 'ValidationError' ? 400 : 500).json({ message: "Unable to process request" }))

mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/hotel_demo")
  .then(() => app.listen(port, "127.0.0.1", () => console.log(`HotelPay API: http://localhost:${port}`)))
  .catch(error => { console.error('MongoDB connection failed'); process.exit(1) })

import cors from 'cors'
import 'dotenv/config'
import express from 'express'
import mongoose from 'mongoose'

const app = express()
const port = process.env.PORT || 5000

app.use(cors())
app.use(express.json())

const userSchema = new mongoose.Schema({ name: String, email: { type: String, unique: true }, password: String }, { timestamps: true })
const customerSchema = new mongoose.Schema({ id: { type: String, unique: true }, pin: String, name: { type: String, required: true }, email: String, phone: String, checkin: Date, gender: String, room: String, idProof: String, address: String }, { timestamps: true })
const roomSchema = new mongoose.Schema({ number: { type: String, unique: true }, type: String, price: Number, status: { type: String, default: 'Available' } }, { timestamps: true })
const bookingSchema = new mongoose.Schema({ customer: String, room: String, checkIn: Date, checkOut: Date, status: { type: String, default: 'Active' } }, { timestamps: true })
const paymentSchema = new mongoose.Schema({ customer: { type: String, required: true }, room: { type: String, required: true }, amount: { type: Number, required: true }, paymentDate: { type: Date, required: true }, status: { type: String, enum: ['Paid', 'Pending'], required: true } }, { timestamps: true })

const User = mongoose.model('User', userSchema)
const Customer = mongoose.model('Customer', customerSchema)
const Room = mongoose.model('Room', roomSchema)
const Booking = mongoose.model('Booking', bookingSchema)
const Payment = mongoose.model('Payment', paymentSchema)

function createCrudApi(path, Model) {
  app.get(path, async (_req, res, next) => { try { res.json(await Model.find().sort({ createdAt: -1 })) } catch (error) { next(error) } })
  app.get(`${path}/:id`, async (req, res, next) => { try { const item = await Model.findById(req.params.id); item ? res.json(item) : res.status(404).json({ message: 'Record not found' }) } catch (error) { next(error) } })
  app.post(path, async (req, res, next) => { try { res.status(201).json(await Model.create(req.body)) } catch (error) { next(error) } })
  app.put(`${path}/:id`, async (req, res, next) => { try { const item = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }); item ? res.json(item) : res.status(404).json({ message: 'Record not found' }) } catch (error) { next(error) } })
  app.delete(`${path}/:id`, async (req, res, next) => { try { const item = await Model.findByIdAndDelete(req.params.id); item ? res.status(204).send() : res.status(404).json({ message: 'Record not found' }) } catch (error) { next(error) } })
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', database: mongoose.connection.name }))
app.post('/api/auth/register', async (req, res, next) => { try { res.status(201).json(await User.create(req.body)) } catch (error) { next(error) } })
app.post('/api/auth/login', async (req, res, next) => { try { const user = await User.findOne({ email: req.body.email, password: req.body.password }); user ? res.json({ message: 'Login successful', user }) : res.status(401).json({ message: 'Invalid email or password' }) } catch (error) { next(error) } })
createCrudApi('/api/customers', Customer)
createCrudApi('/api/rooms', Room)
createCrudApi('/api/bookings', Booking)
createCrudApi('/api/payments', Payment)

app.get('/api/reports/dashboard', async (_req, res, next) => {
  try {
    const [customers, payments] = await Promise.all([Customer.countDocuments(), Payment.find()])
    const totalRevenue = payments.reduce((total, payment) => total + payment.amount, 0)
    res.json({ customers, payments: payments.length, totalRevenue, paid: payments.filter(item => item.status === 'Paid').length, pending: payments.filter(item => item.status === 'Pending').length })
  } catch (error) { next(error) }
})

app.use((error, _req, res, _next) => res.status(error.name === 'ValidationError' ? 400 : 500).json({ message: error.message }))

mongoose.connect(process.env.MONGODB_URI)
  .then(() => app.listen(port, () => console.log(`HotelPay API: http://localhost:${port}`)))
  .catch(error => { console.error('MongoDB connection failed:', error.message); process.exit(1) })

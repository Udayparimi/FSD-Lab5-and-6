import axios from "axios";
import { useEffect, useMemo, useState } from "react";

const PAYMENT_API_URL = "http://localhost:5000/api/payments";
const NAV_ITEMS = [
  "Home",
  "Registration",
  "Payments",
  "Reports",
  "Analytics",
  "About",
];

const createBlankPayment = () => ({
  customer: "",
  room: "",
  amount: "",
  paymentDate: new Date().toISOString().slice(0, 10),
  status: "Paid",
});
const currency = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const readLocalPayments = () => {
  try {
    return JSON.parse(sessionStorage.getItem("hotelpay-payments") || "[]");
  } catch {
    return [];
  }
};
const readLocalCustomers = () => {
  try {
    return JSON.parse(sessionStorage.getItem("hotelpay-customers") || "[]");
  } catch {
    return [];
  }
};

function PaymentPage({ page, setPage, children }) {
  return (
    <div className="min-h-screen bg-[#14110F] text-[#F5E6C8]">
      <nav className="sticky top-0 z-30 border-b border-[#403327] bg-[#1B1714]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <button
            onClick={() => setPage("Home")}
            className="text-2xl font-bold text-[#C8A96A]"
          >
            HotelPay
          </button>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium sm:text-base">
            {NAV_ITEMS.map((name) => (
              <button
                key={name}
                onClick={() => setPage(name)}
                className={
                  page === name ? "text-[#C8A96A]" : "hover:text-[#C8A96A]"
                }
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </nav>
      {children}
      <footer className="border-t border-[#403327] py-8 text-center text-sm text-gray-500">
        © 2026 Hotel Payment Tracker | React + Axios + Tailwind
      </footer>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState("Home");
  const [payments, setPayments] = useState(readLocalPayments);
  const [customers, setCustomers] = useState(readLocalCustomers);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(createBlankPayment);
  const [editingId, setEditingId] = useState(null);
  const [apiMessage, setApiMessage] = useState("Loading payments…");

  useEffect(() => {
    let alive = true;
    async function fetchPayments() {
      try {
        const { data } = await axios.get(PAYMENT_API_URL, { timeout: 1500 });
        if (alive && Array.isArray(data)) setPayments(data);
        if (alive) setApiMessage("API connected");
      } catch {
        if (alive) setApiMessage("API offline · Changes stay in this tab");
      }
    }
    fetchPayments();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    sessionStorage.setItem("hotelpay-payments", JSON.stringify(payments));
  }, [payments]);
  useEffect(() => {
    sessionStorage.setItem("hotelpay-customers", JSON.stringify(customers));
  }, [customers]);
  const shown = useMemo(
    () =>
      payments.filter(
        (p) =>
          (filter === "All" || p.status === filter) &&
          p.customer.toLowerCase().includes(search.toLowerCase()),
      ),
    [payments, filter, search],
  );
  const revenue = payments.filter(p => p.status === "Paid").reduce((sum, p) => sum + Number(p.amount), 0);
  const paid = payments.filter((p) => p.status === "Paid").length;
  const pending = payments.filter((p) => p.status === "Pending").length;

  const paymentSummary = { revenue, paid, pending, payments };
  function openAdd() {
    setEditingId(null);
    setForm(createBlankPayment());
    setModal(true);
  }
  function edit(payment) {
    setEditingId(payment._id);
    setForm({
      ...payment,
      paymentDate: String(payment.paymentDate).slice(0, 10),
    });
    setModal(true);
  }
  async function save(event) {
    event.preventDefault();
    if (!form.customer || !form.room || !form.amount || !form.paymentDate)
      return;
    if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0) {
      window.alert("Enter a positive amount.");
      return;
    }
    const { customer, room, amount, paymentDate, status } = form;
    const payload = { customer, room, amount: Number(amount), paymentDate, status };
    try {
      if (editingId) {
        const { data } = await axios.put(
          `${PAYMENT_API_URL}/${editingId}`,
          payload,
        );
        setPayments((items) =>
          items.map((p) => (p._id === editingId ? data : p)),
        );
      } else {
        const { data } = await axios.post(PAYMENT_API_URL, payload);
        setPayments((items) => [data, ...items]);
      }
      setApiMessage("API connected");
    } catch (error) {
      if (error.response || apiMessage === "API connected") {
        window.alert("Payment could not be saved. Check the details and the API.");
        return;
      }
      setApiMessage("API offline · Changes stay in this tab");
      setPayments((items) =>
        editingId
          ? items.map((p) =>
              p._id === editingId ? { ...payload, _id: editingId } : p,
            )
          : [{ ...payload, _id: String(Date.now()) }, ...items],
      );
    }
    setModal(false);
  }
  async function remove(id) {
    if (!window.confirm("Delete this payment?")) return;
    try {
      await axios.delete(`${PAYMENT_API_URL}/${id}`);
    } catch (error) {
      if (error.response || apiMessage === "API connected") {
        window.alert("Payment could not be deleted.");
        return;
      }
      setApiMessage("API offline · Changes stay in this tab");
    }
    setPayments((items) => items.filter((p) => p._id !== id));
  }
  function renderPage() {
    if (page === "Home") return <Home go={setPage} />;
    if (page === "Registration") {
      return <Registration customers={customers} setCustomers={setCustomers} />;
    }
    if (page === "Payments") {
      return (
        <Payments
          apiMessage={apiMessage}
          revenue={revenue}
          paid={paid}
          pending={pending}
          shown={shown}
          search={search}
          setSearch={setSearch}
          filter={filter}
          setFilter={setFilter}
          openAdd={openAdd}
          edit={edit}
          remove={remove}
        />
      );
    }
    if (page === "Reports") return <Reports {...paymentSummary} />;
    if (page === "Analytics") return <Analytics {...paymentSummary} />;
    if (page === "About") return <About />;
    return null;
  }

  return (
    <PaymentPage page={page} setPage={setPage}>
      {renderPage()}
      {modal && (
        <Modal
          {...{
            form,
            setForm,
            editingId,
            save,
            customers,
            close: () => setModal(false),
          }}
        />
      )}
    </PaymentPage>
  );
}

function Home({ go }) {
  return (
    <main className="mx-auto max-w-7xl px-6 py-20">
      <section className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <p className="mb-4 text-sm font-semibold uppercase tracking-[.25em] text-[#C8A96A]">
            Hospitality, simplified
          </p>
          <h1 className="text-5xl font-bold leading-tight sm:text-6xl">
            Hotel Payment <span className="text-[#C8A96A]">Tracker</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-gray-400">
            A modern dashboard to manage hotel payments, customer information,
            revenue reports and booking analytics in one place.
          </p>
          <div className="mt-10 flex flex-wrap gap-5">
            <button
              onClick={() => go("Payments")}
              className="rounded-xl bg-[#C8A96A] px-7 py-4 font-semibold text-black"
            >
              Manage Payments
            </button>
            <button
              onClick={() => go("Reports")}
              className="rounded-xl border border-[#C8A96A] px-7 py-4"
            >
              View Reports
            </button>
          </div>
        </div>
        <div className="rounded-3xl border border-[#403327] bg-gradient-to-br from-[#3e3024] via-[#221D19] to-[#14110F] p-8 shadow-2xl">
          <div className="rounded-2xl border border-[#6b573e] bg-black/20 p-7">
            <p className="text-[#C8A96A]">✦ HOTELPAY RESORT</p>
            <p className="mt-16 text-3xl font-semibold">
              Every stay,
              <br />
              properly accounted for.
            </p>
            <p className="mt-5 text-gray-400">
              Payment visibility designed for a calmer front desk.
            </p>
          </div>
        </div>
      </section>
      <section className="mt-24 grid gap-8 md:grid-cols-3">
        {[
          [
            "▣",
            "Payment Tracking",
            "Track hotel payments, invoices and customer transactions efficiently.",
          ],
          [
            "▥",
            "Revenue Reports",
            "Analyze monthly revenue and payment statistics through a clean dashboard.",
          ],
          [
            "⌂",
            "Hotel Analytics",
            "View occupancy, bookings and operational insights with interactive dashboards.",
          ],
        ].map(([i, t, d]) => (
          <div
            key={t}
            className="rounded-2xl border border-[#403327] bg-[#221D19] p-8"
          >
            <div className="text-4xl text-[#C8A96A]">{i}</div>
            <h3 className="mt-6 text-2xl font-semibold">{t}</h3>
            <p className="mt-4 leading-7 text-gray-400">{d}</p>
          </div>
        ))}
      </section>
    </main>
  );
}

function Payments({
  apiMessage,
  revenue,
  paid,
  pending,
  shown,
  search,
  setSearch,
  filter,
  setFilter,
  openAdd,
  edit,
  remove,
}) {
  return (
    <main className="mx-auto max-w-7xl px-6 py-14">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-5">
        <div>
          <h1 className="text-4xl font-bold">Payment Dashboard</h1>
          <p className="mt-2 text-gray-400">
            Manage hotel payment records{" "}
            <span className="ml-2 rounded-full border border-[#403327] px-2 py-1 text-xs text-[#C8A96A]">
              {apiMessage}
            </span>
          </p>
        </div>
        <button
          onClick={openAdd}
          className="rounded-xl bg-[#C8A96A] px-6 py-3 font-semibold text-black"
        >
          ＋ Add Payment
        </button>
      </div>
      <section className="mb-12 grid gap-8 md:grid-cols-3">
        <Card icon="◉" title="Total Revenue" value={currency(revenue)} />
        <Card icon="✓" title="Paid" value={paid} green />
        <Card icon="◷" title="Pending" value={pending} yellow />
      </section>
      <div className="mb-8 space-y-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Customer..."
          className="w-full rounded-xl border border-[#403327] bg-[#221D19] px-5 py-4 outline-none focus:border-[#C8A96A]"
        />
        <div className="flex gap-3">
          {["All", "Paid", "Pending"].map((x) => (
            <button
              key={x}
              onClick={() => setFilter(x)}
              className={`rounded-xl px-6 py-2 font-semibold ${filter === x ? (x === "Pending" ? "bg-yellow-600" : x === "Paid" ? "bg-green-600" : "bg-[#C8A96A] text-black") : "border border-[#403327]"}`}
            >
              {x}
            </button>
          ))}
        </div>
      </div>
      <PaymentSummary rows={shown} />
        <div className="overflow-x-auto rounded-2xl border border-[#403327]">
        <table className="w-full min-w-[700px]">
          <thead className="bg-[#221D19]">
            <tr>
              {["Customer", "Room", "Amount", "Date", "Status"].map((h) => (
                <th key={h} className="p-5 text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.length ? (
              shown.map((p) => (
                <tr key={p._id} className="border-t border-[#403327]">
                  <td className="p-5 font-medium">{p.customer}</td>
                  <td className="p-5">{p.room}</td>
                  <td className="p-5">{currency(p.amount)}</td>
                  <td className="p-5 text-gray-400">
                    {String(p.paymentDate).slice(0, 10)}
                  </td>
                  <td className="p-5">
                    <span
                      className={`rounded-full px-4 py-1 ${p.status === "Paid" ? "bg-green-600" : "bg-yellow-600 text-black"}`}
                    >
                      {p.status}
                    </span>
                    <button
                      onClick={() => edit(p)}
                      className="ml-3 text-sm text-[#C8A96A]"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => remove(p._id)}
                      className="ml-3 text-sm text-red-400"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="p-8 text-center text-gray-400">
                  No payments found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function Card({ icon, title, value, green, yellow }) {
  return (
    <div className="rounded-2xl border border-[#403327] bg-[#221D19] p-8">
      <span
        className={`text-3xl ${green ? "text-green-400" : yellow ? "text-yellow-400" : "text-[#C8A96A]"}`}
      >
        {icon}
      </span>
      <h2 className="mt-6 text-gray-400">{title}</h2>
      <p className="mt-3 text-4xl font-bold">{value}</p>
    </div>
  );
}

function Modal({ form, setForm, editingId, save, customers, close }) {
  const field = (key, label, type = "text") => (
    <label className="block">
      {label}
      <input
        required
        type={type}
        min={type === "number" ? "1" : undefined}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className="mt-2 w-full rounded-xl border border-[#403327] bg-[#14110F] px-5 py-4 outline-none focus:border-[#C8A96A]"
      />
    </label>
  );
  return (
    <div
      onMouseDown={(e) => e.target === e.currentTarget && close()}
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <form
        onSubmit={save}
        className="w-full max-w-xl rounded-2xl border border-[#403327] bg-[#221D19] p-8"
      >
        <div className="mb-8 flex items-center justify-between">
          <h2 className="text-3xl font-bold">
            {editingId ? "Edit Payment" : "Add Payment"}
          </h2>
          <button type="button" onClick={close} className="text-2xl">
            ×
          </button>
        </div>
        <div className="space-y-5">
          <label className="block">
            Registered Customer
            <select
              required
              value={form.customer}
              onChange={(e) => setForm({ ...form, customer: e.target.value })}
              className="mt-2 w-full rounded-xl border border-[#403327] bg-[#14110F] px-5 py-4 outline-none focus:border-[#C8A96A]"
            >
              <option value="">
                {customers.length
                  ? "Select a registered customer"
                  : "No registered customers yet"}
              </option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.name}>
                  {customer.name} · {customer.room}
                </option>
              ))}
            </select>
          </label>
          {customers.length === 0 && (
            <p className="-mt-2 text-sm text-yellow-400">
              Register a customer first on the Registration page.
            </p>
          )}
          {field("room", "Room Number", "number")}{" "}
          {field("amount", "Amount", "number")}{" "}
          {field("paymentDate", "Payment Date", "date")}
          <label className="block">
            Status
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="mt-2 w-full rounded-xl border border-[#403327] bg-[#14110F] px-5 py-4 outline-none focus:border-[#C8A96A]"
            >
              <option>Paid</option>
              <option>Pending</option>
            </select>
          </label>
        </div>
        <div className="mt-8 flex justify-end gap-4">
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-[#C8A96A] px-6 py-3"
          >
            Cancel
          </button>
          <button
            disabled={!customers.length}
            className="rounded-xl bg-[#C8A96A] px-6 py-3 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {editingId ? "Update Payment" : "Add Payment"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Registration({ customers, setCustomers }) {
  const empty = {
    name: "",
    email: "",
    phone: "",
    checkin: "",
    gender: "",
    room: "",
    address: "",
  };
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const update = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const input = (key, label, type = "text") => (
    <label className="block">
      {label}
      <input
        required
        type={type}
        value={form[key]}
        onChange={(e) => update(key, e.target.value)}
        className="mt-2 w-full rounded-xl border border-[#403327] bg-[#14110F] px-4 py-3 outline-none focus:border-[#C8A96A]"
      />
    </label>
  );
  function submit(event) {
    event.preventDefault();
    const item = {
      ...form,
      id: editingId || `HP-${String(Date.now()).slice(-6)}`,

    };
    const next = editingId
      ? customers.map((c) => (c.id === editingId ? item : c))
      : [item, ...customers];
    setCustomers(next);
    setForm(empty);
    setEditingId(null);
  }
  function edit(customer) {
    setForm(customer);
    setEditingId(customer.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function remove(id) {
    setCustomers(customers.filter((c) => c.id !== id));
  }
  return (
    <main className="mx-auto max-w-6xl px-6 py-14">
      <h1 className="mb-10 text-4xl font-bold text-[#C8A96A]">
        {editingId ? "Edit Customer" : "Customer Registration"}
      </h1>
      <form
        onSubmit={submit}
        className="rounded-2xl border border-[#403327] bg-[#221D19] p-8"
      >
        <div className="grid gap-6 md:grid-cols-2">
          {input("name", "Customer Name")}
          {input("email", "Email Address", "email")}
          {input("phone", "Mobile Number", "tel")}
          {input("checkin", "Check-in Date", "date")}
          <fieldset>
            <legend className="mb-3">Gender</legend>
            <div className="flex gap-5">
              {["Male", "Female", "Other"].map((option) => (
                <label key={option} className="flex items-center gap-2">
                  <input
                    required
                    name="gender"
                    type="radio"
                    checked={form.gender === option}
                    onChange={() => update("gender", option)}
                  />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            Room Type
            <select
              required
              value={form.room}
              onChange={(e) => update("room", e.target.value)}
              className="mt-2 w-full rounded-xl border border-[#403327] bg-[#14110F] px-4 py-3 outline-none focus:border-[#C8A96A]"
            >
              <option value="">Select Room</option>
              <option>Standard</option>
              <option>Deluxe</option>
              <option>Suite</option>
            </select>
          </label>
          <label className="block md:col-span-2">
            Residential Address
            <textarea
              required
              rows="4"
              value={form.address}
              onChange={(e) => update("address", e.target.value)}
              className="mt-2 w-full rounded-xl border border-[#403327] bg-[#14110F] px-4 py-3 outline-none focus:border-[#C8A96A]"
            />
          </label>
        </div>
        <div className="mt-8 flex gap-4">
          <button className="rounded-xl bg-[#C8A96A] px-8 py-3 font-semibold text-black">
            {editingId ? "Update Customer" : "Register Customer"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setForm(empty);
                setEditingId(null);
              }}
              className="rounded-xl border border-[#C8A96A] px-6 py-3"
            >
              Cancel
            </button>
          )}
        </div>
      </form>
      <section className="mt-16">
        <h2 className="mb-6 text-3xl font-bold text-[#C8A96A]">
          Registered Customers
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-[#403327]">
          <table className="w-full min-w-[760px]">
            <thead className="bg-[#221D19]">
              <tr>
                {[
                  "Customer ID",
                  "Customer Name",
                  "Room Type",
                  "Check-in Date",
                  "Actions",
                ].map((h) => (
                  <th key={h} className="px-6 py-4 text-center">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {customers.length ? (
                customers.map((customer) => (
                  <tr
                    key={customer.id}
                    className="border-t border-[#403327] text-center"
                  >
                    <td className="px-6 py-4">{customer.id}</td>
                    <td className="px-6 py-4">{customer.name}</td>
                    <td className="px-6 py-4">{customer.room}</td>
                    <td className="px-6 py-4">{customer.checkin}</td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => edit(customer)}
                        className="mr-3 text-[#C8A96A]"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => remove(customer.id)}
                        className="text-red-400"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-gray-400">
                    No customers registered yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
function Reports({ revenue, paid, pending, payments }) {
  return (
    <main className="mx-auto max-w-7xl px-6 py-14">
      <h1 className="text-4xl font-bold">Revenue Reports</h1>
      <p className="mt-2 text-gray-400">
        A clear view of hotel payment performance.
      </p>
      <section className="mt-10 grid gap-6 md:grid-cols-4">
        <Card title="Total Revenue" value={currency(revenue)} />
        <Card
          title="Customers"
          value={new Set(payments.map((p) => p.customer)).size}
        />
        <Card title="Paid" value={paid} green />
        <Card title="Pending" value={pending} yellow />
      </section>
      <div className="mt-10 rounded-2xl border border-[#403327] bg-[#221D19] p-8">
        <h2 className="text-2xl font-semibold">Payment status</h2>
        <div className="mt-7 space-y-5">
          <Progress
            title="Paid"
            value={paid}
            total={payments.length}
            color="bg-green-500"
          />
          <Progress
            title="Pending"
            value={pending}
            total={payments.length}
            color="bg-yellow-500"
          />
        </div>
      </div>
    </main>
  );
}
function Progress({ title, value, total, color }) {
  const percent = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-2 flex justify-between text-sm">
        <span>{title}</span>
        <span>{percent}%</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-[#14110F]">
        <div className={`h-full ${color}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
function Analytics({ revenue, paid, pending, payments }) {
  return (
    <main className="mx-auto max-w-7xl px-6 py-14">
      <h1 className="text-4xl font-bold">Hotel Analytics</h1>
      <p className="mt-2 text-gray-400">
        Payment activity from your current records.
      </p>
      <section className="mt-10 grid gap-6 md:grid-cols-4">
        <Card title="Paid" value={paid} green />
        <Card title="Pending" value={pending} yellow />
        <Card title="Revenue" value={currency(revenue)} />
        <Card title="Guests" value={payments.length} />
      </section>
      <div className="mt-10 rounded-2xl border border-[#403327] bg-[#221D19] p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold">Recent Payment Activity</h2>
            <p className="mt-1 text-sm text-gray-400">
              The latest payment records entered at the front desk.
            </p>
          </div>
          <span className="rounded-full border border-[#403327] px-3 py-1 text-sm text-[#C8A96A]">
            {payments.length} records
          </span>
        </div>
        <div className="mt-7 overflow-x-auto">
          <table className="w-full min-w-[620px]">
            <thead className="border-b border-[#403327] text-left text-sm text-gray-400">
              <tr>
                {["Guest", "Room", "Amount", "Date", "Status"].map((header) => (
                  <th key={header} className="pb-4 font-medium">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {payments.length ? (
                payments.slice(0, 6).map((payment) => (
                  <tr
                    key={payment._id}
                    className="border-b border-[#403327] last:border-0"
                  >
                    <td className="py-5 font-medium">{payment.customer}</td>
                    <td className="py-5">{payment.room}</td>
                    <td className="py-5 text-[#C8A96A]">
                      {currency(payment.amount)}
                    </td>
                    <td className="py-5 text-gray-400">
                      {String(payment.paymentDate).slice(0, 10)}
                    </td>
                    <td className="py-5">
                      <span
                        className={`rounded-full px-3 py-1 text-sm ${payment.status === "Paid" ? "bg-green-600" : "bg-yellow-600 text-black"}`}
                      >
                        {payment.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="py-10 text-center text-gray-400">
                    No payment activity yet. Add a payment to see it here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
function About() {
  return (
    <main className="mx-auto max-w-7xl px-6 py-14">
      <section className="overflow-hidden rounded-3xl border border-[#403327] bg-[#221D19]">
        <div className="grid lg:grid-cols-[1.15fr_.85fr]">
          <div className="p-8 sm:p-12">
            <p className="text-sm font-semibold uppercase tracking-[.25em] text-[#C8A96A]">
              About HotelPay
            </p>
            <h1 className="mt-5 max-w-2xl text-4xl font-bold leading-tight sm:text-6xl">
              A calmer, more confident{" "}
              <span className="text-[#C8A96A]">front desk.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-gray-400">
              HotelPay brings customer registration, payment tracking, reports,
              and analytics into one focused hotel-management workspace.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              {[
                "React + Vite",
                "Tailwind CSS",
                "Axios API",
                "Responsive UI",
              ].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-[#5e4b35] bg-[#14110F] px-4 py-2 text-sm text-[#E5C98F]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
          <div className="flex min-h-64 flex-col justify-end bg-gradient-to-br from-[#5c472e] via-[#2d241b] to-[#14110F] p-8 sm:p-12">
            <span className="text-5xl text-[#C8A96A]">✦</span>
            <p className="mt-6 text-2xl font-semibold leading-snug">
              Every guest interaction, clearly accounted for.
            </p>
            <p className="mt-3 text-sm leading-6 text-gray-400">
              Designed for the people who keep hospitality moving.
            </p>
          </div>
        </div>
      </section>
      <section className="mt-16 grid gap-6 md:grid-cols-3">
        {[
          [
            "01",
            "Register with clarity",
            "Capture complete guest details, room preferences, identification, and check-in information in one guided form.",
          ],
          [
            "02",
            "Record with confidence",
            "Connect a registered customer to a payment record, then manage paid and pending transactions easily.",
          ],
          [
            "03",
            "Understand at a glance",
            "Use live summaries, reports, and recent activity to understand hotel payment performance.",
          ],
        ].map(([number, title, text]) => (
          <article
            key={number}
            className="rounded-2xl border border-[#403327] bg-[#221D19] p-7"
          >
            <span className="text-sm font-bold tracking-widest text-[#C8A96A]">
              {number}
            </span>
            <h2 className="mt-5 text-2xl font-semibold">{title}</h2>
            <p className="mt-4 leading-7 text-gray-400">{text}</p>
          </article>
        ))}
      </section>
      <section className="mt-16 rounded-3xl border border-[#403327] bg-[#1B1714] p-8 sm:p-10">
        <div className="grid gap-8 md:grid-cols-[1fr_1.5fr]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[.2em] text-[#C8A96A]">
              Project purpose
            </p>
            <h2 className="mt-3 text-3xl font-bold">
              Built as a modern React demonstration.
            </h2>
          </div>
          <p className="leading-8 text-gray-400">
            This project demonstrates React components, controlled forms,
            `useState`, `useEffect`, Axios-based REST API integration, local
            browser storage, and CRUD operations. It is styled with Tailwind CSS
            and preserves HotelPay’s original dark-and-gold hospitality
            identity.
          </p>
        </div>
      </section>
    </main>
  );
}

function PaymentSummary({ rows }) {
  const totals = { Paid: [0, 0], Pending: [0, 0] };
  for (const row of rows) {
    if (!Object.hasOwn(totals, row.status)) continue;
    const cents = Math.round(Number(row.amount) * 100);
    if (!Number.isSafeInteger(cents)) continue;
    totals[row.status][0]++;
    totals[row.status][1] += cents;
  }
  const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
  function download() {
    const lines = Object.entries(totals).map(([status, [count, cents]]) =>
      [status, count, (cents / 100).toFixed(2)].join(","));
    const url = URL.createObjectURL(new Blob(["Status,Records,INR\r\n" + lines.join("\r\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "payment-totals.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section aria-label="Filtered totals" style={{display:"flex", flexWrap:"wrap", gap:16,
      padding:18, margin:"16px 0", borderRadius:14, background:"#163537", color:"#f3fffc", alignItems:"center"}}>
      <span role="status">{rows.length} records · Collected {currency.format(totals.Paid[1] / 100)}
        {" · "}Pending {currency.format(totals.Pending[1] / 100)}</span>
      <button type="button" onClick={download} disabled={!rows.length}
        style={{marginLeft:"auto", background:"#c5eadb", color:"#15342f", borderRadius:8,
          padding:"9px 15px", fontWeight:600, cursor:rows.length ? "pointer" : "default"}}>
        Download totals
      </button>
    </section>
  );
}

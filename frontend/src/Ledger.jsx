import { useState } from "react";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const money = paise => currency.format(paise / 100);
const amount = row => Math.round(Number(row.amount) * 100);
const day = row => String(row.paymentDate || "").slice(0, 10);
function label(value) {
  const stamp = Date.parse(value);
  if (!Number.isFinite(stamp)) return "Undated";
  return new Date(stamp).toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
}

export default function Ledger({ payments, add, edit, remove, state, retry, note }) {
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("All");
  const [date, setDate] = useState("");
  const [order, setOrder] = useState("recent");
  const sorted = payments.filter(p => (status === "All" || status === p.status)
    && (!date || day(p) === date)
    && [p.customer, p.room].some(value => String(value ?? "").toLowerCase().includes(term.trim().toLowerCase()))
  ).sort((a,b) => order === "amount" ? amount(b) - amount(a)
    : order === "guest" ? String(a.customer).localeCompare(String(b.customer))
    : day(b).localeCompare(day(a)));
  const sum = key => sorted.reduce((total, row) => total + (row.status === key ? amount(row) : 0), 0);
  const paid = sum("Paid"), pending = sum("Pending");
  const grouped = new Map();
  for (const row of sorted) {
    const key = day(row);
    if (!key || !Number.isFinite(Date.parse(key))) continue;
    const group = grouped.get(key) || { Paid:0, Pending:0 };
    group[row.status] += amount(row);
    grouped.set(key, group);
  }
  const trend = [...grouped].sort(([a],[b]) => a.localeCompare(b)).slice(-7);
  const peak = Math.max(1, ...trend.map(([,r]) => r.Paid + r.Pending));
  const reset = () => {setTerm(""); setDate(""); setStatus("All"); setOrder("recent");};
  const exportTotals = () => {
    const csv = ["Status,Count,INR", ...["Paid","Pending"].map(key =>
      [key,sorted.filter(row => row.status === key).length,(sum(key)/100).toFixed(2)].join(","))].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], {type:"text/csv"}));
    link.download = "payment-summary.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <section className="folio-ledger">
      <div className="ledger-head">
        <div><small>FRONT DESK &nbsp; / &nbsp; LOCAL DEMO</small><h1>Guest payments</h1></div>
        <button className="create" onClick={add}>＋ Add payment</button>
      </div>
      {note && <p role="status">{note}</p>}
      {state === "loading" ? <p role="status">Updating the ledger…</p> :
       state === "error" ? <div role="alert">Payments could not load. Check the local API. <button onClick={retry}>Try again</button></div> : <>
        <div className="balances" aria-live="polite">
          <div><span>Collected</span><strong>{money(paid)}</strong><small>{sorted.filter(p=>p.status === "Paid").length} settled</small></div>
          <button onClick={() => setStatus(status === "Pending" ? "All" : "Pending")} aria-pressed={status==="Pending"}>
            <span>Pending</span><strong>{money(pending)}</strong><small>{status === "Pending" ? "Show all statuses" : "Review outstanding →"}</small>
          </button>
          <div><span>Total billed</span><strong>{money(paid + pending)}</strong><small>{sorted.length} matching records</small></div>
        </div>
        {trend.length > 1 && <div className="ledger-chart">
          <div><b>Daily billing</b><small>Last {trend.length} dates with activity · Select a day to filter</small></div>
          <div className="bars">{trend.map(([key, item]) =>
            <button key={key} onClick={() => setDate(key)}
              aria-label={label(key) + ", billed " + money(item.Paid + item.Pending)}
              title={label(key) + " · " + money(item.Paid + item.Pending)}>
              <i style={{height: Math.max(2, 50 * (item.Paid + item.Pending) / peak)}}/>
              <small>{label(key).split(" ").slice(0,2).join(" ")}</small>
            </button>)}</div>
        </div>}
        <div className="ledger-filter">
          <input type="search" aria-label="Search guest or room" placeholder="Guest or room" value={term} onChange={e=>setTerm(e.target.value)}/>
          <select aria-label="Payment status" value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="All">All statuses</option><option>Paid</option><option>Pending</option>
          </select>
          <input type="date" aria-label="Payment date" value={date} onChange={e=>setDate(e.target.value)}/>
          <select aria-label="Sort payments" value={order} onChange={e=>setOrder(e.target.value)}>
            <option value="recent">Latest first</option><option value="amount">Largest first</option><option value="guest">Guest A–Z</option>
          </select>
          <button onClick={reset}>Reset</button>
        </div>
        <div className="ledger-title"><h2>Transactions</h2><button disabled={!sorted.length} onClick={exportTotals}>Export totals ↓</button></div>
        {!sorted.length ? <div className="ledger-empty" role="status">
          <svg width="64" height="52" viewBox="0 0 64 52" fill="none" aria-hidden="true">
            <rect x="5" y="10" width="48" height="32" rx="6" stroke="currentColor" strokeWidth="2"/>
            <path d="M5 20h48M14 33h12" stroke="currentColor" strokeWidth="3"/>
            <circle cx="50" cy="37" r="12" fill="#c5e5df"/><path d="M44 37h12m-6-6v12" stroke="currentColor" strokeWidth="2"/>
          </svg>
          <b>{payments.length ? "No payments match these filters" : "Your ledger is empty"}</b>
          <button onClick={payments.length ? reset : add}>{payments.length ? "Clear filters" : "Add the first payment"}</button>
        </div> : <table><thead><tr><th>Guest / room</th><th>Payment date</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{sorted.map(p => <tr key={p._id}>
            <td><b>{p.customer}</b><small>Room {p.room}</small></td>
            <td>{label(day(p))}</td><td className="amt">{money(amount(p))}</td>
            <td><span className={"mark " + p.status}>{p.status}</span></td>
            <td><button aria-label={"Edit " + p.customer} onClick={() => edit(p)}>Edit</button>
              <button aria-label={"Delete " + p.customer} onClick={() => remove(p._id)}>Delete</button></td>
          </tr>)}</tbody></table>}
      </>}
    </section>
  );
}

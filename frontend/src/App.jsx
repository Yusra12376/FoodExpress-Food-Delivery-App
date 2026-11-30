import { useState, useEffect } from "react";

const FEE = 2.5;
const money = (n) => "$" + n.toFixed(2);

async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

export default function App() {
  const [page, setPage] = useState("menu");
  const [menu, setMenu] = useState([]);
  const [cart, setCart] = useState({}); // { itemId: qty }
  const [auth, setAuth] = useState(() => JSON.parse(localStorage.getItem("auth") || "null"));
  const [notice, setNotice] = useState("");

  useEffect(() => { api("/menu").then(setMenu).catch((e) => setNotice(e.message)); }, []);

  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const lines = menu.filter((m) => cart[m.id]).map((m) => ({ ...m, qty: cart[m.id] }));
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const change = (id, d) => setCart((c) => {
    const q = (c[id] || 0) + d, next = { ...c };
    q > 0 ? (next[id] = q) : delete next[id];
    return next;
  });
  const login = (data) => { setAuth(data); localStorage.setItem("auth", JSON.stringify(data)); setPage(count ? "checkout" : "menu"); };
  const logout = () => { setAuth(null); localStorage.removeItem("auth"); setPage("menu"); };

  return (
    <>
      <header className="bar">
        <h1 onClick={() => setPage("menu")}>FoodExpress</h1>
        <nav>
          <button onClick={() => setPage("menu")}>Menu</button>
          {auth && <button onClick={() => setPage("orders")}>My orders</button>}
          <button onClick={() => setPage("cart")}>Cart ({count})</button>
          {auth ? <button onClick={logout}>Log out ({auth.user.name.split(" ")[0]})</button>
                : <button className="solid" onClick={() => setPage("login")}>Log in</button>}
        </nav>
      </header>
      <main>
        {notice && <p className="error">{notice}</p>}
        {page === "menu" && <Menu menu={menu} cart={cart} change={change} />}
        {page === "cart" && <Cart lines={lines} subtotal={subtotal} change={change}
          next={() => setPage(auth ? "checkout" : "login")} back={() => setPage("menu")} />}
        {page === "login" && <Login onDone={login} />}
        {page === "checkout" && auth && <Checkout lines={lines} subtotal={subtotal} token={auth.token}
          onDone={() => { setCart({}); setPage("orders"); }} />}
        {page === "orders" && auth && <Orders token={auth.token} />}
      </main>
    </>
  );
}

function Menu({ menu, cart, change }) {
  const [cat, setCat] = useState("All");
  const cats = ["All", ...new Set(menu.map((m) => m.category))];
  return (
    <>
      <section className="hero"><h2>Hot food, at your door in 30 minutes.</h2><p>Pick what you like. We cook it and bring it.</p></section>
      <div className="chips">{cats.map((c) => <button key={c} className={c === cat ? "on" : ""} onClick={() => setCat(c)}>{c}</button>)}</div>
      <div className="grid">
        {menu.filter((m) => cat === "All" || m.category === cat).map((m) => (
          <article className="dish" key={m.id}>
            <div className="emoji">{m.emoji}</div>
            <h3>{m.name}</h3><p>{m.description}</p>
            <div className="row"><strong>{money(m.price)}</strong>
              {cart[m.id] ? <Qty q={cart[m.id]} change={(d) => change(m.id, d)} />
                          : <button className="solid" onClick={() => change(m.id, 1)}>Add</button>}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

const Qty = ({ q, change }) => (
  <span className="qty"><button onClick={() => change(-1)}>−</button>{q}<button onClick={() => change(1)}>+</button></span>
);

function Cart({ lines, subtotal, change, next, back }) {
  if (!lines.length) return <div className="panel"><h2>Your cart is empty</h2><button className="solid" onClick={back}>Browse the menu</button></div>;
  return (
    <div className="panel">
      <h2>Your cart</h2>
      {lines.map((l) => <div className="row line" key={l.id}><span>{l.emoji} {l.name}</span><Qty q={l.qty} change={(d) => change(l.id, d)} /><b>{money(l.price * l.qty)}</b></div>)}
      <Totals subtotal={subtotal} />
      <button className="solid wide" onClick={next}>Go to checkout</button>
    </div>
  );
}

const Totals = ({ subtotal }) => (
  <div className="totals">
    <div className="row"><span>Subtotal</span><span>{money(subtotal)}</span></div>
    <div className="row"><span>Delivery</span><span>{money(FEE)}</span></div>
    <div className="row big"><span>Total</span><span>{money(subtotal + FEE)}</span></div>
  </div>
);

function Login({ onDone }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    try { onDone(await api("/" + mode, { method: "POST", body: f })); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="panel narrow" onSubmit={submit}>
      <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
      {mode === "register" && <input placeholder="Full name" value={f.name} onChange={set("name")} required />}
      <input type="email" placeholder="Email" value={f.email} onChange={set("email")} required />
      <input type="password" placeholder="Password (6+ characters)" value={f.password} onChange={set("password")} required />
      {err && <p className="error">{err}</p>}
      <button className="solid wide">{mode === "login" ? "Log in" : "Sign up"}</button>
      <p className="swap">{mode === "login" ? "New here?" : "Already have an account?"}{" "}
        <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "login" ? "register" : "login"); }}>{mode === "login" ? "Create an account" : "Log in"}</a></p>
    </form>
  );
}

function Checkout({ lines, subtotal, token, onDone }) {
  const [f, setF] = useState({ address: "", phone: "", payment: "cash" });
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    try {
      await api("/orders", { method: "POST", token, body: { ...f, items: lines.map((l) => ({ id: l.id, qty: l.qty })) } });
      onDone();
    } catch (x) { setErr(x.message); }
  };
  if (!lines.length) return <div className="panel"><h2>Your cart is empty</h2></div>;
  return (
    <form className="panel narrow" onSubmit={submit}>
      <h2>Checkout</h2>
      <input placeholder="Delivery address" value={f.address} onChange={set("address")} required />
      <input placeholder="Phone number" value={f.phone} onChange={set("phone")} required />
      <select value={f.payment} onChange={set("payment")}><option value="cash">Cash on delivery</option><option value="card">Card on delivery</option></select>
      <Totals subtotal={subtotal} />
      {err && <p className="error">{err}</p>}
      <button className="solid wide">Place order</button>
    </form>
  );
}

function Orders({ token }) {
  const [orders, setOrders] = useState(null);
  useEffect(() => { api("/orders", { token }).then(setOrders).catch(() => setOrders([])); }, [token]);
  if (!orders) return <p>Loading…</p>;
  if (!orders.length) return <div className="panel"><h2>No orders yet</h2><p>Your orders will show up here.</p></div>;
  return (
    <div className="panel">
      <h2>My orders</h2>
      {orders.map((o) => (
        <div className="order" key={o.id}>
          <div className="row"><b>Order #{o.id}</b><span className="tag">{o.status}</span></div>
          <p>{o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p>
          <div className="row"><small>{o.created} · {o.address}</small><b>{money(o.total)}</b></div>
        </div>
      ))}
    </div>
  );
}

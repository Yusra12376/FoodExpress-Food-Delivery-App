from datetime import datetime
from functools import wraps
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from flask_sqlalchemy import SQLAlchemy
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///foodexpress.db"  # change to MySQL/Postgres URI if needed
app.config["SECRET_KEY"] = "change-this-secret-key"
CORS(app)
db = SQLAlchemy(app)
signer = URLSafeTimedSerializer(app.config["SECRET_KEY"])


class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)


class MenuItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(80), nullable=False)
    description = db.Column(db.String(200))
    price = db.Column(db.Float, nullable=False)
    category = db.Column(db.String(40), nullable=False)
    emoji = db.Column(db.String(8))


class Order(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False)
    address = db.Column(db.String(200), nullable=False)
    phone = db.Column(db.String(30), nullable=False)
    payment = db.Column(db.String(20), default="cash")
    total = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(20), default="Placed")
    created = db.Column(db.DateTime, default=datetime.utcnow)
    items = db.relationship("OrderItem", backref="order", cascade="all, delete-orphan")


class OrderItem(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(db.Integer, db.ForeignKey("order.id"), nullable=False)
    name = db.Column(db.String(80), nullable=False)
    price = db.Column(db.Float, nullable=False)
    qty = db.Column(db.Integer, nullable=False)


def login_required(f):
    @wraps(f)
    def wrapper(*a, **kw):
        token = request.headers.get("Authorization", "").replace("Bearer ", "")
        try:
            uid = signer.loads(token, max_age=60 * 60 * 24 * 7)
        except (BadSignature, SignatureExpired):
            return jsonify(error="Please log in again"), 401
        g.user = db.session.get(User, uid)
        if not g.user:
            return jsonify(error="Please log in again"), 401
        return f(*a, **kw)
    return wrapper


def auth_response(user):
    return jsonify(token=signer.dumps(user.id), user={"id": user.id, "name": user.name, "email": user.email})


@app.post("/api/register")
def register():
    d = request.get_json() or {}
    name, email, pw = d.get("name", "").strip(), d.get("email", "").strip().lower(), d.get("password", "")
    if not name or "@" not in email or len(pw) < 6:
        return jsonify(error="Enter a name, a valid email and a password of 6+ characters"), 400
    if User.query.filter_by(email=email).first():
        return jsonify(error="This email is already registered"), 409
    user = User(name=name, email=email, password_hash=generate_password_hash(pw))
    db.session.add(user)
    db.session.commit()
    return auth_response(user), 201


@app.post("/api/login")
def login():
    d = request.get_json() or {}
    user = User.query.filter_by(email=d.get("email", "").strip().lower()).first()
    if not user or not check_password_hash(user.password_hash, d.get("password", "")):
        return jsonify(error="Wrong email or password"), 401
    return auth_response(user)


@app.get("/api/menu")
def menu():
    return jsonify([{"id": m.id, "name": m.name, "description": m.description, "price": m.price,
                     "category": m.category, "emoji": m.emoji} for m in MenuItem.query.all()])


@app.post("/api/orders")
@login_required
def place_order():
    d = request.get_json() or {}
    cart = d.get("items", [])  # [{id, qty}]
    if not cart or not d.get("address", "").strip() or not d.get("phone", "").strip():
        return jsonify(error="Add items, an address and a phone number"), 400
    order = Order(user_id=g.user.id, address=d["address"], phone=d["phone"],
                  payment=d.get("payment", "cash"), total=0)
    total = 0
    for row in cart:  # prices come from the database, never from the browser
        item = db.session.get(MenuItem, row["id"])
        qty = max(1, int(row["qty"]))
        if item:
            order.items.append(OrderItem(name=item.name, price=item.price, qty=qty))
            total += item.price * qty
    order.total = round(total + 2.5, 2)  # flat delivery fee
    db.session.add(order)
    db.session.commit()
    return jsonify(id=order.id, total=order.total), 201


@app.get("/api/orders")
@login_required
def my_orders():
    orders = Order.query.filter_by(user_id=g.user.id).order_by(Order.created.desc()).all()
    return jsonify([{"id": o.id, "total": o.total, "status": o.status, "address": o.address,
                     "created": o.created.strftime("%d %b %Y, %H:%M"),
                     "items": [{"name": i.name, "qty": i.qty} for i in o.items]} for o in orders])


def seed():
    if MenuItem.query.count():
        return
    rows = [
        ("Chicken Biryani", "Fragrant rice, spiced chicken, raita", 6.5, "Mains", "🍛"),
        ("Beef Burger", "Double patty, cheddar, house sauce", 5.5, "Fast Food", "🍔"),
        ("Pepperoni Pizza", "Stone-baked, mozzarella, pepperoni", 8.0, "Fast Food", "🍕"),
        ("Chicken Karahi", "Tomato, ginger, green chilli, naan", 9.0, "Mains", "🍲"),
        ("Seekh Kebab Roll", "Grilled kebab, mint chutney, paratha", 4.0, "Fast Food", "🌯"),
        ("Caesar Salad", "Romaine, croutons, parmesan", 4.5, "Healthy", "🥗"),
        ("Pasta Alfredo", "Creamy white sauce, grilled chicken", 7.0, "Mains", "🍝"),
        ("Crispy Fries", "Sea salt, with ketchup", 2.5, "Sides", "🍟"),
        ("Gulab Jamun", "Four warm syrupy dumplings", 3.0, "Desserts", "🍮"),
        ("Chocolate Brownie", "Fudgy, with vanilla ice cream", 3.5, "Desserts", "🍫"),
        ("Mint Lemonade", "Fresh lemon, mint, soda", 2.0, "Drinks", "🍹"),
        ("Mango Lassi", "Thick yoghurt, ripe mango", 2.5, "Drinks", "🥭"),
    ]
    db.session.add_all(MenuItem(name=n, description=d, price=p, category=c, emoji=e) for n, d, p, c, e in rows)
    db.session.commit()


with app.app_context():
    db.create_all()
    seed()

if __name__ == "__main__":
    app.run(debug=True, port=5000)

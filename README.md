# FoodExpress – Food Delivery App
React (Vite) frontend + Flask backend + SQLite database (SQLAlchemy).

## Run the backend
    cd backend
    python -m venv venv && source venv/bin/activate    (Windows: venv\Scripts\activate)
    pip install -r requirements.txt
    python app.py          # runs on http://localhost:5000, creates the database and menu automatically

## Run the frontend (new terminal)
    cd frontend
    npm install
    npm run dev            # open http://localhost:5173

## Features
Menu with categories, cart, sign up / log in (hashed passwords, signed tokens), checkout, order history.

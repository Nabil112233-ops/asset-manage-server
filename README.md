# 🖥️ AssetVerse Server - Backend API

This is the backend server for **AssetVerse**, providing secure API endpoints for user management, asset tracking, and payment processing.

## 🚀 Live API Server
[View Live Server]

## 🔑 Key Features
- **JWT Authentication:** Secure API access using JSON Web Tokens.
- **Role Middleware:** Custom middleware to verify HR Managers and Employees.
- **Server-Side Pagination:** Optimized data fetching for assets and employee lists.
- **Stripe Backend:** Handles Payment Intent and payment processing.
- **MongoDB Aggregation:** Efficient data filtering and counting for analytics.

## 🛠️ Tech Stack
- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** MongoDB
- **Security:** JWT, CORS, Dotenv

## 📡 API Endpoints (Quick Look)
- `POST /create-payment-intent` - Payment processing.
- `GET /assets` - Fetch assets with pagination and search.
- `PATCH /update-hr-profile/:email` - HR profile and company logo update.
- `POST /requests` - Employee asset request submission.

## 📦 Packages Used
- `express`
- `mongodb`
- `jsonwebtoken`
- `stripe`
- `cors`
- `dotenv`

## ⚙️ Setup Instructions
1. Clone the repository: `git clone your-server-repo-url`
2. Install dependencies: `npm install`
3. Create a `.env` file with the following:
   - `DB_USER`
   - `DB_PASS`
   - `ACCESS_TOKEN_SECRET`
   - `STRIPE_SECRET_KEY`
4. Start the server: `nodemon index.js`
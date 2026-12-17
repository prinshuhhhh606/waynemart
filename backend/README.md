# WayneMart Quick Commerce — MVC Backend & 4-Panel Frontend

## Architecture
Root workspace contains strictly two folders:
- `backend/` — Node.js + Express + MongoDB (Mongoose) + Socket.IO in **MVC + Service** layout (`src/models`, `src/views`, `src/controllers`, `src/services`, `src/routes`, `src/middleware`, `src/sockets`).
- `frontend/` — Four completely separate React + TypeScript + Vite apps:
  - `frontend/customer/` (port `5173`) — Customer Storefront, Multi-Store Cart, Checkout, Live Tracking, Club/Wallet
  - `frontend/seller/` (port `5174`) — Seller & Dark-Store Hub, Inventory, WMS, Bulk CSV, Reports
  - `frontend/delivery/` (port `5175`) — Mobile-First Delivery Partner Companion, Auto-Dispatch Countdown, OTP Pickup/Drop
  - `frontend/admin/` (port `5176`) — Enterprise Admin Command Console, Dispatch Queue, Settlements, Zones, Audit

## Quick Start
1. Ensure MongoDB is running on `mongodb://127.0.0.1:27017/waynemart_quickcommerce` (or configure `backend/.env`).
2. Start backend (auto-seeds demo data on first run if database is empty):
   ```powershell
   cd backend
   node server.js
   ```
3. Start all 4 frontend panels together from `frontend/` (or start each folder individually):
   ```powershell
   cd frontend
   npm run dev
   ```
   - Customer: `http://localhost:5173`
   - Seller: `http://localhost:5174`
   - Delivery: `http://localhost:5175`
   - Admin: `http://localhost:5176`

## Seeded Demo Credentials (Password: `Password@123`)
- **Customer:** `customer@waynemart.com`
- **Seller:** `seller@waynemart.com` (also `seller2@waynemart.com`)
- **Delivery Partner:** `delivery@waynemart.com` (also `delivery2@waynemart.com`)
- **Super Admin:** `admin@waynemart.com`

## API Docs
Swagger UI available at `http://localhost:5000/api-docs`.

# 🛒 Mohit Kirana - Smart Grocery POS & Store Management

A complete, production-grade, local-first grocery shop POS and store management application built for **Mohit Kirana**.

Designed to run **100% free of paid APIs, commercial SMS gateways, and paid subscriptions**. All records persist reliably in the browser using IndexedDB via Dexie.js with seamless offline capability and optional multi-device cloud synchronization.

---

## 🚀 Recent Updates & Enhancements (Kirana Flow 2.0)

### 🎨 Modern UI & UX Redesign
- **Kirana Flow Design System**: Clean, high-contrast emerald & mint theme with modern typography, smooth cards, and intuitive spacing tailored for busy retail environments.
- **Mobile-First Card Stream**: POS billing, Inventory, and Udhar Khata views feature touch-friendly card streams and compact lists optimized for smartphones and tablets.
- **Side Drawer Navigation**: Fast, accessible navigation drawer with verified store branding and instant switching between all 9 management modules.
- **Visual Feedback & Badges**: Color-coded stock badges (In Stock, Low Stock, Out of Stock), payment indicators (Cash, UPI, Udhar), and VIP customer markers.

### 🛡️ Security & Reliability Hardening
- **Zero-Credential Frontend Exposure**: Authentication fields utilize masked, blank inputs with no sensitive credentials pre-filled or displayed in the client bundle.
- **Strict HTTP Security Headers**: Production deployment configured with hardened headers including `X-Frame-Options` (anti-clickjacking), `X-Content-Type-Options` (anti-sniffing), `Referrer-Policy`, and modern `Permissions-Policy`.
- **SQL Injection Immune**: Built with parameterized API queries and client-side NoSQL IndexedDB, completely mitigating classical SQL injection attack vectors.
- **Fail-Safe Storage Layer**: Cross-browser storage wrapper with automatic in-memory fallback, preventing crashes in incognito, private browsing, or restrictive browser settings.

### ⚡ Performance & Cloud Sync
- **Optimized Bundle Splitting**: Code-split chunks for scanner, charts, database, and UI libraries for sub-second page loads on 4G/5G mobile connections.
- **Multi-Device Live Sync**: Optional bidirectional cloud sync powered by Supabase to keep sales, inventory, and customer Udhar balances aligned across multiple devices.
- **Enhanced Camera Barcode Scanner**: Fast barcode scanner with live camera switching, flashlight toggle, and clean scanning frame animations.

---

## 🌟 Core Features

### 1. ⚡ Fast POS Billing
- Instant product search by name, category, brand, SKU or barcode.
- **Device Camera Barcode Scanner** powered by `html5-qrcode` + external USB/Bluetooth barcode gun support.
- Flexible unit types: `kg`, `g`, `litre`, `ml`, `packet`, `piece`, `dozen` with fractional/decimal quantity calculations.
- Party selection: search existing customer by mobile number or add a new party inline.
- **Repeat Previous Bill**: 1-click repurchase feature that repopulates the customer's prior basket after verifying live stock and latest prices.
- **Loyalty Program Redemption**: 1-click redemption of customer loyalty points directly against the bill total.
- Payment methods: **Cash** (with automated change calculation), **UPI/QR**, **Split Payment**, or **Udhar (Credit)**.
- **Atomic Stock Deduction**: inventory is deducted automatically per transaction with full audit trail logging.

### 2. 🧾 Receipts, Thermal Printing & Free Sharing
- **Thermal Slip format**: configured for 58mm & 80mm POS receipt printers.
- **A4 Tax Invoice format**: formal cash memo with GSTIN, itemized breakdown and terms.
- **Free WhatsApp Sharing**: pre-fills a clean itemized receipt message and opens WhatsApp via official `https://wa.me/{phone}?text=...` links with zero gateway fees.
- **Free SMS Sharing**: triggers native device SMS composer (`sms:{phone}?body=...`) with 1-click copy fallback.

### 3. 📦 Inventory & Stock Management
- Add, edit, and archive grocery products with brand, category, SKU, barcode, unit, cost price and selling price.
- Live inventory valuation: real-time Total Active Items, Cost Valuation, Retail Valuation (MRP), and Expected Gross Profit margin.
- Low stock threshold alerts and out-of-stock badges.
- Expiry date tracking (with <30 days expiry filter).
- **Manual Stock Adjustments**: log stock inward, stock outward, damage or shrinkage with audit reasons.
- **Stock Movement Audit Log**: complete chronological record of every sale, inward purchase, adjustment and return.
- **CSV Import & Export**: full catalog export and CSV bulk import with column auto-mapping.

### 4. 👥 Customer Management & Repeat Buyers
- Track Customer Name, 10-digit mobile number, address, total visits, lifetime spending, outstanding udhar, and loyalty points.
- **Duplicate Mobile Prevention**: ensures one record per customer phone number.
- **Customer Segmentation**:
  - *New Party* (1 purchase)
  - *Repeat Customer* (≥2 completed purchases)
  - *Loyal VIP* (≥5 completed purchases)
  - *Inactive Customers* (no purchases in 30, 60, or 90 days)
- Customer Profile: complete purchase history (every previous invoice, itemized breakdown, and date).
- **Udhar Repayment**: record partial or full repayments directly in the profile without double-counting revenue.
- WhatsApp & SMS payment reminders with customer balance and UPI ID.

### 5. 📖 Dedicated Udhar Khata (Credit Ledger)
- Global market credit tracking (Total Outstanding Udhar).
- Searchable credit ledger by customer name or phone.
- Customer account statements with debit/credit breakdown and printable statement slips.
- Quick WhatsApp & SMS payment reminders.

### 6. 🚚 Stock Inward & Supplier Management
- Supplier directory with contact phone, warehouse/mandi address, and GSTIN.
- Record wholesale purchase bills with supplier invoice numbers.
- **Automated Stock Increment**: inward quantities automatically increase active inventory.
- Track supplier payment status (Fully Paid, Partially Paid, Pending Supplier Credit).

### 7. 📊 Reports & Financial Analytics
- **Sales vs Profit Clarity**: clear distinction between Gross Sales Revenue and Net Gross Profit.
- Time filters: Today, This Week, This Month, All Time.
- Category-wise sales breakdown with interactive Pie Chart.
- Product-wise performance ranking (Units sold, revenue, profit contribution).
- Payment collection mode distribution (Cash, UPI, Split, Udhar).
- **Controlled Refunds & Restock**: cancel or refund an invoice with automatic inventory replenishment and audit logging.

### 8. 🔒 Security & Data Safety
- **100% Offline-First**: all data is stored locally in browser IndexedDB via Dexie.js.
- **Complete JSON Backup**: 1-click download of all store tables into a single portable `.json` backup file.
- **Validated JSON Restore**: restore with data validation and safety checks to avoid accidental data loss.
- **Multi-Device Cloud Sync**: optional cloud synchronization to keep secondary phones and registers backed up.

---

## 🛠️ Technology Stack

| Technology | Purpose | Cost |
| :--- | :--- | :--- |
| **React 19 + TypeScript** | Frontend UI & type safety | Free / Open Source |
| **Vite 8** | High-performance build tool & dev server | Free / Open Source |
| **Tailwind CSS 3** | Modern responsive grocery design system | Free / Open Source |
| **Dexie.js 4** | IndexedDB local storage & transactions | Free / Open Source |
| **Lucide React** | Modern icons | Free / Open Source |
| **Recharts** | Analytics & financial trend charts | Free / Open Source |
| **html5-qrcode** | Barcode camera scanning | Free / Open Source |
| **PapaParse** | CSV import & export engine | Free / Open Source |
| **Canvas Confetti** | Checkout feedback animation | Free / Open Source |

---

## 🚀 Running the Project Locally

### Prerequisites
- Node.js (v18 or higher)
- npm or pnpm

### Steps
1. Navigate to the project directory:
   ```bash
   cd "c:\Users\kj901\Desktop\mohit kirana"
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to:
   ```text
   http://localhost:5173/
   ```

---

## 📦 Building for Production

To create an optimized production bundle:
```bash
npm run build
```
The compiled files will be output to the `dist/` folder. You can preview the production bundle locally with:
```bash
npm run preview
```

---

## 📱 Mobile & PWA Installation

### Instant 1-Click PWA App (Android / iOS / Windows / Mac)
1. Open your hosted store URL in **Google Chrome** (or Safari on iOS).
2. Tap the **"Install App"** banner at the top, or open browser menu (⋮) -> **"Install app"** / **"Add to Home screen"**.
3. The app installs directly on your home screen or desktop with full offline access and camera barcode scanning.

### Native Android Project (Capacitor)
The repository includes Capacitor Android integration under the `android/` directory:
```bash
npm run android:build
npm run android:open
```

---

## 💾 Data Backup Best Practices

> [!TIP]
> - Go to **Settings -> Download Full Backup (JSON)** at the end of each business week for a safe offline backup.
> - When switching to a new computer or phone, simply go to Settings and click **Restore from Backup File** to load your database immediately.

---

## 📄 License
This application is built for retail grocery store operations. Dedicated to **Mohit Kirana**.

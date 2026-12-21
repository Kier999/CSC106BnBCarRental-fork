
# BnB Car Rental System

A web-based car rental management system developed as a CSC106 academic project for BnB Car Rental Services in Butuan City, Philippines.

## Live Website

https://bnb-car-rental.pages.dev/

## Features

### Customer
- Browse vehicle listings and destination-based rates.
- Search and filter vehicles by type and budget.
- Check vehicle availability for selected rental dates.
- Calculate rental costs, discounts, and required downpayments.
- Submit and track booking requests.
- Upload driver's license images for verification.
- Submit downpayment receipts after booking approval.

### Administrator
- Secure administrator sign-in.
- Manage booking requests and vehicle listings.
- Search and filter booking records.
- Review driver's licenses and payment receipts.
- View booking dates, times, and pricing details.
- Manage booking approval and reservation conflicts.

## Technology Stack

- Frontend: Vue.js, Vuetify, Vite
- Backend: Supabase
- Database: PostgreSQL
- Authentication: Supabase Auth
- File Storage: Supabase Storage
- Hosting: Cloudflare Pages
- Version Control: Git and GitHub

## Local Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/Kier999/CSC106BnBCarRental-fork.git
   ```

2. Open the application folder:

   ```bash
   cd CSC106BnBCarRental-fork/carRentalSystem
   ```

3. Install dependencies using a supported Node.js version:

   ```bash
   npm ci
   ```

4. Create `.env.local` using `.env.example` as a reference:

   ```env
   VITE_SUPABASE_URL=your-supabase-url
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Build for production:

   ```bash
   npm run build
   ```

Windows PowerShell users may use `npm.cmd` instead of `npm`.

## Backend Setup

The application requires a configured Supabase project with its database tables, booking functions, pricing rules, administrator authentication, private storage buckets, upload Edge Functions, and booking expiration schedule.

A complete installation on a fresh Supabase project has not yet been validated. Use an authorized development backend when testing.

## Deployment

- Platform: Cloudflare Pages
- Production branch: main
- Root directory: carRentalSystem
- Build command: npm run build
- Output directory: dist

## Security

- Row-level security policies
- Administrator authorization checks
- Private document and payment receipt storage
- Server-side rental pricing
- Booking reference and passcode verification
- Environment variables excluded from source control

## Project Team

Team UI/UX — Caraga State University

- Gian Hedrick Ian Nonan
- Shyna Thea Macarayan
- Kier Villacura
- Azumi Collado

## Project Status

Developed for academic demonstration and evaluation. Use fictional customer information and test documents. Real transactions require client authorization and further production validation.

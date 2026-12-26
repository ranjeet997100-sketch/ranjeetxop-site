# ranjeetxop.in — Ranjeet Sharma Portfolio & DCF Valuation Lab

Modern, responsive Next.js (App Router) + Tailwind CSS portfolio website for **Ranjeet Sharma** (PGDM in FinTech, FMVA®, NISM Series XV), featuring an interactive client-side **DCF Valuation Lab**.

## Features

- **Portfolio Landing Page**: Introduces Ranjeet Sharma with dedicated sections for Experience, Certifications, Analytical Toolkit, and Contact.
- **Client-Side DCF Valuation Lab**: Interactive sliders for Revenue Growth Rate, Operating Margin (EBIT %), and Discount Rate (WACC), plus scenario presets, INR (`₹ Cr`) / USD (`$M`) toggle, fine-tune assumptions, a live 5-year DCF schedule, and a WACC vs. Growth sensitivity matrix.
- **Deployment Ready**: Configured with `.gitignore` for GitHub and zero-config deployment on Vercel.

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Production Build

```bash
npm run build
npm run start
```

## Deploy to Vercel

1. Push this repository to GitHub.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Attach your custom domain `ranjeetxop.in` in Vercel Project Settings → Domains.

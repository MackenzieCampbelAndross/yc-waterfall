# Bond Pricing, Yield Curve Bootstrapper & Cashflow Waterfall

Institutional fixed-income analytics workstation built with React, TypeScript, Vite, and Tailwind CSS v4.

## Features

- **Zero-Coupon Yield Curve Bootstrapper** (`src/engine/fixedIncome.ts`):
  - Iteratively solves semi-annual discount factors $DF(t_i)$, zero-coupon spot rates, and implied 6M forward rates from par-yield curve nodes.
  - Includes `Normal`, `Inverted`, `Flat`, and `Humped` presets plus interactive per-tenor editing.
  - Interactive SVG yield curve chart with hover crosshair.
- **Bond Pricing, YTM Solver & Risk Metrics**:
  - Dual-mode calculator: Price from YTM, or solve YTM from Market Price via **Newton-Raphson with bisection fallback**.
  - Computes Macaulay Duration, Modified Duration, Convexity, and DV01 (`tabular-nums`).
  - Full discounted cashflow schedule with CSV export.
- **Mortgage / Loan Amortization & Prepayment Waterfall**:
  - Models scheduled P&I, Conditional Prepayment Rate (CPR -> SMM), and extra monthly curtailment.
  - Period-by-period waterfall table with interest savings and CSV export.

## Development

```bash
npm install
npm run dev
npm run build
```

export type CurvePresetName = 'Normal' | 'Inverted' | 'Flat' | 'Humped';

export interface ParYieldNode {
  tenor: number; // in years (e.g. 0.5, 1, 2, 3, 5, 7, 10, 20, 30)
  parYield: number; // in percent (e.g. 4.25 means 4.25%)
}

export interface BootstrappedCurvePoint {
  tenor: number;
  parYield: number; // %
  zeroRate: number; // % (semi-annual compounded)
  forwardRate: number; // % (6M forward rate)
  discountFactor: number;
}

export interface BondInput {
  faceValue: number;
  couponRate: number; // % annual
  maturityYears: number;
  ytm: number; // % annual
  frequency: 1 | 2 | 4 | 12;
  marketPrice?: number;
}

export interface BondCashflowRow {
  period: number;
  year: number;
  couponCashflow: number;
  principalCashflow: number;
  totalCashflow: number;
  discountFactor: number;
  presentValue: number;
  weightedPv: number;
}

export interface BondAnalyticsResult {
  price: number;
  parPrice: number;
  pvCoupons: number;
  pvPrincipal: number;
  macaulayDuration: number;
  modifiedDuration: number;
  convexity: number;
  dv01: number; // $ change per 1 bp per $100 or faceValue
  ytmSolved?: number;
  cashflows: BondCashflowRow[];
}

export interface AmortizationInput {
  principal: number;
  annualRate: number; // %
  termYears: number;
  cpr: number; // Conditional Prepayment Rate % annual (0-100)
  extraMonthlyPayment: number;
}

export interface AmortizationRow {
  period: number;
  year: number;
  beginningBalance: number;
  scheduledPayment: number;
  interest: number;
  scheduledPrincipal: number;
  prepayment: number;
  totalPrincipal: number;
  endingBalance: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
}

export interface AmortizationSummary {
  monthlyScheduledPayment: number;
  smm: number; // %
  totalInterestPaid: number;
  totalPrepayments: number;
  totalPaid: number;
  payoffMonths: number;
  interestSavedVsNoPrepay: number;
  schedule: AmortizationRow[];
}

export const CURVE_PRESETS: Record<CurvePresetName, ParYieldNode[]> = {
  Normal: [
    { tenor: 0.5, parYield: 3.85 },
    { tenor: 1, parYield: 3.95 },
    { tenor: 2, parYield: 4.10 },
    { tenor: 3, parYield: 4.22 },
    { tenor: 5, parYield: 4.42 },
    { tenor: 7, parYield: 4.60 },
    { tenor: 10, parYield: 4.82 },
    { tenor: 20, parYield: 5.12 },
    { tenor: 30, parYield: 5.25 },
  ],
  Inverted: [
    { tenor: 0.5, parYield: 5.45 },
    { tenor: 1, parYield: 5.30 },
    { tenor: 2, parYield: 4.95 },
    { tenor: 3, parYield: 4.65 },
    { tenor: 5, parYield: 4.35 },
    { tenor: 7, parYield: 4.22 },
    { tenor: 10, parYield: 4.12 },
    { tenor: 20, parYield: 4.18 },
    { tenor: 30, parYield: 4.15 },
  ],
  Flat: [
    { tenor: 0.5, parYield: 4.40 },
    { tenor: 1, parYield: 4.40 },
    { tenor: 2, parYield: 4.41 },
    { tenor: 3, parYield: 4.40 },
    { tenor: 5, parYield: 4.42 },
    { tenor: 7, parYield: 4.41 },
    { tenor: 10, parYield: 4.42 },
    { tenor: 20, parYield: 4.43 },
    { tenor: 30, parYield: 4.42 },
  ],
  Humped: [
    { tenor: 0.5, parYield: 3.90 },
    { tenor: 1, parYield: 4.35 },
    { tenor: 2, parYield: 4.92 },
    { tenor: 3, parYield: 5.15 },
    { tenor: 5, parYield: 5.05 },
    { tenor: 7, parYield: 4.78 },
    { tenor: 10, parYield: 4.55 },
    { tenor: 20, parYield: 4.42 },
    { tenor: 30, parYield: 4.38 },
  ],
};

function interpolateParYield(nodes: ParYieldNode[], t: number): number {
  const sorted = [...nodes].sort((a, b) => a.tenor - b.tenor);
  if (sorted.length === 0) return 0;
  if (t <= sorted[0]!.tenor) return sorted[0]!.parYield;
  const last = sorted[sorted.length - 1]!;
  if (t >= last.tenor) return last.parYield;

  for (let i = 0; i < sorted.length - 1; i++) {
    const p0 = sorted[i]!;
    const p1 = sorted[i + 1]!;
    if (t >= p0.tenor && t <= p1.tenor) {
      const w = (t - p0.tenor) / (p1.tenor - p0.tenor);
      return p0.parYield + w * (p1.parYield - p0.parYield);
    }
  }
  return last.parYield;
}

/**
 * Bootstraps a semi-annual zero-coupon spot curve, discount factors, and 6M forward rates
 * from an arbitrary set of par-yield nodes.
 */
export function bootstrapZeroCurve(nodes: ParYieldNode[]): BootstrappedCurvePoint[] {
  const sorted = [...nodes].sort((a, b) => a.tenor - b.tenor);
  if (sorted.length === 0) return [];

  const maxTenor = Math.max(0.5, sorted[sorted.length - 1]!.tenor);
  const steps = Math.round(maxTenor * 2); // semi-annual steps (0.5Y)
  const points: BootstrappedCurvePoint[] = [];

  let cumulativeDf = 0;
  let prevDf = 1.0;

  for (let i = 1; i <= steps; i++) {
    const t = i * 0.5;
    const parPct = interpolateParYield(sorted, t);
    const parDec = parPct / 100;
    const c = parDec / 2; // semi-annual coupon

    // Par bond identity: 1 = c * sum_{k=1}^{i-1} DF_k + (1 + c) * DF_i
    // => DF_i = (1 - c * cumulativeDf) / (1 + c)
    const rawDf = (1 - c * cumulativeDf) / (1 + c);
    const df = Math.max(0.0001, rawDf);

    // Semi-annual compounded zero rate: DF_i = (1 + z_i / 2)^(-2t)
    const zeroDec = 2 * (Math.pow(df, -1 / (2 * t)) - 1);
    const forwardDec = i === 1 ? zeroDec : 2 * (prevDf / df - 1);

    cumulativeDf += df;
    prevDf = df;

    points.push({
      tenor: t,
      parYield: parPct,
      zeroRate: zeroDec * 100,
      forwardRate: forwardDec * 100,
      discountFactor: df,
    });
  }

  return points;
}

/**
 * Prices a fixed-rate bond and computes Macaulay Duration, Modified Duration,
 * Convexity, and DV01 from yield-to-maturity.
 */
export function calculateBondAnalytics(input: BondInput): BondAnalyticsResult {
  const { faceValue, couponRate, maturityYears, ytm, frequency } = input;
  const totalPeriods = Math.max(1, Math.round(maturityYears * frequency));
  const couponPerPeriod = (faceValue * (couponRate / 100)) / frequency;
  const yPerPeriod = ytm / 100 / frequency;

  const cashflows: BondCashflowRow[] = [];
  let price = 0;
  let pvCoupons = 0;
  let pvPrincipal = 0;
  let sumWeightedPv = 0;
  let sumConvexityTerm = 0;

  for (let p = 1; p <= totalPeriods; p++) {
    const year = p / frequency;
    const isFinal = p === totalPeriods;
    const principalCf = isFinal ? faceValue : 0;
    const totalCf = couponPerPeriod + principalCf;
    const df = 1 / Math.pow(1 + yPerPeriod, p);
    const pv = totalCf * df;
    const weightedPv = year * pv;

    price += pv;
    pvCoupons += couponPerPeriod * df;
    if (isFinal) pvPrincipal += principalCf * df;
    sumWeightedPv += weightedPv;
    sumConvexityTerm += pv * p * (p + 1);

    cashflows.push({
      period: p,
      year,
      couponCashflow: couponPerPeriod,
      principalCashflow: principalCf,
      totalCashflow: totalCf,
      discountFactor: df,
      presentValue: pv,
      weightedPv,
    });
  }

  const macaulayDuration = price > 0 ? sumWeightedPv / price : 0;
  const modifiedDuration = macaulayDuration / (1 + yPerPeriod);
  const convexity =
    price > 0
      ? sumConvexityTerm / (price * Math.pow(1 + yPerPeriod, 2) * frequency * frequency)
      : 0;

  // Analytical DV01 = Modified Duration * Price * 0.0001
  const dv01 = modifiedDuration * price * 0.0001;

  return {
    price,
    parPrice: faceValue,
    pvCoupons,
    pvPrincipal,
    macaulayDuration,
    modifiedDuration,
    convexity,
    dv01,
    cashflows,
  };
}

/**
 * Solves for Yield-to-Maturity (%) given a target dirty/clean market price
 * using Newton-Raphson with bisection fallback.
 */
export function solveBondYtm(
  faceValue: number,
  couponRate: number,
  maturityYears: number,
  frequency: 1 | 2 | 4 | 12,
  targetPrice: number
): number {
  if (targetPrice <= 0 || faceValue <= 0 || maturityYears <= 0) return 0;

  const priceAt = (ytmPct: number) =>
    calculateBondAnalytics({ faceValue, couponRate, maturityYears, ytm: ytmPct, frequency }).price;

  let low = -5.0;
  let high = 100.0;
  let guess = couponRate > 0 ? couponRate : 4.5;

  for (let iter = 0; iter < 60; iter++) {
    const analytics = calculateBondAnalytics({
      faceValue,
      couponRate,
      maturityYears,
      ytm: guess,
      frequency,
    });
    const diff = analytics.price - targetPrice;
    if (Math.abs(diff) < 1e-7) return guess;

    // dP/dy (in % terms) = -ModifiedDuration * P * 0.01
    const deriv = -analytics.modifiedDuration * analytics.price * 0.01;
    if (Math.abs(deriv) > 1e-8) {
      const next = guess - diff / deriv;
      if (next > low && next < high) {
        guess = next;
        continue;
      }
    }

    // Bisection fallback step
    if (diff > 0) {
      low = guess;
    } else {
      high = guess;
    }
    guess = (low + high) / 2;
  }

  // Final bisection refinement if Newton didn't converge cleanly
  let lo = -5.0;
  let hi = 100.0;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const p = priceAt(mid);
    if (Math.abs(p - targetPrice) < 1e-6) return mid;
    if (p > targetPrice) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Computes monthly mortgage / loan amortization + CPR prepayment waterfall.
 */
export function calculateAmortizationWaterfall(input: AmortizationInput): AmortizationSummary {
  const { principal, annualRate, termYears, cpr, extraMonthlyPayment } = input;
  const totalMonths = Math.max(1, Math.round(termYears * 12));
  const monthlyRate = annualRate / 100 / 12;

  const scheduledPayment =
    monthlyRate === 0
      ? principal / totalMonths
      : (principal * (monthlyRate * Math.pow(1 + monthlyRate, totalMonths))) /
        (Math.pow(1 + monthlyRate, totalMonths) - 1);

  const clampedCpr = Math.min(99.9, Math.max(0, cpr)) / 100;
  const smm = 1 - Math.pow(1 - clampedCpr, 1 / 12);

  const schedule: AmortizationRow[] = [];
  let balance = principal;
  let cumInterest = 0;
  let cumPrincipal = 0;
  let totalPrepayments = 0;

  for (let m = 1; m <= totalMonths && balance > 0.005; m++) {
    const interest = balance * monthlyRate;
    const actualScheduledPmt = Math.min(scheduledPayment, balance + interest);
    const scheduledPrincipal = Math.max(0, actualScheduledPmt - interest);

    const remainingAfterScheduled = Math.max(0, balance - scheduledPrincipal);
    const cprPrepay = remainingAfterScheduled * smm;
    const extraPrepay = Math.min(
      Math.max(0, extraMonthlyPayment),
      Math.max(0, remainingAfterScheduled - cprPrepay)
    );
    const prepayment = Math.min(remainingAfterScheduled, cprPrepay + extraPrepay);

    const totalPrincipal = scheduledPrincipal + prepayment;
    const endingBalance = Math.max(0, balance - totalPrincipal);

    cumInterest += interest;
    cumPrincipal += totalPrincipal;
    totalPrepayments += prepayment;

    schedule.push({
      period: m,
      year: Math.ceil(m / 12),
      beginningBalance: balance,
      scheduledPayment: actualScheduledPmt,
      interest,
      scheduledPrincipal,
      prepayment,
      totalPrincipal,
      endingBalance,
      cumulativeInterest: cumInterest,
      cumulativePrincipal: cumPrincipal,
    });

    balance = endingBalance;
  }

  const baselineInterest = Math.max(0, scheduledPayment * totalMonths - principal);

  return {
    monthlyScheduledPayment: scheduledPayment,
    smm: smm * 100,
    totalInterestPaid: cumInterest,
    totalPrepayments,
    totalPaid: cumInterest + cumPrincipal,
    payoffMonths: schedule.length,
    interestSavedVsNoPrepay: Math.max(0, baselineInterest - cumInterest),
    schedule,
  };
}

export function exportRowsToCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const escape = (val: string | number) => {
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}

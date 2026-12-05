import { useMemo, useState } from 'react';
import {
  Activity,
  Calculator,
  Download,
  Landmark,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import {
  bootstrapZeroCurve,
  calculateAmortizationWaterfall,
  calculateBondAnalytics,
  CURVE_PRESETS,
  CurvePresetName,
  exportRowsToCsv,
  ParYieldNode,
  solveBondYtm,
} from './engine/fixedIncome';
import { YieldCurveChart } from './components/YieldCurveChart';

function downloadCsvFile(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const fmtUsd = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function App() {
  const [activeTab, setActiveTab] = useState<'curve' | 'bond' | 'waterfall'>('curve');

  // 1. Yield Curve State
  const [activePreset, setActivePreset] = useState<CurvePresetName | 'Custom'>('Normal');
  const [parNodes, setParNodes] = useState<ParYieldNode[]>(() =>
    CURVE_PRESETS.Normal.map((n) => ({ ...n }))
  );

  const bootstrapped = useMemo(() => bootstrapZeroCurve(parNodes), [parNodes]);

  const handlePreset = (preset: CurvePresetName) => {
    setActivePreset(preset);
    setParNodes(CURVE_PRESETS[preset].map((n) => ({ ...n })));
  };

  const handleNodeChange = (tenor: number, nextYield: number) => {
    setActivePreset('Custom');
    setParNodes((prev) =>
      prev.map((n) => (n.tenor === tenor ? { ...n, parYield: nextYield } : n))
    );
  };

  // 2. Bond Analytics & YTM Solver State
  const [bondMode, setBondMode] = useState<'price' | 'ytm'>('price');
  const [faceValue, setFaceValue] = useState<number>(1000);
  const [couponRate, setCouponRate] = useState<number>(5.0);
  const [maturityYears, setMaturityYears] = useState<number>(10);
  const [frequency, setFrequency] = useState<1 | 2 | 4 | 12>(2);
  const [ytmInput, setYtmInput] = useState<number>(4.65);
  const [targetPriceInput, setTargetPriceInput] = useState<number>(1027.5);

  const effectiveYtm = useMemo(() => {
    if (bondMode === 'price') return ytmInput;
    return solveBondYtm(faceValue, couponRate, maturityYears, frequency, targetPriceInput);
  }, [bondMode, ytmInput, faceValue, couponRate, maturityYears, frequency, targetPriceInput]);

  const bondAnalytics = useMemo(
    () =>
      calculateBondAnalytics({
        faceValue,
        couponRate,
        maturityYears,
        ytm: effectiveYtm,
        frequency,
      }),
    [faceValue, couponRate, maturityYears, effectiveYtm, frequency]
  );

  // 3. Mortgage / Loan Amortization + Prepayment Waterfall State
  const [loanPrincipal, setLoanPrincipal] = useState<number>(500000);
  const [loanRate, setLoanRate] = useState<number>(5.75);
  const [loanTermYears, setLoanTermYears] = useState<number>(30);
  const [cprPct, setCprPct] = useState<number>(6.0);
  const [extraMonthly, setExtraMonthly] = useState<number>(250);

  const waterfall = useMemo(
    () =>
      calculateAmortizationWaterfall({
        principal: loanPrincipal,
        annualRate: loanRate,
        termYears: loanTermYears,
        cpr: cprPct,
        extraMonthlyPayment: extraMonthly,
      }),
    [loanPrincipal, loanRate, loanTermYears, cprPct, extraMonthly]
  );

  const handleExportCurveCsv = () => {
    const csv = exportRowsToCsv(
      ['Tenor (Y)', 'Par Yield (%)', 'Zero Spot Rate (%)', '6M Forward Rate (%)', 'Discount Factor'],
      bootstrapped.map((p) => [
        p.tenor.toFixed(1),
        p.parYield.toFixed(4),
        p.zeroRate.toFixed(4),
        p.forwardRate.toFixed(4),
        p.discountFactor.toFixed(6),
      ])
    );
    downloadCsvFile('bootstrapped-yield-curve.csv', csv);
  };

  const handleExportBondCsv = () => {
    const csv = exportRowsToCsv(
      ['Period', 'Year', 'Coupon CF', 'Principal CF', 'Total CF', 'Discount Factor', 'Present Value', 't * PV'],
      bondAnalytics.cashflows.map((c) => [
        c.period,
        c.year.toFixed(4),
        c.couponCashflow.toFixed(2),
        c.principalCashflow.toFixed(2),
        c.totalCashflow.toFixed(2),
        c.discountFactor.toFixed(6),
        c.presentValue.toFixed(2),
        c.weightedPv.toFixed(2),
      ])
    );
    downloadCsvFile('bond-cashflows.csv', csv);
  };

  const handleExportWaterfallCsv = () => {
    const csv = exportRowsToCsv(
      [
        'Period',
        'Year',
        'Beginning Balance',
        'Scheduled Payment',
        'Interest',
        'Scheduled Principal',
        'Prepayment',
        'Total Principal',
        'Ending Balance',
        'Cumulative Interest',
      ],
      waterfall.schedule.map((r) => [
        r.period,
        r.year,
        r.beginningBalance.toFixed(2),
        r.scheduledPayment.toFixed(2),
        r.interest.toFixed(2),
        r.scheduledPrincipal.toFixed(2),
        r.prepayment.toFixed(2),
        r.totalPrincipal.toFixed(2),
        r.endingBalance.toFixed(2),
        r.cumulativeInterest.toFixed(2),
      ])
    );
    downloadCsvFile('amortization-prepayment-waterfall.csv', csv);
  };

  return (
    <div className="min-h-screen bg-[#090d14] text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#090d14]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-100">
                Fixed Income Analytics &amp; Yield Curve Engine
              </h1>
              <p className="text-xs text-slate-400">
                Zero-coupon bootstrapper, Newton-Raphson YTM solver, duration/DV01 &amp; prepayment waterfall
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap rounded-lg border border-slate-800 bg-[#0f1522] p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('curve')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'curve'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Yield Curve Bootstrapper
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bond')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'bond'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Calculator className="h-3.5 w-3.5" />
              Bond Pricing &amp; Risk
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('waterfall')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === 'waterfall'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              Amortization Waterfall
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 py-6">
        {/* TAB 1: YIELD CURVE BOOTSTRAPPER */}
        {activeTab === 'curve' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left: Par Curve Editor */}
            <div className="space-y-4 xl:col-span-4">
              <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-emerald-400" />
                    <h2 className="text-sm font-semibold text-slate-100">Par-Yield Curve Editor</h2>
                  </div>
                  <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                    {activePreset}
                  </span>
                </div>

                <div className="mb-4 grid grid-cols-4 gap-1.5">
                  {(['Normal', 'Inverted', 'Flat', 'Humped'] as CurvePresetName[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handlePreset(preset)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                        activePreset === preset
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-800 bg-[#090d14] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {parNodes.map((node) => (
                    <div
                      key={node.tenor}
                      className="flex items-center gap-3 rounded-lg border border-slate-800/80 bg-[#090d14] px-3 py-2"
                    >
                      <span className="w-10 font-mono text-xs font-semibold text-slate-300 tabular-nums">
                        {node.tenor}Y
                      </span>
                      <input
                        type="range"
                        min={0.25}
                        max={10}
                        step={0.05}
                        value={node.parYield}
                        onChange={(e) => handleNodeChange(node.tenor, parseFloat(e.target.value))}
                        className="flex-1 accent-emerald-400"
                        aria-label={`${node.tenor}Y par yield slider`}
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step={0.05}
                          min={0}
                          max={25}
                          value={node.parYield}
                          onChange={(e) =>
                            handleNodeChange(node.tenor, parseFloat(e.target.value) || 0)
                          }
                          aria-label={`${node.tenor}Y par yield input`}
                          className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: SVG Chart & Bootstrapped Table */}
            <div className="space-y-5 xl:col-span-8">
              <YieldCurveChart points={bootstrapped} />

              <div className="rounded-xl border border-slate-800 bg-[#0f1522]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">
                      Bootstrapped Zero-Coupon &amp; Forward Schedule
                    </h2>
                    <p className="text-xs text-slate-400">
                      60 semi-annual nodes (0.5Y – 30.0Y) solved iteratively from par yields
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportCurveCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    Export CSV
                  </button>
                </div>

                <div className="max-h-[340px] overflow-auto">
                  <table className="w-full border-collapse text-right text-xs tabular-nums">
                    <thead className="sticky top-0 bg-slate-900/95 backdrop-blur">
                      <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-2.5 text-left font-medium">Tenor</th>
                        <th className="px-4 py-2.5 font-medium">Par Yield</th>
                        <th className="px-4 py-2.5 font-medium">Zero Spot Rate</th>
                        <th className="px-4 py-2.5 font-medium">6M Forward</th>
                        <th className="px-4 py-2.5 font-medium">Discount Factor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono">
                      {bootstrapped.map((pt) => (
                        <tr key={pt.tenor} className="hover:bg-slate-900/50">
                          <td className="px-4 py-2 text-left text-slate-200">{pt.tenor.toFixed(1)}Y</td>
                          <td className="px-4 py-2 text-emerald-300">{pt.parYield.toFixed(3)}%</td>
                          <td className="px-4 py-2 text-sky-300">{pt.zeroRate.toFixed(3)}%</td>
                          <td className="px-4 py-2 text-amber-300">{pt.forwardRate.toFixed(3)}%</td>
                          <td className="px-4 py-2 text-slate-300">{pt.discountFactor.toFixed(6)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BOND ANALYTICS & YTM SOLVER */}
        {activeTab === 'bond' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="space-y-4 xl:col-span-4">
              <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-4">
                <h2 className="mb-3 text-sm font-semibold text-slate-100">
                  Bond Parameters &amp; Solver Mode
                </h2>

                <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#090d14] p-1">
                  <button
                    type="button"
                    onClick={() => setBondMode('price')}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      bondMode === 'price'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Price from YTM
                  </button>
                  <button
                    type="button"
                    onClick={() => setBondMode('ytm')}
                    className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                      bondMode === 'ytm'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Solve YTM from Price
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="mb-1 block text-slate-400">Face Value ($)</label>
                    <input
                      type="number"
                      min={100}
                      step={100}
                      value={faceValue}
                      onChange={(e) => setFaceValue(Math.max(1, parseFloat(e.target.value) || 0))}
                      className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-slate-400">Coupon Rate (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={0.125}
                        value={couponRate}
                        onChange={(e) => setCouponRate(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">Maturity (Years)</label>
                      <input
                        type="number"
                        min={0.5}
                        max={50}
                        step={0.5}
                        value={maturityYears}
                        onChange={(e) =>
                          setMaturityYears(Math.max(0.5, parseFloat(e.target.value) || 1))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">Compounding Frequency</label>
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(Number(e.target.value) as 1 | 2 | 4 | 12)}
                      className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
                    >
                      <option value={1}>Annual (1/yr)</option>
                      <option value={2}>Semi-Annual (2/yr)</option>
                      <option value={4}>Quarterly (4/yr)</option>
                      <option value={12}>Monthly (12/yr)</option>
                    </select>
                  </div>

                  {bondMode === 'price' ? (
                    <div>
                      <label className="mb-1 block text-slate-400">Yield to Maturity (%)</label>
                      <input
                        type="number"
                        min={-2}
                        max={30}
                        step={0.05}
                        value={ytmInput}
                        onChange={(e) => setYtmInput(parseFloat(e.target.value) || 0)}
                        className="w-full rounded-lg border border-emerald-500/50 bg-[#090d14] px-3 py-2 font-mono text-emerald-300 tabular-nums focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-slate-400">
                        Target Market Price ($) — Newton-Raphson Solver
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={0.5}
                        value={targetPriceInput}
                        onChange={(e) =>
                          setTargetPriceInput(Math.max(1, parseFloat(e.target.value) || 1))
                        }
                        className="w-full rounded-lg border border-sky-500/50 bg-[#090d14] px-3 py-2 font-mono text-sky-300 tabular-nums focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-5 xl:col-span-8">
              {/* Risk & Pricing KPI Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Bond Price
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                    ${fmtUsd(bondAnalytics.price)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {((bondAnalytics.price / faceValue) * 100).toFixed(3)}% of par
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    {bondMode === 'ytm' ? 'Solved YTM' : 'Input YTM'}
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-sky-300 tabular-nums">
                    {effectiveYtm.toFixed(4)}%
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Annualized</div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Macaulay Dur
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                    {bondAnalytics.macaulayDuration.toFixed(3)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Years</div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Modified Dur
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                    {bondAnalytics.modifiedDuration.toFixed(3)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">% / 100bp</div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Convexity
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-amber-300 tabular-nums">
                    {bondAnalytics.convexity.toFixed(2)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Curvature</div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    DV01 (1 bp)
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-rose-300 tabular-nums">
                    ${bondAnalytics.dv01.toFixed(4)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Per ${faceValue} face</div>
                </div>
              </div>

              {/* Bond Cashflow Table */}
              <div className="rounded-xl border border-slate-800 bg-[#0f1522]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">
                      Discounted Cashflow Schedule
                    </h2>
                    <p className="text-xs text-slate-400 tabular-nums">
                      PV Coupons: ${fmtUsd(bondAnalytics.pvCoupons)} • PV Principal: $
                      {fmtUsd(bondAnalytics.pvPrincipal)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportBondCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    Export CSV
                  </button>
                </div>

                <div className="max-h-[430px] overflow-auto">
                  <table className="w-full border-collapse text-right text-xs tabular-nums">
                    <thead className="sticky top-0 bg-slate-900/95 backdrop-blur">
                      <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-2.5 text-left font-medium">Per</th>
                        <th className="px-4 py-2.5 font-medium">Year</th>
                        <th className="px-4 py-2.5 font-medium">Coupon</th>
                        <th className="px-4 py-2.5 font-medium">Principal</th>
                        <th className="px-4 py-2.5 font-medium">Total CF</th>
                        <th className="px-4 py-2.5 font-medium">DF</th>
                        <th className="px-4 py-2.5 font-medium">PV</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono">
                      {bondAnalytics.cashflows.map((row) => (
                        <tr key={row.period} className="hover:bg-slate-900/50">
                          <td className="px-4 py-2 text-left text-slate-300">{row.period}</td>
                          <td className="px-4 py-2 text-slate-400">{row.year.toFixed(2)}</td>
                          <td className="px-4 py-2 text-slate-200">${fmtUsd(row.couponCashflow)}</td>
                          <td className="px-4 py-2 text-slate-200">
                            ${fmtUsd(row.principalCashflow)}
                          </td>
                          <td className="px-4 py-2 font-medium text-emerald-300">
                            ${fmtUsd(row.totalCashflow)}
                          </td>
                          <td className="px-4 py-2 text-slate-400">
                            {row.discountFactor.toFixed(5)}
                          </td>
                          <td className="px-4 py-2 text-sky-300">${fmtUsd(row.presentValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MORTGAGE / LOAN AMORTIZATION + PREPAYMENT WATERFALL */}
        {activeTab === 'waterfall' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="space-y-4 xl:col-span-4">
              <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-4">
                <h2 className="mb-3 text-sm font-semibold text-slate-100">
                  Loan &amp; Prepayment Assumptions
                </h2>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="mb-1 block text-slate-400">Loan Principal ($)</label>
                    <input
                      type="number"
                      min={1000}
                      step={5000}
                      value={loanPrincipal}
                      onChange={(e) =>
                        setLoanPrincipal(Math.max(1000, parseFloat(e.target.value) || 0))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-slate-400">Note Rate (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={0.125}
                        value={loanRate}
                        onChange={(e) => setLoanRate(Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-slate-400">Term (Years)</label>
                      <input
                        type="number"
                        min={1}
                        max={40}
                        step={1}
                        value={loanTermYears}
                        onChange={(e) =>
                          setLoanTermYears(Math.max(1, parseInt(e.target.value, 10) || 1))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">
                      Conditional Prepayment Rate (CPR %/yr)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      step={0.5}
                      value={cprPct}
                      onChange={(e) =>
                        setCprPct(Math.min(60, Math.max(0, parseFloat(e.target.value) || 0)))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-amber-300 tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                    <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                      Implied SMM: {waterfall.smm.toFixed(4)}% / month
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-slate-400">
                      Extra Monthly Curtailment ($)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={extraMonthly}
                      onChange={(e) =>
                        setExtraMonthly(Math.max(0, parseFloat(e.target.value) || 0))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-[#090d14] px-3 py-2 font-mono text-slate-100 tabular-nums focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-5 xl:col-span-8">
              {/* Waterfall Summary KPIs */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Scheduled P&amp;I
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                    ${fmtUsd(waterfall.monthlyScheduledPayment)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Per month</div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Payoff Horizon
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-sky-300 tabular-nums">
                    {waterfall.payoffMonths} mo
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {(waterfall.payoffMonths / 12).toFixed(1)} yrs (vs {loanTermYears}y)
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Total Interest
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-amber-300 tabular-nums">
                    ${fmtUsd(waterfall.totalInterestPaid)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    Prepaid: ${fmtUsd(waterfall.totalPrepayments)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0f1522] p-3.5">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Interest Saved
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                    ${fmtUsd(waterfall.interestSavedVsNoPrepay)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Vs. 0% CPR baseline</div>
                </div>
              </div>

              {/* Waterfall Table */}
              <div className="rounded-xl border border-slate-800 bg-[#0f1522]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">
                      Cashflow &amp; Prepayment Waterfall Table
                    </h2>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {waterfall.schedule.length} monthly periods
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportWaterfallCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    Export CSV
                  </button>
                </div>

                <div className="max-h-[460px] overflow-auto">
                  <table className="w-full border-collapse text-right text-xs tabular-nums">
                    <thead className="sticky top-0 bg-slate-900/95 backdrop-blur">
                      <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="px-3 py-2.5 text-left font-medium">Mo</th>
                        <th className="px-3 py-2.5 font-medium">Beg Bal</th>
                        <th className="px-3 py-2.5 font-medium">Sched Pmt</th>
                        <th className="px-3 py-2.5 font-medium">Interest</th>
                        <th className="px-3 py-2.5 font-medium">Sched Prin</th>
                        <th className="px-3 py-2.5 font-medium">Prepay</th>
                        <th className="px-3 py-2.5 font-medium">End Bal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono">
                      {waterfall.schedule.map((row) => (
                        <tr key={row.period} className="hover:bg-slate-900/50">
                          <td className="px-3 py-2 text-left text-slate-300">{row.period}</td>
                          <td className="px-3 py-2 text-slate-300">
                            ${fmtUsd(row.beginningBalance)}
                          </td>
                          <td className="px-3 py-2 text-slate-200">
                            ${fmtUsd(row.scheduledPayment)}
                          </td>
                          <td className="px-3 py-2 text-amber-300">${fmtUsd(row.interest)}</td>
                          <td className="px-3 py-2 text-sky-300">
                            ${fmtUsd(row.scheduledPrincipal)}
                          </td>
                          <td className="px-3 py-2 text-emerald-300">${fmtUsd(row.prepayment)}</td>
                          <td className="px-3 py-2 text-slate-100">${fmtUsd(row.endingBalance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { Activity } from 'lucide-react';
import type { TickerInfo, ChainRow, Account, Position, PortfolioGreeks, DailyPnL, OrderTicket } from './types';

const API = '';

// ── Signal helpers ────────────────────────────────────────────────────────────

function deltaSignal(nd: number): { color: string; badge: string } {
  const a = Math.abs(nd);
  if (a < 0.10) return { color: '#4ade80', badge: 'NEUTRAL' };
  if (a < 0.25) return { color: '#fbbf24', badge: 'HEDGE SOON' };
  return { color: '#f87171', badge: 'HEDGE NOW ⚠' };
}

function gammaSignal(ng: number, nd: number): { color: string; badge: string } {
  if (ng < -0.05)                        return { color: '#f87171', badge: 'ΓBLEED ⚡' };
  if (ng > 0.05 && Math.abs(nd) > 0.15) return { color: '#4ade80', badge: 'ΓHARVEST ↯' };
  if (ng < -0.02)                        return { color: '#fb923c', badge: 'ΓWATCH' };
  return { color: '#64748b', badge: 'ΓSTABLE' };
}

function fmt(n: number | undefined, d = 2): string {
  if (n === undefined || n === null || isNaN(n)) return '-';
  return n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtPnl(n: number): string {
  const abs = Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (n >= 0 ? '+$' : '-$') + abs;
}

// ── Help ───────────────────────────────────────────────────────────────────────

function HelpTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '14px', fontFamily: 'monospace', fontSize: '11px' }}>
      <thead>
        <tr>
          {headers.map(h => (
            <th key={h} style={{ padding: '5px 8px', borderBottom: '1px solid rgba(255,255,255,0.15)', color: '#94a3b8', fontWeight: 700, fontSize: '10px', textAlign: 'left', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} style={{ background: i % 2 ? 'rgba(255,255,255,0.02)' : 'transparent' }}>
            {row.map((cell, j) => (
              <td key={j} style={{ padding: '5px 8px', borderBottom: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1', verticalAlign: 'top' }}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type HelpSec = { id: string; title: string; keywords: string; content: React.ReactNode };

const HELP_SECTIONS: HelpSec[] = [
  {
    id: 'layout',
    title: '1. App Layout',
    keywords: 'layout overview structure header ticker bar chain portfolio right panel order positions pnl history zones',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.7', color: '#cbd5e1', fontFamily: 'monospace' }}>
        <p style={{ marginBottom: '8px' }}>Five main zones stacked vertically:</p>
        <ul style={{ listStyle: 'disc', paddingLeft: '18px', lineHeight: '2.1', marginBottom: '10px' }}>
          <li><strong style={{ color: '#f8fafc' }}>Header</strong> — Ticker search (type any symbol + click Load)</li>
          <li><strong style={{ color: '#f8fafc' }}>Ticker Data Bar</strong> — Underlying stock price, IV stats, and chain controls</li>
          <li><strong style={{ color: '#f8fafc' }}>Portfolio Greeks Bar</strong> — Live risk summary for all open positions</li>
          <li><strong style={{ color: '#f8fafc' }}>Options Chain</strong> (left 9/12) — Side-by-side calls and puts grid</li>
          <li><strong style={{ color: '#f8fafc' }}>Right Panel</strong> (right 3/12) — Order Ticket and Positions tabs</li>
        </ul>
        <pre style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', padding: '10px', fontSize: '10px', color: '#475569', borderRadius: '4px', lineHeight: '1.6', overflow: 'auto' }}>{`┌─────────────────────────────────────────────────┐
│  Header — Ticker search                          │
├─────────────────────────────────────────────────┤
│  Ticker Data Bar — stock stats + controls        │
├─────────────────────────────────────────────────┤
│  Portfolio Greeks Bar — live risk summary        │
├──────────────────────────┬──────────────────────┤
│  Options Chain           │  Right Panel         │
│  Calls ◀ | Strike | Puts │  Order / Positions   │
└──────────────────────────┴──────────────────────┘`}</pre>
      </div>
    ),
  },
  {
    id: 'ticker-bar',
    title: '2. Ticker Data Bar',
    keywords: 'ticker price change bid ask volume vol high low iv implied volatility ivr iv rank hv30 historical volatility expiry expiration strikes filter atm',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '10px' }}>A horizontal strip of market data for the loaded stock. Scroll right if it does not all fit.</p>
        <HelpTable
          headers={['Label', 'What it means', 'Example']}
          rows={[
            ['▲/▼ %',   "Today's price change as % — green = up, red = down",                                        '▲ 1.84%'],
            ['Price',   'Last traded price of the stock',                                                              '131.42'],
            ['Change',  "Dollar change from yesterday's close",                                                        '+2.37'],
            ['Bid',     'Best current buy offer for the stock',                                                        '131.40'],
            ['Ask',     'Best current sell offer for the stock',                                                       '131.44'],
            ['Vol',     "Today's share volume traded",                                                                 '42.1M'],
            ['High',    'Intraday high (faint green)',                                                                 '132.10'],
            ['Low',     'Intraday low (faint red)',                                                                    '130.05'],
            ['IV',      'ATM Implied Volatility (%) — what the market prices in as expected future volatility',        '48.2%'],
            ['IVR',     'IV Rank 0–100: where today\'s IV sits vs. the 30-day range. >65 = elevated (sell premium). <30 = cheap (buy premium)', '72.4'],
            ['HV30',    '30-day Historical (realised) Volatility. If IV >> HV30, options are expensive.',              '38.1%'],
            ['Expiry',  'Dropdown — pick which expiration date to view in the chain',                                  '2025-05-16'],
            ['Strikes', 'Filter: 6, 10, 20, or ALL strikes shown, centred around the ATM strike',                     '10'],
          ]}
        />
        <div style={{ background: 'rgba(96,165,250,0.07)', border: '1px solid rgba(96,165,250,0.2)', borderRadius: '4px', padding: '8px 10px', fontSize: '10px', color: '#93c5fd' }}>
          <strong>Tip:</strong> IVR &gt; 65 and IV/HV30 &gt; 1.3 → options expensive → favour selling strategies.
          IVR &lt; 30 → options cheap → favour buying strategies.
        </div>
      </div>
    ),
  },
  {
    id: 'chain',
    title: '3. Options Chain Table',
    keywords: 'chain calls puts strike delta theta gamma vega bid ask volume open interest itm otm atm in the money out of the money buy sell click color highlight blue purple',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '10px' }}>The main grid. Calls on the left, puts on the right, Strike price in the centre. Click any price to open an order.</p>
        <pre style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', padding: '8px 10px', fontSize: '10px', color: '#475569', borderRadius: '4px', marginBottom: '12px', overflow: 'auto' }}>{`CALLS ◀                      │ Strike │                       PUTS ▶
Δ    Θ    Ask↑   Bid↓   Vol  │        │  Vol   Bid↓   Ask↑   Θ    Δ`}</pre>
        <HelpTable
          headers={['Column', 'Side', 'Meaning']}
          rows={[
            ['Δ Delta',  'Both',         'How much the option price moves per $1 stock move. Calls: 0 to +1. Puts: −1 to 0. ≈0.50 = ATM. ≈0.20 = far OTM. ≈0.80 = deep ITM.'],
            ['Θ Theta',  'Both',         'Daily time decay per contract. −0.05 = loses $5/day from time alone. Always negative for long options.'],
            ['Ask↑',     'Calls & Puts', 'The ask price — what you PAY to buy. Click it → BUY order opens (green hover).'],
            ['Bid↓',     'Calls & Puts', 'The bid price — what you RECEIVE if you sell. Click it → SELL order opens (red hover).'],
            ['Vol',      'Both',         "Today's contract volume. High volume vs. Open Interest signals unusual activity at that strike."],
            ['Strike',   'Centre',       'The exercise price. ATM row has a blue glow. Blue-tinted rows (calls side) = call is ITM. Purple-tinted rows (puts side) = put is ITM.'],
          ]}
        />
        <div style={{ background: 'rgba(74,222,128,0.07)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: '4px', padding: '8px 10px', fontSize: '10px', color: '#86efac' }}>
          Click <strong style={{ color: '#4ade80' }}>Ask↑</strong> to buy &nbsp;·&nbsp; Click <strong style={{ color: '#f87171' }}>Bid↓</strong> to sell &nbsp;·&nbsp; Hover a cell to see a tooltip confirming the side and price.
        </div>
      </div>
    ),
  },
  {
    id: 'order',
    title: '4. Order Ticket',
    keywords: 'order ticket buy sell limit price qty quantity contracts total cost cash after confirm cancel direction paper trade fill',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '10px' }}>Opens in the right panel when you click a price in the chain. Switch to the <strong>Order</strong> tab if needed.</p>
        <HelpTable
          headers={['Field', 'Description']}
          rows={[
            ['Contract',    'Symbol, strike, and type — e.g. NVDA $130 CALL'],
            ['Expiry',      'The expiration date selected in the ticker bar'],
            ['BUY / SELL',  'Toggle direction. Green = buy (deducts cash). Red = sell (credits cash, uses margin reserve).'],
            ['Limit Price', 'Pre-filled from the bid or ask. You can edit it. This is the fill price for paper trading.'],
            ['Qty',         'Number of contracts. Each contract = 100 shares. 1 contract @ $2.50 ask = $250 total cost.'],
            ['Total Cost',  'Limit Price × Qty × 100'],
            ['Cash After',  'Your cash balance immediately after this trade executes.'],
            ['Confirm',     'Submits the paper trade. Fills immediately at the limit price.'],
          ]}
        />
        <div style={{ background: 'rgba(251,191,36,0.07)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: '4px', padding: '8px 10px', fontSize: '10px', color: '#fcd34d' }}>
          <strong>Note:</strong> Short (sell) positions reserve 20% of notional as margin rather than the full premium.
          Starting paper cash is $100,000. Reset anytime via the account API.
        </div>
      </div>
    ),
  },
  {
    id: 'positions',
    title: '5. Positions Tab',
    keywords: 'positions open close last avg cost pnl profit loss percent delta theta gamma market value unrealized realized close button',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '10px' }}>Lists all open paper trades. Auto-refreshes every 30 seconds. Use the <strong>Positions</strong> tab in the right panel.</p>
        <HelpTable
          headers={['Field', 'Description']}
          rows={[
            ['Symbol + Strike + Type', 'e.g. NVDA $130 CALL'],
            ['BUY / SELL badge',       'Green = long position. Red = short position.'],
            ['Expiry · Qty × @ $cost', 'Expiration date, number of contracts, and average entry price'],
            ['Last',                   'Current mid-price: (bid + ask) / 2'],
            ['Δ Delta',                'Live delta of this specific position'],
            ['Θ Theta',                'Daily time decay for this position'],
            ['P&L',                    'Unrealized P&L = (Last − AvgCost) × Qty × 100 × direction (+1 buy / −1 sell)'],
            ['P&L %',                  'P&L as a percentage of the cost basis'],
            ['Close',                  'Closes at current mid-price, books realized P&L, and returns cash to account'],
          ]}
        />
      </div>
    ),
  },
  {
    id: 'portfolio-bar',
    title: '6. Portfolio Greeks Bar',
    keywords: 'portfolio greeks bar net delta gamma theta vega unrealized pnl cash neutral hedge soon hedge now gamma bleed harvest watch stable snapshot pnl history signals badge alerts',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '10px' }}>Real-time risk dashboard for your entire portfolio. Appears once you have at least one open position.</p>
        <HelpTable
          headers={['Label', 'What it means', 'Colour / Badge']}
          rows={[
            ['Δ Net Delta',    'Total directional exposure. 0 = delta neutral (not exposed to moves). +0.50 = like owning 50 shares. −0.50 = like shorting 50 shares.',
             'Green NEUTRAL (<0.10) · Yellow HEDGE SOON (0.10–0.25) · Red HEDGE NOW ⚠ (>0.25)'],
            ['Γ Net Gamma',    'Rate of change of delta. Positive = delta improves on any large move (long options). Negative = delta gets worse on large moves (short options — dangerous in volatile markets).',
             'Green ΓHARVEST · Red ΓBLEED ⚡ · Orange ΓWATCH · Grey ΓSTABLE'],
            ['Θ Daily Decay',  'Dollars earned or lost each calendar day from time passing alone. Positive = you earn (short options). Negative = you pay (long options).',
             'Green (earning) · Red (paying)'],
            ['ν Net Vega',     'If IV moves 1%, your P&L changes by this amount × 100. Long options = positive. Short options = negative.', 'Purple'],
            ['Unrealized P&L', 'Total mark-to-market P&L across all open positions right now.',  'Green / Red'],
            ['Cash',           'Remaining paper cash available to trade.',                        '—'],
          ]}
        />
        <p style={{ fontWeight: 700, color: '#64748b', fontSize: '10px', textTransform: 'uppercase', marginBottom: '6px' }}>Buttons (far right of the bar):</p>
        <ul style={{ listStyle: 'disc', paddingLeft: '18px', lineHeight: '2.2', fontSize: '11px' }}>
          <li><strong style={{ color: '#f8fafc' }}>Snapshot</strong> — Saves current Greeks + prices for all open positions. Click once per day to build P&L attribution history.</li>
          <li><strong style={{ color: '#f8fafc' }}>P&L History</strong> — Toggles the daily attribution table. Requires at least 2 snapshots taken on different days.</li>
        </ul>
      </div>
    ),
  },
  {
    id: 'pnl-history',
    title: '7. P&L History Table',
    keywords: 'pnl history daily attribution delta theta vega residual gamma slippage total snapshot decomposition breakdown',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '10px' }}>Shows how each day's P&L broke down by source. Click <strong>Snapshot</strong> once per day — after two snapshots on different days you will see your first row.</p>
        <HelpTable
          headers={['Column', 'Formula / Meaning']}
          rows={[
            ['Date',       'The trading day this row covers'],
            ['Δ Delta',    'P&L from the stock price moving: delta × (stock Δprice) × qty × 100'],
            ['Θ Theta',    'P&L purely from one day of time passing: theta × 1 day × qty × 100'],
            ['ν Vega',     'P&L from IV changing: vega × (IV change) × qty × 100'],
            ['Γ Residual', 'Everything else — mainly gamma curvature and slippage (Actual − Delta − Theta − Vega)'],
            ['Total',      'Actual total P&L for the day (sum of all four components)'],
          ]}
        />
        <div style={{ background: 'rgba(167,139,250,0.07)', border: '1px solid rgba(167,139,250,0.2)', borderRadius: '4px', padding: '8px 10px', fontSize: '10px', color: '#c4b5fd', marginTop: '4px' }}>
          <strong>Why this matters:</strong> You can see whether you profited from a directional move (delta), time decay (theta), a volatility change (vega), or a large gamma event — teaching you exactly what drove your P&L each day.
        </div>
      </div>
    ),
  },
  {
    id: 'strategy-covered-call',
    title: 'Strategy: Covered Call',
    keywords: 'covered call income premium sell otm out of the money weekly theta decay beginner neutral flat collect',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '6px', color: '#64748b', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700 }}>Goal: collect income when you expect the stock to trade flat</p>
        <p style={{ marginBottom: '10px' }}>Example: AAPL at $210, IVR 60, expecting little movement this week.</p>
        <ol style={{ paddingLeft: '18px', lineHeight: '2.2', marginBottom: '10px' }}>
          <li>Load <code style={{ color: '#60a5fa' }}>AAPL</code>. Select the next weekly expiry (7 days out).</li>
          <li>Find the call ~5% above price: e.g. <strong>$220 CALL</strong>. Check Delta ≈ 0.20 and Theta ≈ 0.08.</li>
          <li>Click <strong style={{ color: '#f87171' }}>Bid↓</strong> on the $220 CALL row → SELL order opens.</li>
          <li>Confirm 1 contract → collect ~$80 premium upfront.</li>
        </ol>
        <HelpTable
          headers={['Outcome at expiry', 'Result']}
          rows={[
            ['AAPL stays below $220', 'Call expires worthless — you keep all $80 ✓'],
            ['AAPL surges above $220', 'Short call loses value — close it to cap the loss'],
          ]}
        />
        <p style={{ color: '#64748b', fontSize: '10px' }}><strong style={{ color: '#94a3b8' }}>Watch the bar:</strong> Net Theta positive (earning daily decay). Net Delta mildly positive (benefits from small upward moves).</p>
      </div>
    ),
  },
  {
    id: 'strategy-long-put',
    title: 'Strategy: Long Put',
    keywords: 'long put buy directional bearish downside protection earnings drop negative delta hedge',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '6px', color: '#64748b', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700 }}>Goal: profit from a stock falling, or protect an existing long position</p>
        <p style={{ marginBottom: '10px' }}>Example: TSLA at $175, earnings next week, expecting a drop.</p>
        <ol style={{ paddingLeft: '18px', lineHeight: '2.2', marginBottom: '10px' }}>
          <li>Load <code style={{ color: '#60a5fa' }}>TSLA</code>. Select expiry just after the earnings date.</li>
          <li>Find the put at ~0.35 delta (moderately OTM): e.g. <strong>$165 PUT</strong>.</li>
          <li>Click <strong style={{ color: '#a78bfa' }}>Ask↑</strong> on the $165 PUT → BUY order opens.</li>
          <li>Buy 2 contracts → total cost ~$600.</li>
        </ol>
        <HelpTable
          headers={['Outcome', 'Result']}
          rows={[
            ['TSLA drops to $155', 'Put worth ~$1,000 → P&L ≈ +$400 ✓'],
            ['TSLA rallies',       'Put loses value — max loss = $600 (premium paid)'],
          ]}
        />
        <p style={{ color: '#64748b', fontSize: '10px' }}><strong style={{ color: '#94a3b8' }}>Watch the bar:</strong> Net Delta turns negative (profits on drops). Theta is negative — time works against you, so you need the move to happen soon.</p>
      </div>
    ),
  },
  {
    id: 'strategy-short-strangle',
    title: 'Strategy: Short Strangle',
    keywords: 'short strangle sell premium both sides otm call put income range bound neutral high iv ivr elevated iron condor',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '6px', color: '#64748b', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700 }}>Goal: collect premium from both sides when IV is elevated and a range-bound market is expected</p>
        <p style={{ marginBottom: '10px' }}>Example: SPY at $520, IVR 75, expecting SPY to stay in a range for 3–4 weeks.</p>
        <ol style={{ paddingLeft: '18px', lineHeight: '2.2', marginBottom: '10px' }}>
          <li>Load <code style={{ color: '#60a5fa' }}>SPY</code>. Select expiry 3–4 weeks out.</li>
          <li>Sell OTM call (~0.15 delta, e.g. <strong>$535 CALL</strong>) — click Bid↓ → SELL.</li>
          <li>Sell OTM put (~0.15 delta, e.g. <strong>$505 PUT</strong>) — click Bid↓ → SELL.</li>
          <li>Collect ~$200–$400 total premium from both legs.</li>
        </ol>
        <HelpTable
          headers={['Outcome at expiry', 'Result']}
          rows={[
            ['SPY stays $505–$535',  'Both expire worthless — keep all premium ✓'],
            ['SPY breaks above $535','Short call bleeds — close it or roll it higher'],
            ['SPY drops below $505', 'Short put bleeds — close it or roll it lower'],
          ]}
        />
        <p style={{ color: '#64748b', fontSize: '10px' }}><strong style={{ color: '#94a3b8' }}>Watch the bar:</strong> Net Delta near zero (NEUTRAL badge). Theta positive (earning daily). Gamma negative (ΓWATCH/ΓBLEED) — that is the tradeoff you accept. If HEDGE NOW ⚠ appears, SPY has moved too far and you need to adjust a leg.</p>
      </div>
    ),
  },
  {
    id: 'strategy-long-straddle',
    title: 'Strategy: Long Straddle',
    keywords: 'long straddle buy both sides atm volatility earnings event gamma harvest cheap iv low ivr big move direction unknown',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <p style={{ marginBottom: '6px', color: '#64748b', fontSize: '10px', textTransform: 'uppercase', fontWeight: 700 }}>Goal: profit from a large move in either direction (best before earnings or major events)</p>
        <p style={{ marginBottom: '10px' }}>Example: NVDA earnings in 3 days, IVR 25 (cheap IV), expecting a big move but unsure which way.</p>
        <ol style={{ paddingLeft: '18px', lineHeight: '2.2', marginBottom: '10px' }}>
          <li>Load <code style={{ color: '#60a5fa' }}>NVDA</code>. Select the expiry that covers the earnings date.</li>
          <li>Find the ATM row (the blue-glowing strike, e.g. <strong>$130</strong>).</li>
          <li>Buy the <strong>$130 CALL</strong> (click Ask↑) and the <strong>$130 PUT</strong> (click Ask↑).</li>
          <li>Total cost ≈ $1,000 for 1 contract each. Break-even = $10 move in either direction by expiry.</li>
        </ol>
        <HelpTable
          headers={['Outcome', 'Result']}
          rows={[
            ['NVDA moves > $10 up or down', 'One leg profits more than the other costs ✓'],
            ['NVDA barely moves',            'Both options decay — max loss = ~$1,000 premium paid'],
          ]}
        />
        <p style={{ color: '#64748b', fontSize: '10px' }}><strong style={{ color: '#94a3b8' }}>Watch the bar:</strong> Net Delta starts near zero. After a large move, delta drifts strongly in one direction — that is your P&L signal. Gamma positive (ΓHARVEST badge appears if the move is large enough).</p>
      </div>
    ),
  },
  {
    id: 'greeks-reference',
    title: 'Greeks Quick Reference',
    keywords: 'greeks delta theta gamma vega rho reference table long short positive negative iv volatility time decay curvature summary cheat sheet',
    content: (
      <div style={{ fontSize: '11px', lineHeight: '1.6', color: '#cbd5e1' }}>
        <HelpTable
          headers={['Greek', 'Symbol', 'Long option', 'Short option', 'Favour when…']}
          rows={[
            ['Delta', 'Δ', '+0 to +1 (call) / −1 to 0 (put)', 'Opposite sign',       'You want directional exposure to the stock'],
            ['Theta', 'Θ', 'Negative — you pay daily',          'Positive — you earn', 'Selling options — time decay works in your favour'],
            ['Gamma', 'Γ', 'Positive — delta accelerates',      'Negative — hurts on big moves', 'Long before events; short in calm, range-bound markets'],
            ['Vega',  'ν', 'Positive — gain when IV rises',     'Negative — gain when IV falls', 'Long before events (IV expansion); short after an IV spike'],
            ['Rho',   'ρ', 'Small positive effect',             'Small negative effect', 'Interest rate sensitivity — minor for short-dated options'],
          ]}
        />
        <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '4px', padding: '10px', fontFamily: 'monospace', fontSize: '10px', color: '#64748b', lineHeight: '2' }}>
          <p style={{ color: '#60a5fa', fontWeight: 700, marginBottom: '6px', textTransform: 'uppercase', fontSize: '9px', letterSpacing: '0.05em' }}>IV / HV30 Rule of Thumb</p>
          <p>IV &gt; HV30 → options expensive → favour selling (Iron Condor, Short Strangle)</p>
          <p>IV &lt; HV30 → options cheap → favour buying (Long Straddle, Long Call / Put)</p>
          <p>IVR &gt; 65 + neutral outlook → Short Strangle or Iron Condor</p>
          <p>IVR &lt; 30 + big event ahead → Long Straddle or Long Strangle</p>
          <p>Clear directional view → Long Call, Long Put, or a vertical spread</p>
        </div>
      </div>
    ),
  },
];

function HelpModal({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const lq = q.toLowerCase();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const filtered = lq.trim() === ''
    ? HELP_SECTIONS
    : HELP_SECTIONS.filter(s =>
        s.title.toLowerCase().includes(lq) || s.keywords.toLowerCase().includes(lq)
      );

  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(2,4,8,0.92)', zIndex: 9000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '32px 16px', overflowY: 'auto' }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{ background: '#0d1117', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px', width: '100%', maxWidth: '820px', boxShadow: '0 25px 60px rgba(0,0,0,0.7)', display: 'flex', flexDirection: 'column', maxHeight: '86vh' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 18px', borderBottom: '1px solid rgba(255,255,255,0.1)', flexShrink: 0, background: '#0a0c10', borderRadius: '8px 8px 0 0' }}>
          <span style={{ color: '#60a5fa', fontSize: '13px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.08em', fontFamily: 'monospace' }}>
            QOV <span style={{ color: '#94a3b8', fontWeight: 400 }}>User Guide</span>
          </span>
          <div style={{ flex: 1 }} />
          <input
            autoFocus
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search guide…"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '4px', padding: '5px 10px', fontSize: '11px', color: '#f1f5f9', outline: 'none', width: '200px', fontFamily: 'monospace' }}
          />
          <button
            onClick={onClose}
            style={{ color: '#64748b', fontSize: '20px', lineHeight: 1, background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', marginLeft: '4px' }}
          >×</button>
        </div>
        {/* Body */}
        <div style={{ overflowY: 'auto', padding: '20px 24px', flex: 1 }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '48px', textAlign: 'center', color: '#475569', fontSize: '12px', fontFamily: 'monospace' }}>
              No sections match "{q}"
            </div>
          ) : (
            filtered.map(sec => (
              <div key={sec.id} style={{ marginBottom: '28px', paddingBottom: '28px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <h3 style={{ color: '#60a5fa', fontWeight: 900, fontSize: '12px', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.06em', fontFamily: 'monospace' }}>
                  {sec.title}
                </h3>
                {sec.content}
              </div>
            ))
          )}
        </div>
        {/* Footer */}
        <div style={{ padding: '8px 18px', borderTop: '1px solid rgba(255,255,255,0.06)', background: '#080a0e', borderRadius: '0 0 8px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <span style={{ fontSize: '10px', color: '#334155', fontFamily: 'monospace' }}>
            {filtered.length} / {HELP_SECTIONS.length} sections &nbsp;·&nbsp; click outside or Esc to close
          </span>
          <span style={{ fontSize: '10px', color: '#334155', fontFamily: 'monospace' }}>QuantKube QOV · Paper Trading</span>
        </div>
      </div>
    </div>
  );
}

// ── Presentational atoms ──────────────────────────────────────────────────────

function DataCell({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRight: '1px solid rgba(255,255,255,0.15)', gap: '4px' }}>
      <span style={{ color: '#475569', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ color: color || '#cbd5e1' }}>{value}</span>
    </div>
  );
}

function PortCell({ label, value, color, badge, badgeColor }: { label: string; value: string; color?: string; badge?: string; badgeColor?: string }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', padding: '5px 12px', borderRight: '1px solid rgba(255,255,255,0.1)', gap: '6px' }}>
      <span style={{ color: '#475569', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase' }}>{label}</span>
      <span style={{ color: color || '#94a3b8', fontWeight: '700', fontSize: '12px', fontFamily: 'monospace' }}>{value}</span>
      {badge && (
        <span style={{ fontSize: '8px', fontWeight: '900', color: badgeColor || '#64748b', background: 'rgba(255,255,255,0.05)', padding: '1px 5px', borderRadius: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {badge}
        </span>
      )}
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [inputTicker, setInputTicker]   = useState('AAPL');
  const [ticker, setTicker]             = useState('AAPL');
  const [tickerInfo, setTickerInfo]     = useState<TickerInfo | null>(null);
  const [expiries, setExpiries]         = useState<string[]>([]);
  const [selectedExpiry, setSelectedExpiry] = useState('');
  const [chainRows, setChainRows]       = useState<ChainRow[]>([]);
  const [numStrikes, setNumStrikes]     = useState(10);
  const [loading, setLoading]           = useState(false);

  const [account, setAccount]           = useState<Account | null>(null);
  const [positions, setPositions]       = useState<Position[]>([]);
  const [portfolio, setPortfolio]       = useState<PortfolioGreeks | null>(null);
  const [dailyPnl, setDailyPnl]         = useState<DailyPnL[]>([]);
  const [showHistory, setShowHistory]   = useState(false);

  const [orderTicket, setOrderTicket]   = useState<OrderTicket | null>(null);
  const [orderQty, setOrderQty]         = useState(1);
  const [rightTab, setRightTab]         = useState<'order' | 'positions'>('positions');
  const [orderStatus, setOrderStatus]   = useState<string | null>(null);
  const [snapMsg, setSnapMsg]           = useState<string | null>(null);
  const [showHelp, setShowHelp]         = useState(false);

  // ── fetch helpers ──────────────────────────────────────────────────────────

  const loadChain = useCallback(async (sym: string, expiry: string) => {
    if (!expiry) return;
    try {
      const res = await axios.get(`${API}/api/chain/${sym}?expiry=${expiry}`);
      setChainRows(res.data);
    } catch (e) { console.error('chain', e); }
  }, []);

  const loadTicker = useCallback(async (sym: string) => {
    setLoading(true);
    try {
      const [ti, ex] = await Promise.all([
        axios.get(`${API}/api/ticker/${sym}`),
        axios.get(`${API}/api/expiries/${sym}`),
      ]);
      setTickerInfo(ti.data);
      const exps: string[] = ex.data;
      setExpiries(exps);
      if (exps.length > 0) {
        setSelectedExpiry(exps[0]);
        await loadChain(sym, exps[0]);
      }
    } catch (e) { console.error('ticker', e); }
    finally { setLoading(false); }
  }, [loadChain]);

  const loadPortfolio = useCallback(async () => {
    try {
      const [pos, port, acc] = await Promise.all([
        axios.get(`${API}/api/positions`),
        axios.get(`${API}/api/portfolio/greeks`),
        axios.get(`${API}/api/account`),
      ]);
      setPositions(pos.data);
      setPortfolio(port.data);
      setAccount(acc.data);
    } catch (e) { console.error('portfolio', e); }
  }, []);

  const loadDailyPnl = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/api/pnl/daily`);
      setDailyPnl(res.data);
    } catch (e) { console.error('pnl', e); }
  }, []);

  useEffect(() => { loadTicker(ticker); loadPortfolio(); }, []);
  useEffect(() => {
    const iv = setInterval(loadPortfolio, 30000);
    return () => clearInterval(iv);
  }, [loadPortfolio]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const sym = inputTicker.toUpperCase();
    setTicker(sym);
    loadTicker(sym);
  };

  const handleExpiryChange = (exp: string) => {
    setSelectedExpiry(exp);
    loadChain(ticker, exp);
  };

  // ── order flow ─────────────────────────────────────────────────────────────

  const openOrder = (strike: number, type: 'call' | 'put', direction: 'buy' | 'sell', price: number) => {
    setOrderTicket({ symbol: ticker, strike, expiry: selectedExpiry, type, direction, price });
    setOrderQty(1);
    setOrderStatus(null);
    setRightTab('order');
  };

  const submitOrder = async () => {
    if (!orderTicket) return;
    try {
      await axios.post(`${API}/api/orders`, {
        symbol: orderTicket.symbol, strike: orderTicket.strike,
        expiry: orderTicket.expiry, type: orderTicket.type,
        direction: orderTicket.direction, qty: orderQty,
        limitPrice: orderTicket.price,
      });
      setOrderStatus('filled');
      await loadPortfolio();
      setTimeout(() => { setOrderTicket(null); setRightTab('positions'); setOrderStatus(null); }, 1500);
    } catch (e: any) {
      setOrderStatus(e?.response?.data?.detail || 'Order failed');
    }
  };

  const closePosition = async (pid: string) => {
    try {
      await axios.post(`${API}/api/positions/${pid}/close`);
      await loadPortfolio();
    } catch (e) { console.error('close', e); }
  };

  const takeSnapshot = async () => {
    try {
      const res = await axios.post(`${API}/api/pnl/snapshot`);
      setSnapMsg(`Snapshot saved (${res.data.snapped} position${res.data.snapped !== 1 ? 's' : ''})`);
      setTimeout(() => setSnapMsg(null), 3000);
      if (showHistory) loadDailyPnl();
    } catch (e) { console.error('snapshot', e); }
  };

  const toggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next) loadDailyPnl();
  };

  // ── filtered strikes ───────────────────────────────────────────────────────

  const filteredStrikes = useMemo(() => {
    if (!chainRows.length) return [];
    if (numStrikes === 0) return chainRows;
    const price = tickerInfo?.price || 0;
    let atmIdx = 0, minDiff = Infinity;
    chainRows.forEach((r, i) => { const d = Math.abs(r.strike - price); if (d < minDiff) { minDiff = d; atmIdx = i; } });
    const half  = Math.floor(numStrikes / 2);
    const start = Math.max(0, atmIdx - half);
    return chainRows.slice(start, Math.min(chainRows.length, start + numStrikes));
  }, [chainRows, numStrikes, tickerInfo?.price]);

  // ── signals ────────────────────────────────────────────────────────────────

  const dSig = portfolio ? deltaSignal(portfolio.netDelta) : null;
  const gSig = portfolio ? gammaSignal(portfolio.netGamma, portfolio.netDelta) : null;

  const cs = { border: '1px solid rgba(255,255,255,0.4)' };

  // ── render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-[#020408] text-slate-300 font-sans selection:bg-blue-500/30">

      {/* Header */}
      <header className="h-12 bg-[#0a0c10] border-b border-white/5 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-blue-500" />
          <span className="text-white font-black tracking-tighter text-sm uppercase">
            QuantKube <span className="text-blue-500">QOV</span>
          </span>
        </div>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input type="text" value={inputTicker} onChange={e => setInputTicker(e.target.value.toUpperCase())}
            className="bg-white/5 border border-white/10 rounded px-3 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 w-24 text-white uppercase font-bold"
            placeholder="TICKER" />
          <button type="submit" className="bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold px-3 rounded uppercase">Load</button>
        </form>
        <button
          onClick={() => setShowHelp(true)}
          className="ml-3 text-[10px] font-bold px-3 py-1 rounded uppercase border border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-all tracking-wider"
        >
          Help
        </button>
      </header>

      <main className="p-2 space-y-1">

        {/* Ticker data bar */}
        {tickerInfo && (
          <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', whiteSpace: 'nowrap', background: '#0d0f14', border: '1px solid rgba(255,255,255,0.4)', fontSize: '11px', fontFamily: 'monospace', overflowX: 'auto' }} className="no-scrollbar shadow-lg">
            <div style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRight: '1px solid rgba(255,255,255,0.15)', gap: '4px' }}>
              <span style={{ color: '#475569', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase' }}>Ticker</span>
              <span style={{ color: 'white', fontWeight: '900' }}>{tickerInfo.symbol}</span>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRight: '1px solid rgba(255,255,255,0.15)', fontWeight: 'bold', color: tickerInfo.change >= 0 ? '#4ade80' : '#f87171' }}>
              {tickerInfo.change >= 0 ? '▲' : '▼'} {fmt(Math.abs(tickerInfo.changePct))}%
            </div>
            <DataCell label="Price"  value={fmt(tickerInfo.price)} />
            <DataCell label="Change" value={(tickerInfo.change >= 0 ? '+' : '') + fmt(tickerInfo.change)} color={tickerInfo.change >= 0 ? '#4ade80' : '#f87171'} />
            <DataCell label="Bid"    value={fmt(tickerInfo.bid)} />
            <DataCell label="Ask"    value={fmt(tickerInfo.ask)} />
            <DataCell label="Vol"    value={tickerInfo.volume} color="#94a3b8" />
            <DataCell label="High"   value={fmt(tickerInfo.high)} color="rgba(74,222,128,0.6)" />
            <DataCell label="Low"    value={fmt(tickerInfo.low)}  color="rgba(248,113,113,0.6)" />
            <DataCell label="IV"     value={fmt(tickerInfo.iv) + '%'}    color="#c084fc" />
            <DataCell label="IVR"    value={fmt(tickerInfo.ivRank)}      color="#60a5fa" />
            <DataCell label="HV30"   value={fmt(tickerInfo.hv30) + '%'} />
            <div style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRight: '1px solid rgba(255,255,255,0.15)', color: '#475569' }}>
              {new Date().toISOString().split('T')[0]}
            </div>
            {/* Expiry selector */}
            <div style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRight: '1px solid rgba(255,255,255,0.15)', gap: '6px' }}>
              <span style={{ color: '#475569', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase' }}>Expiry</span>
              <select value={selectedExpiry} onChange={e => handleExpiryChange(e.target.value)}
                className="bg-[#0a0c10] border border-white/20 rounded px-2 py-0.5 text-[10px] font-bold text-blue-400 focus:outline-none">
                {expiries.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
            {/* Strike filter */}
            <div style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRight: '1px solid rgba(255,255,255,0.15)', gap: '6px' }}>
              <span style={{ color: '#475569', fontWeight: 'bold', fontSize: '9px', textTransform: 'uppercase' }}>Strikes</span>
              <div style={{ display: 'flex', gap: '3px' }}>
                {[6, 10, 20, 0].map(v => (
                  <button key={v} onClick={() => setNumStrikes(v)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-all ${numStrikes === v ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/10 text-slate-500'}`}>
                    {v === 0 ? 'ALL' : v}
                  </button>
                ))}
              </div>
            </div>
            {loading && (
              <div style={{ marginLeft: 'auto', padding: '4px 10px' }} className="flex items-center gap-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                <span style={{ color: '#475569', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase' }}>Loading</span>
              </div>
            )}
          </div>
        )}

        {/* Portfolio Greeks bar */}
        {portfolio && dSig && gSig && (
          <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', whiteSpace: 'nowrap', background: '#080a0e', border: '1px solid rgba(255,255,255,0.25)', fontSize: '11px', fontFamily: 'monospace', overflowX: 'auto' }} className="no-scrollbar">
            <PortCell label="Δ Net Delta"    value={fmt(portfolio.netDelta, 3)} color={dSig.color} badge={dSig.badge} badgeColor={dSig.color} />
            <PortCell label="Γ Net Gamma"    value={fmt(portfolio.netGamma, 4)} color={gSig.color} badge={gSig.badge} badgeColor={gSig.color} />
            <PortCell label="Θ Daily Decay"  value={fmtPnl(portfolio.netTheta * 100)} color={portfolio.netTheta >= 0 ? '#4ade80' : '#f87171'} />
            <PortCell label="ν Net Vega"     value={fmt(portfolio.netVega, 3)} color="#a78bfa" />
            <PortCell label="Unrealized P&L" value={fmtPnl(portfolio.totalPnL)} color={portfolio.totalPnL >= 0 ? '#4ade80' : '#f87171'} />
            <PortCell label="Cash"           value={'$' + portfolio.cashBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} color="#94a3b8" />
            {account && (
              <PortCell label="Start" value={'$' + account.startingBalance.toLocaleString()} color="#475569" />
            )}
            <div style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px' }}>
              {snapMsg && <span style={{ color: '#4ade80', fontSize: '9px', fontWeight: 'bold' }}>{snapMsg}</span>}
              <button onClick={takeSnapshot}
                className="px-2 py-1 bg-white/5 border border-white/10 rounded text-[9px] font-bold text-slate-400 hover:bg-white/10 uppercase tracking-wider">
                Snapshot
              </button>
              <button onClick={toggleHistory}
                className={`px-2 py-1 border rounded text-[9px] font-bold uppercase tracking-wider transition-all ${showHistory ? 'bg-blue-600/20 border-blue-500/40 text-blue-400' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'}`}>
                P&L History
              </button>
            </div>
          </div>
        )}

        {/* P&L History table (collapsible) */}
        {showHistory && (
          <div className="bg-[#080a0e] border border-white/15 p-3" style={{ fontFamily: 'monospace', fontSize: '11px' }}>
            <div className="text-[10px] font-bold text-slate-400 uppercase mb-2 tracking-wider">
              Daily P&L Attribution — delta · theta · vega · residual (gamma + slippage)
            </div>
            {dailyPnl.length === 0 ? (
              <p className="text-slate-600 text-[10px] py-4">
                No data yet. Click <strong className="text-slate-400">Snapshot</strong> today and again tomorrow — each pair of snapshots generates one row of attribution.
              </p>
            ) : (
              <table className="w-full border-collapse text-right" style={{ fontSize: '11px' }}>
                <thead>
                  <tr className="text-[9px] text-slate-500 uppercase border-b border-white/10">
                    <th className="text-left pr-4 py-1.5 font-bold">Date</th>
                    <th className="pr-4 py-1.5 font-bold text-blue-400">Δ Delta</th>
                    <th className="pr-4 py-1.5 font-bold text-red-400">Θ Theta</th>
                    <th className="pr-4 py-1.5 font-bold text-purple-400">ν Vega</th>
                    <th className="pr-4 py-1.5 font-bold text-slate-400">Γ Residual</th>
                    <th className="py-1.5 font-black text-white">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyPnl.map(row => (
                    <tr key={row.date} className="border-t border-white/5 hover:bg-white/[0.02]">
                      <td className="text-left pr-4 py-1.5 text-slate-400">{row.date}</td>
                      <td className={`pr-4 py-1.5 tabular-nums ${row.deltaPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtPnl(row.deltaPnl)}</td>
                      <td className={`pr-4 py-1.5 tabular-nums ${row.thetaPnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtPnl(row.thetaPnl)}</td>
                      <td className={`pr-4 py-1.5 tabular-nums ${row.vegaPnl  >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtPnl(row.vegaPnl)}</td>
                      <td className={`pr-4 py-1.5 tabular-nums ${row.residual >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtPnl(row.residual)}</td>
                      <td className={`py-1.5 tabular-nums font-black text-sm ${row.total >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtPnl(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Main grid: chain + right panel */}
        <div className="grid grid-cols-12 gap-1">

          {/* Chain table */}
          <div className="col-span-9">
            <div className="bg-[#080a0e] shadow-2xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.4)' }}>
              <div className="overflow-x-auto">
                <table className="w-full text-center" style={{ borderCollapse: 'collapse' }}>
                  <thead>
                    <tr className="text-[10px] text-slate-500 font-bold uppercase bg-[#12161b]">
                      <th style={cs} className="px-1 py-2 w-12">Δ</th>
                      <th style={cs} className="px-1 py-2 w-12">Θ</th>
                      <th style={cs} className="px-1 py-2 w-16 text-green-400/70">Ask↑</th>
                      <th style={cs} className="px-1 py-2 w-16 text-red-400/70">Bid↓</th>
                      <th style={cs} className="px-1 py-2 w-10">Vol</th>
                      <th style={cs} className="px-3 py-2 bg-blue-600 text-white w-24">Strike</th>
                      <th style={cs} className="px-1 py-2 w-10">Vol</th>
                      <th style={cs} className="px-1 py-2 w-16 text-red-400/70">Bid↓</th>
                      <th style={cs} className="px-1 py-2 w-16 text-green-400/70">Ask↑</th>
                      <th style={cs} className="px-1 py-2 w-12">Θ</th>
                      <th style={cs} className="px-1 py-2 w-12">Δ</th>
                    </tr>
                    <tr className="text-[9px] font-bold bg-[#0d1117]">
                      <th style={{ ...cs, color: 'rgba(96,165,250,0.4)' }} colSpan={4} className="py-0.5">◀ CALLS</th>
                      <th style={cs} className="py-0.5" />
                      <th style={cs} className="py-0.5 bg-blue-900/10" />
                      <th style={cs} className="py-0.5" />
                      <th style={{ ...cs, color: 'rgba(192,132,252,0.4)' }} colSpan={4} className="py-0.5">PUTS ▶</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono text-[11px]">
                    {filteredStrikes.map((row, i) => {
                      const price    = tickerInfo?.price || 0;
                      const itmCall  = row.strike < price;
                      const itmPut   = row.strike > price;
                      const isATM    = Math.abs(row.strike - price) < 1.5;
                      return (
                        <tr key={i} className={`hover:bg-white/[0.03] transition-colors ${isATM ? 'bg-blue-500/[0.02]' : ''}`}>
                          {/* Call Δ */}
                          <td style={cs} className={`px-1 py-1.5 tabular-nums ${itmCall ? 'bg-blue-500/10 text-blue-200/80' : 'text-slate-500'}`}>{fmt(row.callDelta)}</td>
                          {/* Call Θ */}
                          <td style={cs} className={`px-1 py-1.5 tabular-nums text-red-500/40 ${itmCall ? 'bg-blue-500/10' : ''}`}>{fmt(row.callTheta)}</td>
                          {/* Call Ask → BUY */}
                          <td style={cs} title={`BUY ${ticker} $${row.strike}C @ ${row.callAsk}`}
                            className={`px-1 py-1.5 tabular-nums font-bold cursor-pointer text-blue-400 hover:bg-green-600/25 hover:text-green-300 transition-all ${itmCall ? 'bg-blue-500/15' : ''}`}
                            onClick={() => openOrder(row.strike, 'call', 'buy', row.callAsk)}>
                            {fmt(row.callAsk)}
                          </td>
                          {/* Call Bid → SELL */}
                          <td style={cs} title={`SELL ${ticker} $${row.strike}C @ ${row.callBid}`}
                            className={`px-1 py-1.5 tabular-nums cursor-pointer text-blue-400/60 hover:bg-red-600/25 hover:text-red-300 transition-all ${itmCall ? 'bg-blue-500/10' : ''}`}
                            onClick={() => openOrder(row.strike, 'call', 'sell', row.callBid)}>
                            {fmt(row.callBid)}
                          </td>
                          {/* Call Vol */}
                          <td style={cs} className={`px-1 py-1.5 tabular-nums text-slate-600 text-[10px] ${itmCall ? 'bg-blue-500/5' : ''}`}>{row.callVolume > 0 ? row.callVolume.toLocaleString() : '-'}</td>
                          {/* Strike */}
                          <td style={cs} className={`px-3 py-1.5 text-xs font-black text-white tabular-nums bg-[#161b22] shadow-inner ${isATM ? 'ring-1 ring-blue-500/40' : ''}`}>
                            {row.strike.toFixed(1)}
                          </td>
                          {/* Put Vol */}
                          <td style={cs} className={`px-1 py-1.5 tabular-nums text-slate-600 text-[10px] ${itmPut ? 'bg-purple-500/5' : ''}`}>{row.putVolume > 0 ? row.putVolume.toLocaleString() : '-'}</td>
                          {/* Put Bid → SELL */}
                          <td style={cs} title={`SELL ${ticker} $${row.strike}P @ ${row.putBid}`}
                            className={`px-1 py-1.5 tabular-nums cursor-pointer text-purple-400/60 hover:bg-red-600/25 hover:text-red-300 transition-all ${itmPut ? 'bg-purple-500/10' : ''}`}
                            onClick={() => openOrder(row.strike, 'put', 'sell', row.putBid)}>
                            {fmt(row.putBid)}
                          </td>
                          {/* Put Ask → BUY */}
                          <td style={cs} title={`BUY ${ticker} $${row.strike}P @ ${row.putAsk}`}
                            className={`px-1 py-1.5 tabular-nums font-bold cursor-pointer text-purple-400 hover:bg-green-600/25 hover:text-green-300 transition-all ${itmPut ? 'bg-purple-500/15' : ''}`}
                            onClick={() => openOrder(row.strike, 'put', 'buy', row.putAsk)}>
                            {fmt(row.putAsk)}
                          </td>
                          {/* Put Θ */}
                          <td style={cs} className={`px-1 py-1.5 tabular-nums text-red-500/40 ${itmPut ? 'bg-purple-500/10' : ''}`}>{fmt(row.putTheta)}</td>
                          {/* Put Δ */}
                          <td style={cs} className={`px-1 py-1.5 tabular-nums ${itmPut ? 'bg-purple-500/10 text-purple-200/80' : 'text-slate-500'}`}>{fmt(row.putDelta)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-[9px] text-slate-700 mt-0.5 font-mono px-1">Ask↑ = click to buy · Bid↓ = click to sell · hover to confirm side</p>
          </div>

          {/* Right panel */}
          <div className="col-span-3">
            <div className="bg-[#0a0c10] border border-white/20 shadow-2xl flex flex-col" style={{ minHeight: '400px' }}>

              {/* Tabs */}
              <div className="flex border-b border-white/10 flex-shrink-0">
                {(['order', 'positions'] as const).map(tab => (
                  <button key={tab} onClick={() => setRightTab(tab)}
                    className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-wider transition-all ${rightTab === tab ? 'text-blue-400 border-b-2 border-blue-500 bg-blue-500/5' : 'text-slate-600 hover:text-slate-400'}`}>
                    {tab === 'positions' && positions.length > 0
                      ? <>{tab} <span className="ml-1 bg-blue-600 text-white rounded-full px-1.5 py-0.5 text-[8px]">{positions.length}</span></>
                      : tab}
                  </button>
                ))}
              </div>

              {/* Order ticket */}
              {rightTab === 'order' && (
                <div className="p-3 space-y-3 font-mono text-[11px] flex-1">
                  {orderTicket ? (
                    <>
                      <div className="bg-white/5 border border-white/10 rounded p-2">
                        <p className="text-[9px] text-slate-500 uppercase font-bold mb-0.5">Contract</p>
                        <p className="text-white font-black text-sm">{orderTicket.symbol} ${orderTicket.strike} {orderTicket.type.toUpperCase()}</p>
                        <p className="text-slate-400 text-[10px]">{orderTicket.expiry}</p>
                      </div>

                      <div className="flex gap-2">
                        {(['buy', 'sell'] as const).map(dir => (
                          <button key={dir} onClick={() => setOrderTicket(t => t ? { ...t, direction: dir } : t)}
                            className={`flex-1 py-1.5 rounded text-[10px] font-black uppercase transition-all ${orderTicket.direction === dir ? (dir === 'buy' ? 'bg-green-600 text-white' : 'bg-red-600 text-white') : 'bg-white/5 text-slate-500 border border-white/10'}`}>
                            {dir}
                          </button>
                        ))}
                      </div>

                      <div>
                        <label className="text-[9px] text-slate-500 uppercase font-black block mb-1">Limit Price</label>
                        <input type="number" step="0.01" value={orderTicket.price}
                          onChange={e => setOrderTicket(t => t ? { ...t, price: parseFloat(e.target.value) } : t)}
                          className="w-full bg-[#020408] border border-white/20 rounded px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:ring-1 focus:ring-blue-500" />
                      </div>

                      <div>
                        <label className="text-[9px] text-slate-500 uppercase font-black block mb-1">Qty (contracts)</label>
                        <input type="number" min={1} value={orderQty}
                          onChange={e => setOrderQty(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full bg-[#020408] border border-white/20 rounded px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:ring-1 focus:ring-blue-500" />
                      </div>

                      <div className="bg-white/[0.02] border border-white/10 rounded p-2 space-y-1 text-[10px]">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Total Cost</span>
                          <span className="text-white font-black">${(orderTicket.price * orderQty * 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                        {account && (() => {
                          const cash = account.cashBalance;
                          const cost = orderTicket.price * orderQty * 100;
                          const after = orderTicket.direction === 'buy' ? cash - cost : cash + cost;
                          return (
                            <div className="flex justify-between">
                              <span className="text-slate-500">Cash After</span>
                              <span className={`font-bold ${after >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                                ${after.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          );
                        })()}
                      </div>

                      {orderStatus === 'filled' ? (
                        <div className="py-2 text-center text-green-400 font-black text-xs uppercase tracking-widest">✓ Filled</div>
                      ) : orderStatus ? (
                        <div className="py-2 text-center text-red-400 text-xs">{orderStatus}</div>
                      ) : (
                        <button onClick={submitOrder}
                          className={`w-full py-2 rounded text-[10px] font-black uppercase tracking-widest transition-all ${orderTicket.direction === 'buy' ? 'bg-green-600 hover:bg-green-500 shadow-green-900/20' : 'bg-red-600 hover:bg-red-500 shadow-red-900/20'} text-white shadow-lg`}>
                          Confirm {orderTicket.direction.toUpperCase()}
                        </button>
                      )}

                      <button onClick={() => setOrderTicket(null)}
                        className="w-full py-1 text-[9px] text-slate-600 hover:text-slate-400 uppercase">
                        Cancel
                      </button>
                    </>
                  ) : (
                    <div className="py-12 text-center border border-dashed border-white/10 rounded bg-white/[0.01] mt-2">
                      <p className="text-[9px] text-slate-600 font-bold uppercase leading-relaxed px-4">
                        Click <span className="text-green-400">Ask</span> to buy<br />
                        Click <span className="text-red-400">Bid</span> to sell
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Positions panel */}
              {rightTab === 'positions' && (
                <div className="p-2 font-mono text-[11px] flex-1 overflow-y-auto">
                  {positions.length === 0 ? (
                    <div className="py-12 text-center border border-dashed border-white/10 rounded bg-white/[0.01] m-2">
                      <p className="text-[9px] text-slate-600 font-bold uppercase">No open positions</p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {portfolio && (
                        <div className="flex justify-between items-center py-1.5 px-2 bg-white/5 rounded border border-white/10 mb-2">
                          <span className="text-[9px] text-slate-500 uppercase font-bold">Total Unrealized</span>
                          <span className={`font-black text-sm ${portfolio.totalPnL >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                            {fmtPnl(portfolio.totalPnL)}
                          </span>
                        </div>
                      )}
                      {positions.map(pos => (
                        <div key={pos.id} className="border border-white/10 rounded p-2 bg-white/[0.015] hover:bg-white/[0.03] transition-all">
                          <div className="flex justify-between items-start mb-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-white font-black">{pos.symbol}</span>
                              <span className="text-slate-400">${pos.strike} {pos.type.toUpperCase()}</span>
                              <span className={`text-[8px] font-black px-1.5 py-0.5 rounded ${pos.direction === 'buy' ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'}`}>
                                {pos.direction.toUpperCase()}
                              </span>
                            </div>
                            <button onClick={() => closePosition(pos.id)}
                              className="text-[8px] text-slate-600 hover:text-red-400 uppercase font-bold border border-white/10 px-1.5 py-0.5 rounded hover:border-red-500/30 transition-all flex-shrink-0 ml-1">
                              Close
                            </button>
                          </div>
                          <div className="text-[9px] text-slate-600 mb-1">{pos.expiry} · {pos.qty}x @ ${pos.avgCost.toFixed(2)}</div>
                          <div className="flex justify-between items-center">
                            <div className="text-[9px] text-slate-500">
                              Last <span className="text-slate-300">{fmt(pos.last)}</span>
                              <span className="ml-2">Δ{fmt(pos.delta, 3)}</span>
                              <span className="ml-1">Θ{fmt(pos.theta, 3)}</span>
                            </div>
                            <div className={`font-black text-xs ${pos.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                              {fmtPnl(pos.pnl)}
                              <span className="ml-1 text-[8px] font-normal opacity-60">({pos.pnlPct >= 0 ? '+' : ''}{fmt(pos.pnlPct)}%)</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>
      </main>
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}

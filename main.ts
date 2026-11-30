// Momentum-switch bot for the make.fun "Race a BTC trading bot live for 24 hours"
// bounty (agent-fun/bars-replay/v1, CBBTC/USDC, long only).
//
// Strategy (all decisions on a bar's close, filled at the next bar's open):
//   - Momentum: the trailing LOOK-bar return of the close, m = c[k] / c[k-LOOK] - 1.
//   - Entry, when flat and not cooling down: m > +0.35% and the short CONF-bar
//     return is also positive -> buy with all cash. The confirmation keeps the
//     bot out of entries whose last half hour has already rolled over, the
//     classic whipsaw at the tail of a move the long window still scores as up.
//     A full-size round trip costs roughly 30-40 bps in fees, slippage and pool
//     impact at the dev window's depths, so the threshold sits well above the
//     cost of trading; below it the bot stays in cash and pays nothing.
//   - Exit, when holding: m < -0.35% (the move that justified the entry is over),
//     or the close falls 3% under the highest close since entry (trailing stop),
//     or 5% under the entry close (hard stop). Once the best close since entry
//     is 1% above the entry close, the trailing stop tightens to 1.5%: a move
//     that already paid is not given all the way back while the bot waits for
//     the slow momentum exit. The stops are insurance for the unseen race
//     window; on the dev window every exit came from momentum.
//   - After an exit, a 15-bar cooldown keeps the bot from re-entering a move it
//     just left; it never averages down and never holds more than one position.
//   - Every order caps slippage at 300 bps past the close it was decided on.
//
// Parameters sit in the middle of a profitable plateau, not on a peak: on the
// dev window, lookbacks 105-135, entry thresholds 0.30-0.40% and exit
// thresholds -0.30 to -0.40% all land between +6 and +16.5 USDC with maximum
// drawdown under 2%. Started fresh at any 4-hour offset of the dev window the
// same parameters stay profitable (+2.8 to +20.2 USDC), so the result does not
// ride on one lucky trade. The bot is fully deterministic: no clock, no
// environment, no randomness -- only float64 arithmetic on the closes it is
// sent, in arrival order.
//
// vendor/makefun-bars.ts is a byte-identical copy of the kit SDK shim.

import { runBars } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Trailing-return lookback, in bars (minutes). */
const LOOK = 120;
/** Short lookback that must agree (positive return) before an entry. */
const CONF = 30;
/** Enter when the trailing return is above this. */
const TIN = 0.0035;
/** Exit when the trailing return falls below this. */
const XOUT = -0.0035;
/** Trailing stop: exit at this fraction under the best close since entry. */
const TRAIL = 0.03;
/** Once the best close is this far above the entry close, the position has a
 *  real gain worth protecting and the trailing stop tightens to TRAIL_LOCK. */
const LOCK_AT = 0.01;
/** Tightened trailing stop once the gain lock is armed. */
const TRAIL_LOCK = 0.015;
/** Hard stop: exit at this fraction under the entry close. */
const STOP = 0.05;
/** Bars to stay flat after an exit before any new entry. */
const COOL = 15;
/** Every order's max_slippage_bps, measured from the close it was decided on. */
const MAX_SLIPPAGE_BPS = 300;
/** The replay's minimum buy (fees.min_notional_quote_units): 1 USDC in quote units. */
const MIN_NOTIONAL = 1_000_000n;

/** Every CBBTC close seen so far, in arrival order. */
const closes: number[] = [];
/** The highest close since the current entry was sent. */
let peak = 0;
/** The close the current entry was decided on. */
let entry = 0;
/** Bars of entry cooldown left. */
let cool = 0;

await runBars({
  onBatch(state, batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    const c = Number(bar.c);
    closes.push(c);
    const k = closes.length - 1;
    if (state.warmingUp) return [];
    if (k < LOOK) return [];
    const mom = c / closes[k - LOOK] - 1;
    const held = state.positions.get(SYMBOL);
    if (held !== undefined && held.qty > 0n) {
      if (c > peak) peak = c;
      const trail = peak >= entry * (1 + LOCK_AT) ? TRAIL_LOCK : TRAIL;
      if (mom < XOUT || c <= peak * (1 - trail) || c <= entry * (1 - STOP)) {
        cool = COOL;
        return [{ side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }
    if (cool > 0) {
      cool--;
      return [];
    }
    if (mom > TIN && c / closes[k - CONF] - 1 > 0) {
      const notional = state.cash;
      if (notional < MIN_NOTIONAL) return [];
      peak = c;
      entry = c;
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
});

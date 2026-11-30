[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/Mike-010086/BTC/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/Mike-010086/BTC/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

# BTC race bot — momentum switch

Entry for make.fun's **Race a BTC trading bot live for 24 hours**
(`btc-race-24h-20261130-0200`), protocol `agent-fun/bars-replay/v1`.
Run with Node 22: `node main.ts` — it speaks NDJSON on stdin/stdout via the
kit SDK shim in `vendor/makefun-bars.ts` (byte-identical copy of the kit's
`sdk/makefun-bars.ts`).

## Strategy

Long-only momentum switch on 1-minute CBBTC closes:

- **Entry:** trailing 120-bar return above **+0.35%**, confirmed by a positive
  trailing 30-bar return → buy with all cash.
- **Exit:** trailing return below **−0.35%**, or close 3% under the best close
  since entry (trailing stop, tightening to 1.5% once the best close is 1%
  above the entry close), or 5% under the entry close (hard stop).
- 15-bar cooldown after each exit; one position at a time; every order caps
  slippage at 300 bps.

The thresholds sit well above the ~30–40 bps a full-size round trip costs in
fees, slippage and pool impact, so the bot only trades moves that can pay for
themselves. Parameters are mid-plateau values, not a fitted peak (lookbacks
105–135 and thresholds 0.30–0.40% all stay profitable on the dev window).

## Dev window result (kit harness, `grade-local --driver process`)

- Net PnL after all fees: **+15.55 USDC** (passes the > 0 dev gate)
- Trades: 4 (two round trips), fees paid: 1.60 USDC
- Maximum drawdown: **1.22%** (limit 25%)
- Deterministic: the grader's two executions produce byte-identical action
  logs (the bot reads no clock, no environment, no randomness).

# Siege of Gringotts — The Living Vault Game Design

The game is one bank, not five independent scores. Every station reads and changes the same financial state and immutable history.

## Stations

### Enchanted Gold Channels

Players route exact gold amounts over authored directed edges. Each edge has capacity, fee, availability turn and settlement delay. Multi-hop actions must be ordered. Principal is conserved; only disclosed fees reduce cash. Restricted nodes cannot route to ordinary destinations. Invalid path, balance, capacity, turn or restriction produces an explicit validation error.

### Depositor Panic Hall

Players pay released obligations only from the configured payment vault, making Gold Flow meaningful. Partial payment is allowed up to remaining liability. Facilities disclose limit, drawn amount, fees, rate, repayment turn and collateral requirement. Drawing creates cash, cost and liability together. A pledged asset cannot later be auctioned.

### Chamber of Broken Promises

Only borrowers with positive finalized Round 2 exposure appear. Each authored option has principal recovery, cost and settlement delay. Collection never exceeds exposure; principal is cash, not profit. A borrower decision is single-use. Slow restructuring can produce more principal but cannot solve immediate liquidity.

### Chamber of Last Resorts

Eligible unencumbered assets may be committed for sale. Selling cost and realized loss are explicit. Delayed proceeds become pending and cannot be routed or spent until logical settlement. Selling removes future collateral flexibility.

### Chamber of the Last Shield

Defense resources have sector eligibility, capacity and cash cost. Deployment consumes canonical liquidity and configured vault gold. Threats are private until their release turn, then resolve deterministically against committed defenses. Unprotected outcomes record authored realized loss.

## Chapter progression

1. **The Bells of Gringotts:** Gold Flow and Bank Run; route cash and meet immediate pressure.
2. **Broken Promises:** Debt Recovery, Auction and Bank Run; trade cost, recovery size and timing.
3. **The Siege:** Defense, Gold Flow and Auction; security competes with liquidity and collateral.
4. **The Final Lockdown:** all stations; earlier financing, sales, recoveries and defenses remain binding.

Chapter objectives are factual metrics (`lte`/`gte`), separate from action validity and later judging. Partial outcomes may close unless an authored chapter explicitly requires every objective. Only backend close/turn operations progress time; animations never do.

## Strategic trade-offs

- Secured funding solves immediate pressure but encumbers an auction asset and schedules repayment.
- Slow recovery preserves more principal but may arrive after an obligation.
- Fast sale may realize loss; delayed sale preserves value but not current liquidity.
- Defense reduces liquid resources but avoids deterministic operational loss.
- Cheap routes can be capacity constrained; faster routes can charge more.

No random irreversible result, preferred allocation or judge score exists in the engine.

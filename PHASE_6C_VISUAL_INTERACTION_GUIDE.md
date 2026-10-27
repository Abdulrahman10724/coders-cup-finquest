# Phase 6C Visual Interaction Guide

## Visual direction

Round 3 is a spatial command chamber, not a card dashboard. The bank occupies the center of the screen as a dark stone and bronze 2.5D environment. The canonical financial HUD remains visible on the right, the current chapter and turn remain visible at the top, and official transition controls remain fixed at the bottom.

The implementation extends the existing FinQuest tokens: charcoal `#090c10`, workspace `#0d1117`, antique gold `#c9a24a`, light gold `#ebcf86`, parchment `#eadfc4`, bronze `#7f5f32`, controlled crimson `#9e3d35`, Cinzel display typography, Spectral body typography and JetBrains Mono financial values.

## Opening cinematic

The five scenes are The Aftermath, The Bells Begin, The Vaults Awaken, The Siege and The Command. Use Back/Next for deterministic manual control, Replay to reset to Scene 1, or Skip to enter the bank. Automatic progression is visual only and never advances the financial engine. Reduced-motion users receive the same content without animated reveals.

## Bank navigation

- Gold Flow sits at the center and is the primary visual focus.
- Bank Run and Debt Recovery occupy the upper wings.
- Auction and Vault Defense occupy the lower chambers.
- A gold treatment means the current chapter has released the station.
- A muted sealed treatment means the station is locked. The client does not attempt to reveal its contract.
- Selecting an available chamber opens a focused full-screen station layer; Return to bank restores the spatial map.

## Planning model

Station controls add actions to a local Action Plan. This is not an official change. Participants must:

1. Add one or more station actions.
2. Select **Preview plan**.
3. Review backend-returned liquidity and ledger effects.
4. Select **Commit decisions**.
5. Confirm the irreversible official commit.

The plan survives validation errors and state conflicts. A successful receipt clears it. Turn/chapter buttons are disabled while an uncommitted plan exists so a participant cannot accidentally discard the decision context.

## Station interactions

### Enchanted Gold Channels

Drag a source vault onto a target vault, or select the source then target, to illuminate a released authored channel. The channel dropdown provides the keyboard equivalent. Inspect source/target/capacity/fees/delay, enter an exact decimal amount and add the route. Nodes show authoritative balances. Restricted vaults are visually distinct.

### Depositor Panic Hall

Switch between payment and funding modes. Payment requires a released obligation, authoritative vault key and exact amount. Funding shows disclosed limit, drawn amount, rate, repayment turn and any collateral requirement.

### Chamber of Broken Promises

Select a borrower file and one released option. Each option shows principal recovery, collection cost and settlement delay. A sealed decision cannot be added again.

### Chamber of Last Resorts

Select an eligible asset or drag it to the auction pedestal. Sold, pledged or encumbered assets are disabled. The action remains a plan until preview and commit.

### Chamber of the Last Shield

Select or drag a defense resource onto a revealed sector. Costs, capacity and known exposure come from the station contract. Unreleased threats are not represented.

## HUD and history

The persistent HUD displays authoritative revision, available liquidity, unrestricted/restricted cash, outstanding withdrawals, loan exposure and financing liabilities. Open Recovery Ledger to read immutable receipts in reverse chronological order. A finalized session changes the heading to The Final Ledger.

## Desktop behavior

- 1920×1080: expanded architecture, generous station spacing and full planner.
- 1440×900: standard target layout.
- 1366×768: compressed room cards, HUD rows and station chrome while retaining all controls.
- Below 1100 px: intentional wider-desk message; the complex game is not squeezed into a misleading mobile layout.


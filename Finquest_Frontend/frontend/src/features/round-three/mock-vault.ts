import type { CrisisState, RoundThreeScenario, StationContract } from "@/types/api";

export const MOCK_SCENARIO: RoundThreeScenario = {
  id: "gringotts-emergency-crisis-01",
  content_version: 3,
  ruleset_version: "rules-gringotts-v3",
  current_chapter: {
    key: "bank-run-hour-1",
    title: "Hour of the Silver Bells",
    objective: "Restore bank reserves to 1,000.0000 G minimum liquidity before the vault gates close.",
    stations: ["debt-recovery", "emergency-auction", "bank-run", "gold-flow", "vault-defense"],
  },
  allowed_action_categories: ["recover_debt", "sell_asset", "pay_obligation", "draw_financing", "route_gold", "deploy_defense"],
  released_events: [
    { key: "rumour-outbreak", title: "Daily Prophet Special Edition", impact: "Mass withdrawal notices filed across Diagon Alley" },
  ],
};

export const MOCK_STATE: CrisisState = {
  session_id: "demo-session-gringotts",
  scenario_id: "gringotts-emergency-crisis-01",
  state_revision: 1,
  current_chapter_key: "bank-run-hour-1",
  current_turn: 1,
  turn_status: "open",
  source_contract_id: "contract-r2-closed",
  source_round2_content_version_id: "r2-v2",
  source_round2_ruleset_version: "rules-v2",
  round3_ruleset_version: "rules-gringotts-v3",
  available_liquidity: "420.0000",
  state: {
    minimum_liquidity_requirement: "1000.0000",
    required_liquidity: "1000.0000",
    unrestricted_cash: "420.0000",
    restricted_cash: "350.0000",
    outstanding_withdrawals: "680.0000",
    loan_exposure: "1450.0000",
    financing_liabilities: "210.0000",
    vault_balances: {
      "Operating Vault Alpha": "280.0000",
      "High-Security Deep Vault": "140.0000",
      "Goblins Reserve Hoard": "350.0000",
    },
  },
  public_scenario: MOCK_SCENARIO,
};

export const MOCK_STATIONS: Record<string, StationContract> = {
  "debt-recovery": {
    scenario_id: "gringotts-emergency-crisis-01",
    content_version: 3,
    chapter_id: "bank-run-hour-1",
    turn_id: 1,
    state_revision: 1,
    station_id: "debt-recovery",
    objects: {
      borrowers: [
        {
          key: "malfoy-estates",
          label: "Lucius Malfoy (Malfoy Estates)",
          remaining_exposure: "450.0000 G",
          profile: "Aristocratic manor mortgage with high liquidity but disputed collateral.",
          options: [
            { key: "opt-1", label: "Immediate settlement (30% haircut)", principal_recovery: "315.0000 G", collection_cost: "15.0000 G", settlement_turns: 0 },
            { key: "opt-2", label: "Two-stage clawback with manor lien", principal_recovery: "410.0000 G", collection_cost: "25.0000 G", settlement_turns: 1 },
          ],
        },
        {
          key: "ollivander-wands",
          label: "Garrick Ollivander (Wandmakers Workshop)",
          remaining_exposure: "180.0000 G",
          profile: "Prime artisan manufacturer; low default risk, seasonal inventory backlog.",
          options: [
            { key: "opt-1", label: "Emergency buyout of dragon heartstring inventory", principal_recovery: "150.0000 G", collection_cost: "5.0000 G", settlement_turns: 0 },
            { key: "opt-2", label: "Strict debt restructuring", principal_recovery: "175.0000 G", collection_cost: "10.0000 G", settlement_turns: 2 },
          ],
        },
        {
          key: "weasleys-wizard-wheezes",
          label: "Fred & George Weasley (Diagon Alley #93)",
          remaining_exposure: "220.0000 G",
          profile: "High growth retail; strong cash flow but speculative expansion loans.",
          options: [
            { key: "opt-1", label: "Cash royalty advance for prompt repayment", principal_recovery: "190.0000 G", collection_cost: "8.0000 G", settlement_turns: 0 },
          ],
        },
        {
          key: "borgin-burkes",
          label: "Borgin & Burkes (Knockturn Curiosities)",
          remaining_exposure: "320.0000 G",
          profile: "High-risk antiquities dealer. Under Ministry investigation.",
          options: [
            { key: "opt-1", label: "Distressed fire-sale settlement", principal_recovery: "220.0000 G", collection_cost: "30.0000 G", settlement_turns: 0 },
          ],
        },
      ],
    },
    available_actions: ["recover_debt"],
    constraints: ["One recovery agreement per borrower is binding"],
    objectives: [],
    known_events: [],
    warnings: ["Early recovery concessions permanently reduce bank principal assets."],
    financial_summary: {},
  },

  "emergency-auction": {
    scenario_id: "gringotts-emergency-crisis-01",
    content_version: 3,
    chapter_id: "bank-run-hour-1",
    turn_id: 1,
    state_revision: 1,
    station_id: "emergency-auction",
    objects: {
      assets: [
        { key: "dragon-egg-collateral", label: "Hungarian Horntail Unhatched Egg", book_value: "320.0000 G", sale_value: "250.0000 G", settlement_turns: 0, tag: "Rare Collateral" },
        { key: "silver-bullion-stack", label: "Goblin-Forged Silver Ingots (Grade I)", book_value: "200.0000 G", sale_value: "185.0000 G", settlement_turns: 0, tag: "Liquid Metal" },
        { key: "diagon-property-deed", label: "Commercial Deed — #12 Horizont Alley", book_value: "450.0000 G", sale_value: "360.0000 G", settlement_turns: 1, tag: "Real Estate" },
        { key: "phoenix-feather-bale", label: "Fawkes Ancestral Feather Parcel", book_value: "160.0000 G", sale_value: "140.0000 G", settlement_turns: 0, tag: "Magical Core" },
        { key: "ministry-consols-1892", label: "Ministry of Magic Perpetual 4% Consols", book_value: "280.0000 G", sale_value: "230.0000 G", settlement_turns: 0, tag: "Sovereign Debt" },
        { key: "gringotts-cart-fleet", label: "Surplus Subterranean Mine Carts (x6)", book_value: "120.0000 G", sale_value: "90.0000 G", settlement_turns: 0, tag: "Equipment" },
        { key: "enchanted-hourglass-vault", label: "Time-dilation Storage Wards License", book_value: "380.0000 G", sale_value: "300.0000 G", settlement_turns: 1, tag: "Proprietary Ward" },
        { key: "alchemical-gold-crucibles", label: "Nicolas Flamel Tribute Crucibles", book_value: "260.0000 G", sale_value: "215.0000 G", settlement_turns: 0, tag: "Heritage Relic" },
      ],
    },
    available_actions: ["sell_asset"],
    constraints: ["Assets sold cannot be repurchased during the emergency."],
    objectives: [],
    known_events: [],
    warnings: ["Liquidating at fire-sale discounts incurs immediate capital losses."],
    financial_summary: {},
  },

  "bank-run": {
    scenario_id: "gringotts-emergency-crisis-01",
    content_version: 3,
    chapter_id: "bank-run-hour-1",
    turn_id: 1,
    state_revision: 1,
    station_id: "bank-run",
    objects: {
      obligations: [
        { key: "obl-potter-trust", label: "James Potter Trust Scheduled Drawdown", amount: "120.0000 G", due_turn: 1, priority: "High (Legally Mandated)" },
        { key: "obl-ministry-levy", label: "Wizengamot Quarterly Regulatory Duty", amount: "90.0000 G", due_turn: 1, priority: "Urgent (Statutory)" },
        { key: "obl-goblin-bonus", label: "Goblin Guards Seasonal Hazard Bonus", amount: "65.0000 G", due_turn: 1, priority: "Deferrable (Requires Council Seal)" },
        { key: "obl-renovation-expansion", label: "Marble Hall Dome Structural Renovation", amount: "110.0000 G", due_turn: 1, priority: "Deferrable (Postponement Allowed)" },
        { key: "obl-cart-track-repair", label: "Subterranean Track Maintenance Phase 4", amount: "75.0000 G", due_turn: 2, priority: "Deferrable (Operational risk)" },
      ],
      facilities: [
        { key: "goblins-overnight-line", label: "High Council Overnight Discount Window", limit: "300.0000 G", drawn: "0.0000 G", financing_rate: "4.5%", repayment_turn: 3, collateral_required: false },
        { key: "ministry-lender-last-resort", label: "Ministry Department of Finance Emergency Standby", limit: "500.0000 G", drawn: "0.0000 G", financing_rate: "7.2%", repayment_turn: 2, collateral_required: true },
      ],
    },
    available_actions: ["pay_obligation", "draw_financing"],
    constraints: ["Customer teller queues cannot be closed by decree"],
    objectives: [],
    known_events: [],
    warnings: ["Deferring goblin staff bonuses risks labor unrest in lower levels."],
    financial_summary: {},
  },

  "gold-flow": {
    scenario_id: "gringotts-emergency-crisis-01",
    content_version: 3,
    chapter_id: "bank-run-hour-1",
    turn_id: 1,
    state_revision: 1,
    station_id: "gold-flow",
    objects: {
      nodes: [
        { key: "Operating Vault Alpha", label: "Operating Vault Alpha", restricted: false },
        { key: "High-Security Deep Vault", label: "High-Security Deep Vault", restricted: false },
        { key: "Goblins Reserve Hoard", label: "Goblins Reserve Hoard", restricted: true },
      ],
      channels: [
        { key: "chan-alpha-to-deep", label: "Enchanted Chute Alpha → Deep", source: "Operating Vault Alpha", target: "High-Security Deep Vault", capacity: "250.0000 G", fixed_fee: "2.0000 G", settlement_turns: 0 },
        { key: "chan-deep-to-alpha", label: "Pneumatic Cart Lift Deep → Alpha", source: "High-Security Deep Vault", target: "Operating Vault Alpha", capacity: "200.0000 G", fixed_fee: "3.5000 G", settlement_turns: 0 },
      ],
      balances: {
        "Operating Vault Alpha": "280.0000",
        "High-Security Deep Vault": "140.0000",
        "Goblins Reserve Hoard": "350.0000",
      },
      usage: {},
    },
    available_actions: ["route_gold"],
    constraints: ["Restricted reserves cannot be transferred without ministerial warrant."],
    objectives: [],
    known_events: [],
    warnings: ["Transfers incur magical conduit wear fees."],
    financial_summary: {},
  },
};


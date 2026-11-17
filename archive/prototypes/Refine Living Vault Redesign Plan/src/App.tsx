import { useMemo, useRef, useState } from "react";

type StationId = "flow" | "run" | "recovery" | "auction" | "defense";
type CompartmentState = "open" | "restricted" | "sealed" | "pending" | "blocked" | "empty";
type DocumentKind =
  | "transfer"
  | "withdrawal"
  | "credit"
  | "recovery"
  | "sale"
  | "defense"
  | "readonly";

type Compartment = {
  id: string;
  station: StationId;
  name: string;
  group?: string;
  state: CompartmentState;
  stateLabel: string;
  detail: string;
  document: string;
  kind: DocumentKind;
  balance?: number;
  defaultAmount?: number;
  netEffect?: number;
  options?: string[];
};

type Station = {
  id: StationId;
  roman: string;
  name: string;
  chamber: string;
  released: boolean;
  compartments: Compartment[];
};

type Filing = {
  compartmentId: string;
  stationId: StationId;
  title: string;
  document: string;
  amount: number;
  liquidityEffect: number;
  detail: string;
};

type ArchiveEntry = Filing & { revision: number };

const stations: Station[] = [
  {
    id: "flow",
    roman: "I",
    name: "Gold Flow",
    chamber: "Enchanted Gold Channels",
    released: true,
    compartments: [
      {
        id: "operating",
        station: "flow",
        name: "Operating Vault",
        state: "open",
        stateLabel: "Open · 52 G",
        detail: "Two gold channels available",
        document: "Transfer Order",
        kind: "transfer",
        balance: 52,
        defaultAmount: 20,
        netEffect: 0,
        options: ["Payment Hall", "Goblin Junction"],
      },
      {
        id: "round-two",
        station: "flow",
        name: "Round 2 Reserve",
        state: "open",
        stateLabel: "Open · 40 G",
        detail: "Reserve floor applies",
        document: "Transfer Order",
        kind: "transfer",
        balance: 40,
        defaultAmount: 25,
        netEffect: 25,
        options: ["Operating Vault"],
      },
      {
        id: "restricted",
        station: "flow",
        name: "Restricted Reserve",
        state: "restricted",
        stateLabel: "Restricted · Cannot be spent",
        detail: "65 G is visible but legally unavailable",
        document: "Restricted Reserve Notice",
        kind: "readonly",
        balance: 65,
      },
      {
        id: "junction",
        station: "flow",
        name: "Goblin Junction",
        state: "open",
        stateLabel: "Open · 30 G capacity",
        detail: "2 G routing fee · settles Turn +1",
        document: "Transfer Order",
        kind: "transfer",
        balance: 30,
        defaultAmount: 15,
        netEffect: 0,
        options: ["Payment Hall"],
      },
      {
        id: "payment-hall",
        station: "flow",
        name: "Payment Hall",
        state: "empty",
        stateLabel: "Paid · Receiving safe empty",
        detail: "Destination only · no action available",
        document: "Payment Hall Record",
        kind: "readonly",
        balance: 0,
      },
    ],
  },
  {
    id: "run",
    roman: "II",
    name: "Bank Run",
    chamber: "Depositor Panic Hall",
    released: true,
    compartments: [
      {
        id: "merchant",
        station: "run",
        group: "Depositor strongboxes",
        name: "Merchant Queue",
        state: "open",
        stateLabel: "Open · 35 G due T2",
        detail: "High commercial priority",
        document: "Withdrawal Slip",
        kind: "withdrawal",
        balance: 35,
        defaultAmount: 20,
      },
      {
        id: "families",
        station: "run",
        group: "Depositor strongboxes",
        name: "Family Vaults",
        state: "open",
        stateLabel: "Open · 32 G due T3",
        detail: "Household depositor obligation",
        document: "Withdrawal Slip",
        kind: "withdrawal",
        balance: 32,
        defaultAmount: 20,
      },
      {
        id: "goblin-credit",
        station: "run",
        group: "Lending safes",
        name: "Secured Goblin Facility",
        state: "open",
        stateLabel: "Open · 45 G credit",
        detail: "6% rate · 3 G fee · repays T4",
        document: "Credit Note",
        kind: "credit",
        balance: 45,
        defaultAmount: 30,
        options: ["Archive Bond", "Dragon Note"],
      },
      {
        id: "ministry-bridge",
        station: "run",
        group: "Lending safes",
        name: "Ministry Bridge",
        state: "pending",
        stateLabel: "+60 G arrives Turn 3 · Unavailable now",
        detail: "Settlement is on its way but cannot be spent",
        document: "Pending Settlement Notice",
        kind: "readonly",
        balance: 60,
      },
    ],
  },
  {
    id: "recovery",
    roman: "III",
    name: "Debt Recovery",
    chamber: "Chamber of Broken Promises",
    released: true,
    compartments: [
      {
        id: "sanctuary",
        station: "recovery",
        name: "Creature Sanctuary",
        state: "open",
        stateLabel: "Open · 90 G owed",
        detail: "One permanent decision per borrower",
        document: "Recovery Writ",
        kind: "recovery",
        defaultAmount: 52,
        options: [
          "Collect fast · 60 G back · 8 G cost · now",
          "Restructure · 85 G back · 2 G cost · Turn 3",
        ],
      },
      {
        id: "selwyn",
        station: "recovery",
        name: "Selwyn Estate",
        state: "sealed",
        stateLabel: "Restructured · +85 G due T3",
        detail: "Sealed · Rev 11 · Ch 1 T1",
        document: "Sealed Recovery Writ",
        kind: "readonly",
        balance: 85,
      },
    ],
  },
  {
    id: "auction",
    roman: "IV",
    name: "Auction",
    chamber: "Chamber of Last Resorts",
    released: true,
    compartments: [
      {
        id: "dragon-note",
        station: "auction",
        name: "Dragon Note",
        state: "open",
        stateLabel: "Open · 34 G net",
        detail: "Book 45 G · sale 36 G · cost 2 G",
        document: "Bill of Sale",
        kind: "sale",
        defaultAmount: 34,
        netEffect: 34,
      },
      {
        id: "archive-bond",
        station: "auction",
        name: "Archive Bond",
        state: "blocked",
        stateLabel: "Pledged to Secured Goblin Facility",
        detail: "Chained · cannot be sold while pledged",
        document: "Pledged Asset Notice",
        kind: "readonly",
        balance: 50,
      },
    ],
  },
  {
    id: "defense",
    roman: "V",
    name: "Vault Defense",
    chamber: "Chamber of the Last Shield",
    released: false,
    compartments: [],
  },
];

const seededArchive: ArchiveEntry[] = [
  {
    compartmentId: "selwyn",
    stationId: "recovery",
    title: "Selwyn Estate",
    document: "Recovery Writ",
    amount: 85,
    liquidityEffect: -2,
    detail: "Restructured · 85 G arrives Turn 3",
    revision: 11,
  },
];

export default function App() {
  const [introState, setIntroState] = useState<"ready" | "playing" | "complete" | "dismissed">(
    "ready",
  );
  const [stationIndex, setStationIndex] = useState(0);
  const [doorOpen, setDoorOpen] = useState(false);
  const [vaultOpening, setVaultOpening] = useState(false);
  const [compartmentIndex, setCompartmentIndex] = useState(0);
  const [docket, setDocket] = useState<Filing[]>([]);
  const [archive, setArchive] = useState<ArchiveEntry[]>(seededArchive);
  const [amount, setAmount] = useState(20);
  const [selection, setSelection] = useState("");
  const [sealOpen, setSealOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [sealedMoment, setSealedMoment] = useState(false);
  const [revision, setRevision] = useState(12);
  const openingSequence = useRef(0);

  const station = stations[stationIndex];
  const compartment = station.compartments[compartmentIndex];
  const filing = compartment
    ? docket.find((entry) => entry.compartmentId === compartment.id)
    : undefined;
  const docketDelta = docket.reduce((sum, entry) => sum + entry.liquidityEffect, 0);
  const projectedLiquidity = 92 + docketDelta;
  const activeCount = station.compartments.filter((entry) => entry.state === "open").length;

  const committedIds = useMemo(
    () => new Set(archive.map((entry) => entry.compartmentId)),
    [archive],
  );

  function selectStation(index: number) {
    openingSequence.current += 1;
    setDoorOpen(false);
    setVaultOpening(false);
    setStationIndex(index);
    setCompartmentIndex(0);
    const next = stations[index].compartments[0];
    setAmount(next?.defaultAmount ?? 0);
    setSelection(next?.options?.[0] ?? "");
  }

  function cycleStation(direction: number) {
    selectStation((stationIndex + direction + stations.length) % stations.length);
  }

  function openVault() {
    if (!station.released || vaultOpening || doorOpen) return;
    const firstActionable = station.compartments.findIndex(
      (entry) => entry.kind !== "readonly" && !committedIds.has(entry.id),
    );
    const index = firstActionable >= 0 ? firstActionable : 0;
    setCompartmentIndex(index);
    const next = station.compartments[index];
    const existing = docket.find((entry) => entry.compartmentId === next?.id);
    setAmount(existing?.amount ?? next?.defaultAmount ?? 0);
    setSelection(next?.options?.[0] ?? "");
    const sequence = ++openingSequence.current;
    setVaultOpening(true);
    window.setTimeout(() => {
      if (openingSequence.current === sequence) setDoorOpen(true);
    }, 280);
    window.setTimeout(() => {
      if (openingSequence.current === sequence) setVaultOpening(false);
    }, 1180);
  }

  function selectCompartment(index: number) {
    const next = station.compartments[index];
    const existing = docket.find((entry) => entry.compartmentId === next.id);
    setCompartmentIndex(index);
    setAmount(existing?.amount ?? next.defaultAmount ?? 0);
    setSelection(next.options?.[0] ?? "");
  }

  function effectFor(entry: Compartment, currentAmount: number) {
    if (entry.kind === "withdrawal") return -currentAmount;
    if (entry.kind === "credit") return currentAmount - 3;
    if (entry.kind === "recovery") return selection.startsWith("Collect") ? 52 : -2;
    if (entry.kind === "sale") return entry.netEffect ?? currentAmount;
    if (entry.kind === "transfer") return entry.netEffect ?? 0;
    return 0;
  }

  function fileDocument() {
    if (!compartment || amount <= 0 || committedIds.has(compartment.id)) return;
    const detail =
      compartment.kind === "recovery"
        ? selection
        : compartment.kind === "transfer"
          ? `To ${selection}`
          : compartment.kind === "credit"
            ? `Collateral: ${selection}`
            : compartment.detail;
    const next: Filing = {
      compartmentId: compartment.id,
      stationId: station.id,
      title: compartment.name,
      document: compartment.document,
      amount,
      liquidityEffect: effectFor(compartment, amount),
      detail,
    };
    setDocket((current) => [
      ...current.filter((entry) => entry.compartmentId !== compartment.id),
      next,
    ]);
  }

  function withdrawDocument() {
    if (!compartment) return;
    setDocket((current) => current.filter((entry) => entry.compartmentId !== compartment.id));
  }

  function jumpToFiling(entry: Filing) {
    const nextStationIndex = stations.findIndex((candidate) => candidate.id === entry.stationId);
    const nextCompartmentIndex = stations[nextStationIndex].compartments.findIndex(
      (candidate) => candidate.id === entry.compartmentId,
    );
    setStationIndex(nextStationIndex);
    setCompartmentIndex(nextCompartmentIndex);
    setAmount(entry.amount);
    setSelection(stations[nextStationIndex].compartments[nextCompartmentIndex].options?.[0] ?? "");
    setDoorOpen(true);
  }

  function sealDocket() {
    const nextRevision = revision + 1;
    setArchive((current) => [
      ...docket.map((entry) => ({ ...entry, revision: nextRevision })),
      ...current,
    ]);
    setRevision(nextRevision);
    setDocket([]);
    setSealOpen(false);
    setDoorOpen(false);
    setSealedMoment(true);
    window.setTimeout(() => setSealedMoment(false), 1700);
  }

  const isReadOnly =
    !compartment || compartment.kind === "readonly" || committedIds.has(compartment.id);

  return (
    <main className="app">
      {introState !== "dismissed" && (
        <section
          className={`cinematic-opener ${introState}`}
          aria-label="Round III opening sequence"
        >
          <div className="opener-art" aria-hidden="true">
            <img src="/vault-assets/vault-hall-closed.webp" alt="" className="opener-closed" />
            <img src="/vault-assets/vault-hall-open.webp" alt="" className="opener-open" />
            <span className="opener-light" />
            <span className="opener-curtain left" />
            <span className="opener-curtain right" />
          </div>
          <div className="opener-copy">
            <p>FINQUEST · ROUND III</p>
            <h1>The Living Vault</h1>
            <span>Five chambers. One bank ledger. Every sealed decision endures.</span>
          </div>
          {introState === "ready" && (
            <div className="opener-controls">
              <button
                className="play-opener"
                onClick={() => {
                  setIntroState("playing");
                  window.setTimeout(
                    () =>
                      setIntroState((current) => (current === "playing" ? "complete" : current)),
                    4400,
                  );
                }}
              >
                Play opening sequence
              </button>
              <button className="skip-opener" onClick={() => setIntroState("complete")}>
                Skip to final frame
              </button>
            </div>
          )}
          {introState === "playing" && (
            <button className="skip-playing" onClick={() => setIntroState("complete")}>
              End sequence
            </button>
          )}
          {introState === "complete" && (
            <button className="enter-hall" onClick={() => setIntroState("dismissed")}>
              Enter the Vault Hall
            </button>
          )}
        </section>
      )}

      <header className="timeline-bar">
        <div className="brand">
          <span className="round-badge">ROUND 3 · THE LIVING VAULT</span>
          <strong>Vault Crisis Command</strong>
        </div>
        <div className="top-timeline" aria-label="Round timeline">
          <span className="active">CH 1 · TURN 1 · NOW</span>
          <span>TURN 2</span>
          <span className="event">TURN 3 · +60 G · THREAT</span>
          <span>CH 2</span>
          <span>CH 3</span>
          <span>CH 4</span>
        </div>
        <div className="top-actions">
          <button className="archive-control" onClick={() => setArchiveOpen(true)}>
            Sealed Archive <b>{archive.length}</b>
          </button>
          <button
            className="advance-control"
            disabled={docket.length > 0}
            title={
              docket.length
                ? "Seal or withdraw all filed Docket documents before advancing."
                : "Advance to Turn 2"
            }
          >
            Advance Turn
          </button>
          <button
            className="close-chapter-control"
            disabled={docket.length > 0}
            title={
              docket.length
                ? "Seal or withdraw all filed Docket documents before closing."
                : "Close Chapter 1"
            }
          >
            Close Chapter
          </button>
        </div>
      </header>

      <div className="workspace">
        <section className="spotlight-stage">
          <div
            className={`spotlight-cone ${station.released ? "" : "dimmed"}`}
            aria-hidden="true"
          />
          <div className="stage-heading">
            <p>THE BANK BENEATH THE WIZARDING QUARTER</p>
            <span>Inspect one vault at a time. Filing is reversible; sealing is permanent.</span>
          </div>

          <div className="carousel">
            <button
              className="carousel-arrow"
              onClick={() => cycleStation(-1)}
              aria-label="Previous vault"
            >
              ‹
            </button>

            <div
              key={station.id}
              className={`vault-monument ${station.id} ${
                station.released ? "released" : "sealed"
              } ${vaultOpening ? "opening" : ""} ${doorOpen ? "opened" : ""}`}
            >
              <button
                className="vault-art-button"
                onClick={openVault}
                aria-label={station.released ? `Open ${station.name}` : `${station.name} is sealed`}
                aria-disabled={!station.released}
              >
                <img
                  className="vault-art closed-art"
                  src="/vault-assets/vault-hall-closed.webp"
                  alt=""
                />
                <img
                  className="vault-art open-art"
                  src="/vault-assets/vault-hall-open.webp"
                  alt=""
                />
                <span className="art-vignette" />
                <span className="station-fx" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                <span className="vault-number">VAULT {station.roman} OF V</span>
                {!station.released && (
                  <span className="unreleased-band">
                    <b>SEALED</b>
                    <small>Station not yet released</small>
                  </span>
                )}
                {station.released && !doorOpen && (
                  <span className="open-invitation">
                    <b>{vaultOpening ? "Opening vault…" : "Open vault"}</b>
                    <small>Warm light marks a released chamber</small>
                  </span>
                )}
              </button>
              {station.released && (
                <span className="paper-emerge" aria-hidden="true">
                  <i>VAULT {station.roman}</i>
                  <b>{station.compartments[0]?.document ?? "Bank Record"}</b>
                  <small>OFFICIAL DOCUMENT</small>
                </span>
              )}
              <div className="vault-plaque">
                <h1>{station.name}</h1>
                <p>{station.chamber}</p>
                <span className={station.released ? "released" : "sealed"}>
                  {station.released
                    ? `${activeCount} safes open · click the ajar door`
                    : "Sealed station"}
                </span>
              </div>
            </div>

            <button
              className="carousel-arrow"
              onClick={() => cycleStation(1)}
              aria-label="Next vault"
            >
              ›
            </button>
          </div>

          <nav className="station-stepper" aria-label="Five vault stations">
            {stations.map((entry, index) => (
              <button
                key={entry.id}
                className={`${index === stationIndex ? "active" : ""} ${
                  entry.released ? "" : "sealed"
                }`}
                onClick={() => selectStation(index)}
              >
                <span>{entry.roman}</span>
                <strong>{entry.name}</strong>
                <small>
                  {entry.released
                    ? `${entry.compartments.filter((item) => item.state === "open").length} open`
                    : "Sealed"}
                </small>
              </button>
            ))}
          </nav>

          <p className="carousel-help">
            Use the arrows to inspect all five vaults. An amber door seam means the station is
            released.
          </p>

          <div
            className={`document-desk station-${station.id} ${
              vaultOpening ? "vault-opening" : ""
            } ${doorOpen ? "open" : ""}`}
          >
            <button
              className="desk-scrim"
              onClick={() => setDoorOpen(false)}
              aria-label="Close vault"
            />
            <div className="desk-content">
              <img
                src="/vault-assets/vault-open-cutout.webp"
                alt=""
                className="open-vault-cutout"
                aria-hidden="true"
              />
              <div className="compartment-rack">
                {station.compartments.map((entry, index) => {
                  const isFiled = docket.some((item) => item.compartmentId === entry.id);
                  const isCommitted = committedIds.has(entry.id);
                  return (
                    <button
                      key={entry.id}
                      className={index === compartmentIndex ? "active" : ""}
                      onClick={() => selectCompartment(index)}
                    >
                      <strong>{entry.name}</strong>
                      <span
                        className={`state-pill ${
                          isFiled ? "filed" : isCommitted ? "sealed" : entry.state
                        }`}
                      >
                        {isFiled
                          ? "Filed in Docket"
                          : isCommitted
                            ? `Sealed · Rev ${archive.find((item) => item.compartmentId === entry.id)?.revision}`
                            : entry.stateLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {compartment && (
                <article key={compartment.id} className={`parchment document-${compartment.kind}`}>
                  <header className="document-heading">
                    <div>
                      <span>VAULT {station.roman} · OFFICIAL BANK DOCUMENT</span>
                      <h2>{compartment.document}</h2>
                      <p>{compartment.name}</p>
                    </div>
                    <button onClick={() => setDoorOpen(false)}>Close vault</button>
                  </header>

                  {filing && <div className="filed-stamp">FILED · IN DOCKET</div>}
                  {committedIds.has(compartment.id) && (
                    <div className="sealed-stamp">
                      <b>SEALED</b>
                      <span>
                        REV{" "}
                        {archive.find((entry) => entry.compartmentId === compartment.id)?.revision}{" "}
                        · CH 1 T1
                      </span>
                    </div>
                  )}

                  <DocumentBody
                    compartment={compartment}
                    amount={amount}
                    setAmount={setAmount}
                    selection={selection}
                    setSelection={setSelection}
                    readOnly={isReadOnly}
                  />

                  <div
                    className={`constraint-note ${
                      projectedLiquidity + (filing ? 0 : effectFor(compartment, amount)) < 75
                        ? "warning"
                        : ""
                    }`}
                  >
                    <strong>Clerk’s calculation</strong>
                    <span>
                      Reserve floor 75 G · projected liquidity after this line ≈{" "}
                      {projectedLiquidity + (filing ? 0 : effectFor(compartment, amount))} G
                    </span>
                  </div>

                  <footer className="document-actions">
                    {filing && (
                      <button className="withdraw" onClick={withdrawDocument}>
                        Withdraw document
                      </button>
                    )}
                    {!isReadOnly && (
                      <button className="file" onClick={fileDocument}>
                        {filing ? "Update filed document" : "File in Docket"}
                      </button>
                    )}
                  </footer>
                </article>
              )}
            </div>
          </div>
        </section>

        <aside className="ledger">
          <header>
            <div>
              <p>STATE REVISION {revision}</p>
              <h2>The Sovereign Ledger</h2>
            </div>
            <span>CH 1 · T1</span>
          </header>

          <section className="liquidity-card">
            <div>
              <span>Available liquidity</span>
              <strong>
                92 <small>/ 75 G floor</small>
              </strong>
            </div>
            <div className="meter">
              <span
                className="fill"
                style={{
                  width: `${Math.max(8, Math.min(100, (projectedLiquidity / 150) * 100))}%`,
                }}
              />
              <span className="floor" />
            </div>
            <p>
              After current Docket: <b>{projectedLiquidity} G</b>
              <em>
                {docketDelta >= 0 ? "+" : ""}
                {docketDelta} G planned
              </em>
            </p>
          </section>

          <LedgerSection title="Vault balances & turn delta">
            <LedgerRow label="Operating Vault" value="52 G" delta="▲ +12" />
            <LedgerRow label="Round 2 Reserve" value="40 G" delta="— 0" />
            <LedgerRow label="Restricted Reserve" value="65 G" delta="Restricted" />
          </LedgerSection>

          <LedgerSection title="Scheduled settlements">
            <EventRow turn="T3" title="Settlement" detail="+60 G · unavailable now" />
            <EventRow turn="T4" title="Facility repayment" detail="30 G due" />
          </LedgerSection>

          <LedgerSection title="Debts & revealed threats">
            <EventRow turn="T2" title="Merchant Queue" detail="35 G due" alert />
            <EventRow turn="T3" title="Records Wing threat" detail="35 G exposure" alert />
          </LedgerSection>

          <div className="ledger-rule">
            Filing adds a line to the Docket. Only sealing changes the official bank record.
          </div>
        </aside>
      </div>

      <footer className="docket">
        <div className="docket-title">
          <span>THE DOCKET</span>
          <b>{docket.length} FILED</b>
        </div>
        <div className="docket-list">
          {docket.length === 0 ? (
            <p>No unsealed documents. Open a released vault and file a bank document.</p>
          ) : (
            docket.map((entry) => (
              <button
                className="docket-slip"
                key={entry.compartmentId}
                onClick={() => jumpToFiling(entry)}
              >
                <span>FILED</span>
                <strong>{entry.title}</strong>
                <b>
                  {entry.liquidityEffect >= 0 ? "+" : ""}
                  {entry.liquidityEffect} G
                </b>
              </button>
            ))
          )}
        </div>
        <button className="seal-docket" disabled={!docket.length} onClick={() => setSealOpen(true)}>
          Preview & Seal Docket
        </button>
      </footer>

      {sealOpen && (
        <Modal
          eyebrow="OFFICIAL COMMITMENT CONFIRMATION"
          title="Seal the Docket into the bank?"
          onClose={() => setSealOpen(false)}
        >
          <p className="modal-copy">
            These {docket.length} documents will receive the permanent{" "}
            <strong>SEALED · Rev {revision + 1} · Ch 1 T1</strong> mark. This cannot be undone.
          </p>
          <div className="preview-table">
            {docket.map((entry) => (
              <div key={entry.compartmentId}>
                <span>
                  {entry.document} · {entry.title}
                </span>
                <strong>
                  {entry.liquidityEffect >= 0 ? "+" : ""}
                  {entry.liquidityEffect} G
                </strong>
              </div>
            ))}
            <div className="total">
              <span>Available liquidity · before → after</span>
              <strong>92 G → {projectedLiquidity} G</strong>
            </div>
          </div>
          <div className="modal-actions">
            <button onClick={() => setSealOpen(false)}>Return to Docket</button>
            <button className="permanent" onClick={sealDocket}>
              Stamp & Seal Permanently
            </button>
          </div>
        </Modal>
      )}

      {archiveOpen && (
        <Modal
          eyebrow="HISTORICAL RECEIPTS · NEWEST FIRST"
          title="The Sealed Archive"
          onClose={() => setArchiveOpen(false)}
        >
          <div className="archive-pages">
            {archive.map((entry, index) => (
              <article key={`${entry.compartmentId}-${index}`}>
                <div>
                  <span>{entry.document}</span>
                  <strong>{entry.title}</strong>
                  <small>{entry.detail}</small>
                </div>
                <b>{entry.amount} G</b>
                <em>
                  SEALED
                  <small>REV {entry.revision} · CH 1 T1</small>
                </em>
              </article>
            ))}
          </div>
        </Modal>
      )}

      {sealedMoment && (
        <div className="seal-animation" aria-live="polite">
          <div>
            <strong>SEALED</strong>
            <span>REV {revision} · CH 1 T1</span>
          </div>
        </div>
      )}
    </main>
  );
}

function DocumentBody({
  compartment,
  amount,
  setAmount,
  selection,
  setSelection,
  readOnly,
}: {
  compartment: Compartment;
  amount: number;
  setAmount: (value: number) => void;
  selection: string;
  setSelection: (value: string) => void;
  readOnly: boolean;
}) {
  if (readOnly) {
    return (
      <div className={`read-only-note ${compartment.state}`}>
        <span>COMPARTMENT STATUS</span>
        <strong>{compartment.stateLabel}</strong>
        <p>{compartment.detail}</p>
        {compartment.balance !== undefined && <b>{compartment.balance} G recorded</b>}
      </div>
    );
  }

  return (
    <div className="document-fields">
      <Field label="Record" value={compartment.name} />
      {compartment.kind === "transfer" && (
        <>
          <SelectField
            label="Reachable destination"
            options={compartment.options ?? []}
            value={selection}
            setValue={setSelection}
          />
          <Field label="Channel capacity" value={`${compartment.balance} G`} />
          <Field label="Fee & settlement" value="2 G · Turn +1" />
        </>
      )}
      {compartment.kind === "withdrawal" && (
        <>
          <Field
            label="Obligation & due turn"
            value={`${compartment.balance} G · Turn ${compartment.id === "merchant" ? "2" : "3"}`}
          />
          <SelectField
            label="Pay from vault"
            options={["Operating Vault", "Round 2 Reserve"]}
            value={selection || "Operating Vault"}
            setValue={setSelection}
          />
          <Field label="Priority" value={compartment.detail} />
        </>
      )}
      {compartment.kind === "credit" && (
        <>
          <Field label="Limit / drawn" value={`${compartment.balance} G / 0 G`} />
          <Field label="Fee / rate / repayment" value="3 G / 6% / Turn 4" />
          <SelectField
            label="Eligible collateral"
            options={compartment.options ?? []}
            value={selection}
            setValue={setSelection}
          />
        </>
      )}
      {compartment.kind === "recovery" && (
        <>
          <SelectField
            label="Tick one recovery decision"
            options={compartment.options ?? []}
            value={selection}
            setValue={(value) => {
              setSelection(value);
              setAmount(value.startsWith("Collect") ? 52 : 85);
            }}
          />
          <div className="margin-warning">
            One decision per borrower. It cannot be changed after sealing.
          </div>
        </>
      )}
      {compartment.kind === "sale" && (
        <>
          <Field label="Book / sale value" value="45 G / 36 G" />
          <Field label="Selling cost" value="2 G" />
          <Field label="Net proceeds" value="34 G" />
          <Field label="Arrival turn" value="Immediate · Turn 1" />
        </>
      )}
      {!["sale", "recovery"].includes(compartment.kind) && (
        <label className="field amount-field">
          <span>Amount in Galleons</span>
          <span>
            <input
              type="number"
              min="0"
              max={compartment.balance ?? 100}
              value={amount}
              onChange={(event) =>
                setAmount(Math.min(Number(event.target.value), compartment.balance ?? 100))
              }
            />
            <b>G</b>
          </span>
        </label>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function SelectField({
  label,
  options,
  value,
  setValue,
}: {
  label: string;
  options: string[];
  value: string;
  setValue: (value: string) => void;
}) {
  return (
    <label className="field select-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => setValue(event.target.value)}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

function LedgerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="ledger-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function LedgerRow({ label, value, delta }: { label: string; value: string; delta: string }) {
  return (
    <div className="ledger-row">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{delta}</small>
    </div>
  );
}

function EventRow({
  turn,
  title,
  detail,
  alert = false,
}: {
  turn: string;
  title: string;
  detail: string;
  alert?: boolean;
}) {
  return (
    <div className={`event-row ${alert ? "alert" : ""}`}>
      <b>{turn}</b>
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
    </div>
  );
}

function Modal({
  eyebrow,
  title,
  onClose,
  children,
}: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="modal-layer" role="dialog" aria-modal="true">
      <button className="modal-scrim" onClick={onClose} aria-label="Close" />
      <section className="modal parchment">
        <header className="document-heading">
          <div>
            <span>{eyebrow}</span>
            <h2>{title}</h2>
          </div>
          <button onClick={onClose}>Close</button>
        </header>
        {children}
      </section>
    </div>
  );
}

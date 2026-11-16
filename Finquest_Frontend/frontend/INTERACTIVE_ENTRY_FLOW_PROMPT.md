# Prompt: Make the FinQuest entry flow interactive (Landing → Login → Welcome)

You are working in the FinQuest frontend (`Finquest_Frontend/frontend`): Next.js 16 (App Router), React 19, Tailwind CSS 4, `motion` (Framer Motion v12), `lucide-react`. The product is a Harry Potter-inspired FinTech & Data Science competition set in Gringotts. Teams are "investigation units" chasing a conspiracy (Morsmordre Holdings) through three rounds: I. The Cursed Ledger, II. The Goblin's Gambit, III. The Battle for the Vault.

Redesign three pages so they feel alive and magical, and read as one continuous journey:

**Landing (`/`) → Login (`/login`) → Welcome (`/welcome`) → Dashboard**

Use only libraries that are already installed. Do not add new dependencies.

---

## Hard constraints

1. **Event scale:** about 60 teams, on-site, all logging in within the same few minutes on shared venue Wi-Fi, often on low-end laptops. Every effect must stay smooth on a weak machine.
2. **Performance:** animate only `transform` and `opacity`. No layout-thrashing animations. No canvas or WebGL. At most 15 particles per screen. Keep images optimized through `next/image`.
3. **Low-power fallback:** add a shared hook, `useLowMotion()`. It returns true when `prefers-reduced-motion` is set, when `navigator.hardwareConcurrency <= 4`, or on touch/mobile. When it is true, turn off parallax, tilt, cursor light and particles, and replace door, seal and ink animations with short fades.
4. **Speed:** no animation may delay navigation by more than about 1 second. Prefetch the next route with `router.prefetch` before the animation starts.
5. **Do not change auth logic** in `src/features/auth/login-form.tsx`: Supabase sign-in, `authorityApi.resolve`, the 2.5s timeout, the `next` param handling and the fallback destinations all stay as they are. Never decide admin vs team from the email for routing. Only presentation and error messages may change.
6. **Accessibility:** keep every existing `aria-label`, `role="alert"` and form label, since tests may rely on them. Everything must work by keyboard. Focus states must be visible.
7. **Remove "Ninth Bell" everywhere.** The concept has been dropped.
8. Keep the existing palette and fonts (CSS variables such as `--gold`, `--gold-light`, `--background`, `--parchment`; Cinzel and Spectral fonts) and the existing CSS files (`src/styles/login-redesign.css`, `src/styles/welcome-redesign.css`).

---

## Shared building blocks (create these first)

Put these in `src/components/entry/`:

- `useLowMotion.ts`: the hook from constraint 3.
- `GoldDust.tsx`: 10–15 slowly drifting gold particles using CSS keyframes, with random positions and durations. Returns nothing when low-motion is on.
- `VaultDoor.tsx`: a full-screen round vault door overlay (SVG plus CSS). Sequence: the door appears, the bolts retract one by one, the wheel spins, and the door swings open to reveal the next page. Total time is 900ms or less. Props: `open`, `onDone`. Used when leaving the landing page and when arriving on the welcome page.
- `CandleLight.tsx`: a warm radial-gradient light that follows the cursor, using a CSS variable set on `pointermove` and throttled with `requestAnimationFrame`. Desktop only.

---

## 1. Landing page (`src/app/page.tsx`): Hero, vault door and story only

The landing page has exactly two sections: the **Hero** and the **Story**. Remove the bottom info strip and everything else.

### Header
- Logo on the left. Nav: **Story** (smooth-scrolls to the story section) and a single **Login** button.
- Remove the duplicate links. "Participant access", "Sign in" and "Participant Login" currently all point to `/login`.

### Hero
- Raise the `bank.jpg` background to about 70% visibility and make the vignette lighter so the Gringotts hall is clearly visible.
- Mouse parallax: split the background into 2–3 layers (image, gradient or vignette, particles) that move at different small offsets of 10px or less.
- Make the lanterns flicker subtly with a CSS opacity and brightness keyframe on a warm glow overlay.
- Add `GoldDust`.
- Replace `animate-pulse` on the `RuneLogo` with a slow, soft gold "breathing" glow.
- Animate the title "FINQUEST" in letter by letter on load (staggered fade and slide-up). The subtitle and tagline follow it.
- New tagline, with no Ninth Bell: *"Uncover the conspiracy. Follow the evidence to Vault Zero. Protect Gringotts."*
- Buttons: **Enter the Bank** (primary) and **Read the story** (secondary, scrolls to the story section).
- Add a small animated scroll cue at the bottom of the hero.

### Vault door transition
- Clicking **Enter the Bank** prefetches `/login`, plays `VaultDoor`, and then navigates with `router.push("/login")`.
- In low-motion mode, use a 200ms fade instead.

### Story section (scroll-driven)
- Use the existing `scenes` array from `src/features/story/scenes.ts`, which has 6 chapters. Do not rewrite its text.
- Build a sticky, scroll-driven section with `motion`'s `useScroll` and `useTransform`. Each chapter takes about one viewport of scroll.
  - The chapter label, heading, body text, `voice` line and `note` reveal as the chapter enters, with a fade and slight upward motion. The body text appears like ink spreading on parchment (a mask or opacity reveal).
  - The visual changes with each scene's `visual` key: `vault`, `ledger`, `evidence`, `letter`, `threat`, `invitation`. Use simple SVG or CSS illustrations or existing assets in `public/assets`. For example, the ledger rows flicker and glitch, the letter unfolds, and the threat darkens the screen with green smoke.
  - A vertical progress rail shows chapters I–VI and highlights the active one. Clicking a numeral scrolls to that chapter.
- The final chapter ("The next entry is yours") ends with a large **Enter the Bank** CTA that uses the same vault door transition.
- In low-motion mode, show the chapters as a plain vertical list with simple fades.

---

## 2. Login page (`src/app/login/page.tsx` and `src/features/auth/login-form.tsx`)

Keep the current layout: hero text on the left ("THE BANK REMEMBERS EVERY SIGNATURE."), the certificate card on the right, and the emerald wax seal overlay. Make it react to the user.

### Entrance
- The page fades in from the landing page's vault door (a dark overlay that clears).
- The certificate card slides up and the wax seal drops onto it with a soft bounce.

### Ambience (desktop only, off in low-motion)
- `CandleLight` follows the cursor.
- The certificate card tilts 2–3° in 3D toward the cursor.
- Add `GoldDust` in the background.

### Inputs
- Autofocus the Team ID field on load.
- On focus, the gold underline grows from the center outward.
- Signature line: add a signature line at the bottom of the certificate. As the user types the Team ID, the text appears on that line in a script or italic font, drawn like ink (a clip-path or stroke reveal). This makes the headline "The bank remembers every signature" literally happen.
- Organizer hint: when the identifier contains "@", show a small badge reading *"Organizer access"* next to the label. This is cosmetic only and has no effect on routing.
- Show a Caps Lock warning under the password field (*"Caps Lock is on"*), using `getModifierState("CapsLock")`.

### Submit button
- On hover, the key icon rotates slightly.
- On submit, the key turns 90° as if in a lock.

### Verification steps (replace "Verifying...")
Show a short list of steps written in ink, each tied to a **real** stage in the existing code. Do not fake the timing.
1. "Checking your signature in the ledger…" → ✓ when `signInWithPassword` succeeds.
2. "Confirming your investigation unit…" → ✓ when `authorityApi.resolve` returns, or when it falls back.
3. "Opening your desk…" → shown just before navigation.

### Wax seal reactions
- **Submit:** the seal lifts and stamps down onto the card with a small gold ink ripple.
- **Success:** the seal cracks open and the card dissolves into the transition to `/welcome`. This takes 700ms or less.
- **Failure:** the seal flashes red and wobbles, and the card shakes horizontally for about 300ms. Clear the password field and focus it. The animation must never block a retry.

### Error messages (inside the existing `role="alert"` toast)
- Wrong credentials: *"The goblins do not recognise this signature. Check your Team ID and access phrase."*
- HTTP 429 (rate limited, which is likely with 60 teams on one venue IP): *"Many units are signing in right now. Wait a few seconds and try again."* Treat this separately from the generic error.
- Service unavailable: keep the existing meaning.
- 403 (no team or role): keep the existing message.

### Optional
- "Remember Team ID" checkbox, **off by default**, storing only the ID in `localStorage` and never the password. It must be easy to disable with a single constant, because venue machines may be shared.

---

## 3. Welcome page (`src/features/auth/welcome-transition.tsx`)

Keep the existing logic: `WELCOME_DURATION_MS` (3.5s), the sessionStorage deadline (`finquest-welcome-deadline`), `finish()`, the redirect to `/dashboard`, and the team name from `useCompetition()`.

### Arrival
- Start with `VaultDoor` already closed, then open it so the user arrives inside the vault, continuing from the login seal crack.

### Card animation sequence (finishes within the 3.5s window)
1. The lion medallion (`vault-medallion-01-ultra.png`) rotates in and "locks" into place with a soft gold flash.
2. The badge "APPOINTMENT CONFIRMED FOR {TEAM}" appears, and the team name is engraved letter by letter in gold.
3. The title "Welcome to Gringotts Bank" fades up.
4. The lead text and subtext reveal like ink.

### Progress indicator
- Replace the flat progress bar with a thin gold ring around the medallion that fills over the remaining time, like a lock dial turning.
- When it completes, the medallion "clicks", the screen fades, and `finish()` runs.

### Skip
- The "Proceed to Investigation Desk" button stays and keeps `autoFocus`. Clicking anywhere, Enter or Space also skips.
- Add `GoldDust` and a faint `CandleLight`.

### Low-motion
- Show static content and a simple fading progress bar. Keep the timing the same.

---

## Acceptance criteria

- [ ] `npm run typecheck`, `npm run lint` and `npm test` pass. Update only tests whose visible text changed on purpose.
- [ ] The landing page contains only the header, hero and story. There are no duplicate login links and no "Ninth Bell" text.
- [ ] Enter the Bank → vault door → `/login` takes 1s or less.
- [ ] Login success → seal crack → `/welcome` → `/dashboard` works, and so do admin routing and `?next=` deep-links, unchanged.
- [ ] Failed login shows a shake, a red seal, a clear message and a focused, cleared password field, and the user can retry immediately.
- [ ] 429 shows its own message.
- [ ] With `prefers-reduced-motion` enabled, all three pages work with simple fades only.
- [ ] The layout works at 375px mobile width with no horizontal scroll.
- [ ] Lighthouse performance on the landing page is not worse than before.
- [ ] Take Playwright screenshots of all three pages at desktop (1366×768) and mobile (375×812), including the login error state and the story section mid-scroll.

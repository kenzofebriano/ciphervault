# DESIGN.md — CipherVault Visual System (Quiet Luxury Institutional Edition)

Governed by **`impeccable` (`quieter` + `distill` + `typeset` + `craft-floor`)**, **`antislop-ui`**, **`anthropics/frontend-design`**, and **`design-taste-frontend`**.

## 1. Visual World & Aesthetic Direction
- **World:** **Quiet Luxury Dark — Institutional Private Treasury** (inspired by **Mercury Private Banking, Stripe, Linear, and Swiss Private Vaults**).
- **Anti-Reference (Explicitly Discarded):** No neon/acid lime (`#C4FF4D` / `#B8FF3B` banned), no jarring pixel-glitch text, no heavy `font-extrabold` gamer chrome.
- **Motion Posture ("Luxury Living Motion" — `impeccable/animate.md`):** Keep the refined Quiet Luxury Dark palette (**Warm Obsidian `#0A0A0C` + Pearl White `#F4F4F5` + Brushed Champagne `#DFC496`**), AND infuse rich, silky, continuous + interactive luxury motion:
  1. **Liquid Champagne & Pearl Border Beam (`@property --border-angle`, 8s continuous glide):** Diamond-cut titanium/champagne light reflection gliding around the Hero Banner & Vault Owner FHE Decrypted State card (and warm rose-gold beam on active Red-Team defense).
  2. **Edge-Faded Silk Telemetry Ribbon (`mask-image` dual-track opposite marquee):** Slow, serene 36s dual-track protocol stream with `linear-gradient(90deg, transparent, black 12%, black 88%, transparent)` edge fade and pause-on-hover.
  3. **Ambient Champagne Aurora Mesh & Live Breathing Rings:** Subtle slow-drifting warm champagne radial light behind the Hero + breathing pulse ring on live Chain 97 & FHE status indicators.
  4. **Choreographed Blur-to-Crisp View Transitions (`cubic-bezier(0.16, 1, 0.3, 1)`):** Staggered entrance on load and smooth `blur(4px) + translateY(8px) -> crisp` transition on every workspace tab switch (`key={activeTab}`).
  5. **Tactile Cursor `<SpotlightCard />` (`rgba(223,196,150,0.095)`), Sweeping Ciphertext Shimmer, `<EncryptedText />` Hex-Scramble Decoder, and Smooth Hover-to-Unblur Privacy Shield.**

## 2. Color Tokens (Warm Obsidian + Pearl White + Brushed Champagne)
```css
:root {
  --bg-canvas: #0A0A0C;             /* Deep warm obsidian ground */
  --bg-surface: #111114;            /* Primary private-wealth card surface */
  --bg-recessed: #0D0D10;           /* Quiet recessed ledger & input well */
  --bg-hover: #17171B;              /* Subtle interactive hover surface */

  --border-hairline: rgba(255, 255, 255, 0.065);
  --border-strong: rgba(255, 255, 255, 0.13);
  --border-champagne: rgba(223, 196, 150, 0.26);

  --fg-primary: #F5F5F7;            /* Optical pearl white */
  --fg-secondary: #A1A1AA;          /* Silky warm zinc */
  --fg-muted: #71717A;              /* Calm metadata gray (>= 4.6:1 contrast) */

  --action-pearl: #F4F4F5;          /* Primary button & active tab surface */
  --action-pearl-ink: #0A0A0C;      /* Crisp dark ink on pearl white */

  --accent-champagne: #DFC496;      /* Brushed champagne gold — 10% luxury accent for FHE seals */
  --accent-champagne-soft: rgba(223, 196, 150, 0.08);

  /* Desaturated institutional semantic states (70-85% saturation per impeccable/quieter.md) */
  --state-safe: #6EE7B7;
  --state-safe-bg: rgba(52, 211, 153, 0.08);
  --state-warn: #FCD34D;
  --state-warn-bg: rgba(251, 191, 36, 0.08);
  --state-danger: #FCA5A5;
  --state-danger-bg: rgba(248, 113, 113, 0.08);
}
```

## 3. Typography & Weight Restraint (`impeccable/quieter.md` & `typeset.md`)
- **Editorial Display (`Hero <h1>`):** `'Instrument Serif'` (`400` regular, `-0.02em` tracking, `1.08` line-height, `text-wrap: balance`) — unmistakable private-banking poise.
- **UI Headings, Body & Controls:** `'Plus Jakarta Sans'` (`400` regular, `500` medium, `600` semibold — avoid heavy `700`/`800` shouting; let size and whitespace create hierarchy).
- **Ciphertexts, Addresses & Numeric Figures:** `'JetBrains Mono'` (`400`/`500`) strictly for `0x...` handles, EVM addresses, and code; `font-variant-numeric: tabular-nums` on every financial figure, cap, oracle price, and risk score.

## 4. Spatial Rhythm, Surfaces & Removed Noise (`impeccable/distill.md`)
- **Generous Breathing Room:** Outer layout spacing `space-y-8` / `py-8 sm:py-10`, primary card padding `p-6 sm:p-8`, calm ledger row padding `py-3.5`.
- **Poised Elevation:** Cards sit flat on `--bg-surface` with `1px solid var(--border-hairline)` and a delicate top specular highlight `inset 0 1px 0 rgba(255, 255, 255, 0.045)`. When the Owner FHE Vault is unlocked, its frame shifts quietly to `1px solid var(--border-champagne)` with `inset 0 1px 0 rgba(223, 196, 150, 0.16)` (no spinning conic laser borders).
- **Removed Noise:**
  - Zero scrolling marquee tickers.
  - Zero rotating conic borders.
  - Zero glitch effects.
  - Zero `#C4FF4D` / `#B8FF3B` neon lime anywhere in the codebase.

# EventFlow V3 — Third-Party Resource & Open-Source Asset Inventory

Per Section 4 of Prompt 66 and the Permanent Open-Source Reusability Rule in `AGENTS.md`, this document inventories all third-party UI libraries, open-source component inspirations, font families, photography, and icon assets utilized across EventFlow V3.

---

## 1. UI Component Primitives & Frameworks

| Resource | Purpose | License | Source / Upstream | Adaptation to Soft Modern Workspace |
|---|---|---|---|---|
| **Radix UI** | Accessible headless primitives (Dialog, Tooltip, Dropdown, Tabs) | MIT | [radix-ui.com](https://www.radix-ui.com/) | Styled using `--ef-*` Soft Modern Workspace semantic tokens; ARIA compliance preserved. |
| **shadcn/ui** | Tailored accessible component designs (Button, Card, Input) | MIT | [ui.shadcn.com](https://ui.shadcn.com/) | Adapted to EventFlow Soft Modern Workspace palette (Deep Teal `#176B63`, Soft Sage `#DCEEE5`, pastel accents). |
| **Lucide Icons** | Primary icon set | ISC | [lucide.dev](https://lucide.dev/) | Consistent 14px/16px/20px sizes with semantic color mapping. |
| **qrcode** | High-performance server-side 2D barcode / QR generation (SVG & DataURL) | MIT | [github.com/soldair/node-qrcode](https://github.com/soldair/node-qrcode) | Generates scannable SVG and Data URL strings for HMAC-signed student digital tickets and verifiable credential validation URLs. |
| **pdf-lib** | Pure JavaScript PDF creation, modification, and vector drawing | MIT | [github.com/Hopding/pdf-lib](https://github.com/Hopding/pdf-lib) | Generates print-ready high-resolution A4 landscape/portrait digital certificates with vector borders and embedded cryptographic verification QR codes. Zero external binary CLI dependencies. |
| **jsQR** | Pure TypeScript client-side QR code decoding from live video stream frames (`CanvasRenderingContext2D`) | Apache-2.0 | [github.com/cozmo/jsQR](https://github.com/cozmo/jsQR) | Powers mobile camera viewfinder scanner (`CameraQrScanner.tsx`) with zero native plugins or binary dependencies. |
| **HTML5 Drag & Drop + Keyboard Controls** | Agenda builder sequence reordering | Open Web Standard | W3C / MDN | React 19 native drag & drop with accessible Move Up / Move Down buttons. Zero runtime overhead. |

---

## 2. Typography & Fonts

| Font Family | Usage | License | Provider |
|---|---|---|---|
| **Poppins** | Display headings, hero banners, brand titles | Open Font License (OFL) | Google Fonts via `next/font/google` |
| **Inter** | Controls, inputs, tables, body prose | Open Font License (OFL) | Google Fonts via `next/font/google` |

---

## 3. Curated Photography & Illustrative Assets

| Asset Path | Usage | Category | License / Origin | Commercial Use Allowed |
|---|---|---|---|---|
| `/events/cultural-performing-arts.jpg` | Cultural dance and Indian classical music stage photography | `CULTURAL_ARTS` | Licensed creative asset | Yes |
| `/events/technical-hackathons.jpg` | Engineering students collaborating at robotics/hardware hackathon table | `TECH_HACKATHON` | Licensed creative asset | Yes |

---

## 4. Verification Checklist for New Resources

Before adopting any candidate open-source component:
1. License verification: Must be MIT, Apache 2.0, BSD-3-Clause, or OFL.
2. Zero telemetry, zero proprietary obfuscated bundles.
3. Fully adapted to EventFlow Mono Workspace tokens (`apps/web/src/styles/eventflow-v3-tokens.css`).
4. Strict responsiveness: 390px (mobile), 1024px (tablet), 1440px (desktop).
5. Accessibility compliance: Target WCAG 2.2 AA contrast and keyboard focus.

# EventFlow V3 — Soft Modern Workspace Design Specification (Light Only)

**Status:** Authoritative Visual Specification for EventFlow V3 (Prompt 68)  
**Approved Architecture:** Website-First University Event Management Platform  
**Approved Design System:** EventFlow Soft Modern Workspace — Light Only (Dark mode removed permanently)  
**Companion Tokens:** `apps/web/src/styles/eventflow-v3-tokens.css`  
**Version:** 3.3.0

---

## 1. Product Identity & Creative Direction

EventFlow V3 is a website-first, AI-assisted university event management SaaS platform. The **Soft Modern Workspace (Light Only)** delivers a white-dominant, bright, welcoming, premium, and human-centered productivity environment.

- **Surface Distribution:** Approximately 75–80% white and cloud neutrals (`#FFFFFF`, `#F6F8F9`, `#F0F3F5`), avoiding large black sidebars, dark sections, or black buttons.
- **Primary Brand & Interactive:** Deep Teal (`#176B63`, hover `#12574F`, active `#10483F`, text `#FFFFFF`).
- **Sidebar:** Clean white `#FFFFFF` sidebar with a subtle right border (`#E2E7EB`), charcoal navigation text (`#202A35`), slate gray inactive icons (`#627080`), and soft sage selected state (`#DCEEE5`) with deep teal active indicators.
- **Selective Pastel Palette:**
  - **Soft Sage (`#DCEEE5` / `#245C4B`):** Selected navigation items, approved status, university badges.
  - **Pastel Lavender (`#DCD4F8` / `#51447F`):** Registration open badges, AI copilot secondary workspace triggers.
  - **Powder Blue (`#DCE9FA` / `#315A91`):** Technical symposium tags, upcoming events, informational chips.
  - **Soft Peach (`#FCE5D4` / `#985023`):** Workshop tags, postponed status, selective alert surfaces.
- **Charcoal Typography:** High-contrast, readable charcoal `#202A35` for headings and body text; slate gray `#627080` for descriptions and metadata.
- **Light-Only Architecture:** Dark theme has been permanently removed across tokens, layouts, Tailwind config, and UI components. All pages and controls enforce `color-scheme: light;`.

---

## 2. Color Tokens & Semantic Mappings

### Primary Brand & Neutral Tokens

| Token Name | Light Value | Dark Value | Semantic Purpose |
| :--- | :--- | :--- | :--- |
| `--ef-bg` | `#F6F8F9` | `#101719` | Main canvas background |
| `--ef-surface` | `#FFFFFF` | `#182124` | Primary cards, panels, modals |
| `--ef-surface-secondary` | `#F0F3F5` | `#202C30` | Table headers, secondary sections |
| `--ef-surface-hover` | `#F2F5F5` | `#263538` | Interactive row/card hover |
| `--ef-sidebar` | `#FFFFFF` | `#151E21` | Left navigation sidebar |
| `--ef-sidebar-active` | `#DCEEE5` | `#203E38` | Active sidebar item background |
| `--ef-sidebar-active-text`| `#176B63` | `#71C7B8` | Active sidebar item text and icon |
| `--ef-sidebar-text` | `#202A35` | `#F1F5F9` | Primary sidebar typography |
| `--ef-sidebar-muted` | `#627080` | `#AAB8C2` | Inactive sidebar navigation links |
| `--ef-sidebar-border` | `#E2E7EB` | `#344348` | Sidebar boundary divider |
| `--ef-text` | `#202A35` | `#F1F5F9` | Charcoal body & headings |
| `--ef-text-muted` | `#627080` | `#AAB8C2` | Captions, timestamps, secondary labels |
| `--ef-border` | `#E2E7EB` | `#344348` | Subtle card & container dividers |
| `--ef-control-border` | `#788592` | `#82929C` | Form input and control boundaries |
| `--ef-focus` | `#176B63` | `#71C7B8` | Visible keyboard focus ring |
| `--ef-primary` | `#176B63` | `#71C7B8` | Primary interactive buttons & key actions |
| `--ef-primary-text` | `#FFFFFF` | `#102B26` | Primary button text |
| `--ef-primary-hover` | `#12574F` | `#88D3C6` | Primary button hover |
| `--ef-primary-active` | `#10483F` | `#5EBAAA` | Primary button active/pressed |
| `--ef-teal` | `#176B63` | `#71C7B8` | Brand teal accent |

### Pastel Palette Tokens

| Color Name | Light Background | Light Foreground | Dark Background | Dark Foreground | Semantic Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Soft Sage** | `#DCEEE5` | `#245C4B` | `#203E38` | `#A4E2D8` | Selected items, Approved, Confirmed |
| **Pastel Lavender** | `#DCD4F8` | `#51447F` | `#393259` | `#C2B4F0` | Registration Open, AI Copilot |
| **Powder Blue** | `#DCE9FA` | `#315A91` | `#223754` | `#A9C8F3` | Upcoming, In Progress, Tech Category |
| **Soft Peach** | `#FCE5D4` | `#985023` | `#4A3224` | `#F1BC98` | Postponed, Workshops, Warnings |

### Rich Accents & Module Visual Identities (Prompt 69 Addendum)

To enhance visual diversity and instant recognition across workspace modules while maintaining a white-dominant surface foundation, the following rich accents are mapped to respective functional modules:

| Module Domain | Visual Identity | Primary / Border Token | Subtle Surface Token | Foreground Token |
| :--- | :--- | :--- | :--- | :--- |
| **Event Management** | Royal Plum | `--ef-plum` (`#71357B`) / `--ef-plum-border` (`#D8B0DE`) | `--ef-plum-subtle` (`#F5EAF7`) | `--ef-plum-fg` (`#FFFFFF`) |
| **Calendar & Scheduling** | Aqua Blue | `--ef-aqua` (`#238A91`) / `--ef-aqua-border` (`#75C1C6`) | `--ef-aqua-subtle` (`#E8F7F8`) | `--ef-aqua-fg` (`#14555A`) |
| **Governance & Approvals** | Sunset Coral | `--ef-coral` (`#E05828`) / `--ef-coral-border` (`#FCAE93`) | `--ef-coral-subtle` (`#FEEFEA`) | `--ef-coral-fg` (`#9C3310`) |
| **Participants & Registration** | Lavender | `--ef-lavender` (`#DCD4F8`) / `--ef-border` (`#E2E7EB`) | `--ef-lavender` (`#DCD4F8`) | `--ef-lavender-fg` (`#51447F`) |
| **Finance & Ticketing** | Golden Yellow | `--ef-golden` (`#9A680C`) / `--ef-golden-border` (`#E8BF5C`) | `--ef-golden-subtle` (`#FEF9EB`) | `--ef-golden-fg` (`#6B4704`) |
| **Teams & Task Kanban** | Periwinkle | `--ef-periwinkle` (`#4C52A3`) / `--ef-periwinkle-border` (`#9EA2DE`) | `--ef-periwinkle-subtle` (`#F1F2FC`) | `--ef-periwinkle-fg` (`#2E3378`) |
| **Venues & Logistics** | Mint Green | `--ef-mint` (`#1B6E4A`) / `--ef-mint-border` (`#89C7A8`) | `--ef-mint-subtle` (`#EBF8F1`) | `--ef-mint-fg` (`#114A31`) |
| **Certificates & Badges** | Rose Pink | `--ef-rose` (`#A13460`) / `--ef-rose-border` (`#E39EB9`) | `--ef-rose-subtle` (`#FDF1F5`) | `--ef-rose-fg` (`#6E1B3E`) |
| **Analytics & Reports** | Powder Blue | `--ef-blue` (`#315A91`) / `--ef-border` (`#E2E7EB`) | `--ef-blue` (`#DCE9FA`) | `--ef-blue-fg` (`#315A91`) |
| **Account Settings** | Neutral & Teal | `--ef-brand-primary` (`#176B63`) / `--ef-border` (`#E2E7EB`) | `--ef-warm-cream` (`#FEF5F0`) | `--ef-text` (`#202A35`) |

### Semantic Status Colors

| Status | Background | Foreground | Dark Bg | Dark Fg | Derived Meaning |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Draft** | `#EDF0F2` | `#4A5563` | `#27333B` | `#C2CCD6` | Unsubmitted event draft |
| **Upcoming** | `#DCE9FA` | `#315A91` | `#223754` | `#A9C8F3` | Scheduled future event |
| **Approved / Confirmed** | `#DCEEE5` | `#245C4B` | `#203E38` | `#A4E2D8` | Formally approved proposal/booking |
| **Registration Open** | `#DCD4F8` | `#51447F` | `#393259` | `#C2B4F0` | Active attendee registration |
| **Pending / Under Review** | `#FFF1D6` | `#89520A` | `#4A3818` | `#F2D296` | Awaiting faculty/admin approval |
| **In Progress / Ongoing** | `#DCE9FA` | `#315A91` | `#223754` | `#A9C8F3` | Actively occurring campus event |
| **Completed** | `#E7EEEA` | `#3B6250` | `#243B31` | `#BFD8CB` | Successfully concluded event |
| **Cancelled / Rejected** | `#FDE8E8` | `#A32936` | `#4C2126` | `#F6A5AC` | Rejected proposal or cancelled event |
| **Postponed** | `#FCE5D4` | `#985023` | `#4A3224` | `#F1BC98` | Rescheduled campus event |

---

## 3. Typography & 4px Spacing Grid

### Typefaces
- **Headings & Brand:** `Poppins` (weights 500, 600, 700), tracking -0.02em.
- **UI & Body:** `Inter` (weights 400, 500, 600), line height 1.5.
- **Codes & Identifiers:** System monospace.
- **Tabular Numerals:** For attendee counts, time values, room capacities, currency, and metrics.

### Typography Scale
- **Marketing Hero:** 48–64px (weight 700)
- **Workspace Display:** 36–40px (weight 600)
- **Page Heading:** 28–32px (weight 600)
- **Section Heading:** 20–22px (weight 600)
- **Card Heading:** 16–18px (weight 600)
- **Body Text:** 14–15px (weight 400)
- **Buttons / Controls:** 14px (weight 500)
- **Metadata / Captions:** 12–13px (weight 400)

### 4px Spacing Scale
- `space-1: 4px` · `space-2: 8px` · `space-3: 12px` · `space-4: 16px` · `space-5: 20px` · `space-6: 24px` · `space-8: 32px` · `space-10: 40px` · `space-12: 48px`
- Page padding: Desktop 32px, Tablet 24px, Mobile 16px.
- Card padding: 20–24px.
- Grid gaps: Desktop 24px, Tablet 16px, Mobile 12px.
- Control height: Standard 44px (`--ef-control-height`).

### Corner Radii
- Small tags / badges: 6px (`--ef-radius-xs`)
- Form inputs & selects: 10px (`--ef-radius-input`)
- Action buttons: 12px (`--ef-radius-button`)
- Standard cards: 18px (`--ef-radius-card`)
- Featured / Hero banners: 24px (`--ef-radius-featured`)
- Pills & status chips: 999px (`--ef-radius-pill`)

---

## 4. Layout Architecture & App Shell

```text
+-----------------------------------------------------------------------------------------+
| [EF] EventFlow (Teal)    | Dashboard     | [Q Search events...]   | (Bell) (Profile v)  |
+--------------------------+---------------+------------------------+---------------------+
| (Avatar) Avery Chen      |                                                              |
|          Organizer       |  [+ Create Event (Teal)]  [Discover Events]                  |
|                          |                                                              |
| [Home] (Active - Sage)   |  +---------------------+   +---------------------+           |
| [Events]                 |  | [Photo 16:10]       |   | [Photo 16:10]       |           |
| [Registrations]          |  | Tech Fest   [Draft] |   | Hackathon [Upcoming]|           |
| [Attendees]              |  | Nov 24  Auditorium  |   | Dec 01  Campus Quad |           |
| [Tasks]                  |  | [Manage ->]         |   | [Manage ->]         |           |
| [Calendar]               |  +---------------------+   +---------------------+           |
+--------------------------+--------------------------------------------------------------+
```

### Navigation & Header Standards
1. **White Sidebar:** White background `#FFFFFF` in light mode, thin neutral border `#E2E7EB`, deep teal logo icon, charcoal text `#202A35`, soft sage background `#DCEEE5` for active items with deep teal text and indicator bar.
2. **White Header:** White surface `#FFFFFF`, clean title/breadcrumbs, global search input with deep teal focus ring, theme toggle, notification bell, university badge (`#DCEEE5` soft sage), and profile avatar menu.
3. **Primary Buttons:** Deep teal background `#176B63`, white text `#FFFFFF`, rounded 12px.
4. **Cards & Surfaces:** Clean white `#FFFFFF` cards on `#F6F8F9` canvas with 18px radius, subtle border `#E2E7EB`, and soft shadow (`0 2px 8px rgba(32,42,53,0.04)`).

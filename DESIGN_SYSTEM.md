# DESIGN_SYSTEM.md — Obsidian Intelligence

The visual system this dashboard runs on. Every value here is in `dashboard/app.css` as a token; the
page uses no value that is not in this file.

## Why this direction

A reader arrives with one question: *which of these protocols is worth my attention, and can I trust
the reason?* That question is answered by density and legibility, not by decoration. The reference
points are terminals and research desks — Bloomberg, Nansen, Arkham, DefiLlama — where the interface
disappears and the numbers carry the argument.

So: a near-black canvas, one accent that means something, tabular figures everywhere, and no element
that exists only to look modern.

## Palette

| Token | Value | Role |
|---|---|---|
| `--bg` | `#080D0B` | Page canvas |
| `--sidebar` | `#0C1310` | Navigation rail |
| `--surface` | `#111A16` | Cards, inputs |
| `--elevated` | `#17231D` | Table headers, hover, raised chips |
| `--line` | `#1F2C25` | Structural hairline |
| `--line-soft` | `#16211B` | Row separator inside a card |
| `--ink` | `#EAF2ED` | Primary text |
| `--ink-2` | `#8C9C92` | Secondary text, labels |
| `--ink-3` | `#5D6B63` | Tertiary: units, metadata, placeholders |
| `--green` | `#36D6A0` | Signal: healthy value, primary action, active nav |
| `--green-2` | `#168B65` | Depth: gradient partner, hover border |
| `--warn` | `#E7B65C` | Watch: elevated risk, unverifiable dimension |
| `--danger` | `#F16C70` | Risk: critical band, negative movement |

The accent is never used for decoration. A green number means the value is healthy; an amber number
means look closer; a red number means the value is a risk. If a colour is on screen, it carries
meaning.

## Typography

| Token | Stack | Used for |
|---|---|---|
| `--f-head` | Space Grotesk, system sans | h1–h4, brand |
| `--f-body` | System sans (Segoe UI / Roboto / SF) | Body copy, labels, buttons |
| `--f-mono` | JetBrains Mono, SF Mono, Menlo | Every number, every code fragment, every ID |

The mono face is not styling — it is the reason a column of figures lines up and a reader can compare
two rows without counting digits. `font-variant-numeric: tabular-nums` is set on `.num` for the same
reason.

Scale: 30 / 26 / 21 / 17 / 14 / 13 / 12.5 / 11 / 10 / 9 px. Headings carry `letter-spacing: -0.02em`;
uppercase labels carry `+0.07em`.

## Spacing

One 4px grid: `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24, `--s6` 32, `--s7` 48.

Card padding is `--s4`. Page padding is `--s5 --s6`. Table cells are `9px --s3`. Nothing uses a value
off the grid.

## Radius

`--r-sm` 5px (inputs, chips, small buttons) · `--r-md` 8px (cards, badges, buttons) · `--r-lg` 12px
(panels). Pills use `999px`. A radius never varies within one component class.

## Components

**KPI** — label (uppercase 10px, `--ink-3`), value (mono 20px), note (11px, `--ink-2`). Tones:
`accent` (green value), `warn`, `danger`. No icon, no sparkline: the number is the content.

**Card** — `--surface` on `--line`, `--r-lg`, head with a hairline separator, optional `tight` body
for tables that should meet the card edge.

**Table** — sticky header on `--elevated`, uppercase 10px, sortable via a button in `th`. Rows
separated by `--line-soft`. Hover lifts to `--elevated`. A clickable row is marked `.click`.

**Meter** — a 50px track with a 4px fill plus the numeric value. The fill colour follows the value's
meaning (green / warn / danger), never the row's position.

**Badge** — pill, 10.5px, one of `low` `moderate` `elevated` `high` `critical` `unknown` `strong`
`watch` `info`. The `unknown` badge is the only one with a dashed border: it is the visual signature
of "we do not know", and it must stay visually distinct from a measured value.

**Bar list** — 96px label, flexible track, 42px value. Used for every distribution.

**Signal card** — a 3px severity stripe on the left (green / amber / grey), then class badge,
protocol name, headline, and evidence lines in mono at 11px. The stripe is the only severity cue
that survives greyscale.

**Steps** — numbered circles at 22px with mono numerals. Used for the activity plan.

**Unknown list** — each item prefixed with a dashed `?` chip. This is the component that carries the
product's honesty: it makes absence visible instead of silent.

## States

| State | Treatment |
|---|---|
| Empty | Centred block, `--s7` vertical padding, one sentence of explanation, one action |
| Loading | `aria-busy="true"` on the view; skeleton class available (`linear-gradient` shimmer) |
| Error | Same shape as empty, with the reason stated |
| Toast | Bottom-right, `--elevated` on `--green-2` border, 2.2s, `role="status"` |

## Motion

Two transitions exist: `background 120ms` on nav and table rows, and `border-color` on inputs. The
toast enters with a 160ms translate. Nothing else animates. `prefers-reduced-motion` collapses all of
it to 0.01ms.

## Accessibility

- Every interactive element is reachable by keyboard and shows a 2px `--green` focus ring.
- Table rows that open a page are `tabindex="0"` and respond to Enter and Space.
- `aria-current="page"` marks the active nav item; `aria-busy` marks the view during render.
- Contrast: `--ink` on `--bg` is 15.8:1; `--ink-2` on `--surface` is 5.4:1; `--ink-3` is reserved for
  non-essential metadata.
- Touch targets are at least 30px on mobile, 32px on desktop.
- A skip link precedes the shell.

## Responsive

| Width | Layout |
|---|---|
| ≥1100px | 216px sidebar with labels, multi-column grids, full tables |
| 720–1100px | 60px icon rail, labels hidden, tables scroll horizontally |
| <720px | Bottom navigation bar, single column, 2-up KPI grid, stacked cards, no horizontal overflow |

The mobile layout is not the desktop shrunk: navigation moves to the bottom edge where a thumb
reaches it, the KPI grid halves, and every two-column grid collapses to one.

## What this system refuses

No glassmorphism. No neon glow. No gradient text. No oversized empty hero. No icon set that has to be
learned. No chart that exists to fill a card. If a visual element cannot state a fact, it is not in
the interface.

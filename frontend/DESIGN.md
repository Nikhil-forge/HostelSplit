---
name: "HostelSplit"
description: "A modern ledger crossed with a canteen receipt for Indian college students splitting shared expenses."
---

## Overview

HostelSplit is a calm, high-speed expense ledger for Indian college students sharing rooms and trips. Its aesthetic blends a classic ruled account book with a crisp canteen receipt: warm off-white paper, near-black ink, one deep green accent for primary actions and positive balances, and red reserved strictly for money owed.

The interface rejects heavy boxed cards, drop shadows, gradients, and decorative clutter in favor of thin horizontal rules, generous whitespace, tabular rupee figures, and one unmistakable balance figure at the top of every group.

## Colors

The palette is strictly light-mode paper and ink, anchored by deep ledger green and semantic red for debt.

- **Paper & Ink:** Warm off-white paper (`surface`) paired with near-black ink (`on-surface`) and muted slate-olive (`on-surface-variant`) for metadata.
- **Deep Green Accent:** Used for primary actions (`primary`), active tab indicators, and positive settled/owed-to-you figures.
- **Debt Red (`error`):** Reserved exclusively for negative balances (money you owe) and destructive actions like deleting an expense or leaving/deleting a group. Never used decoratively.
- **Hairline Rules (`outline-variant`):** Thin 1px dividers that separate ledger rows without enclosing everything in boxed cards.

```yaml
colors:
  primary: "#004526"
  on-primary: "#FFFFFF"
  primary-container: "#DCEFE2"
  on-primary-container: "#00391E"
  secondary: "#4B6452"
  on-secondary: "#FFFFFF"
  secondary-container: "#E8ECE5"
  on-secondary-container: "#1E3526"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  background: "#FAF7F2"
  on-background: "#191C19"
  surface: "#FAF7F2"
  surface-container-low: "#F3EFE8"
  surface-container: "#ECE8DF"
  surface-container-high: "#E5E0D5"
  on-surface: "#191C19"
  on-surface-variant: "#494E48"
  outline: "#6E736C"
  outline-variant: "#D4CFC4"
  inverse-surface: "#232623"
  inverse-on-surface: "#FAF7F2"
```

## Typography

A three-voice system built for fast scanning: **Crimson Pro** brings editorial warmth and authority to group titles and hero balance figures; **Recursive** delivers crisp, legible UI copy and tabular numbers; **Spline Sans Mono** handles receipt timestamps, invite codes, and CSV/category tags. Every currency amount and numeric column uses `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Crimson Pro"
    fontSize: 56px
    fontWeight: 600
    lineHeight: 60px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: "Crimson Pro"
    fontSize: 34px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.015em
  headline-lg-mobile:
    fontFamily: "Crimson Pro"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: "Crimson Pro"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: "Crimson Pro"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0em
  title-lg:
    fontFamily: "Recursive"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.01em
  title-md:
    fontFamily: "Recursive"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0em
  body-lg:
    fontFamily: "Recursive"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0em
  body-md:
    fontFamily: "Recursive"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0em
  label-lg:
    fontFamily: "Recursive"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: "Recursive"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.04em
```

## Layout & Spacing

The layout uses a single-column **Fluid Ledger** on mobile (designed for 360px content width with 16px horizontal gutters) and a **Two-Column Ledger** on desktop (max-width 1280px container, 8-column main ledger paired with a 4-column sticky "Who pays whom" summary).

- All interactive touch targets (buttons, tabs, row actions, inputs) maintain a minimum height of **44px**.
- Content is separated by generous vertical breathing room and thin `1px` horizontal rules (`border-outline-variant`), rather than identical rounded card containers.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 16px
  page-margin-desktop: 48px
```

## Elevation & Depth

HostelSplit sits flat on warm paper (`surface`). Hierarchy is created through typographic scale, weight, and thin `1px` hairline rules (`outline-variant`), never through drop shadows, glassmorphism, or heavy bordered boxes. Secondary surfaces like input fields or subtle summary panels step slightly inward to `surface-container-low` (`#F3EFE8`).

## Shapes

Sharp, receipt-inspired geometry with minimal corner rounding. Buttons and inputs use crisp `4px` corners; only pills/avatars use `full`.

```yaml
rounded:
  none: 0px
  sm: 2px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and mechanical, like a stamp or receipt printer. Interactive states respond immediately; panels and sheets enter cleanly with zero decorative looping.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Friendly, sharp, and matter-of-fact. No exclamation marks, no emojis, no financial jargon, no marketing fluff.
- **Capitalisation:** Sentence case for all headings, tabs, buttons, and labels (e.g., "Add expense", "Copy invite link", "Who pays whom").
- **Amounts & Dates:** Always use Indian Rupee symbol `₹` with Indian comma grouping where applicable (`₹1,845`, `₹960`, `₹240`) and `tabular-nums`. Dates use concise day-month format (`24 Dec`, `21 Dec`).
- **Action Labels:** Direct verb phrases ("Add expense", "Settle up", "Export CSV", "Copy invite link").
- **States:** Empty states state clearly what is missing and offer one direct action. Error states explain what failed and offer a single retry action.


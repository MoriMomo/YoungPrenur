---
name: MDIP
description: Manufacturing decision intelligence shown as a small 3D factory on white, with one blue and solid, pressable controls.
colors:
  sheet: "#ffffff"
  sheet-sunk: "#eef2fd"
  paper: "#f6f8ff"
  ink: "#0c1637"
  ink-2: "#434d6c"
  ink-3: "#5b6580"
  rule: "#d8e0f6"
  rule-soft: "#e6ebfa"
  rule-strong: "#c3cff2"
  stamp: "#2457f5"
  stamp-deep: "#0b1e7a"
  stamp-wash: "#eef2fd"
  stamp-line: "#b9c8fa"
  pass: "#146c43"
  hold: "#c02b20"
  warn: "#9a5b00"
typography:
  title-1:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(38px, 4.15vw, 60px)"
    fontWeight: 700
    lineHeight: 1.16
    letterSpacing: "-0.022em"
  title-2:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(32px, 3.3vw, 46px)"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Poppins, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  sm: "7px"
  md: "12px"
  lg: "14px"
  xl: "20px"
  2xl: "24px"
---

# Design system: MDIP

## Idea

The product is a factory line, so the interface shows one. Every page has a small 3D scene drawn from the user's own data: work cells on a line, tasks as bars or drums, procedures as binders on a shelf, decisions as slabs in a stack. The scene carries the colour and the detail. Everything around it stays quiet: white pages, one blue, large plain type.

People read this next to machines, often on a shared screen. Text is large, a status is a word in its colour, and each page answers one question first.

## Colour

All colours are tokens in the `@theme` block of `web/src/app/globals.css`. Components use the generated utilities (`text-ink`, `bg-sheet-sunk`), not hex values. The 3D scenes keep their own matching palette in `web/src/components/three/engine.ts`.

- **Stamp** is the only accent: main action, links, selection, focus ring.
- **Stamp deep** is the shaded side of that blue: the edge under buttons, the sidebar, codes such as `WBS-1.4`.
- **Sheet sunk** is the pale ground behind scenes and forms. **Paper** is the lighter wash for hover and open rows.
- **Hold, warn and pass** only ever mean Hold, Watch and Pass. Never use them for decoration.
- Text is `ink`, then `ink-2`. `ink-3` is the lightest grey allowed for text.

## Type

Poppins for everything, weights 400 to 700. Numbers use `tabular`. No monospace face and no second family.

- `title-1` for the landing headline, `title-2` for landing sections, `page-title` and `section-title` in the dashboard, `lead` for the sentence under a heading.
- Sentence case everywhere. No all-caps labels, no small label above a heading, no `A · B · C` strings.
- Paragraphs stay under about 75 characters per line.

## Shape and depth

Depth is a solid edge, not a blur. A button has a darker edge below it that closes when pressed. Soft shadows are only for things that float: drawers, dialogs, toasts.

Content is separated by space and rules, not by boxes. Use a pale panel only for a scene, a form, or the one record that needs action. That record gets the solid blue panel, at most one per page.

## Components

| Component | Where | Use |
|---|---|---|
| `Button`, `LinkButton` | `components/ui/Button.tsx` | `primary`, `secondary`, `ghost`, `danger`; `light` and `outline` on blue |
| `Verdict` | `components/ui/Verdict.tsx` | A status as a coloured word, never a pill |
| `RiskBar` | `components/ui/RiskBar.tsx` | Extruded bar; width is the risk, colour is the verdict |
| `Cube` | `components/ui/Cube.tsx` | The one indicator: turns when its row opens, keeps turning while busy |
| `PageHeader` | `components/ui/PageHeader.tsx` | One `h1`, one sentence of purpose, actions |
| `.plain` table | `globals.css` | Ruled table; stacks into records on phones through `data-label` and `data-wide` |
| `.chip`, `.tab`, `.field` | `globals.css` | Pick one of a few, switch view, labelled input |
| `Scene3D` | `components/three/Scene3D.tsx` | A 3D scene by name |

## 3D scenes

`<Scene3D name="gantt" params={…} />` draws one of the scenes in `components/three/scenes.ts`. All scenes on a page share one WebGL canvas (`Stage.tsx`), so adding a scene does not add a context.

- A scene renders only while it is on screen and something in it moves.
- A page drives its scene with `useScene()`: `select` marks an item, `move` slides the timeline bars, `hot` lifts the upload scene, `progress` follows scroll. Clicking an item calls `onPick`.
- `introKey` replays the entrance when the data behind the scene changes, such as a new upload.
- The same information always exists as text next to the scene. A scene is never the only way to read or to choose something.
- Without WebGL the page still works.

## Motion

GSAP drives entrances and moves through `useGSAP`, always with a scope. CSS handles hover, press and small openings.

- One entrance when a scene first appears. After that, motion answers an action or shows live work.
- Never animate width, height, top or left. The one exception is the drawer in the landing table, which has to push the rows below it.
- With reduced motion on, scenes appear finished, selections jump, and nothing loops.

## Writing

- Both languages, always: `t("English", "Bahasa Indonesia")`.
- Say what a thing does in plain words. A button says what happens: "Load sample schedule".
- Say when something was not saved, and why.
- Label sample data as sample. Quote model figures only from `backend/ml/artifacts/model_card.json`, block `real_validation_metrics`.
- Never name partners, universities or companies.

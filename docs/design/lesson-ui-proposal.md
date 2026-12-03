# Lesson UI proposal

Proposal only. This PR does not change the Angular app.

Static mockups (HTML/CSS, no app logic) live in [`mockups/`](./mockups/). Headless Chrome renders at 1440×900:

| Mockup | HTML | PNG |
| --- | --- | --- |
| Lesson, light | [`mockups/lesson-light.html`](./mockups/lesson-light.html) | [`lesson-view-light.png`](./lesson-view-light.png) |
| Lesson, dark | [`mockups/lesson-dark.html`](./mockups/lesson-dark.html) | [`lesson-view-dark.png`](./lesson-view-dark.png) |
| Whiteboard maximized | [`mockups/whiteboard-maximized.html`](./mockups/whiteboard-maximized.html) | [`whiteboard-maximized.png`](./whiteboard-maximized.png) |

```bash
google-chrome --headless --window-size=1440,900 --hide-scrollbars \
  --screenshot=docs/design/lesson-view-light.png \
  docs/design/mockups/lesson-light.html
```

## Problem

The classroom chrome is stacked above the work. Topic, Teach/Interrupt, download, voice, **Use my project**, **My lessons**, and Q&A each take a row. The whiteboard, transcript, files, editor, and terminal then share whatever is left. Students came for the board and the code; those surfaces should own the viewport.

## Information hierarchy

1. **Lesson content** — whiteboard and editor, always the largest regions during a lesson.
2. **Session chrome** — app title, topic, Teach/Interrupt, turn status. One slim row, always visible.
3. **Live speech + Q&A** — current transcript line and mic/typed ask. Glanceable, collapsible, never a second header.
4. **Tools** — files tree and terminal. Present, collapsible, default terminal collapsed to a bar.
5. **Infrequent** — project import, saved lessons, voice, theme, download. Drawer or settings menu, not permanent bands.

## Layout grid (desktop ≥1280)

```
1440 × 900 (also designed to fit 1280 × 800)

┌─ app bar 48px ─────────────────────────────────────────────────────┐
│ Library  AI Tutor  [turn]   [topic …………]  Teach  Interrupt     ⚙ │
├──────────── split (col, drag) ────────────┬────────────────────────┤
│ WHITEBOARD                                │ files 160px | EDITOR   │
│                                           │ (files collapse to 32) │
│                                           ├─ split (row, drag) ────┤
│                                           │ TERMINAL bar 32px      │
│                                           │ (expands up, ~22%)     │
├───────────────────────────────────────────┴────────────────────────┤
│ transcript 40–112px (collapse to live line / expand to history)    │
│ [Mic]  [Ask a question…]                                    Send   │ 48px
└────────────────────────────────────────────────────────────────────┘
```

- Stage is `1fr / 1fr` (board | work). Divider is a 6px hit target, same pattern as today’s editor/terminal split.
- Work column is `files | editor` with a 6px column split; files collapse to a 32px rail (icon + chevron), not a disappearing panel.
- Terminal default is a **collapsed bar** (label + last line of output). Expanded share stays ~22% of the work column, min 4.5rem.
- Transcript default is **compact** (~96–112px: live line + one previous). Collapsed: 40px live line only. Expanded: up to 40% of the viewport, overlaying the stage from the bottom so the grid does not crush the board.
- Page padding: 0. App bar and bottom dock are full width. Stage has 10px gap, 12px inset.

At **1280×800**: same grid; files default collapsed; transcript default 40px live line; app bar 44px; stage still ~660px tall.

## App bar (single slim row)

| Region | Contents |
| --- | --- |
| Left | **Library** (opens drawer), wordmark **AI Tutor**, **turn pill** (Ready / Tutor speaking / Thinking / Listening / Your turn / Paused) |
| Center | Topic field (flex, truncates; full text on focus), **Teach**, **Interrupt** |
| Right | **Settings** gear |

Keyboard: Alt+T Teach, Alt+I / Escape Interrupt (see Escape below), existing shortcuts unchanged.

## Settings menu (gear)

Popover, right-aligned under the gear, width 280px, click-outside and Escape dismiss (when the menu is open, Escape closes it and does not interrupt).

- **Appearance** — Theme: Light / Dark / System. System follows `prefers-color-scheme`. Choice persisted in `localStorage` key `ai-tutor.theme` (`light` \| `dark` \| `system`). Default `system`.
- **Voice** — Mute / Unmute; speed 0.75× / 1× / 1.25× / 1.5×; Replay (disabled until a saved lesson is opened); Speak on replay checkbox.
- **Lesson** — Download lesson (.zip), disabled until there is board, speech, or files.

No new teaching features. Same actions as today, demoted from the header.

## Library drawer

Left overlay, 320px, backdrop. Escape closes. Contains today’s **My lessons** (list, count, refresh, reopen, replay, delete, timeline) and **Use my project** (zip, folder, public GitHub URL, in-use summary, clear). Disabled while a lesson is playing, same as now.

## Component list (implementation map)

| Component | Role |
| --- | --- |
| `AppBar` | Slim row: library, title, turn, topic, Teach/Interrupt, settings |
| `SettingsMenu` | Popover: theme, voice, download |
| `ThemeService` | CSS class/`data-theme` on `html`, localStorage, system fallback |
| `LibraryDrawer` | My lessons + project import |
| `ProjectPanel` | Move into the drawer; keep import behavior |
| `SavedLessonsList` | Move into the drawer; keep reopen/replay/delete |
| `Stage` | Resizable board \| editor columns |
| `BoardPane` | Toolbar: maximize (main area), fullscreen (Fullscreen API) |
| `EditorPane` | Optional maximize (same as board); files collapse toggle |
| `FilesTree` | Collapsible rail (existing tree + resize) |
| `TerminalPane` | Collapsible bar / expanded xterm |
| `TranscriptPanel` | Collapsible history + live word highlight |
| `ComposerBar` | Mic, question/answer input, Send, recording pulse |

Existing services (`OrchestratorService`, sockets, audio, export) stay as they are.

## Color tokens

CSS variables on `:root[data-theme]`. Gold fill is the primary action in both themes; gold is **not** used as text on light surfaces (contrast too low).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#E8EEF4` | `#0E1318` | Page |
| `--surface` | `#FFFFFF` | `#161D27` | App bar, dock, menus |
| `--surface-2` | `#F4F7FA` | `#1C2533` | Inputs, files, transcript |
| `--border` | `#C5D0DE` | `#334155` | Hairlines, splits |
| `--text` | `#1A2330` | `#E8EEF6` | Body, icons |
| `--text-muted` | `#3E4C5E` | `#93A0B4` | Labels, history |
| `--accent` | `#F5C16C` | `#F5C16C` | Teach, Send, Run, live word |
| `--accent-ink` | `#1C1408` | `#1C1408` | Text on accent |
| `--accent-text` | `#8A5610` | `#F5C16C` | Accent as text/icon |
| `--focus` | `#8A5610` | `#F5C16C` | `:focus-visible` ring |
| `--danger` | `#B42318` | `#E07A6C` | Listening / errors |
| `--danger-bg` | `#FCE8E6` | `#3A1C1C` | Mic recording strip |
| `--success` | `#2F5D12` | `#1C2A10` | Your turn / paused ink |
| `--success-bg` | `#C8E0A8` | `#C8E0A8` | Your turn / paused fill |
| `--board` | `#FAF6EE` | `#F4EFE4` | Whiteboard paper |
| `--board-ink` | `#243044` | `#243044` | Handwriting, arrows, boxes |
| `--editor-bg` | `#FFFFFF` | `#121821` | Monaco host |
| `--code-keyword` | `#6D28D9` | `#C4B5FD` | Syntax |
| `--code-fn` | `#8A5610` | `#F5C16C` | Syntax |
| `--code-string` | `#2F5D12` | `#B7D98A` | Syntax |
| `--code-muted` | `#5B6B80` | `#93A0B4` | Line numbers |

Turn pill: speaking uses `--accent` + `--accent-ink`; listening uses `--danger` on `--danger-bg`; your-turn/paused uses `--success-bg` + `--success`; thinking uses a 1px `--focus` inset on `--surface-2`.

Target: WCAG AA for text (≥4.5:1). Muted gray on light is `#3E4C5E` on `#FFFFFF` (~8:1), not the current dark-theme muted on a light page.

## Typography

| Role | Face | Size / weight / line |
| --- | --- | --- |
| UI | Inter, "Segoe UI", system-ui | 13–14px / 400–650 / 1.45 |
| Wordmark | same | 14px / 650 |
| Topic / ask inputs | same | 14px / 400 |
| Section labels | same | 11px / 650 / 0.08em uppercase |
| Transcript | same | 14px / 1.6; live line 15px / 550 |
| Code | JetBrains Mono, ui-monospace | 13px / 1.45 |
| Board | Caveat (existing) | 28px body, 20px labels |

## Whiteboard maximize and fullscreen

Two levels, both keep SVG `viewBox` unchanged and scale with `preserveAspectRatio="xMinYMin meet"` so handwriting grows with the box.

1. **Maximize** — board fills the **stage** (between app bar and bottom dock). Editor, files, and terminal are hidden (not destroyed; Monaco/xterm stay mounted off-layout or `visibility` so they do not re-init). Board toolbar shows **Restore**. Editor gets the same maximize control (board hidden; files+editor+terminal fill the stage).
2. **Fullscreen** — `boardEl.requestFullscreen()` (or the editor host). Browser chrome goes away. Toolbar still shows **Exit fullscreen**. On `fullscreenchange`, UI state tracks the API.

**Escape, in order:** (1) if Settings or Library is open → close it; (2) else if Fullscreen API is active → `document.exitFullscreen()` (browser also does this); (3) else if maximize is on → restore split; (4) else existing Interrupt. Alt+I always interrupts. This avoids today’s conflict where Escape would kill the lesson while the student is only trying to leave fullscreen.

## Responsive breakpoints

| Name | Width | Behavior |
| --- | --- | --- |
| `xl` | ≥1440 | Grid as drawn; files 160px open |
| `lg` | 1280–1439 | Same grid; 8px gaps; files 148px |
| `md` | 860–1279 | Split retained (min 15rem/column); files **collapsed**; terminal collapsed; app bar may wrap topic under the wordmark **only if** Teach/Interrupt would drop off |
| `sm` | <860 | Stage **stacks**: board (min 12rem), editor (min 16rem), terminal accordion. Files become a horizontal chip row. App bar wraps: row1 wordmark+turn+gear, row2 topic+Teach+Interrupt. Composer full width. Library is a full-screen sheet. No drag splits. |

1280×800 is a first-class target: nothing important requires scroll if transcript is collapsed. Narrow screens may scroll; files, board, and terminal stay reachable (not `display: none` without a toggle).

## Rationale

- **Demote, don’t delete.** Download, mute, speed, replay, theme, project import, and lesson history are needed; they are not needed at all times. A gear and a library drawer reclaim ~200–280px of vertical space on a laptop.
- **Split the stage, not the header.** A column split between board and editor matches how a student looks: left = explanation, right = code. The existing row split stays for editor/terminal, with terminal **collapsed by default** so first paint is board + editor.
- **Speech is a caption, not a column.** The live line belongs next to the mic, like subtitles, so the board can grow. History is one click up, not a permanent equal pane.
- **Keep the classroom materials.** Cream board + Caveat + gold Teach are already the product’s identity. This proposal changes **structure and theme**, not the teaching metaphor.
- **Theme is a setting, not a restyle of the board.** Paper stays paper in both themes so handwriting contrast is constant (`#243044` on cream).
- **Maximize is for watching; split is for doing.** Fullscreen is the “lean back” view when the tutor is drawing; restore/split is for typing along. Esc layered as above keeps Interrupt available without trapping the student in a layout mode.

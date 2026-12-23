# Purlway brand guide

<p>
  <img src="client/public/purlway-mark.svg" width="64" alt="Copper Purlway mark" />
</p>

**Team chat, in flow.**

Purlway gives teams a place to talk, return to a project and catch up. Its name pairs the purl stitch with a path between people.

## Identity

The [mark](client/public/purlway-mark.svg) weaves two conversation loops around a small check-shaped crossing. Keep the mark square and allow at least one stroke of clear space around it. Use **Purlway** in title case.

The [dusk illustration](client/public/dusk.svg) pairs a paper plane with a winding river. Use the full scene on sign-in and a cropped version above the room directory. Keep the scene decorative and leave conversation backgrounds clear for reading.

## Color

| Role | Value | Use |
| --- | --- | --- |
| Deep ink | `#17191e` | Main canvas and browser theme |
| Surface | `#1e2027` | Sidebar, forms and dialogs |
| Raised surface | `#272a32` | Secondary controls and hover states |
| Linen | `#f5f1ec` | Primary text |
| Muted linen | `#b9b6b5` | Supporting text and timestamps |
| Copper | `#e7a176` | Mark, primary actions, pins and selection |
| Warm copper | `#f6bb94` | Links and keyboard focus |
| Dark ink | `#211b19` | Text and icons on copper |
| Soft green | `#93c5a9` | Presence and success |
| Rose | `#ffaaa7` | Errors and destructive actions |

Use the shared variables in [index.css](client/src/index.css). Keep layout rules with their view in [workspace.css](client/src/workspace.css), [conversation.css](client/src/conversation.css) or [panels.css](client/src/panels.css).

## Type and voice

Use the system sans-serif for the interface, Georgia italic for the second line of the sign-in tagline, and a monospace face for code. Let long names and messages wrap. Preserve the original case of usernames.

Use action labels that explain what will happen. **Back to rooms** keeps membership. **Leave room** removes it after confirmation. Explain whether a failed message can be retried or its delivery is uncertain.

## Interaction

- Keep keyboard focus visible. Dialogs contain focus and return it to the opener when possible.
- Pair colors with labels or icons. Pin and reaction buttons expose their selected state.
- Let users who prefer reduced motion skip transitions.
- Below 761 pixels, keep room switching in a horizontal strip and make message actions available without hovering.

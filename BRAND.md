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
| Muted | `#b6b7bd` | Supporting text and inactive navigation |
| Secondary | `#a7a9b3` | Timestamps and secondary icons |
| Copper | `#e7a176` | Mark, primary actions, pins and selection |
| Warm copper | `#f6bb94` | Links and keyboard focus |
| Dark ink | `#211b19` | Text and icons on copper |
| Soft green | `#93c5a9` | Presence and success |
| Rose | `#ffaaa7` | Errors and destructive actions |

Use the shared variables in [index.css](client/src/index.css). Keep view-specific styles with the part of Studio they describe.

| View | Styles |
| --- | --- |
| Sign-in, registration and room directory | [entry.css](client/src/entry.css) |
| Room list, account menu and workspace layout | [workspace.css](client/src/workspace.css) |
| Chat header, search, history and shared images | [conversation.css](client/src/conversation.css) |
| Portraits, messages, reactions and composer | [messages.css](client/src/messages.css) |
| Commands, members, Catch up and confirmations | [panels.css](client/src/panels.css) |

## Type and voice

Use the system sans-serif for the interface, Georgia italic for the second line of the sign-in tagline, and a monospace face for code. Let long names and messages wrap. Preserve the original case of usernames.

Use action labels that explain what will happen. **Back to rooms** keeps membership. **Leave room** removes it after confirmation. Explain whether a failed message can be retried or its delivery is uncertain.

## Studio layout and motion

The [Studio tour](docs/studio.md) shows the desktop conversation, room directory and phone views with sample data. Use these screens to compare spacing, legibility and how much context remains visible when a panel opens.

Keep conversations centered in the available space. Show pinned rooms first in the collapsible sidebar. Above 1040 pixels, Catch up can stay beside the conversation. At narrower widths it opens over chat. At 760 pixels and below, the back arrow opens a full-width room list and keeps the conversation connected.

Use short transitions for actions and slightly longer ones for movement between views. Ease new messages into place once. Keep previously loaded history still. The paper plane moves once on entry. Respect reduced motion for panels, scrolling and artwork.

| Interaction | Timing | What to check |
| --- | --- | --- |
| New message | 220 ms | A new row fades in and rises 5 px. Reading older messages keeps the scroll position. |
| Sidebar and desktop Catch up | 320 ms | The conversation resizes as the panel moves. Long drafts reflow inside the composer. |
| Desktop dialogs | 220 ms | The backdrop fades in and keyboard focus moves into the dialog. |
| Sign-in artwork | 1.25 s | The plane glides into place once. The form is usable during the animation. |

## Interaction

- Keep keyboard focus visible. Dialogs contain focus and return it to the opener when possible.
- Pair colors with labels or icons. Pin and reaction buttons expose their selected state.
- Make message actions available on focus and hover. On touch screens, show a menu on each message.
- Keep previews private until the reader chooses to load an image from the displayed host.

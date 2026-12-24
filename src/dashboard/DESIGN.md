# Jugnu design guide

How to make a new page (login, the public report page, a second dashboard) look like the rescue dashboard.

To see the real thing, run `npm run dev` and open http://localhost:5173/dashboard.

## Start here

The dashboard's styles only work inside the dashboard, so nothing in `src/dashboard` can change your pages. Copy this block into your own CSS file, for example `src/public/public.css`, and put `className="jugnu-page"` on your outermost element.

Start every rule you add with `.jugnu-page`. Both apps load together, so a plain `.row` or `button` rule would change the dashboard too.

```css
:root:has(.jugnu-page) { color-scheme: dark; background: #0a070d; }
.jugnu-page {
  --page: #0a070d;      /* background */
  --panel: #141118;     /* cards and panels */
  --raised: #ffffff0d;  /* icon tiles, hover */
  --ink: #f4f1f6;       /* main text */
  --ink-soft: #aaa3b0;  /* labels and helper text */
  --line: #ffffff17;    /* dividers */
  --edge: #ffffff30;    /* borders of inputs and plain buttons */
  min-height: 100dvh;
  background: linear-gradient(#1a0d1e, var(--page) 340px);
  color: var(--ink);
  font-size: .9375rem;
  line-height: 1.5;
}
.jugnu-page :focus-visible { outline: 2px solid var(--cream); outline-offset: 2px; }

.jugnu-page .card { padding: 20px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); }
.jugnu-page .label { font-size: .8125rem; font-weight: 450; letter-spacing: .05em; text-transform: uppercase; color: var(--ink-soft); }

.jugnu-page .field { display: grid; gap: 6px; }
.jugnu-page .field input { height: 44px; padding: 0 14px; border: 1px solid var(--edge); border-radius: 10px; background: var(--page); color: var(--ink); }

.jugnu-page .button { min-height: 44px; padding: 0 16px; border: 1px solid var(--edge); border-radius: 10px; background: none; color: var(--ink); font-weight: 500; }
.jugnu-page .button:hover { background: var(--raised); }
.jugnu-page .button.main { background: var(--gold); border-color: var(--gold); color: #0a070d; font-weight: 600; }
.jugnu-page .button.main:hover { background: var(--cream); }

.jugnu-page .chip { display: inline-block; padding: 4px 10px; border: 1px solid var(--line); border-radius: 7px; background: var(--raised); font-size: .8125rem; }
.jugnu-page .chip.alert { color: var(--gold); border-color: #f2a90059; }
```

`--gold`, `--orange` and `--cream` already come from `src/shared/theme.css`.

## Colours

| Colour | Use it for |
| --- | --- |
| Gold `#F2A900` | The one main button on a screen, and anything that needs attention |
| Orange `#CC6F00` | Waiting for a person to approve |
| Cream `#F9E6A8` | Team sent without a drone, and the focus outline |
| Near-black `#0A070D`, panel `#141118` | Backgrounds |
| White-grey `#F4F1F6`, grey `#AAA3B0` | Main text, helper text |

Most of the screen should be black and grey. If a screen has a lot of gold, nothing stands out.

## Text

The font is Inter, which is already loaded.

| Text | Size | Weight |
| --- | --- | --- |
| Page heading | 22px | 450, capitals |
| Section heading | 19px | 550 |
| Body | 15px | 400 |
| Labels and helper text | 13px, never smaller | 450 |
| The one big number | 56px | 350 |

## Layout

- Leave space around everything: at least 20px at the edges and 16 to 20px inside cards.
- Put a thin `--line` between rows instead of a box around each one.
- Say each thing once. Use a column heading rather than repeating a label in every row.
- Buttons and inputs are 44px tall, so they are easy to tap.
- Corners: 14px for cards, 10px for buttons and inputs, 7px for chips.
- Check your page at phone width, about 390px.

## Background and light

Both apps have the same night scene: a drawn mountain map, a few fireflies, and a light that follows the mouse. The public pages use `src/public/Night.jsx`, the dashboard uses `Backdrop.jsx`.

On the dashboard:

- The light and the fireflies stay behind the map and the video. There, bright means "more likely here", and a glowing dot is a drone.
- Words sit on a card or a plain box, never straight on bright map lines.
- Nothing moves on its own except the fireflies, and they stop for people who turn motion off.

## Logo and icons

- Logo: `/jugnu.svg`, 46px, next to "Jugnu" in bold.
- Icons: thin lines, no fill. You can use the dashboard's set:

```jsx
import Icon from '../dashboard/Icons'

<Icon name="flood" />
```

Names: `flood`, `mountain`, `sinkhole`, `other`, `people`, `person`, `eye`, `injury`, `pin`, `route`, `menu`, `close`, `reset`, `layers`, `fit`, `plus`, `minus`.

## Rules for both apps

- `people_seen: null` means nobody has searched yet. Write "Not searched yet", never 0.
- Never call an area "safe" or "clear".
- Nothing is sent until a person clicks Approve.
- Use the field names in `src/shared/reports.js` exactly as they are.
- Do not put API keys in the code. Vite also puts any `.env` value that starts with `VITE_` into the public page, so secret keys belong on a server.

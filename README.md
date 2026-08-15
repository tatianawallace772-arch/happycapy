# HappyCapy

A one-page, one-animated landing page for **HappyCapy** — an AI assistant with
the unbothered calm of a capybara soaking in a hot spring.

The page makes one deliberate design bet: it has exactly one animation — a
capybara relaxing in an onsen, citrus slice balanced on its head, drawn and
animated on `<canvas>` — and everything else on the page holds still. No
scroll-jacking, no parallax, no confetti. Just one thing, done well.

## Structure

```
index.html      markup + copy
css/styles.css  design tokens, layout, components
js/main.js      the onsen animation + the waitlist form handler
assets/         favicon
```

No build step, no dependencies. It's a static site.

## Running it locally

Any static file server works, for example:

```
npx http-server -p 8080
```

then open `http://localhost:8080`.

## Notes

- Fonts are [Fraunces](https://fonts.google.com/specimen/Fraunces) (display)
  and [Karla](https://fonts.google.com/specimen/Karla) (body/UI), loaded from
  Google Fonts.
- The onsen animation respects `prefers-reduced-motion` and pauses itself
  when scrolled out of view.
- The waitlist form is front-end only — it acknowledges a valid email with an
  inline message but does not send anywhere. Wire `js/main.js` up to a real
  endpoint when there's a backend to send it to.

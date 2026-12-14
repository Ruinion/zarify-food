# @zarify/icons

The icons of the phone app and the web panel: [Phosphor](https://phosphoricons.com) (MIT, see [NOTICE.md](NOTICE.md)), plus two dishes Phosphor lacks, drawn in its style: `skewer` (shashlik) and `somsa`.

Only the icons in use are bundled, as path data in `src/glyphs.ts` (about 100 icons, ~92 KB of source). Each has a `regular` (outline) and a `fill` weight; those drawn large (empty screens, food categories) also have `duotone`.

| Import | Where | Renders |
| --- | --- | --- |
| `@zarify/icons` | anywhere | names (`IconName`), path data, `iconSvg()` markup |
| `@zarify/icons/native` | React Native (`react-native-svg`, also on the web build) | `<Icon name size color weight flip />` |
| `@zarify/icons/web` | React DOM (the web panel, the map web view) | `<Icon name size weight label />` in `currentColor` |
| `@zarify/icons/dom` | plain DOM (map markers) | `iconElement(name)` |

In the phone app use `Icon` from `@zarify/app-kit`: it takes the theme's colour and mirrors arrows and chevrons in Farsi. The web panel mirrors them with `[dir="rtl"] .icon-flip` in `globals.css`.

Typing an emoji or a symbol (🛵, ★, ✓, ‹, ↑) in the apps' code or dictionaries fails `pnpm test` (`packages/i18n-check`, `icons.test.ts`): emoji look different on every phone and arrows do not turn round in Farsi. A dish's own emoji, typed by the venue in its menu, is data and still shows. The same tests fail on an icon in `NAMES` that no screen uses.

## Adding an icon

Find its name on [phosphoricons.com](https://phosphoricons.com), add it to `NAMES` in `scripts/generate.mjs` (with `+` for the duotone weight), then:

```bash
pnpm --filter @zarify/icons generate
```

and commit `src/glyphs.ts`.

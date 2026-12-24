# AFTERHOURS

A cozy pixel-art bedroom you can actually use. The computer runs **Horizon OS**, a working desktop. The TV runs the **VANTA** console. The **Pixel Go** handheld is on the table. All three share the same games, saves, music and settings.

## Run it

You need Node.js 22 or newer.

```sh
npm install
npm run dev       # work on it, at http://localhost:5173
npm run build     # type-check and build into dist/
npm run preview   # serve the build
npm test          # rules, saves, links, and proof that every Skybound level can be finished
npm run e2e       # drives the built app in a browser (first: npx playwright install chromium)
```

## Put it online

`.github/workflows/deploy.yml` tests and publishes every push to `main`. Turn it on once under **Settings > Pages > Source: GitHub Actions**. GitHub Pages needs a public repository or a paid GitHub plan.

## What's inside

- **Room:** drag to spin it, or use the side arrows or Q and E. Nearly everything reacts: water the plant, read a book, pet or feed the cat, open the door, put your own photo in the frame. Decorate has themes, patterns, your own colors and extra furniture, and lets you drag pieces around the room. Time follows your clock, or pick day, dusk, night or fast days.
- **Outside:** the door leads to a small town you can spin like the room. The bakery, arcade, bookshop, noodle bar, record shop and cinema are each their own room with things to click. It shares the room's time and weather.
- **Horizon OS:** windows that drag, resize and snap (drag to an edge, or Ctrl+Alt+arrows), Start menu, taskbar, files, Recycle Bin, notifications, quick settings and themes. Apps: Wave, App Store, Files, Settings, Calculator, Notes, Calendar, Clock, Music, Video, Game Library, Room Designer.
- **Games:** Skybound, a platformer with five islands; Biscuit Run, a run-and-bump platformer with four streets; Blockshift, a sliding block puzzle; Noodle, a snake game; Brickglow, a brick breaker with six walls; and Comet Post, a little mail rocket. Keyboard, touch and controller all work.

## Known limits

- **Accounts:** Spotify, Apple Music and SoundCloud play share links in their official players. YouTube opens in its own tab, and a single video's link plays inside Wave. Signing in to browse your own playlists is not included, because each service needs developer credentials.
- **TV picture:** your own video files play on the bedroom TV. For YouTube the TV shows moving color, since browsers do not let a page read another site's pixels.
- **Movies:** the Video app and VANTA play newer films that studios put up free on their own YouTube channels, public-domain films from the Internet Archive, with search, and Blender's open short films from YouTube, all in the official embedded players. Tubi's films are links that open on Tubi, because it refuses to be embedded. Current films on paid services are not available, and some films are not shown in every country.
- **Wave:** searches show Bing's own results page inside Wave, as Bing is the one big engine that allows it. Its links open in a new tab; a second list, from DuckDuckGo instant answers, Wikipedia and the Internet Archive, opens everything in Wave. Many big sites refuse to be shown inside another page; Wave says so and never opens a tab by itself. It cannot see links you follow inside a page.
- **Weather:** matching the rain outside is off until you turn it on in Decorate. It sends your location, rounded to about 10 km, to [Open-Meteo](https://open-meteo.com), whose free service is for non-commercial use.
- **Sound:** browsers keep a page silent until the first click or key press. Music starts then.
- **Storage:** everything is saved in this browser (IndexedDB). It does not sync, and clearing site data erases it.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/core` | Shared state, storage, files, audio, media player, input |
| `src/room` | Isometric renderer, furniture, sky, wallpapers |
| `src/os` | Horizon OS, window manager, icons, `apps/` |
| `src/consoles` | VANTA and Pixel Go |
| `src/games` | Both games, levels, the shared game runner |
| `tests`, `e2e` | Unit tests, browser tests |

All art is drawn by code. There are no image files to manage: furniture is in `src/room/scene.ts`, icons in `src/os/icons.tsx`, box art in `src/games/covers.ts`.

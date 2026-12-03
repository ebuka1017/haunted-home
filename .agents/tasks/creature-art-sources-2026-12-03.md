# Creature art: sources and animation

Researched 2026-12-03 for `halloween-desktop`. Prices and licences come from the linked pages on that date. Check them again before buying.

## What the build session planned

- On 15 Nov the build session (`sess_bd27016c`) chose three sources of art:
  - procedural sheets drawn in code for early demos
  - "free/open-licensed assets for polished defaults" later
  - user sprites imported through the Workshop
- It never picked a source for the polished defaults. None of Tasks 1–33 covers finding them. The planning session (`sess_44129fdd`) asked twice where sprites should come from and got no answer.
- Six procedural sheets ship today, drawn by `scripts/sprites/draw.mjs`: spider, cockroach, ghost, frankenstein, rat and clown. Each sheet is one row of 16 frames at 128×128:
  - idle: frames 0–3
  - move: frames 4–9
  - death: frames 10–15
- Giant spider and banshee reuse the spider and ghost art.

## What new art has to fit

- **One PNG with a uniform grid.** Frames are numbered left to right, then top to bottom. A JSON file maps each animation name to its frame numbers and an fps from 1 to 60.
- **Animation names.** A sheet needs `idle` and/or one of `walk`, `crawl` or `float`, plus `death`. The app also uses `spawn` and `attack` when a sheet has them.
- **Orientation.** Creatures with spider or cockroach movement are rotated to face the way they travel. That covers spider, giant spider, cockroach and rat, so they need top-down art with the head pointing right. Ghost, Frankenstein and clown are mirrored when they move left, so they need side views facing right.
- **Size.** On-screen size is the frame size × `displayScale`, which ranges from 0.7 to 1.8 for built-ins. On high-DPI screens, 128-px frames get upscaled and lose sharpness. Larger frames (e.g. 256 px) with a smaller `displayScale` would stay sharper.
- **Pixel art blurs today.** The overlay never sets `imageSmoothingEnabled = false`, so pixel sheets go soft whenever they are scaled. Pixel art needs that setting, either per sheet or globally.
- **Built-in layout is hard-coded.** `anims()` in `src-tauri/src/game/definitions.rs` assumes the 16-frame layout. Sheets with any other layout need their own frame lists.
- **Workshop import limits.**
  - PNG up to 10 MB, 8192 px per side and 32 megapixels
  - frames from 8 to 1024 px
  - up to 12 animations, each up to 128 frames
- **Licences.** The app ships in installers, so the art must allow bundling in a distributed and possibly commercial app.
  - CC0 is the simplest.
  - Many licences say "use it in your products, but don't redistribute the files". Most itch.io packs, CraftPix, gamedeveloperstudio and Mixamo work this way, and they allow bundling.
  - Keep a credits file that lists each asset and its licence.
  - The planning session already flagged that Goosebumps names and logos must stay out.

## Free only (follow-up the same day)

Everything in this section costs nothing.

- **CC0** means no conditions at all.
- **Every other licence below** allows use in commercial apps, but you can't share the raw files.

### Best free pick per creature

| Creature | Free source | Licence | View and size | Animations | Catch |
|---|---|---|---|---|---|
| Spider | [Engvee fiery spider + free top-down](https://engvee.itch.io/animated-isometric-yellow-spider) (separate `FREE TOP-DOWN.zip`, 25 MB) | commercial use and edits allowed | true top-down, high-res | The isometric set has idle, walk, run, 3 attacks, 2 deaths and hit reactions | Check which animations the top-down zip has. |
| Spider (small alt.) | [furbost top-down bugs](https://furbost.itch.io/top-down-bugs-insects-animated-pixel-art) | commercial use, credit optional | top-down, 32 px | walk only | Needs idle and death animations. |
| Cockroach | [RPG Maker forum cockroach](https://forums.rpgmakerweb.com/threads/free-insect-character-sprite-sheet-cockroach.143068/) | the author says no rights are reserved; commercial use allowed | RPG Maker character sheet | walk cycle only | Needs a death animation. Check the view angle. |
| Rat | [Phewcumber Free Rat Pack](https://phewcumber.itch.io/rat-pack) | commercial use, no credit; no redistribution; no AI training | drawn for platformers (side view), 64-px frames | idle, sniff, stand, walk, run, attack, hurt, dead | A side view needs mirrored movement instead of rotation. |
| Ghost | [CraftPix free ghosts](https://craftpix.net/freebies/free-ghost-pixel-art-sprite-sheets/) | CraftPix licence, commercial use allowed | pixel art, sheets 128 px tall | Three ghosts (a bride, a girl in a kimono, a masked demon) with idle, walk/flight, attack, scream and death | Needs the pixel-art smoothing fix. |
| Ghost (alt.) | [Willosuna Pixel Halloween Pack Lite](https://willosuna.itch.io/pixel-halloween-pack-lite) | no attribution; don't redistribute as a pack | pixel, 32 px | float loop only | Needs a death animation. |
| Frankenstein | None found. The closest is the zombie in [OGA Animated Monsters](https://opengameart.org/content/animated-monsters). | CC0 | side view, pixel | idle, walk, punch, hurt, fall | Repaint it green, with bolts, in Pixelorama. CC0 allows edits. |
| Clown | [Zacard scary clown](https://iamzacard.itch.io/2d-pixel-clown-spritesheet) | CC0 | side view, 32 px | idle, run, jump, hurt, death | none |

### Same-style free 3D route (Blender + Sprite Sheet Generator, both free)

- **Spider and rat.** [Quaternius LowPoly Animated Easy Enemies](https://quaternius.itch.io/animated-easy-enemies) is free and CC0. It has a spider, rat, wasp, snake and frog, and each comes with movement, attack, jump and death animations. Rendered from above, they give a true top-down spider and rat, so the current rotating movement keeps working.
- **Frankenstein.**
  - [Vuena's free low-poly characters](https://github.com/Vuena/free-low-poly-characters-cc0) are CC0. They include a zombie on a Mixamo-compatible skeleton with 10 animations.
  - [Kenney Animated Characters 3](https://kenney-assets.itch.io/animated-characters-3) is also CC0 and has zombie skins.
  - Add a lumbering walk from Mixamo, which is free.
- **Ghosts and graveyard extras.** [Kenney Graveyard Kit](https://kenney.nl/assets/graveyard-kit) is CC0, with 90 animated 3D assets tagged ghosts, skeletons and zombies.
- **Not found free in 3D:** a cockroach or a clown.

### Same-style free pixel set

[Cole Foster's voxel packs](https://colefoster.itch.io/) (Dungeon, Crypt and Forest Ruins) are CC0 and share one grid and renderer.

- They include spiders, rats, scarabs, ghosts, wraiths, skeletons, mummies and bats.
- Each creature has 3 facings (down, up and right; mirror right for left) and 2–5 animations.
- They are drawn for RPG three-quarter views, so the crawlers would need mirrored movement instead of rotation.
- There's no Frankenstein, clown or cockroach. A scarab could stand in for the cockroach.

### Free tools for animating

- [Pixelorama](https://pixelorama.org/) or LibreSprite for repainting, recolouring and adding frames, such as a cockroach death.
- Blender with [Sprite Sheet Generator](https://extensions.blender.org/add-ons/sprite-sheet-generator/) for 3D.
- Mixamo for humanoid motion.
- A Node script using the `@napi-rs/canvas` dev dependency that is already installed, to pack frames into the app's grid and JSON.

### Mixed-artist caveat

The best free picks come from different artists, in 32-px pixel art, high-res renders and voxels. Used side by side, they will look inconsistent. For one consistent free look, use the 3D route for spider, rat, Frankenstein and ghost. Keep the current procedural art for the cockroach and use Zacard's clown, or the procedural clown.

## Option A: vector cartoon (closest to the current look)

Most of the roster comes from one artist, Robert Brooks at gamedeveloperstudio.com, in a single consistent style. Each pack includes:

- HD PNG keyframes
- a rigged Spriter file
- SVG body parts, so you can add missing animations

His [licence](https://www.gamedeveloperstudio.com/license.php) allows use in commercial apps without attribution. It forbids redistributing the raw files.

| Creature | Asset | Price | Animations |
|---|---|---|---|
| Spider | [Top down spider](https://www.gamedeveloperstudio.com/graphics/viewgraphic.php?item=1g509y5b473b4e3y1n&page-name=Top-down-spider) | $4.95 | idle, move, attack, die; 4 colours |
| Giant spider (optional) | [Top down black widow](https://gamedeveloperstudio.itch.io/top-down-black-widow-spider) | $5 | idle, move, bite, attack, die, dead; 3 colours |
| Cockroach | [Top down cockroach](https://gamedeveloperstudio.itch.io/top-down-cockroach) | $1.25 | sprite sheets plus a Spriter file |
| Rat | [Animated rat, four directional](https://gamedeveloperstudio.itch.io/animated-rat-four-directional-game-sprite) | not checked | 4 directions, 5 colours (see caveat) |
| Ghost, banshee | [Top-down ghosts](https://gamedeveloperstudio.itch.io/top-down-ghosts) | $5 | appear (spawn), move side to side, grab, throw, die/disappear; 5 variants. Check the preview to confirm the view angle. |
| Frankenstein | CraftPix [Frankenstein, Vampire, Witch](https://free-game-assets.itch.io/2d-game-character-sprite-sheets-frankenstein-vampire-witch) | $6, on sale for $0.60 until 1 Jan 2027 | idle, walk, run, jump, attack, hurt, dead; Spriter files |
| Clown | none found in this style | | |

The total is $11.80–22.20 plus the rat, depending on the black widow and the Frankenstein sale.

- **Rat caveat.** The rat is drawn for four-direction RPG views rather than straight down, so it will look wrong when rotated. Two fixes:
  - Give the rat mirrored movement, such as running along the taskbar.
  - Render a top-down rat with option C.
- **Clown gap.** Three choices:
  - Keep the procedural clown.
  - Use the CC0 pixel clown from option B, which won't match the style.
  - Make a clown with option C.

## Option B: pixel art (cheapest)

- [Pixel Halloween Monsters](https://lukaraii.itch.io/pixel-halloween-monsters) by LuKaRaii, $3.98.
  - 15 monsters, including a sheet ghost, a widow spider, a zombie, a vampire, a mummy, a skeleton, a witch and a bat.
  - Each monster has idle, move, attack, hurt and death animations.
  - Ships 4× copies: 32-px art in 128-px frames, which is the built-in frame size. Also includes Aseprite JSON with tags.
  - Commercial use and changes are allowed. Redistributing the files is not.
  - There's no cockroach, rat, Frankenstein or clown. The zombie could stand in for Frankenstein.
- [2D pixel scary clown](https://iamzacard.itch.io/2d-pixel-clown-spritesheet) by Zacard. Free and CC0. 32×32 frames with idle, run, jump, hurt and death. The page marks it as still in development.
- [2D Pixel Art Ghost](https://elthen.itch.io/2d-pixel-art-ghost-sprites) by Elthen, $3. Idle, move, attack, hurt and death, plus an "emerge" animation that fits `spawn`.
- [Pixel Halloween Pack Lite](https://willosuna.itch.io/pixel-halloween-pack-lite) by Willosuna. Free, no attribution needed. Includes a floating ghost and a flying bat.
- **Caveats.**
  - The spiders in these packs are side views, which look wrong when rotated.
  - Packs by different artists won't match in palette or pixel size.
  - All pixel art needs the smoothing fix described above.

## Option C: render 3D models to sprite sheets (most flexible)

This option suits true top-down crawlers, any frame count, and new creatures for the theme packs later.

**Models**

- [Quaternius](https://quaternius.com/faq.html) uses CC0 or QAL, and neither needs attribution. [Ultimate Monsters](https://quaternius.com/packs/ultimatemonsters.html) has 50 animated monsters in a cute low-poly style.
- [Kenney Graveyard Kit](https://kenney-assets.itch.io/graveyard-kit) is CC0. It has 80 models with animations, tagged ghosts, skeletons and zombies.
- [Mixamo](https://community.adobe.com/t5/mixamo-discussions/am-i-allowed-to-use-this-to-generate-2d-assets-mixamo-licence-question/m-p/12585387) offers free humanoid characters, an auto-rigger and an animation library. Adobe's community answer on making 2D assets says commercial use is fine but redistributing the original files is not. A zombie walk suits Frankenstein.

**Rendering**

- Use Blender with the free [Sprite Sheet Generator](https://extensions.blender.org/add-ons/sprite-sheet-generator/) extension. It is GPL-3.0, needs Blender 3.6 or newer, and is tested up to 5.1.
- The extension does the following:
  - finds every action on an armature
  - cuts each action down to a target frame count
  - renders a transparent grid sheet
  - writes JSON with the rows and frame counts
- It renders through your scene camera. Use an orthographic camera:
  - side view for the walkers
  - a camera pointing straight down for the crawlers, which should give top-down frames (I haven't tested this)

**Cost**

The first creature takes the longest because you set up the lighting and camera. Later creatures reuse that scene.

## How to animate and integrate

The app already does the animating. `SpriteAnimator` plays named frame lists from one grid sheet at a given fps. Adding new art takes five steps:

1. Get frames for each animation from the pack, from a Spriter, Aseprite or Pixelorama export, or from the Blender add-on.
2. Scale the frames to the target frame size. Use nearest-neighbour scaling for pixel art.
3. Pack the frames into one grid PNG.
4. Write the JSON and rename the pack's animations to the app's names:
   - `move` becomes `crawl`, `walk` or `float`
   - `die` becomes `death`
   - `appear` or `emerge` becomes `spawn`
5. Built-ins go in `src/assets/creatures/` as a PNG and JSON pair, plus an update to `definitions.rs`. Users import theirs through the Workshop.

Steps 2–4 fit in one Node script next to `scripts/generate-sprites.mjs`. It can use the `@napi-rs/canvas` dev dependency that is already installed.

**Tools for making or changing animations**

- **Rigged vector.** [Spriter](https://brashmonkey.com/spriter-pro/) opens the `.scml` files in the gamedeveloperstudio and CraftPix packs. Spriter Pro exports PNG sequences, sprite sheets and GIFs. A free version exists, but I didn't confirm which exports it has. The packs already include PNG keyframes, so you only need Spriter to add animations (such as a clown death) or to re-export at another size.
- **Frame-by-frame pixel art.** [Pixelorama](https://pixelorama.org/) is free and open source. It supports frame tags and exports sprite sheets. Aseprite (paid) and LibreSprite (free) also work.
- **3D.** Blender with the add-on above, plus Mixamo for humanoid motion.
- **Code.** The current procedural drawing in `scripts/sprites/draw.mjs`.

## Recommendation

- **If it must be free:** use the free 3D route for spider, rat, Frankenstein and ghost, keep the procedural cockroach, and use Zacard's CC0 clown. See "Free only" above.
- Use option A for the built-ins. It costs $12–22 plus the rat and gives one high-res style.
- Keep the procedural clown until a matching clown turns up.
- Use option C later for the theme-pack creatures and a top-down rat.
- Choose option B instead if you prefer pixel art.

_Content from the linked pages was rephrased for compliance with licensing restrictions._

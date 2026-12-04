# Halloween Desktop: demo video script

Target length about 2:40 at a relaxed pace (about 385 spoken words plus about 6 s of silent action).
Devpost limit: under 3:00. Judges are not required to watch past 3:00.

## Before you record

1. **Desktop → Overlay → turn off "Keep out of screenshots & screen sharing".** It is on by
   default. While it is on, screen recorders can't see the creatures, effects or pumpkins, so
   the video would show an empty desktop.
2. **Settings → Audio → turn off "Theme song on open".** If `ghostbusters.mp3` and
   `halloween.mp3` are the film themes, they are copyrighted. The rules ban copyrighted music
   without permission, and YouTube may block or mute the video. The weapon and effect sounds
   are synthesized by the app and are fine to keep.
3. **More creatures, sooner:** Dashboard → Intensity **High**. Settings → Spawning: Min
   interval **2**, Max interval **5**, On screen at once **8**, Event cooldown **10**.
4. **Unlock the arsenal with real kills:** play until about 40 lifetime kills. The Flamethrower
   unlocks at 30 and the Banshee at 40, and Statistics fills with real data. Record while you
   do it, because the "Weapon unlocked" toasts are good footage. If you're short on time,
   Settings → Progression off unlocks everything at once.
5. **Quiet hours must be off** (Settings → Quiet hours). The default window starts at 22:00.
6. Keep "Window-aware creatures" on and open 2 or 3 windows that aren't maximized, so spiders
   and Frankenstein have title bars to walk on.
7. Single monitor ("All monitors" off), Windows Do Not Disturb on, personal windows closed.
8. **Recorder:** OBS (Display Capture) or the Windows 11 Snipping Tool's Record option.
   Xbox Game Bar records only one app window, so it won't capture the overlay.
9. Optional: Desktop → Effects, switch off any effect you don't want on camera, so
   "Scare me now" only picks the good ones.
10. To film onboarding without losing your kills: Settings → Consent → "Withdraw consent &
    stop the overlay". The welcome screens come back.

## Script

### 0:00 Intro (~13 s)

**On screen:** your normal desktop. A spider walks along a window title bar, then drops on its web.

> Hi, my name is Isaac, a product design engineer, and for the 2026 Kiroween hackathon, I built
> Halloween Desktop. It turns your real Windows desktop into a haunted house while you work.

### 0:13 The idea (~20 s)

**On screen:** you type in a document and click a button while a ghost floats over it. The
click goes through.

> Most desktop fun is a static wallpaper, or a game that takes over your screen. This is for
> people who spend October at a desk, and it has one rule: it can scare you, but it never gets
> in your way. The overlay is click-through, so work carries on.

### 0:33 Consent and start (~10 s)

**On screen:** quick cuts through the welcome screens (pick the kill shortcut, tick the box,
"Start the haunting"), then Dashboard → Start. The window minimizes.

> Nothing appears until you agree. Onboarding explains the safety limits and lets you pick your
> kill shortcut. Press Start, and the dashboard gets out of the way.

### 0:43 The hunt (~29 s)

**On screen:** a spider on a title bar, Frankenstein walking along the top of a window. Press
Ctrl+Shift+K two or three times. Cut to Arsenal → Flamethrower → burn a cockroach. Cut to
Holy Water: the shot skips the spider and dissolves the ghost.

> The creatures know where your windows are. Spiders walk along title bars and drop down on a
> web. Frankenstein strolls across the tops. To fight back, I press one shortcut, and auto-aim
> hits the nearest creature, so there's no careful aiming in the middle of work.

*(about 4 s, no talking: two or three kills)*

> Kills unlock more weapons, like the flamethrower, or holy water, which only works on ghosts.

### 1:12 Scares and safety (~23 s)

**On screen:** tray → Scare me now, several takes cut together: blood dripping down the edges,
fog, a graveyard rising, a jump scare. Then a quick pan over Settings (Reduced motion, Quiet
hours). Press Ctrl+Alt+Shift+H and everything clears.

> Blood drips down the edges, fog creeps in, a graveyard rises, and jump scares land at random.

*(about 2 s on a scare)*

> For photosensitive users, every effect is capped at three flashes per second, and a test
> renders each one frame by frame to prove it. There's reduced motion, quiet hours, and a
> panic key that clears everything.

### 1:35 The rest of the product (~22 s)

**On screen:** click the pumpkins in the corner → Dashboard (Killed today, Today's challenges,
Recent eliminations) → Statistics (breakdowns, Records) → Workshop: import
`src/assets/creatures/rat.png` (frames 128 × 128) and it animates in the
preview → Desktop → Enable reskin → Windows turns Halloween → tray → Restore my desktop.

> The pumpkins bring the dashboard back. Every kill is saved in a local database that drives
> the stats, daily challenges and unlocks. In the Workshop, your own sprite sheet becomes a
> creature, no code needed. With a separate opt-in, it repaints Windows in Halloween colours,
> and one click restores your desktop. All of it runs offline.

### 1:57 Built with Kiro (~36 s)

**On screen:** Kiro IDE, ideally with a spider walking across its title bar. Open
`.kiro/steering/product.md` and scroll the non-negotiable rules. Open the Agent Hooks panel.
Save a file in `src/overlay/effects/` and show the effect-safety hook start the luminance test
(speed this part up in editing). Open `.kiro/specs/macos-support/requirements.md`, then
`tasks.md`. For this clip, raise Event cooldown so blood and fog don't cover the code.

> I built it with Kiro. Three steering docs hold the product rules, the tech stack, and recipes
> for adding a creature, a weapon or an effect, so every session starts with the same context.
> Agent hooks run the checks for me: saving TypeScript runs the type checker, saving Rust runs
> cargo check, editing a sprite script redraws the sprite sheets, and touching any effect wakes
> an agent that enforces the three-flash rule and runs the luminance test. Next up is macOS,
> already written as a Kiro spec: requirements, design and tasks.

### 2:33 Close (~7 s)

**On screen:** back on the desktop, the flamethrower takes out the last creature. End card:
"Halloween Desktop · Isaac · github.com/ebuka1017/haunted-home".

> Halloween Desktop: a haunted house on your real desktop that never gets in your way.
> Happy Kiroween!

## Captions to add in editing (no extra time)

- "Ctrl + Shift + K" each time you fire. Viewers can't see the key press.
- "≤ 3 flashes per second, tested" during the scares.
- "Tauri 2 · Rust · React · SQLite" during the Kiro section.

## If a full run goes past 2:50, cut in this order

1. The consent and start section (saves ~10 s).
2. The Workshop sentence (~5 s).
3. "Frankenstein strolls across the tops." (~2 s)

## Fastest way to record

Record each section as its own take, saying the lines while you do the actions, then join the
takes in Clipchamp or any editor. Export 1080p and watch the whole export once before uploading.

## After recording

Turn "Keep out of screenshots & screen sharing" back on, and set Spawning back to 20 / 90 / 3 / 60
and Intensity back to Low if you want the defaults.

## Before you submit

- **The repo has no LICENSE file.** Devpost requires an open-source licence that shows in the
  GitHub repo's About section. On GitHub: Add file → Create new file → name it `LICENSE` →
  Choose a license template (MIT is the usual pick).
- `src/assets/music/ghostbusters.mp3` and `halloween.mp3` are committed to the
  public repo. If they are the film themes, remove them. The rules require that the submission
  doesn't infringe copyright.
- Upload the video to YouTube as **Public**.
- Deadline: Friday 4 December 2026, 2:00 PM Pacific, which is 11:00 PM on this PC's clock
  (UTC+1).

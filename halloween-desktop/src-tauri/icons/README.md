# Icons

Tauri requires app icons for `tauri dev`/`tauri build`. A tiny placeholder `icon.png`
(1x1) is written here to unblock dev; replace it before distribution (Task 33).

Generate a full set from a source PNG (e.g. a 1024x1024 Halloween icon) once you have one:

```bash
pnpm tauri icon path/to/source.png
```

That writes `icon.png`, `icon.ico`, `icon.icns`, and the Store-specific sizes into this folder.

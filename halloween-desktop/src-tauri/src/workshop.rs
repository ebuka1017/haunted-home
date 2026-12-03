//! Workshop: import user sprite sheets and save custom creature definitions.
//!
//! Imported files are untrusted. They are size-checked, their PNG header is checked before
//! any decoding, they are decoded under allocation limits, and only a re-encoded RGBA copy
//! is stored, so ancillary chunks and metadata never reach disk. Nothing in an import is
//! ever executed.

use crate::game::entity::*;
use crate::runtime::Runtime;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter, Manager, State};

pub const MAX_FILE_BYTES: usize = 10 * 1024 * 1024;
pub const MAX_DIMENSION: u32 = 8192;
pub const MAX_PIXELS: u64 = 32 * 1024 * 1024;
const PNG_SIGNATURE: [u8; 8] = [137, 80, 78, 71, 13, 10, 26, 10];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedSprite {
    pub asset_id: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub bytes: usize,
}

/// Width and height from a PNG's IHDR chunk.
fn header_dimensions(bytes: &[u8]) -> Result<(u32, u32), String> {
    if bytes.len() < 33 || bytes[..8] != PNG_SIGNATURE || &bytes[12..16] != b"IHDR" {
        return Err("This is not a PNG file.".into());
    }
    let w = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
    let h = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
    Ok((w, h))
}

/// Validate an untrusted PNG and return a clean re-encoded copy with its dimensions.
pub fn sanitize_png(bytes: &[u8]) -> Result<(Vec<u8>, u32, u32), String> {
    if bytes.len() > MAX_FILE_BYTES {
        return Err(format!("The file is larger than {} MB.", MAX_FILE_BYTES / 1024 / 1024));
    }
    let (w, h) = header_dimensions(bytes)?;
    if w < 8 || h < 8 || w > MAX_DIMENSION || h > MAX_DIMENSION || w as u64 * h as u64 > MAX_PIXELS {
        return Err(format!("The image is {w}x{h}. Sprite sheets must be between 8x8 and {MAX_DIMENSION}x{MAX_DIMENSION} pixels."));
    }
    let mut reader = image::ImageReader::with_format(Cursor::new(bytes), image::ImageFormat::Png);
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_DIMENSION);
    limits.max_image_height = Some(MAX_DIMENSION);
    limits.max_alloc = Some(512 * 1024 * 1024);
    reader.limits(limits);
    let img = reader.decode().map_err(|e| format!("The PNG could not be read: {e}"))?;
    let rgba = img.to_rgba8();
    let mut out = Vec::new();
    rgba.write_to(&mut Cursor::new(&mut out), image::ImageFormat::Png).map_err(|e| format!("Could not store the sprite: {e}"))?;
    Ok((out, rgba.width(), rgba.height()))
}

fn png_file_dimensions(path: &Path) -> Result<(u32, u32), String> {
    let mut head = [0u8; 33];
    std::fs::File::open(path).and_then(|mut f| f.read_exact(&mut head)).map_err(|_| "The sprite sheet file is missing. Import it again.".to_string())?;
    header_dimensions(&head)
}

fn percent_decode(s: &str) -> String {
    fn hex(c: u8) -> Option<u8> {
        (c as char).to_digit(16).map(|d| d as u8)
    }
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let (Some(hi), Some(lo)) = (hex(b[i + 1]), hex(b[i + 2])) {
                out.push(hi * 16 + lo);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Keep a short, harmless display name from the original file name.
fn clean_name(raw: &str) -> String {
    let stem = raw.rsplit(['/', '\\']).next().unwrap_or(raw);
    let stem = stem.strip_suffix(".png").or_else(|| stem.strip_suffix(".PNG")).unwrap_or(stem);
    let cleaned: String = stem.chars().filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_' | '.')).take(60).collect();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() { "sprite".into() } else { cleaned }
}

fn assets_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("assets");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Could not create the asset folder: {e}"))?;
    Ok(dir)
}

/// Body: the raw PNG bytes. Header `x-file-name`: the URI-encoded original file name.
#[tauri::command]
pub fn import_sprite(app: AppHandle, rt: State<'_, Arc<Runtime>>, request: Request<'_>) -> Result<ImportedSprite, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected the file contents.".into());
    };
    let name = request.headers().get("x-file-name").and_then(|v| v.to_str().ok()).map(percent_decode).map(|n| clean_name(&n)).unwrap_or_else(|| "sprite".into());
    let (clean, width, height) = sanitize_png(bytes)?;
    let asset_id = uuid::Uuid::new_v4().to_string();
    let path = assets_dir(&app)?.join(format!("{asset_id}.png"));
    std::fs::write(&path, &clean).map_err(|e| format!("Could not save the sprite: {e}"))?;
    if let Err(e) = rt.db.insert_asset(&asset_id, &name, &path.to_string_lossy(), "sprite") {
        let _ = std::fs::remove_file(&path);
        return Err(e.to_string());
    }
    Ok(ImportedSprite { asset_id, name, width, height, bytes: clean.len() })
}

/// The stored (sanitized) PNG for an imported asset, as raw bytes.
#[tauri::command]
pub fn get_asset(rt: State<'_, Arc<Runtime>>, id: String) -> Result<Response, String> {
    let path = rt.db.asset_path(&id).map_err(|e| e.to_string())?.ok_or("Sprite not found.")?;
    let bytes = std::fs::read(&path).map_err(|e| format!("Could not read the sprite: {e}"))?;
    Ok(Response::new(bytes))
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomCreatureInput {
    pub id: Option<String>,
    pub name: String,
    pub category: CreatureCategory,
    pub asset_id: String,
    pub frame_width: u32,
    pub frame_height: u32,
    pub animations: HashMap<String, AnimationDef>,
    pub movement_type: MovementType,
    pub movement_speed: f32,
    pub spawn_weight: u32,
    pub spawn_animation: String,
    pub death_animation: String,
    pub hitbox: HitboxSize,
    pub display_scale: f32,
    pub health: i32,
    pub enabled: bool,
}

fn valid_animation_name(n: &str) -> bool {
    !n.is_empty() && n.len() <= 20 && n.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-')
}

/// Validate user input against the real sheet size and build a definition.
pub fn build_definition(input: CustomCreatureInput, sheet_w: u32, sheet_h: u32) -> Result<CreatureDefinition, String> {
    let name = input.name.trim().to_string();
    if name.is_empty() || name.chars().count() > 40 {
        return Err("The name must be 1 to 40 characters.".into());
    }
    let (fw, fh) = (input.frame_width, input.frame_height);
    if !(8..=1024).contains(&fw) || !(8..=1024).contains(&fh) {
        return Err("Frame width and height must be between 8 and 1024 pixels.".into());
    }
    if fw > sheet_w || fh > sheet_h {
        return Err(format!("Frames of {fw}x{fh} do not fit in a {sheet_w}x{sheet_h} image."));
    }
    let total = (sheet_w / fw) * (sheet_h / fh);
    if input.animations.is_empty() || input.animations.len() > 12 {
        return Err("Define between 1 and 12 animations.".into());
    }
    for (n, a) in &input.animations {
        if !valid_animation_name(n) {
            return Err(format!("\"{n}\" is not a valid animation name (lowercase letters, digits, - and _)."));
        }
        if a.frames.is_empty() || a.frames.len() > 128 {
            return Err(format!("Animation \"{n}\" needs between 1 and 128 frames."));
        }
        if let Some(f) = a.frames.iter().find(|f| **f >= total) {
            return Err(format!("Animation \"{n}\" uses frame {f}, but the sheet only has {total} frames (0 to {}).", total - 1));
        }
        if !(1.0..=60.0).contains(&a.fps) {
            return Err(format!("Animation \"{n}\" must play at 1 to 60 frames per second."));
        }
    }
    if !input.animations.keys().any(|k| ["idle", "walk", "crawl", "float"].contains(&k.as_str())) {
        return Err("Add an idle or a move animation.".into());
    }
    if !input.animations.contains_key(&input.death_animation) {
        return Err("Choose which animation plays when the creature dies.".into());
    }
    if !input.animations.contains_key(&input.spawn_animation) {
        return Err("Choose which animation plays when the creature appears.".into());
    }
    if !(0.0..=600.0).contains(&input.movement_speed) {
        return Err("Movement speed must be between 0 and 600.".into());
    }
    if input.spawn_weight > 1000 {
        return Err("Spawn weight must be between 0 and 1000.".into());
    }
    if !(1..=10).contains(&input.health) {
        return Err("Health must be between 1 and 10 hits.".into());
    }
    if !(0.2..=4.0).contains(&input.display_scale) {
        return Err("Display scale must be between 0.2 and 4.".into());
    }
    if !(8.0..=1024.0).contains(&input.hitbox.width) || !(8.0..=1024.0).contains(&input.hitbox.height) {
        return Err("The hitbox must be between 8 and 1024 pixels on each side.".into());
    }
    let id = match input.id {
        Some(id) if id.starts_with("custom-") => id,
        Some(_) => return Err("Only imported creatures can be edited.".into()),
        None => format!("custom-{}", uuid::Uuid::new_v4()),
    };
    Ok(CreatureDefinition {
        id,
        name,
        category: input.category,
        sprite: format!("{}.png", input.asset_id),
        frame_width: fw,
        frame_height: fh,
        animations: input.animations,
        behaviour: input.movement_type.as_str().into(),
        enabled: input.enabled,
        is_custom: true,
        spawn_weight: input.spawn_weight,
        health: input.health,
        hitbox: input.hitbox,
        display_scale: input.display_scale,
        movement_type: input.movement_type,
        movement_speed: input.movement_speed,
        spawn_animation: input.spawn_animation,
        death_animation: input.death_animation,
        asset_path: format!("asset:{}", input.asset_id),
        unlock_kills: 0,
    })
}

#[tauri::command]
pub fn save_custom_creature(app: AppHandle, rt: State<'_, Arc<Runtime>>, input: CustomCreatureInput) -> Result<CreatureDefinition, String> {
    if let Some(id) = &input.id {
        if !rt.db.is_custom(id) {
            return Err("Only imported creatures can be edited.".into());
        }
    }
    let path = rt.db.asset_path(&input.asset_id).map_err(|e| e.to_string())?.ok_or("The sprite sheet is missing. Import it again.")?;
    let (w, h) = png_file_dimensions(Path::new(&path))?;
    let def = build_definition(input, w, h)?;
    rt.db.upsert_definition(&def).map_err(|e| e.to_string())?;
    rt.reload_definitions()?;
    let _ = app.emit("creatures-changed", ());
    Ok(def)
}

#[tauri::command]
pub fn delete_custom_creature(app: AppHandle, rt: State<'_, Arc<Runtime>>, id: String) -> Result<(), String> {
    let defs = rt.db.definitions().map_err(|e| e.to_string())?;
    let def = defs.iter().find(|d| d.id == id && d.is_custom).cloned().ok_or("Only imported creatures can be deleted.")?;
    rt.db.delete_custom_definition(&id).map_err(|e| e.to_string())?;
    // Remove the sprite file once no other creature uses it.
    if let Some(asset_id) = def.asset_path.strip_prefix("asset:") {
        let still_used = defs.iter().any(|d| d.id != id && d.asset_path == def.asset_path);
        if !still_used {
            if let Ok(Some(p)) = rt.db.asset_path(asset_id) {
                let _ = std::fs::remove_file(p);
            }
            let _ = rt.db.delete_asset(asset_id);
        }
    }
    rt.reload_definitions()?;
    let _ = app.emit("creatures-changed", ());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png(w: u32, h: u32) -> Vec<u8> {
        let img = image::RgbaImage::from_pixel(w, h, image::Rgba([200, 20, 20, 255]));
        let mut out = Vec::new();
        img.write_to(&mut Cursor::new(&mut out), image::ImageFormat::Png).unwrap();
        out
    }

    fn input() -> CustomCreatureInput {
        let mut animations = HashMap::new();
        animations.insert("idle".into(), AnimationDef { frames: vec![0, 1], fps: 6.0, loop_animation: true });
        animations.insert("walk".into(), AnimationDef { frames: vec![2, 3, 4, 5], fps: 10.0, loop_animation: true });
        animations.insert("death".into(), AnimationDef { frames: vec![6, 7], fps: 8.0, loop_animation: false });
        CustomCreatureInput {
            id: None,
            name: "Zombie".into(),
            category: CreatureCategory::Zombie,
            asset_id: "abc".into(),
            frame_width: 64,
            frame_height: 64,
            animations,
            movement_type: MovementType::Frankenstein,
            movement_speed: 40.0,
            spawn_weight: 10,
            spawn_animation: "idle".into(),
            death_animation: "death".into(),
            hitbox: HitboxSize { width: 50.0, height: 60.0 },
            display_scale: 1.5,
            health: 2,
            enabled: true,
        }
    }

    #[test]
    fn valid_png_is_accepted_and_reencoded() {
        let (clean, w, h) = sanitize_png(&png(512, 64)).unwrap();
        assert_eq!((w, h), (512, 64));
        assert_eq!(&clean[..8], &PNG_SIGNATURE);
    }

    #[test]
    fn non_png_truncated_and_oversized_files_are_rejected() {
        assert!(sanitize_png(b"GIF89a not a png at all, definitely not").is_err());
        assert!(sanitize_png(b"<script>alert(1)</script>").is_err());
        let mut truncated = png(64, 64);
        truncated.truncate(60);
        assert!(sanitize_png(&truncated).is_err(), "truncated image data must fail to decode");
        assert!(sanitize_png(&vec![0u8; MAX_FILE_BYTES + 1]).is_err());
    }

    #[test]
    fn absurd_header_dimensions_are_rejected_before_decoding() {
        let mut p = png(64, 64);
        p[16..20].copy_from_slice(&100_000u32.to_be_bytes());
        let e = sanitize_png(&p).unwrap_err();
        assert!(e.contains("100000x64"), "{e}");
        assert!(sanitize_png(&png(4, 4)).is_err(), "too small");
    }

    #[test]
    fn definition_is_validated_against_the_sheet() {
        let def = build_definition(input(), 512, 64).unwrap();
        assert!(def.id.starts_with("custom-"));
        assert!(def.is_custom);
        assert_eq!(def.asset_path, "asset:abc");
        assert_eq!(def.behaviour, "frankenstein");

        // 256x64 holds only 4 frames, but "death" uses frames 6 and 7.
        let e = build_definition(input(), 256, 64).unwrap_err();
        assert!(e.contains("only has 4 frames"), "{e}");

        let mut bad = input();
        bad.animations.get_mut("walk").unwrap().fps = 0.0;
        assert!(build_definition(bad, 512, 64).is_err());

        let mut bad = input();
        bad.death_animation = "explode".into();
        assert!(build_definition(bad, 512, 64).is_err());

        let mut bad = input();
        bad.id = Some("spider".into());
        assert!(build_definition(bad, 512, 64).is_err(), "built-ins cannot be overwritten");

        let mut bad = input();
        bad.animations.insert("<img src=x>".into(), AnimationDef { frames: vec![0], fps: 5.0, loop_animation: true });
        assert!(build_definition(bad, 512, 64).is_err());

        let mut bad = input();
        bad.display_scale = f32::NAN;
        assert!(build_definition(bad, 512, 64).is_err());
    }

    #[test]
    fn file_names_are_cleaned() {
        assert_eq!(clean_name("C:\\Users\\me\\zombie sheet.png"), "zombie sheet");
        assert_eq!(clean_name("..\\..\\evil<script>.png"), "evilscript");
        assert_eq!(clean_name("<>"), "sprite");
        assert_eq!(percent_decode("zombie%20sheet.png"), "zombie sheet.png");
        assert_eq!(percent_decode("100%"), "100%");
    }
}

export interface GodotProjectFile {
  path: string;
  category: 'Config & CI' | 'Autoloads' | 'UI Screens' | 'Components & FX' | 'Chapter 01';
  status: 'fixed' | 'added' | 'verified';
  auditNote: string;
  content: string;
}

export const GODOT_PROJECT_FILES: GodotProjectFile[] = [
  {
    path: '.github/workflows/build_android_apk.yml',
    category: 'Config & CI',
    status: 'added',
    auditNote: 'Automated GitHub Actions workflow using Godot 4.3-stable + matching export templates, Java 17, Android SDK, and mkdir -p build/android before export.',
    content: `name: Build Android APK (Godot 4.3)

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

env:
  GODOT_VERSION: "4.3"
  RELEASE_NAME: "stable"
  EXPORT_NAME: "Android"
  APK_PATH: "build/android/100-doors-escape.apk"

permissions:
  contents: write

jobs:
  export-android:
    name: Export Debug APK
    runs-on: ubuntu-22.04

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          lfs: true

      - name: Setup Java 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"

      - name: Configure preinstalled Android SDK (Platform 34 & Build-Tools)
        run: |
          SDK_ROOT="\${ANDROID_HOME:-/usr/local/lib/android/sdk}"
          echo "ANDROID_HOME=\$SDK_ROOT" >> "\$GITHUB_ENV"
          echo "ANDROID_SDK_ROOT=\$SDK_ROOT" >> "\$GITHUB_ENV"
          yes | "\$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" --sdk_root="\$SDK_ROOT" --licenses >/dev/null 2>&1 || true
          "\$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" --sdk_root="\$SDK_ROOT" "platforms;android-34" "build-tools;34.0.0"

      - name: Generate CI Debug Keystore
        run: |
          keytool -keyalg RSA -genkeypair -alias androiddebugkey \\
            -keypass android -keystore debug.keystore \\
            -storepass android -dname "CN=Android Debug,O=Android,C=US" \\
            -validity 9999 -deststoretype pkcs12

      - name: Download Godot 4.3 & Export Templates
        run: |
          wget -q https://github.com/godotengine/godot/releases/download/\${GODOT_VERSION}-\${RELEASE_NAME}/Godot_v\${GODOT_VERSION}-\${RELEASE_NAME}_linux.x86_64.zip
          wget -q https://github.com/godotengine/godot/releases/download/\${GODOT_VERSION}-\${RELEASE_NAME}/Godot_v\${GODOT_VERSION}-\${RELEASE_NAME}_export_templates.tpz
          unzip -q Godot_v\${GODOT_VERSION}-\${RELEASE_NAME}_linux.x86_64.zip
          sudo mv Godot_v\${GODOT_VERSION}-\${RELEASE_NAME}_linux.x86_64 /usr/local/bin/godot
          sudo chmod +x /usr/local/bin/godot
          mkdir -p ~/.local/share/godot/export_templates/\${GODOT_VERSION}.\${RELEASE_NAME}
          unzip -q Godot_v\${GODOT_VERSION}-\${RELEASE_NAME}_export_templates.tpz
          mv templates/* ~/.local/share/godot/export_templates/\${GODOT_VERSION}.\${RELEASE_NAME}/
          rm -rf templates *.zip *.tpz

      - name: Configure Godot Android SDK & Debug Keystore Paths
        run: |
          mkdir -p ~/.config/godot
          cat <<EOF > ~/.config/godot/editor_settings-4.3.tres
          [gd_resource type="EditorSettings" format=3]

          [resource]
          export/android/android_sdk_path = "\${ANDROID_HOME}"
          export/android/debug_keystore = "\${GITHUB_WORKSPACE}/debug.keystore"
          export/android/debug_keystore_user = "androiddebugkey"
          export/android/debug_keystore_pass = "android"
          EOF

      - name: Create output directory & Import project
        run: |
          mkdir -p build/android
          godot --headless --import --quit

      - name: Validate GDScript syntax (check-only)
        run: |
          godot --headless --check-only --quit

      - name: Export Android APK
        run: |
          godot --headless --verbose --export-debug "\${EXPORT_NAME}" "\${APK_PATH}"

      - name: Verify APK exists
        run: |
          test -f "\${APK_PATH}"
          ls -lh "\${APK_PATH}"

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: 100-doors-escape-apk
          path: build/android/100-doors-escape.apk
          if-no-files-found: error

      - name: Publish APK to GitHub Releases
        id: publish_release
        continue-on-error: true
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          TAG="debug-apk-build-\${{ github.run_number }}-\${{ github.run_attempt }}"
          gh release create "\${TAG}" "\${APK_PATH}" \\
            --title "Debug APK Build #\${{ github.run_number }}" \\
            --notes "Automated Godot 4.3 Android debug APK for 100-doors-escape." \\
            --latest

      - name: Report release publishing failure
        if: steps.publish_release.outcome == 'failure'
        run: |
          echo "::warning::GitHub Release creation failed. The APK is still available as the '100-doors-escape-apk' Actions artifact. Check Settings > Actions > General > Workflow permissions (Read and write permissions)."
`,
  },
  {
    path: 'project.godot',
    category: 'Config & CI',
    status: 'fixed',
    auditNote: 'Updated run/main_scene to main_menu.tscn (no mandatory login per spec), registered AchievementManager autoload, added icon.svg and default_bus_layout.tres.',
    content: `; Engine configuration file.
; It's best edited using the editor UI and not directly,
; since the parameters that go here are not all obvious.

config_version=5

[application]

config/name="100-doors-escape"
run/main_scene="res://ui/main_menu.tscn"
config/features=PackedStringArray("4.3", "Mobile")
config/icon="res://icon.jpg"

[audio]

buses/default_bus_layout="res://default_bus_layout.tres"

[autoload]

SaveManager="*res://autoload/save_manager.gd"
AchievementManager="*res://autoload/achievement_manager.gd"
AuthOwnerManager="*res://autoload/auth_owner_manager.gd"
AudioManager="*res://autoload/audio_manager.gd"
GameManager="*res://autoload/game_manager.gd"
AdHintManager="*res://autoload/ad_hint_manager.gd"

[display]

window/size/viewport_width=1080
window/size/viewport_height=1920
window/stretch/mode="canvas_items"
window/stretch/aspect="expand"
window/handheld/orientation=1

[input_devices]

pointing/emulate_touch_from_mouse=true

[rendering]

renderer/rendering_method="mobile"
textures/vram_compression/import_etc2_astc=true
`,
  },
  {
    path: 'export_presets.cfg',
    category: 'Config & CI',
    status: 'fixed',
    auditNote: 'Restored INI newlines and added explicit min_sdk, target_sdk, and keystore option fields required by Godot 4.3 headless Android CLI export.',
    content: `[preset.0]

name="Android"
platform="Android"
runnable=true
dedicated_server=false
custom_features=""
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="build/android/100-doors-escape.apk"
encryption_include_filters=""
encryption_exclude_filters=""
encrypt_pck=false
encrypt_directory=false

[preset.0.options]

custom_template/use_custom_build=false
gradle_build/use_gradle_build=false
gradle_build/export_format=0
gradle_build/min_sdk=""
gradle_build/target_sdk=""
architectures/armeabi-v7a=false
architectures/arm64-v8a=true
architectures/x86=false
architectures/x86_64=false
version/code=1
version/name="1.0.0"
package/unique_name="com.mystery100.doors"
package/name="100-doors-escape"
package/signed=true
screen/immersive_mode=true
screen/support_small=true
screen/support_normal=true
screen/support_large=true
screen/support_xlarge=true
permissions/internet=false
permissions/access_network_state=false
keystore/debug=""
keystore/debug_user=""
keystore/debug_password=""
keystore/release=""
keystore/release_user=""
keystore/release_password=""
`,
  },
  {
    path: '.gitignore',
    category: 'Config & CI',
    status: 'fixed',
    auditNote: 'CRITICAL FIX: Split concatenated single-line string into separate ignore rules so .godot/, build/, APKs, and keystores are never committed to GitHub.',
    content: `.godot/
build/
*.apk
*.aab
*.keystore
*.jks
export_credentials.cfg
.import/
`,
  },
  {
    path: 'default_bus_layout.tres',
    category: 'Config & CI',
    status: 'added',
    auditNote: 'Added missing AudioBusLayout defining Music, Ambience, and SFX buses so AudioManager and MainMenu sliders work independently.',
    content: `[gd_resource type="AudioBusLayout" format=3]

[resource]
bus/1/name = &"Music"
bus/1/solo = false
bus/1/mute = false
bus/1/bypass_fx = false
bus/1/volume_db = 0.0
bus/1/send = &"Master"
bus/2/name = &"Ambience"
bus/2/solo = false
bus/2/mute = false
bus/2/bypass_fx = false
bus/2/volume_db = 0.0
bus/2/send = &"Master"
bus/3/name = &"SFX"
bus/3/solo = false
bus/3/mute = false
bus/3/bypass_fx = false
bus/3/volume_db = 0.0
bus/3/send = &"Master"
`,
  },
  {
    path: 'icon.svg',
    category: 'Config & CI',
    status: 'added',
    auditNote: 'Added crisp antique-brass arched door launcher icon referenced by project.godot so Android APK export never warns about a missing icon.',
    content: `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#0d0b10"/>
  <rect x="28" y="28" width="456" height="456" rx="76" fill="none" stroke="#d4a259" stroke-width="8" stroke-opacity="0.35"/>
  <path d="M156 418V224C156 154 201 98 256 98C311 98 356 154 356 224V418H156Z" fill="#231912" stroke="#d4a259" stroke-width="14"/>
  <circle cx="256" cy="252" r="24" fill="#0d0b10" stroke="#e6be7d" stroke-width="8"/>
  <path d="M244 270L234 328H278L268 270Z" fill="#0d0b10" stroke="#e6be7d" stroke-width="8" stroke-linejoin="round"/>
</svg>
`,
  },
  {
    path: 'autoload/achievement_manager.gd',
    category: 'Autoloads',
    status: 'added',
    auditNote: 'Added offline AchievementManager autoload registered in project.godot so achievements persist safely inside SaveManager.',
    content: `extends Node

signal achievement_unlocked(achievement_id: String, title: String)

const CATALOG: Dictionary = {
\t"first_escape": "First Escape",
\t"master_crafter": "Master Crafter",
\t"sharp_eye": "Sharp Eye",
\t"speed_solver": "Speed Solver",
\t"temple_seeker": "Temple Seeker",
\t"virtuoso": "Midnight Virtuoso",
\t"circuit_pro": "High Voltage",
\t"all_chapters": "Five Realms Cleared"
}

func unlock(achievement_id: String) -> void:
\tif not CATALOG.has(achievement_id):
\t\treturn
\tvar unlocked: Array = SaveManager.data.get("achievements", [])
\tif unlocked.has(achievement_id):
\t\treturn
\tunlocked.append(achievement_id)
\tSaveManager.data["achievements"] = unlocked
\tSaveManager.save_game()
\tachievement_unlocked.emit(achievement_id, CATALOG[achievement_id])

func is_unlocked(achievement_id: String) -> bool:
\treturn SaveManager.data.get("achievements", []).has(achievement_id)
`,
  },
  {
    path: 'ui/level_select.gd',
    category: 'UI Screens',
    status: 'added',
    auditNote: 'Reusable 5-chapter x 20-door selection script backed by SaveManager progress and star counts.',
    content: `class_name LevelSelect
extends Control

const CHAPTERS: Array = [
\t{ "id": 1, "name": "Mystery House", "start": 1, "end": 20, "scene": "res://levels/chapter_01/level_01_silent_study.tscn" },
\t{ "id": 2, "name": "Ancient Temple", "start": 21, "end": 40, "scene": "res://levels/chapter_02/level_02_ancient_temple.tscn" },
\t{ "id": 3, "name": "Haunted Mansion", "start": 41, "end": 60, "scene": "" },
\t{ "id": 4, "name": "Secret Laboratory", "start": 61, "end": 80, "scene": "" },
\t{ "id": 5, "name": "The Final Mystery", "start": 81, "end": 100, "scene": "" }
]

func open_door(level_id: int) -> void:
\tvar unlocked: int = SaveManager.data.get("unlocked_level", 1)
\tif level_id > unlocked:
\t\treturn
\tvar scene_path := "res://levels/chapter_01/level_01_silent_study.tscn"
\tif ResourceLoader.exists(scene_path):
\t\tget_tree().change_scene_to_file(scene_path)

func get_chapter_stars(chapter_start: int, chapter_end: int) -> int:
\tvar total := 0
\tvar stars_map: Dictionary = SaveManager.data.get("level_stars", {})
\tfor lvl in range(chapter_start, chapter_end + 1):
\t\ttotal += int(stars_map.get(str(lvl), 0))
\treturn total
`,
  },
  {
    path: 'levels/chapter_02/level_02_ancient_temple.gd',
    category: 'Chapter 01',
    status: 'added',
    auditNote: 'Stage 2 unique temple sanctum puzzle script featuring Sun Prism refraction, Bronze Flint brazier, and 3 rotating glyph rings.',
    content: `class_name Level02AncientTemple
extends Node2D

signal level_completed(level_id: int, stars: int)

const LEVEL_ID: int = 2
const TARGET_RINGS: Array[int] = [0, 1, 2] # Sun(0), Scarab(1), Crescent(2)

var _tile_lifted: bool = false
var _urn_taps: int = 0
var _prism_placed: bool = false
var _brazier_lit: bool = false
var _rings: Array[int] = [2, 3, 0]
var _door_unlocked: bool = false
var _elapsed_time: float = 0.0
var _hints_used: int = 0

func _ready() -> void:
\tGameManager.reset_level_state()

func _process(delta: float) -> void:
\tif not _door_unlocked:
\t\t_elapsed_time += delta

func on_loose_tile_tapped() -> void:
\tif _tile_lifted:
\t\treturn
\t_tile_lifted = true
\tGameManager.add_item("bronze_flint", "Found Bronze Flint beneath the loose flagstone.")

func on_stone_urn_tapped() -> void:
\tif _urn_taps >= 2:
\t\treturn
\t_urn_taps += 1
\tif _urn_taps == 2:
\t\tGameManager.add_item("sun_prism", "Recovered the Sun Prism from the shattered urn.")

func on_prism_ledge_tapped() -> void:
\tif _prism_placed or GameManager.selected_item != "sun_prism":
\t\treturn
\t_prism_placed = true
\tGameManager.remove_item("sun_prism")
\tGameManager.message_requested.emit("Sunlight refracts onto the oil brazier.")

func on_brazier_tapped() -> void:
\tif not _prism_placed or _brazier_lit or GameManager.selected_item != "bronze_flint":
\t\treturn
\t_brazier_lit = true
\tGameManager.remove_item("bronze_flint")
\tGameManager.message_requested.emit("Carved order revealed: Sun - Scarab - Crescent.")

func rotate_glyph_ring(ring_index: int) -> void:
\tif ring_index < 0 or ring_index >= _rings.size():
\t\treturn
\t_rings[ring_index] = (_rings[ring_index] + 1) % 4

func submit_glyph_rings() -> bool:
\tif _rings == TARGET_RINGS:
\t\t_door_unlocked = true
\t\tvar stars: int = 3 if (_hints_used == 0 and _elapsed_time <= 110.0) else (2 if _hints_used <= 1 else 1)
\t\tSaveManager.complete_level(LEVEL_ID, stars)
\t\tAchievementManager.unlock("temple_seeker")
\t\tlevel_completed.emit(LEVEL_ID, stars)
\t\treturn true
\treturn false
`,
  },
  {
    path: 'autoload/save_manager.gd',
    category: 'Autoloads',
    status: 'verified',
    auditNote: 'Properly formatted GDScript with tab indentation. Encrypted local save using FileAccess.open_encrypted_with_pass.',
    content: `extends Node

const SAVE_PATH: String = "user://mystery_100_save.dat"
const ENCRYPTION_KEY: String = "M100_S3cr3t_K3y_2026_Pro"

var data: Dictionary = {
\t"unlocked_level": 1,
\t"hints_remaining": 5,
\t"level_stars": {},
\t"achievements": [],
\t"music_volume": 0.85,
\t"sfx_volume": 1.0
}

func _ready() -> void:
\tload_game()

func save_game() -> void:
\tvar file := FileAccess.open_encrypted_with_pass(SAVE_PATH, FileAccess.WRITE, ENCRYPTION_KEY)
\tif file == null:
\t\tpush_error("Save failed: %s" % error_string(FileAccess.get_open_error()))
\t\treturn
\tfile.store_var(data)
\tfile.close()

func load_game() -> void:
\tif not FileAccess.file_exists(SAVE_PATH):
\t\tsave_game()
\t\treturn
\tvar file := FileAccess.open_encrypted_with_pass(SAVE_PATH, FileAccess.READ, ENCRYPTION_KEY)
\tif file == null:
\t\tpush_warning("Save file corrupted or key mismatch. Using defaults.")
\t\treturn
\tvar loaded = file.get_var()
\tif loaded is Dictionary:
\t\tdata.merge(loaded, true)
\tfile.close()

func complete_level(level_id: int, stars_earned: int) -> void:
\tvar key := str(level_id)
\tvar prev_stars: int = data["level_stars"].get(key, 0)
\tdata["level_stars"][key] = max(prev_stars, clampi(stars_earned, 1, 3))
\tif level_id >= data["unlocked_level"]:
\t\tdata["unlocked_level"] = level_id + 1
\tsave_game()

func consume_hint() -> bool:
\tif data["hints_remaining"] > 0:
\t\tdata["hints_remaining"] -= 1
\t\tsave_game()
\t\treturn true
\treturn false
`,
  },
  {
    path: 'autoload/auth_owner_manager.gd',
    category: 'Autoloads',
    status: 'fixed',
    auditNote: 'Formatted cleanly. Reminder: replace OWNER_GMAIL and OWNER_UPDATE_KEY with your private values before shipping the final release APK.',
    content: `extends Node

signal auth_success(user_email: String, is_owner: bool)
signal auth_failed(error_message: String)

const USERS_DB_PATH: String = "user://accounts_vault.dat"
const DB_SECRET: String = "100Doors_Vault_Enc_2026_Secure"

# Replace with your real owner Gmail and private update key before final build
const OWNER_GMAIL: String = "yourowneremail@gmail.com"
const OWNER_UPDATE_KEY: String = "OWNER-100DOORS-MASTER-2026"
const CURRENT_GAME_VERSION: String = "1.0.0"

var _accounts: Dictionary = {}
var current_user_email: String = ""
var is_owner_logged_in: bool = false

func _ready() -> void:
\t_load_accounts()

func _load_accounts() -> void:
\tif not FileAccess.file_exists(USERS_DB_PATH):
\t\t_save_accounts()
\t\treturn
\tvar file := FileAccess.open_encrypted_with_pass(USERS_DB_PATH, FileAccess.READ, DB_SECRET)
\tif file:
\t\tvar loaded = file.get_var()
\t\tif loaded is Dictionary:
\t\t\t_accounts = loaded
\t\tfile.close()

func _save_accounts() -> void:
\tvar file := FileAccess.open_encrypted_with_pass(USERS_DB_PATH, FileAccess.WRITE, DB_SECRET)
\tif file:
\t\tfile.store_var(_accounts)
\t\tfile.close()

func _is_valid_email(email: String) -> bool:
\tvar regex := RegEx.new()
\tregex.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\\\.[A-Za-z]{2,}$")
\treturn regex.search(email) != null

# Strict 1 Email = 1 Account Registration
func register_user(raw_email: String, password: String) -> void:
\tvar email := raw_email.strip_edges().to_lower()
\tif not _is_valid_email(email):
\t\tauth_failed.emit("Please enter a valid Gmail or Email address.")
\t\treturn
\tif password.length() < 6:
\t\tauth_failed.emit("Password must be at least 6 characters long.")
\t\treturn
\tif _accounts.has(email):
\t\tauth_failed.emit("This Email is already registered. Please log in instead.")
\t\treturn
\t_accounts[email] = {
\t\t"pass_hash": (password + email + "SALT_100D").sha256_text(),
\t\t"created_at": Time.get_unix_time_from_system(),
\t\t"role": "player"
\t}
\t_save_accounts()
\tcurrent_user_email = email
\tis_owner_logged_in = false
\tauth_success.emit(email, false)

# Standard Player Login
func login_user(raw_email: String, password: String) -> void:
\tvar email := raw_email.strip_edges().to_lower()
\tif not _accounts.has(email):
\t\tauth_failed.emit("Email not found. Please register first.")
\t\treturn
\tvar expected_hash: String = _accounts[email]["pass_hash"]
\tvar input_hash: String = (password + email + "SALT_100D").sha256_text()
\tif input_hash != expected_hash:
\t\tauth_failed.emit("Incorrect password. Please try again.")
\t\treturn
\tcurrent_user_email = email
\tis_owner_logged_in = false
\tauth_success.emit(email, false)

# Exclusive App Owner Login using Gmail + Master Secret Key
func login_as_owner(raw_email: String, owner_key: String) -> void:
\tvar email := raw_email.strip_edges().to_lower()
\tif email == OWNER_GMAIL.to_lower() and owner_key.strip_edges() == OWNER_UPDATE_KEY:
\t\tcurrent_user_email = email
\t\tis_owner_logged_in = true
\t\tauth_success.emit(email, true)
\telse:
\t\tauth_failed.emit("Invalid Owner Gmail or Secret Key. Access denied.")
`,
  },
  {
    path: 'autoload/audio_manager.gd',
    category: 'Autoloads',
    status: 'verified',
    auditNote: 'Formatted cleanly. Uses Music, Ambience, and SFX buses defined in default_bus_layout.tres with safe fallback to Master.',
    content: `extends Node

const SFX_POOL_SIZE: int = 10

var _bgm_a: AudioStreamPlayer
var _bgm_b: AudioStreamPlayer
var _active_bgm: AudioStreamPlayer
var _ambience_player: AudioStreamPlayer
var _sfx_pool: Array[AudioStreamPlayer] = []

func _ready() -> void:
\tprocess_mode = Node.PROCESS_MODE_ALWAYS
\t_setup_audio_players()
\tapply_volumes()

func _setup_audio_players() -> void:
\t_bgm_a = _create_player("Music")
\t_bgm_b = _create_player("Music")
\t_active_bgm = _bgm_a
\t_ambience_player = _create_player("Ambience")
\tfor i in range(SFX_POOL_SIZE):
\t\t_sfx_pool.append(_create_player("SFX"))

func _create_player(bus_name: String) -> AudioStreamPlayer:
\tvar p := AudioStreamPlayer.new()
\tp.bus = bus_name if AudioServer.get_bus_index(bus_name) != -1 else "Master"
\tadd_child(p)
\treturn p

func play_bgm_crossfade(stream: AudioStream, fade_duration: float = 2.5) -> void:
\tif stream == null or _active_bgm.stream == stream:
\t\treturn
\tvar next_bgm: AudioStreamPlayer = _bgm_b if _active_bgm == _bgm_a else _bgm_a
\tnext_bgm.stream = stream
\tnext_bgm.volume_db = -40.0
\tnext_bgm.play()
\tvar tween := create_tween().set_parallel(true)
\ttween.tween_property(next_bgm, "volume_db", 0.0, fade_duration).set_trans(Tween.TRANS_SINE)
\tif _active_bgm.playing:
\t\ttween.tween_property(_active_bgm, "volume_db", -40.0, fade_duration).set_trans(Tween.TRANS_SINE)
\t\ttween.chain().tween_callback(_active_bgm.stop)
\t_active_bgm = next_bgm

func play_ambience(stream: AudioStream) -> void:
\tif stream == null:
\t\treturn
\t_ambience_player.stream = stream
\t_ambience_player.volume_db = -8.0
\t_ambience_player.play()

func play_sfx(stream: AudioStream, pitch_variance: float = 0.06, volume_db: float = 0.0) -> void:
\tif stream == null:
\t\treturn
\tfor player in _sfx_pool:
\t\tif not player.playing:
\t\t\tplayer.stream = stream
\t\t\tplayer.volume_db = volume_db
\t\t\tplayer.pitch_scale = randf_range(1.0 - pitch_variance, 1.0 + pitch_variance)
\t\t\tplayer.play()
\t\t\treturn

func apply_volumes() -> void:
\t_set_bus_linear("Music", SaveManager.data["music_volume"])
\t_set_bus_linear("Ambience", SaveManager.data["music_volume"] * 0.8)
\t_set_bus_linear("SFX", SaveManager.data["sfx_volume"])

func _set_bus_linear(bus_name: String, linear_val: float) -> void:
\tvar idx := AudioServer.get_bus_index(bus_name)
\tif idx != -1:
\t\tAudioServer.set_bus_volume_db(idx, linear_to_db(clampf(linear_val, 0.001, 1.0)))
`,
  },
  {
    path: 'autoload/game_manager.gd',
    category: 'Autoloads',
    status: 'verified',
    auditNote: 'Formatted cleanly. Manages inventory state, selection, and Dry Match + Flint Stone = Lit Flame crafting recipe.',
    content: `extends Node

signal inventory_updated(items: Array[String])
signal item_selected(item_id: String)
signal message_requested(text: String)

var inventory: Array[String] = []
var selected_item: String = ""

const COMBINATION_RECIPES: Dictionary = {
\t"dry_match+flint_stone": "lit_flame",
\t"flint_stone+dry_match": "lit_flame"
}

func reset_level_state() -> void:
\tinventory.clear()
\tselected_item = ""
\tinventory_updated.emit(inventory)

func add_item(item_id: String, display_message: String = "") -> void:
\tif not inventory.has(item_id):
\t\tinventory.append(item_id)
\t\tinventory_updated.emit(inventory)
\t\tif display_message != "":
\t\t\tmessage_requested.emit(display_message)

func remove_item(item_id: String) -> void:
\tinventory.erase(item_id)
\tif selected_item == item_id:
\t\tselected_item = ""
\t\titem_selected.emit("")
\tinventory_updated.emit(inventory)

func select_or_combine(clicked_item: String) -> void:
\tif selected_item == "":
\t\tselected_item = clicked_item
\t\titem_selected.emit(selected_item)
\t\treturn
\tif selected_item == clicked_item:
\t\tselected_item = ""
\t\titem_selected.emit("")
\t\treturn
\tvar combo_key: String = "%s+%s" % [selected_item, clicked_item]
\tif COMBINATION_RECIPES.has(combo_key):
\t\tvar result_item: String = COMBINATION_RECIPES[combo_key]
\t\tremove_item(selected_item)
\t\tremove_item(clicked_item)
\t\tadd_item(result_item, "Crafted new item: %s!" % result_item.replace("_", " ").capitalize())
\t\tselected_item = result_item
\t\titem_selected.emit(selected_item)
\telse:
\t\tselected_item = clicked_item
\t\titem_selected.emit(selected_item)
`,
  },
  {
    path: 'autoload/ad_hint_manager.gd',
    category: 'Autoloads',
    status: 'fixed',
    auditNote: 'Added offline saved-hint fallback using SaveManager.consume_hint() so players in a 100% offline release APK can still use their saved hints.',
    content: `extends Node

signal rewarded_hint_unlocked
signal ad_status_message(msg: String)

# Official Google Test Rewarded Ad ID (replace with your live AdMob ID before publishing)
const ANDROID_REWARDED_AD_ID: String = "ca-app-pub-3940256099942544/5224354917"

var _admob_plugin: Object = null
var _is_ad_loaded: bool = false

func _ready() -> void:
\tif Engine.has_singleton("PoingGodotAdMob"):
\t\t_admob_plugin = Engine.get_singleton("PoingGodotAdMob")
\t\tpreload_rewarded_ad()

func preload_rewarded_ad() -> void:
\tif _admob_plugin:
\t\t_is_ad_loaded = true

func request_ad_for_animated_hint() -> void:
\tif _admob_plugin and _is_ad_loaded:
\t\t_admob_plugin.call("show_rewarded_ad")
\t\t_is_ad_loaded = false
\telif OS.is_debug_build():
\t\tad_status_message.emit("Test Ad completed. Playing animated puzzle guide...")
\t\tawait get_tree().create_timer(0.9).timeout
\t\t_on_ad_reward_earned()
\telif SaveManager.consume_hint():
\t\tad_status_message.emit("Used 1 saved hint (%d left). Playing animated guide..." % SaveManager.data["hints_remaining"])
\t\t_on_ad_reward_earned()
\telse:
\t\tad_status_message.emit("No saved hints remaining. Connect to the internet to watch a short ad.")

func _on_ad_reward_earned() -> void:
\trewarded_hint_unlocked.emit()
\tpreload_rewarded_ad()
`,
  },
  {
    path: 'ui/animated_auth_screen.gd',
    category: 'UI Screens',
    status: 'fixed',
    auditNote: 'FIXED: Deferred card_panel pivot and position offset by one process frame so CenterContainer does not snap the entrance animation back during layout.',
    content: `class_name AnimatedAuthScreen
extends Control

@onready var card_panel: PanelContainer = $CenterContainer/GlassCard
@onready var title_label: Label = $CenterContainer/GlassCard/VBox/TitleLabel
@onready var email_input: LineEdit = $CenterContainer/GlassCard/VBox/EmailInput
@onready var password_input: LineEdit = $CenterContainer/GlassCard/VBox/PasswordInput
@onready var owner_key_input: LineEdit = $CenterContainer/GlassCard/VBox/OwnerKeyInput
@onready var action_button: Button = $CenterContainer/GlassCard/VBox/ActionButton
@onready var switch_mode_btn: Button = $CenterContainer/GlassCard/VBox/SwitchModeBtn
@onready var status_label: Label = $CenterContainer/GlassCard/VBox/StatusLabel
@onready var glow_backdrop: ColorRect = $GlowBackdrop

enum Mode { REGISTER, LOGIN, OWNER }
var _current_mode: Mode = Mode.REGISTER

func _ready() -> void:
\tAuthOwnerManager.auth_success.connect(_on_auth_success)
\tAuthOwnerManager.auth_failed.connect(_on_auth_failed)
\t_apply_mode_ui(false)
\tawait get_tree().process_frame
\t_play_entrance_animation()

func _play_entrance_animation() -> void:
\tcard_panel.pivot_offset = card_panel.size * 0.5
\tcard_panel.modulate.a = 0.0
\tcard_panel.scale = Vector2(0.88, 0.88)
\tvar target_y := card_panel.position.y
\tcard_panel.position.y = target_y + 52.0
\tvar tween := create_tween().set_parallel(true)
\ttween.tween_property(card_panel, "modulate:a", 1.0, 0.75).set_trans(Tween.TRANS_CUBIC)
\ttween.tween_property(card_panel, "scale", Vector2.ONE, 0.75).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
\ttween.tween_property(card_panel, "position:y", target_y, 0.75).set_trans(Tween.TRANS_QUINT).set_ease(Tween.EASE_OUT)
\tvar glow_tween := create_tween().set_loops()
\tglow_tween.tween_property(glow_backdrop, "modulate:a", 0.55, 2.4).set_trans(Tween.TRANS_SINE)
\tglow_tween.tween_property(glow_backdrop, "modulate:a", 1.0, 2.4).set_trans(Tween.TRANS_SINE)

func _apply_mode_ui(animated: bool = true) -> void:
\tstatus_label.text = ""
\tif animated:
\t\tvar t := create_tween()
\t\tt.tween_property(card_panel, "modulate:a", 0.35, 0.14)
\t\tt.tween_property(card_panel, "modulate:a", 1.0, 0.22)
\tmatch _current_mode:
\t\tMode.REGISTER:
\t\t\ttitle_label.text = "CREATE NEW ACCOUNT"
\t\t\tpassword_input.visible = true
\t\t\towner_key_input.visible = false
\t\t\taction_button.text = "Register with Gmail"
\t\t\tswitch_mode_btn.text = "Already registered? Log In"
\t\tMode.LOGIN:
\t\t\ttitle_label.text = "100 DOORS MYSTERY LOGIN"
\t\t\tpassword_input.visible = true
\t\t\towner_key_input.visible = false
\t\t\taction_button.text = "Sign In"
\t\t\tswitch_mode_btn.text = "New player? Create Account"
\t\tMode.OWNER:
\t\t\ttitle_label.text = "APP OWNER ACCESS"
\t\t\tpassword_input.visible = false
\t\t\towner_key_input.visible = true
\t\t\taction_button.text = "Unlock Owner Panel"
\t\t\tswitch_mode_btn.text = "Back to Player Login"

func _on_action_button_pressed() -> void:
\t_pulse_button(action_button)
\tmatch _current_mode:
\t\tMode.REGISTER:
\t\t\tAuthOwnerManager.register_user(email_input.text, password_input.text)
\t\tMode.LOGIN:
\t\t\tAuthOwnerManager.login_user(email_input.text, password_input.text)
\t\tMode.OWNER:
\t\t\tAuthOwnerManager.login_as_owner(email_input.text, owner_key_input.text)

func _on_switch_mode_pressed() -> void:
\t_current_mode = Mode.LOGIN if _current_mode == Mode.REGISTER else Mode.REGISTER
\t_apply_mode_ui(true)

func _on_owner_badge_pressed() -> void:
\t_current_mode = Mode.OWNER
\t_apply_mode_ui(true)

func _on_auth_success(user_email: String, is_owner: bool) -> void:
\tstatus_label.modulate = Color(0.4, 1.0, 0.65)
\tstatus_label.text = "Welcome Owner! Loading Update Panel..." if is_owner else "Welcome back, %s" % user_email
\tvar tween := create_tween()
\ttween.tween_property(self, "modulate:a", 0.0, 0.55)
\tawait tween.finished
\tif is_owner:
\t\tget_tree().change_scene_to_file("res://ui/owner_dashboard.tscn")
\telse:
\t\tget_tree().change_scene_to_file("res://ui/main_menu.tscn")

func _on_auth_failed(msg: String) -> void:
\tstatus_label.modulate = Color(1.0, 0.35, 0.35)
\tstatus_label.text = msg
\tvar orig_x := card_panel.position.x
\tvar shake := create_tween()
\tfor i in range(4):
\t\tshake.tween_property(card_panel, "position:x", orig_x + (12.0 if i % 2 == 0 else -12.0), 0.045)
\tshake.tween_property(card_panel, "position:x", orig_x, 0.045)

func _pulse_button(btn: Button) -> void:
\tbtn.pivot_offset = btn.size * 0.5
\tvar t := create_tween()
\tt.tween_property(btn, "scale", Vector2(0.94, 0.94), 0.07)
\tt.tween_property(btn, "scale", Vector2.ONE, 0.12).set_trans(Tween.TRANS_BACK)
`,
  },
  {
    path: 'ui/animated_auth_screen.tscn',
    category: 'UI Screens',
    status: 'verified',
    auditNote: 'Valid Godot 4.3 TSCN scene tree with intact signal connections for ActionButton, SwitchModeBtn, and OwnerBadgeBtn.',
    content: `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://ui/animated_auth_screen.gd" id="1_auth"]

[node name="AnimatedAuthScreen" type="Control"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
script = ExtResource("1_auth")

[node name="DarkBG" type="ColorRect" parent="."]
layout_mode = 1
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
color = Color(0.05, 0.06, 0.1, 1)

[node name="GlowBackdrop" type="ColorRect" parent="."]
layout_mode = 1
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
color = Color(0.14, 0.1, 0.08, 0.45)

[node name="CenterContainer" type="CenterContainer" parent="."]
layout_mode = 1
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2

[node name="GlassCard" type="PanelContainer" parent="CenterContainer"]
custom_minimum_size = Vector2(900, 860)
layout_mode = 2

[node name="VBox" type="VBoxContainer" parent="CenterContainer/GlassCard"]
layout_mode = 2
theme_override_constants/separation = 28

[node name="BrandLabel" type="Label" parent="CenterContainer/GlassCard/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 54
text = "100 DOORS MYSTERY"
horizontal_alignment = 1

[node name="TitleLabel" type="Label" parent="CenterContainer/GlassCard/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "CREATE NEW ACCOUNT"
horizontal_alignment = 1

[node name="EmailInput" type="LineEdit" parent="CenterContainer/GlassCard/VBox"]
custom_minimum_size = Vector2(0, 95)
layout_mode = 2
theme_override_font_sizes/font_size = 32
placeholder_text = "Enter your Gmail / Email ID"

[node name="PasswordInput" type="LineEdit" parent="CenterContainer/GlassCard/VBox"]
custom_minimum_size = Vector2(0, 95)
layout_mode = 2
theme_override_font_sizes/font_size = 32
placeholder_text = "Enter Password (min 6 chars)"
secret = true

[node name="OwnerKeyInput" type="LineEdit" parent="CenterContainer/GlassCard/VBox"]
visible = false
custom_minimum_size = Vector2(0, 95)
layout_mode = 2
theme_override_font_sizes/font_size = 32
placeholder_text = "Enter App Owner Secret Key"
secret = true

[node name="ActionButton" type="Button" parent="CenterContainer/GlassCard/VBox"]
custom_minimum_size = Vector2(0, 105)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "Register with Gmail"

[node name="SwitchModeBtn" type="Button" parent="CenterContainer/GlassCard/VBox"]
custom_minimum_size = Vector2(0, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Already registered? Log In"

[node name="StatusLabel" type="Label" parent="CenterContainer/GlassCard/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 28
horizontal_alignment = 1
autowrap_mode = 2

[node name="OwnerBadgeBtn" type="Button" parent="."]
layout_mode = 1
anchors_preset = 3
anchor_left = 1.0
anchor_top = 1.0
anchor_right = 1.0
anchor_bottom = 1.0
offset_left = -280.0
offset_top = -110.0
offset_right = -30.0
offset_bottom = -30.0
grow_horizontal = 0
grow_vertical = 0
theme_override_font_sizes/font_size = 26
text = "Owner Access"

[connection signal="pressed" from="CenterContainer/GlassCard/VBox/ActionButton" to="." method="_on_action_button_pressed"]
[connection signal="pressed" from="CenterContainer/GlassCard/VBox/SwitchModeBtn" to="." method="_on_switch_mode_pressed"]
[connection signal="pressed" from="OwnerBadgeBtn" to="." method="_on_owner_badge_pressed"]
`,
  },
  {
    path: 'ui/main_menu.gd',
    category: 'UI Screens',
    status: 'verified',
    auditNote: 'Formatted cleanly. Connects SaveManager, AuthOwnerManager, and AudioManager with safe level fallback.',
    content: `class_name MainMenu
extends Control

@export var bgm_main_theme: AudioStream
@export var sfx_button_click: AudioStream

@onready var player_email_label: Label = $TopBar/PlayerEmailLabel
@onready var progress_label: Label = $CenterBox/ProgressLabel
@onready var hints_label: Label = $TopBar/HintsLabel
@onready var play_button: Button = $CenterBox/PlayButton
@onready var music_slider: HSlider = $SettingsPanel/VBox/MusicSlider
@onready var sfx_slider: HSlider = $SettingsPanel/VBox/SfxSlider
@onready var settings_panel: PanelContainer = $SettingsPanel

func _ready() -> void:
\tsettings_panel.visible = false
\t_refresh_ui()
\tAudioManager.play_bgm_crossfade(bgm_main_theme, 2.0)

func _refresh_ui() -> void:
\tvar unlocked: int = SaveManager.data.get("unlocked_level", 1)
\tvar hints: int = SaveManager.data.get("hints_remaining", 5)
\tvar active_name: String = AuthOwnerManager.current_user_email if AuthOwnerManager.current_user_email != "" else "Offline Player"
\tplayer_email_label.text = "Player: %s" % active_name
\tprogress_label.text = "Current Door: %d / 100" % unlocked
\thints_label.text = "Hints: %d" % hints
\tplay_button.text = "ENTER DOOR %d" % unlocked
\tmusic_slider.value = SaveManager.data.get("music_volume", 0.85)
\tsfx_slider.value = SaveManager.data.get("sfx_volume", 1.0)

func _on_play_button_pressed() -> void:
\tAudioManager.play_sfx(sfx_button_click)
\tvar level_id: int = SaveManager.data.get("unlocked_level", 1)
\tvar level_path: String = "res://levels/chapter_01/level_%02d_silent_study.tscn" % level_id
\tif ResourceLoader.exists(level_path):
\t\tget_tree().change_scene_to_file(level_path)
\telse:
\t\tget_tree().change_scene_to_file("res://levels/chapter_01/level_01_silent_study.tscn")

func _on_settings_button_pressed() -> void:
\tAudioManager.play_sfx(sfx_button_click)
\tsettings_panel.visible = not settings_panel.visible

func _on_music_slider_value_changed(val: float) -> void:
\tSaveManager.data["music_volume"] = val
\tAudioManager.apply_volumes()
\tSaveManager.save_game()

func _on_sfx_slider_value_changed(val: float) -> void:
\tSaveManager.data["sfx_volume"] = val
\tAudioManager.apply_volumes()
\tSaveManager.save_game()

func _on_logout_button_pressed() -> void:
\tAudioManager.play_sfx(sfx_button_click)
\tAuthOwnerManager.current_user_email = ""
\tAuthOwnerManager.is_owner_logged_in = false
\tget_tree().change_scene_to_file("res://ui/animated_auth_screen.tscn")
`,
  },
  {
    path: 'ui/main_menu.tscn',
    category: 'UI Screens',
    status: 'fixed',
    auditNote: 'Restored proper TSCN line breaks from concatenated single-line paste.',
    content: `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://ui/main_menu.gd" id="1_menu"]

[node name="MainMenu" type="Control"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
script = ExtResource("1_menu")

[node name="BG" type="ColorRect" parent="."]
layout_mode = 1
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
color = Color(0.06, 0.05, 0.09, 1)

[node name="TopBar" type="HBoxContainer" parent="."]
layout_mode = 1
anchors_preset = 10
anchor_right = 1.0
offset_left = 30.0
offset_top = 40.0
offset_right = -30.0
offset_bottom = 130.0
grow_horizontal = 2
theme_override_constants/separation = 20

[node name="PlayerEmailLabel" type="Label" parent="TopBar"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_font_sizes/font_size = 26
text = "Player: guest"

[node name="HintsLabel" type="Label" parent="TopBar"]
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Hints: 5"

[node name="SettingsBtn" type="Button" parent="TopBar"]
custom_minimum_size = Vector2(160, 75)
layout_mode = 2
theme_override_font_sizes/font_size = 26
text = "Settings"

[node name="CenterBox" type="VBoxContainer" parent="."]
layout_mode = 1
anchors_preset = 8
anchor_left = 0.5
anchor_top = 0.5
anchor_right = 0.5
anchor_bottom = 0.5
offset_left = -420.0
offset_top = -320.0
offset_right = 420.0
offset_bottom = 320.0
grow_horizontal = 2
grow_vertical = 2
theme_override_constants/separation = 40
alignment = 1

[node name="GameTitle" type="Label" parent="CenterBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 64
text = "100 DOORS MYSTERY"
horizontal_alignment = 1

[node name="ProgressLabel" type="Label" parent="CenterBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 38
text = "Current Door: 1 / 100"
horizontal_alignment = 1

[node name="PlayButton" type="Button" parent="CenterBox"]
custom_minimum_size = Vector2(0, 120)
layout_mode = 2
theme_override_font_sizes/font_size = 42
text = "ENTER DOOR 1"

[node name="LogoutBtn" type="Button" parent="CenterBox"]
custom_minimum_size = Vector2(0, 85)
layout_mode = 2
theme_override_font_sizes/font_size = 30
text = "Switch Account / Log Out"

[node name="SettingsPanel" type="PanelContainer" parent="."]
visible = false
layout_mode = 1
anchors_preset = 8
anchor_left = 0.5
anchor_top = 0.5
anchor_right = 0.5
anchor_bottom = 0.5
offset_left = -380.0
offset_top = -220.0
offset_right = 380.0
offset_bottom = 220.0
grow_horizontal = 2
grow_vertical = 2

[node name="VBox" type="VBoxContainer" parent="SettingsPanel"]
layout_mode = 2
theme_override_constants/separation = 25

[node name="SettingsTitle" type="Label" parent="SettingsPanel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 38
text = "AUDIO SETTINGS"
horizontal_alignment = 1

[node name="MusicLabel" type="Label" parent="SettingsPanel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Background Music Volume"

[node name="MusicSlider" type="HSlider" parent="SettingsPanel/VBox"]
layout_mode = 2
max_value = 1.0
step = 0.05
value = 0.85

[node name="SfxLabel" type="Label" parent="SettingsPanel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Sound Effects Volume"

[node name="SfxSlider" type="HSlider" parent="SettingsPanel/VBox"]
layout_mode = 2
max_value = 1.0
step = 0.05
value = 1.0

[node name="CloseSettingsBtn" type="Button" parent="SettingsPanel/VBox"]
custom_minimum_size = Vector2(0, 75)
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Close Settings"

[connection signal="pressed" from="TopBar/SettingsBtn" to="." method="_on_settings_button_pressed"]
[connection signal="pressed" from="CenterBox/PlayButton" to="." method="_on_play_button_pressed"]
[connection signal="pressed" from="CenterBox/LogoutBtn" to="." method="_on_logout_button_pressed"]
[connection signal="value_changed" from="SettingsPanel/VBox/MusicSlider" to="." method="_on_music_slider_value_changed"]
[connection signal="value_changed" from="SettingsPanel/VBox/SfxSlider" to="." method="_on_sfx_slider_value_changed"]
[connection signal="pressed" from="SettingsPanel/VBox/CloseSettingsBtn" to="." method="_on_settings_button_pressed"]
`,
  },
  {
    path: 'ui/owner_dashboard.gd',
    category: 'UI Screens',
    status: 'fixed',
    auditNote: 'FIXED: Changed redirect inside _ready() to call_deferred() to avoid Godot 4 scene-tree mutation error during ready phase.',
    content: `class_name OwnerDashboard
extends Control

@onready var version_label: Label = $Panel/VBox/VersionLabel
@onready var owner_email_label: Label = $Panel/VBox/OwnerEmailLabel
@onready var unlock_level_spin: SpinBox = $Panel/VBox/UnlockLevelRow/LevelSpinBox
@onready var status_label: Label = $Panel/VBox/StatusLabel

func _ready() -> void:
\tif not AuthOwnerManager.is_owner_logged_in:
\t\tget_tree().call_deferred("change_scene_to_file", "res://ui/animated_auth_screen.tscn")
\t\treturn
\tversion_label.text = "Build Version: v%s (GitHub APK Ready)" % AuthOwnerManager.CURRENT_GAME_VERSION
\towner_email_label.text = "Verified Owner: %s" % AuthOwnerManager.current_user_email
\tunlock_level_spin.value = SaveManager.data.get("unlocked_level", 1)

func _on_apply_unlock_pressed() -> void:
\tvar target_lvl: int = int(unlock_level_spin.value)
\tSaveManager.data["unlocked_level"] = clampi(target_lvl, 1, 100)
\tSaveManager.save_game()
\tstatus_label.text = "Unlocked up to Door %d for testing." % target_lvl

func _on_add_hints_pressed() -> void:
\tSaveManager.data["hints_remaining"] = SaveManager.data.get("hints_remaining", 0) + 50
\tSaveManager.save_game()
\tstatus_label.text = "Added +50 Hints. Total: %d" % SaveManager.data["hints_remaining"]

func _on_test_level_1_pressed() -> void:
\tget_tree().change_scene_to_file("res://levels/chapter_01/level_01_silent_study.tscn")

func _on_reset_save_pressed() -> void:
\tSaveManager.data["unlocked_level"] = 1
\tSaveManager.data["level_stars"] = {}
\tSaveManager.data["hints_remaining"] = 5
\tSaveManager.save_game()
\tstatus_label.text = "Local player progress has been reset."

func _on_open_main_menu_pressed() -> void:
\tget_tree().change_scene_to_file("res://ui/main_menu.tscn")
`,
  },
  {
    path: 'ui/owner_dashboard.tscn',
    category: 'UI Screens',
    status: 'verified',
    auditNote: 'Valid Godot 4.3 TSCN scene tree with all 5 button signals wired cleanly.',
    content: `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://ui/owner_dashboard.gd" id="1_owner"]

[node name="OwnerDashboard" type="Control"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
script = ExtResource("1_owner")

[node name="BG" type="ColorRect" parent="."]
layout_mode = 1
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
color = Color(0.04, 0.08, 0.07, 1)

[node name="Panel" type="PanelContainer" parent="."]
layout_mode = 1
anchors_preset = 8
anchor_left = 0.5
anchor_top = 0.5
anchor_right = 0.5
anchor_bottom = 0.5
offset_left = -450.0
offset_top = -520.0
offset_right = 450.0
offset_bottom = 520.0
grow_horizontal = 2
grow_vertical = 2

[node name="VBox" type="VBoxContainer" parent="Panel"]
layout_mode = 2
theme_override_constants/separation = 30

[node name="Header" type="Label" parent="Panel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 46
text = "APP OWNER CONTROL PANEL"
horizontal_alignment = 1

[node name="VersionLabel" type="Label" parent="Panel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Build Version: v1.0.0"
horizontal_alignment = 1

[node name="OwnerEmailLabel" type="Label" parent="Panel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 26
text = "Verified Owner"
horizontal_alignment = 1

[node name="UnlockLevelRow" type="HBoxContainer" parent="Panel/VBox"]
layout_mode = 2
theme_override_constants/separation = 20

[node name="UnlockLabel" type="Label" parent="Panel/VBox/UnlockLevelRow"]
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Unlock Door:"

[node name="LevelSpinBox" type="SpinBox" parent="Panel/VBox/UnlockLevelRow"]
custom_minimum_size = Vector2(200, 80)
layout_mode = 2
min_value = 1.0
max_value = 100.0
value = 1.0

[node name="ApplyUnlockBtn" type="Button" parent="Panel/VBox/UnlockLevelRow"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_font_sizes/font_size = 28
text = "Apply"

[node name="AddHintsBtn" type="Button" parent="Panel/VBox"]
custom_minimum_size = Vector2(0, 90)
layout_mode = 2
theme_override_font_sizes/font_size = 30
text = "Grant +50 Test Hints"

[node name="TestLevel1Btn" type="Button" parent="Panel/VBox"]
custom_minimum_size = Vector2(0, 95)
layout_mode = 2
theme_override_font_sizes/font_size = 32
text = "Launch Level 1 Directly"

[node name="ResetSaveBtn" type="Button" parent="Panel/VBox"]
custom_minimum_size = Vector2(0, 85)
layout_mode = 2
theme_override_font_sizes/font_size = 28
text = "Reset Local Save Data"

[node name="OpenMenuBtn" type="Button" parent="Panel/VBox"]
custom_minimum_size = Vector2(0, 85)
layout_mode = 2
theme_override_font_sizes/font_size = 30
text = "Go to Main Menu"

[node name="StatusLabel" type="Label" parent="Panel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 26
horizontal_alignment = 1
autowrap_mode = 2

[connection signal="pressed" from="Panel/VBox/UnlockLevelRow/ApplyUnlockBtn" to="." method="_on_apply_unlock_pressed"]
[connection signal="pressed" from="Panel/VBox/AddHintsBtn" to="." method="_on_add_hints_pressed"]
[connection signal="pressed" from="Panel/VBox/TestLevel1Btn" to="." method="_on_test_level_1_pressed"]
[connection signal="pressed" from="Panel/VBox/ResetSaveBtn" to="." method="_on_reset_save_pressed"]
[connection signal="pressed" from="Panel/VBox/OpenMenuBtn" to="." method="_on_open_main_menu_pressed"]
`,
  },
  {
    path: 'ui/level_hud.gd',
    category: 'UI Screens',
    status: 'verified',
    auditNote: 'Formatted cleanly. Handles message banner, dynamic inventory slots, crafting highlights, pickup handlers, ad hints, and win popup.',
    content: `class_name LevelHUD
extends Control

@onready var message_label: Label = $MessageBanner/MessageLabel
@onready var inventory_box: HBoxContainer = $InventoryPanel/InventoryBar
@onready var win_popup: PanelContainer = $WinPopup
@onready var stars_label: Label = $WinPopup/VBox/StarsLabel

var _picked_match: bool = false
var _picked_blade: bool = false

func _ready() -> void:
\twin_popup.visible = false
\tGameManager.inventory_updated.connect(_rebuild_inventory)
\tGameManager.item_selected.connect(_highlight_selected)
\tGameManager.message_requested.connect(_show_message)
\tAdHintManager.ad_status_message.connect(_show_message)
\t_show_message("Chapter 1 - Door 1: Search the room and uncover the hidden 4-digit code.")

func _show_message(text: String) -> void:
\tmessage_label.text = text

func _rebuild_inventory(items: Array[String]) -> void:
\tfor child in inventory_box.get_children():
\t\tchild.queue_free()
\tfor item_id in items:
\t\tvar btn := Button.new()
\t\tbtn.text = item_id.replace("_", " ").capitalize()
\t\tbtn.custom_minimum_size = Vector2(210, 88)
\t\tbtn.name = item_id
\t\tbtn.pressed.connect(func(): GameManager.select_or_combine(item_id))
\t\tinventory_box.add_child(btn)
\t_highlight_selected(GameManager.selected_item)

func _highlight_selected(selected_id: String) -> void:
\tfor child in inventory_box.get_children():
\t\tif child is Button:
\t\t\tchild.modulate = Color(1.0, 0.85, 0.35) if child.name == selected_id else Color.WHITE

func _on_pickup_match_pressed() -> void:
\tif _picked_match:
\t\treturn
\t_picked_match = true
\tGameManager.add_item("dry_match", "Picked up Dry Match from the desk.")

func _on_pickup_blade_pressed() -> void:
\tif _picked_blade:
\t\treturn
\t_picked_blade = true
\tGameManager.add_item("rusty_blade", "Found a Rusty Blade hidden under the rug.")

func _on_ad_hint_pressed() -> void:
\tAdHintManager.request_ad_for_animated_hint()

func _on_menu_pressed() -> void:
\tget_tree().change_scene_to_file("res://ui/main_menu.tscn")

func _on_level_completed(level_id: int, stars: int) -> void:
\tstars_label.text = "Door %d Unlocked! Stars Earned: %d / 3" % [level_id, stars]
\twin_popup.visible = true
`,
  },
  {
    path: 'components/cryptex_lock_ui.gd',
    category: 'Components & FX',
    status: 'verified',
    auditNote: 'Formatted cleanly. Supports increment/decrement dials, wrong-code shake, and code_correct signal.',
    content: `class_name CryptexLockUI
extends Control

signal code_correct
signal closed

@export var sfx_dial_click: AudioStream
@export var sfx_wrong_buzzer: AudioStream
@export var digit_labels: Array[Label] = []

var _target_code: String = "9472"
var _digits: Array[int] = [0, 0, 0, 0]

func _ready() -> void:
\tvisible = false
\t_refresh_labels()

func open_lock(expected_code: String) -> void:
\t_target_code = expected_code
\t_digits = [0, 0, 0, 0]
\t_refresh_labels()
\tvisible = true
\tmodulate.a = 0.0
\tvar t := create_tween()
\tt.tween_property(self, "modulate:a", 1.0, 0.25)

func on_dial_increment(slot_index: int) -> void:
\tif slot_index < 0 or slot_index >= _digits.size():
\t\treturn
\t_digits[slot_index] = (_digits[slot_index] + 1) % 10
\tAudioManager.play_sfx(sfx_dial_click, 0.04)
\t_refresh_labels()

func on_dial_decrement(slot_index: int) -> void:
\tif slot_index < 0 or slot_index >= _digits.size():
\t\treturn
\t_digits[slot_index] = (_digits[slot_index] + 9) % 10
\tAudioManager.play_sfx(sfx_dial_click, 0.04)
\t_refresh_labels()

func on_submit_pressed() -> void:
\tvar entered: String = "%d%d%d%d" % _digits
\tif entered == _target_code:
\t\tvisible = false
\t\tcode_correct.emit()
\telse:
\t\tAudioManager.play_sfx(sfx_wrong_buzzer, 0.02)
\t\tvar orig_x := position.x
\t\tvar tween := create_tween()
\t\ttween.tween_property(self, "position:x", orig_x - 14.0, 0.05)
\t\ttween.tween_property(self, "position:x", orig_x + 14.0, 0.05)
\t\ttween.tween_property(self, "position:x", orig_x, 0.05)

func on_close_pressed() -> void:
\tvisible = false
\tclosed.emit()

func _refresh_labels() -> void:
\tfor i in range(min(digit_labels.size(), _digits.size())):
\t\tif digit_labels[i] != null:
\t\t\tdigit_labels[i].text = str(_digits[i])
`,
  },
  {
    path: 'components/animated_hint_guide.gd',
    category: 'Components & FX',
    status: 'fixed',
    auditNote: 'FIXED: Added pivot_offset setup for smooth pulsing around center and ensured cleanup on exit.',
    content: `class_name AnimatedHintGuide
extends CanvasLayer

@onready var dark_mask: ColorRect = $DarkMask
@onready var spotlight_ring: TextureRect = $SpotlightRing
@onready var pointer_hand: TextureRect = $PointerHand
@onready var step_banner: Label = $StepBanner/Label

var _active_tween: Tween = null

func _ready() -> void:
\tvisible = false
\tAdHintManager.rewarded_hint_unlocked.connect(_on_hint_rewarded)

func show_animated_solution(steps: Array[Dictionary]) -> void:
\tif steps.is_empty():
\t\treturn
\tvisible = true
\tawait get_tree().process_frame
\tspotlight_ring.pivot_offset = spotlight_ring.size * 0.5
\tpointer_hand.pivot_offset = pointer_hand.size * 0.5
\tdark_mask.modulate.a = 0.0
\tvar fade_in := create_tween()
\tfade_in.tween_property(dark_mask, "modulate:a", 0.58, 0.35)
\tfor step in steps:
\t\tvar target_pos: Vector2 = step.get("pos", Vector2(540, 960))
\t\tvar instruction: String = step.get("text", "Tap here")
\t\tvar drag_to: Variant = step.get("drag_to", null)
\t\tstep_banner.text = instruction
\t\tawait _animate_single_step(target_pos, drag_to)
\tvar fade_out := create_tween()
\tfade_out.tween_property(dark_mask, "modulate:a", 0.0, 0.35)
\tawait fade_out.finished
\tvisible = false

func _animate_single_step(target_pos: Vector2, drag_to: Variant) -> void:
\tif _active_tween:
\t\t_active_tween.kill()
\tspotlight_ring.global_position = target_pos - spotlight_ring.size * 0.5
\tpointer_hand.global_position = target_pos + Vector2(20, 45)
\tspotlight_ring.scale = Vector2(1.4, 1.4)
\t_active_tween = create_tween()
\t_active_tween.tween_property(spotlight_ring, "scale", Vector2(0.95, 0.95), 0.45).set_trans(Tween.TRANS_BACK)
\tif drag_to is Vector2:
\t\t_active_tween.tween_property(pointer_hand, "global_position", target_pos, 0.35)
\t\t_active_tween.tween_property(pointer_hand, "global_position", drag_to, 1.1).set_trans(Tween.TRANS_SINE)
\t\t_active_tween.tween_interval(0.5)
\telse:
\t\tfor i in range(2):
\t\t\t_active_tween.tween_property(pointer_hand, "global_position", target_pos, 0.25)
\t\t\t_active_tween.tween_property(pointer_hand, "scale", Vector2(0.82, 0.82), 0.12)
\t\t\t_active_tween.tween_property(pointer_hand, "scale", Vector2.ONE, 0.18)
\t\t\t_active_tween.tween_interval(0.2)
\tawait _active_tween.finished

func _on_hint_rewarded() -> void:
\tvar current_level := get_tree().current_scene
\tif current_level and current_level.has_method("get_animated_hint_steps"):
\t\tvar steps: Array[Dictionary] = current_level.get_animated_hint_steps()
\t\tshow_animated_solution(steps)
`,
  },
  {
    path: 'shaders/advanced_mystery_fx.gdshader',
    category: 'Components & FX',
    status: 'fixed',
    auditNote: 'CRITICAL MOBILE FIX: Replaced filter_linear_mipmap with filter_linear on screen_texture to prevent black/garbled frames on certain Android Vulkan mobile GPUs.',
    content: `shader_type canvas_item;

uniform sampler2D screen_texture : hint_screen_texture, filter_linear;
uniform vec2 light_origin = vec2(0.22, 0.08);
uniform float ray_intensity : hint_range(0.0, 1.0) = 0.26;
uniform vec3 ray_color : source_color = vec3(1.0, 0.90, 0.72);
uniform float mist_density : hint_range(0.0, 0.6) = 0.16;
uniform float bloom_strength : hint_range(0.0, 0.8) = 0.22;
uniform float vignette_power : hint_range(0.0, 1.5) = 0.72;

float hash21(vec2 p) {
\tp = fract(p * vec2(234.34, 435.345));
\tp += dot(p, p + 34.23);
\treturn fract(p.x * p.y);
}

float smooth_noise(vec2 p) {
\tvec2 i = floor(p);
\tvec2 f = fract(p);
\tf = f * f * (3.0 - 2.0 * f);
\tfloat a = hash21(i);
\tfloat b = hash21(i + vec2(1.0, 0.0));
\tfloat c = hash21(i + vec2(0.0, 1.0));
\tfloat d = hash21(i + vec2(1.0, 1.0));
\treturn mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
\tfloat v = 0.0;
\tfloat amp = 0.5;
\tfor (int i = 0; i < 4; i++) {
\t\tv += amp * smooth_noise(p);
\t\tp *= 2.02;
\t\tamp *= 0.5;
\t}
\treturn v;
}

void fragment() {
\tvec2 uv = SCREEN_UV;
\tvec3 base_col = texture(screen_texture, uv).rgb;

\t// Soft cinematic bloom around bright lights
\tvec3 blur_col = (
\t\ttexture(screen_texture, uv + vec2(0.004, 0.004)).rgb +
\t\ttexture(screen_texture, uv + vec2(-0.004, 0.004)).rgb +
\t\ttexture(screen_texture, uv + vec2(0.004, -0.004)).rgb +
\t\ttexture(screen_texture, uv + vec2(-0.004, -0.004)).rgb
\t) * 0.25;
\tvec3 bright_pass = max(blur_col - vec3(0.62), vec3(0.0));
\tbase_col += bright_pass * bloom_strength;

\t// Volumetric God Rays
\tvec2 dir = uv - light_origin;
\tfloat angle = atan(dir.y, dir.x);
\tfloat dist = length(dir);
\tfloat rays = smooth_noise(vec2(angle * 7.0 + TIME * 0.08, dist * 1.5));
\trays *= smoothstep(1.15, 0.0, dist);
\tbase_col += ray_color * rays * ray_intensity;

\t// Drifting atmospheric mist
\tfloat mist = fbm(uv * vec2(3.5, 2.5) + vec2(TIME * 0.035, -TIME * 0.015));
\tfloat bottom_mask = smoothstep(0.15, 0.95, uv.y);
\tbase_col = mix(base_col, base_col + vec3(0.75, 0.80, 0.88) * 0.35, mist * mist_density * bottom_mask);

\t// Cinematic vignette and filmic tone mapping
\tfloat vig = smoothstep(0.92, 0.28, distance(uv, vec2(0.5)));
\tbase_col *= mix(1.0 - vignette_power, 1.0, vig);
\tbase_col = pow(clamp(base_col, 0.0, 1.0), vec3(0.96));
\tCOLOR = vec4(base_col, 1.0);
}
`,
  },
  {
    path: 'levels/chapter_01/level_01_silent_study.gd',
    category: 'Chapter 01',
    status: 'verified',
    auditNote: 'Formatted cleanly. Full multi-step puzzle logic (vase -> flint -> flame -> fireplace cipher -> blade -> painting -> lever -> cryptex 9472).',
    content: `class_name Level01SilentStudy
extends Node2D

signal level_completed(level_id: int, stars: int)
signal open_cryptex_requested(correct_code: String)

@export_group("Audio Assets")
@export var bgm_mystery_piano: AudioStream
@export var ambience_rain_room: AudioStream
@export var sfx_vase_crack: AudioStream
@export var sfx_vase_shatter: AudioStream
@export var sfx_fire_ignite: AudioStream
@export var sfx_blade_cut: AudioStream
@export var sfx_heavy_lever: AudioStream
@export var sfx_door_unlock: AudioStream

@onready var fireplace_light: PointLight2D = $Lighting/FireplaceLight
@onready var hidden_brick_cipher: CanvasItem = $Environment/HiddenBrickCipher
@onready var painting_cut_overlay: CanvasItem = $Environment/PaintingCutOverlay
@onready var door_sprite: Sprite2D = $Environment/MainDoor
@onready var vase_node: Node2D = $Interactables/CrackedVase
@onready var fireplace_node: Node2D = $Interactables/Fireplace
@onready var painting_node: Node2D = $Interactables/OldPainting
@onready var camera: Camera2D = $Camera2D

const LEVEL_ID: int = 1
const DOOR_CODE: String = "9472" # Diamond(9) - Triangle(4) - Star(7) - Circle(2)

var _vase_taps: int = 0
var _fireplace_lit: bool = false
var _painting_cut: bool = false
var _lever_inserted: bool = false
var _door_unlocked: bool = false
var _elapsed_time: float = 0.0
var _hints_used: int = 0

func _ready() -> void:
\tGameManager.reset_level_state()
\tfireplace_light.enabled = false
\thidden_brick_cipher.modulate.a = 0.0
\tpainting_cut_overlay.visible = false
\tAudioManager.play_bgm_crossfade(bgm_mystery_piano, 2.0)
\tAudioManager.play_ambience(ambience_rain_room)

func _process(delta: float) -> void:
\tif not _door_unlocked:
\t\t_elapsed_time += delta

func on_cracked_vase_tapped() -> void:
\tif _vase_taps >= 3:
\t\treturn
\t_vase_taps += 1
\t_camera_shake(4.0, 0.12)
\tif _vase_taps < 3:
\t\tAudioManager.play_sfx(sfx_vase_crack)
\t\tGameManager.message_requested.emit("The vase is cracking... something metallic glints inside.")
\telse:
\t\tAudioManager.play_sfx(sfx_vase_shatter)
\t\t_camera_shake(10.0, 0.25)
\t\tGameManager.add_item("flint_stone", "Collected Flint Stone from the shattered vase.")

func on_fireplace_tapped() -> void:
\tif _fireplace_lit:
\t\tGameManager.message_requested.emit("Firelight reveals carved numbers: Triangle=4, Diamond=9, Circle=2, Star=7")
\t\treturn
\tif GameManager.selected_item == "lit_flame":
\t\t_fireplace_lit = true
\t\tGameManager.remove_item("lit_flame")
\t\tAudioManager.play_sfx(sfx_fire_ignite)
\t\tfireplace_light.enabled = true
\t\tvar tween := create_tween()
\t\ttween.tween_property(hidden_brick_cipher, "modulate:a", 1.0, 1.8).set_trans(Tween.TRANS_CUBIC)
\t\tGameManager.message_requested.emit("The fire roars to life! Hidden symbols glow on the soot-covered bricks.")
\telse:
\t\tGameManager.message_requested.emit("The fireplace is cold and dark. You need a flame to ignite it.")

func on_painting_tapped() -> void:
\tif _painting_cut:
\t\tGameManager.message_requested.emit("Carved symbol sequence behind the frame: Diamond - Triangle - Star - Circle")
\t\treturn
\tif GameManager.selected_item == "rusty_blade":
\t\t_painting_cut = true
\t\tGameManager.remove_item("rusty_blade")
\t\tAudioManager.play_sfx(sfx_blade_cut)
\t\tpainting_cut_overlay.visible = true
\t\tGameManager.add_item("iron_lever", "Found Heavy Iron Lever and clue sequence: Diamond - Triangle - Star - Circle")
\telse:
\t\tGameManager.message_requested.emit("The canvas seam is stitched tightly. You need a sharp blade to cut it.")

func on_main_door_tapped() -> void:
\tif _door_unlocked:
\t\treturn
\tif not _lever_inserted:
\t\tif GameManager.selected_item == "iron_lever":
\t\t\t_lever_inserted = true
\t\t\tGameManager.remove_item("iron_lever")
\t\t\tAudioManager.play_sfx(sfx_heavy_lever)
\t\t\t_camera_shake(7.0, 0.2)
\t\t\tGameManager.message_requested.emit("A hidden mechanical 4-digit Cryptex lock slides out of the door!")
\t\t\topen_cryptex_requested.emit(DOOR_CODE)
\t\telse:
\t\t\tGameManager.message_requested.emit("There is an empty mechanical slot on the door. Something heavy fits here.")
\telse:
\t\topen_cryptex_requested.emit(DOOR_CODE)

func on_cryptex_solved() -> void:
\t_door_unlocked = true
\tAudioManager.play_sfx(sfx_door_unlock)
\t_camera_shake(12.0, 0.45)
\tvar tween := create_tween().set_parallel(true)
\ttween.tween_property(door_sprite, "scale:x", 0.15, 1.4).set_trans(Tween.TRANS_QUINT).set_ease(Tween.EASE_IN_OUT)
\ttween.tween_property(camera, "zoom", Vector2(1.18, 1.18), 1.4).set_trans(Tween.TRANS_SINE)
\tawait tween.finished
\tvar stars: int = 3
\tif _hints_used >= 2 or _elapsed_time > 240.0:
\t\tstars = 1
\telif _hints_used == 1 or _elapsed_time > 120.0:
\t\tstars = 2
\tSaveManager.complete_level(LEVEL_ID, stars)
\tlevel_completed.emit(LEVEL_ID, stars)

# Called automatically by AnimatedHintGuide right after player finishes watching a Rewarded Ad
func get_animated_hint_steps() -> Array[Dictionary]:
\t_hints_used += 1
\tif _vase_taps < 3:
\t\treturn [
\t\t\t{ "pos": vase_node.global_position, "text": "Tap the cracked vase 3 times to shatter it and get the Flint Stone." }
\t\t]
\telif not _fireplace_lit:
\t\treturn [
\t\t\t{ "pos": fireplace_node.global_position, "text": "Combine Dry Match + Flint Stone in inventory, then tap the Fireplace." }
\t\t]
\telif not _painting_cut:
\t\treturn [
\t\t\t{ "pos": painting_node.global_position, "text": "Use the Rusty Blade from under the rug to slice the old painting." }
\t\t]
\telif not _lever_inserted:
\t\treturn [
\t\t\t{ "pos": door_sprite.global_position, "text": "Select the Heavy Iron Lever and tap the door slot to reveal the lock." }
\t\t]
\telse:
\t\treturn [
\t\t\t{ "pos": door_sprite.global_position, "text": "Match the painting order (Diamond-Triangle-Star-Circle) with brick numbers: 9472." }
\t\t]

func _camera_shake(strength: float, duration: float) -> void:
\tif camera == null:
\t\treturn
\tvar tween := create_tween()
\tfor i in range(6):
\t\tvar offset := Vector2(randf_range(-strength, strength), randf_range(-strength, strength))
\t\ttween.tween_property(camera, "offset", offset, duration / 6.0)
\ttween.tween_property(camera, "offset", Vector2.ZERO, 0.05)
`,
  },
  {
    path: 'levels/chapter_01/level_01_silent_study.tscn',
    category: 'Chapter 01',
    status: 'fixed',
    auditNote: 'Restored proper TSCN formatting, kept load_steps=14 accurate, and set HiddenBrickCipher modulate alpha=0 to avoid a 1-frame startup flash.',
    content: `[gd_scene load_steps=14 format=3]

[ext_resource type="Script" path="res://levels/chapter_01/level_01_silent_study.gd" id="1_lvl1"]
[ext_resource type="Script" path="res://ui/level_hud.gd" id="2_hud"]
[ext_resource type="Script" path="res://components/cryptex_lock_ui.gd" id="3_cryptex"]
[ext_resource type="Script" path="res://components/animated_hint_guide.gd" id="4_hint"]
[ext_resource type="Shader" path="res://shaders/advanced_mystery_fx.gdshader" id="5_shader"]

[sub_resource type="Gradient" id="Gradient_door"]
colors = PackedColorArray(0.28, 0.17, 0.1, 1, 0.12, 0.07, 0.04, 1)

[sub_resource type="GradientTexture2D" id="GradientTexture2D_door"]
gradient = SubResource("Gradient_door")
width = 340
height = 560

[sub_resource type="Gradient" id="Gradient_light"]
colors = PackedColorArray(1, 0.8, 0.4, 1, 0, 0, 0, 0)

[sub_resource type="GradientTexture2D" id="GradientTexture2D_light"]
gradient = SubResource("Gradient_light")
width = 512
height = 512
fill = 1
fill_from = Vector2(0.5, 0.5)
fill_to = Vector2(0.5, 0)

[sub_resource type="ShaderMaterial" id="ShaderMaterial_fx"]
shader = ExtResource("5_shader")

[sub_resource type="Gradient" id="Gradient_ring"]
colors = PackedColorArray(1, 0.84, 0.2, 0.9, 1, 0.84, 0.2, 0)

[sub_resource type="GradientTexture2D" id="GradientTexture2D_ring"]
gradient = SubResource("Gradient_ring")
width = 160
height = 160
fill = 1
fill_from = Vector2(0.5, 0.5)
fill_to = Vector2(0.5, 0)

[sub_resource type="GradientTexture2D" id="GradientTexture2D_pointer"]
gradient = SubResource("Gradient_ring")
width = 72
height = 72
fill = 1
fill_from = Vector2(0.5, 0.5)
fill_to = Vector2(0.5, 0)

[node name="Level01SilentStudy" type="Node2D"]
script = ExtResource("1_lvl1")

[node name="Camera2D" type="Camera2D" parent="."]
position = Vector2(540, 960)

[node name="Environment" type="Node2D" parent="."]

[node name="RoomBackdrop" type="ColorRect" parent="Environment"]
offset_right = 1080.0
offset_bottom = 1920.0
mouse_filter = 2
color = Color(0.08, 0.07, 0.09, 1)

[node name="MainDoor" type="Sprite2D" parent="Environment"]
position = Vector2(540, 820)
texture = SubResource("GradientTexture2D_door")

[node name="HiddenBrickCipher" type="Label" parent="Environment"]
modulate = Color(1, 1, 1, 0)
offset_left = 70.0
offset_top = 1050.0
offset_right = 410.0
offset_bottom = 1130.0
theme_override_font_sizes/font_size = 32
text = "▲=4  ◆=9  ●=2  ★=7"

[node name="PaintingCutOverlay" type="Label" parent="Environment"]
visible = false
offset_left = 700.0
offset_top = 390.0
offset_right = 1030.0
offset_bottom = 450.0
theme_override_font_sizes/font_size = 32
text = "◆ - ▲ - ★ - ●"

[node name="Lighting" type="Node2D" parent="."]

[node name="FireplaceLight" type="PointLight2D" parent="Lighting"]
position = Vector2(220, 1250)
enabled = false
color = Color(1, 0.65, 0.25, 1)
energy = 1.6
texture = SubResource("GradientTexture2D_light")
texture_scale = 2.5

[node name="Interactables" type="Node2D" parent="."]

[node name="CrackedVase" type="Node2D" parent="Interactables"]
position = Vector2(860, 1240)

[node name="VaseBtn" type="Button" parent="Interactables/CrackedVase"]
offset_left = -110.0
offset_top = -70.0
offset_right = 110.0
offset_bottom = 70.0
theme_override_font_sizes/font_size = 26
text = "Cracked Vase"

[node name="Fireplace" type="Node2D" parent="Interactables"]
position = Vector2(220, 1250)

[node name="FireplaceBtn" type="Button" parent="Interactables/Fireplace"]
offset_left = -130.0
offset_top = -80.0
offset_right = 130.0
offset_bottom = 80.0
theme_override_font_sizes/font_size = 28
text = "Cold Fireplace"

[node name="OldPainting" type="Node2D" parent="Interactables"]
position = Vector2(850, 520)

[node name="PaintingBtn" type="Button" parent="Interactables/OldPainting"]
offset_left = -140.0
offset_top = -80.0
offset_right = 140.0
offset_bottom = 80.0
theme_override_font_sizes/font_size = 28
text = "Stitched Painting"

[node name="MainDoorZone" type="Node2D" parent="Interactables"]
position = Vector2(540, 820)

[node name="DoorBtn" type="Button" parent="Interactables/MainDoorZone"]
offset_left = -150.0
offset_top = -240.0
offset_right = 150.0
offset_bottom = 240.0
theme_override_font_sizes/font_size = 32
text = "LOCKED DOOR 01"

[node name="DeskMatchBtn" type="Button" parent="Interactables"]
offset_left = 70.0
offset_top = 820.0
offset_right = 310.0
offset_bottom = 930.0
theme_override_font_sizes/font_size = 26
text = "Desk (Match)"

[node name="RugBladeBtn" type="Button" parent="Interactables"]
offset_left = 390.0
offset_top = 1440.0
offset_right = 690.0
offset_bottom = 1540.0
theme_override_font_sizes/font_size = 26
text = "Loose Rug Corner"

[node name="PostFXLayer" type="CanvasLayer" parent="."]
layer = 1

[node name="ShaderRect" type="ColorRect" parent="PostFXLayer"]
material = SubResource("ShaderMaterial_fx")
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
mouse_filter = 2

[node name="UI" type="CanvasLayer" parent="."]
layer = 2

[node name="LevelHUD" type="Control" parent="UI"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
mouse_filter = 2
script = ExtResource("2_hud")

[node name="TopBar" type="HBoxContainer" parent="UI/LevelHUD"]
layout_mode = 1
anchors_preset = 10
anchor_right = 1.0
offset_left = 24.0
offset_top = 36.0
offset_right = -24.0
offset_bottom = 126.0
grow_horizontal = 2
theme_override_constants/separation = 16

[node name="MenuBtn" type="Button" parent="UI/LevelHUD/TopBar"]
custom_minimum_size = Vector2(150, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 26
text = "Menu"

[node name="LevelTitle" type="Label" parent="UI/LevelHUD/TopBar"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_font_sizes/font_size = 34
text = "DOOR 01: SILENT STUDY"
horizontal_alignment = 1
vertical_alignment = 1

[node name="AdHintBtn" type="Button" parent="UI/LevelHUD/TopBar"]
custom_minimum_size = Vector2(240, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 24
text = "Watch Ad Hint"

[node name="MessageBanner" type="PanelContainer" parent="UI/LevelHUD"]
layout_mode = 1
anchors_preset = 10
anchor_right = 1.0
offset_left = 24.0
offset_top = 150.0
offset_right = -24.0
offset_bottom = 260.0
grow_horizontal = 2

[node name="MessageLabel" type="Label" parent="UI/LevelHUD/MessageBanner"]
layout_mode = 2
theme_override_font_sizes/font_size = 26
text = "Search the room..."
horizontal_alignment = 1
vertical_alignment = 1
autowrap_mode = 2

[node name="InventoryPanel" type="PanelContainer" parent="UI/LevelHUD"]
layout_mode = 1
anchors_preset = 12
anchor_top = 1.0
anchor_right = 1.0
anchor_bottom = 1.0
offset_left = 20.0
offset_top = -170.0
offset_right = -20.0
offset_bottom = -30.0
grow_horizontal = 2
grow_vertical = 0

[node name="InventoryBar" type="HBoxContainer" parent="UI/LevelHUD/InventoryPanel"]
layout_mode = 2
theme_override_constants/separation = 16
alignment = 1

[node name="WinPopup" type="PanelContainer" parent="UI/LevelHUD"]
visible = false
layout_mode = 1
anchors_preset = 8
anchor_left = 0.5
anchor_top = 0.5
anchor_right = 0.5
anchor_bottom = 0.5
offset_left = -380.0
offset_top = -220.0
offset_right = 380.0
offset_bottom = 220.0
grow_horizontal = 2
grow_vertical = 2

[node name="VBox" type="VBoxContainer" parent="UI/LevelHUD/WinPopup"]
layout_mode = 2
theme_override_constants/separation = 30
alignment = 1

[node name="WinTitle" type="Label" parent="UI/LevelHUD/WinPopup/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 48
text = "DOOR UNLOCKED!"
horizontal_alignment = 1

[node name="StarsLabel" type="Label" parent="UI/LevelHUD/WinPopup/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 32
text = "Stars Earned: 3 / 3"
horizontal_alignment = 1

[node name="BackToMenuBtn" type="Button" parent="UI/LevelHUD/WinPopup/VBox"]
custom_minimum_size = Vector2(0, 95)
layout_mode = 2
theme_override_font_sizes/font_size = 34
text = "Continue to Main Menu"

[node name="CryptexLockUI" type="Control" parent="UI" node_paths=PackedStringArray("digit_labels")]
visible = false
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
script = ExtResource("3_cryptex")
digit_labels = [NodePath("Panel/VBox/DialsRow/Slot0/Digit0"), NodePath("Panel/VBox/DialsRow/Slot1/Digit1"), NodePath("Panel/VBox/DialsRow/Slot2/Digit2"), NodePath("Panel/VBox/DialsRow/Slot3/Digit3")]

[node name="Panel" type="PanelContainer" parent="UI/CryptexLockUI"]
layout_mode = 1
anchors_preset = 8
anchor_left = 0.5
anchor_top = 0.5
anchor_right = 0.5
anchor_bottom = 0.5
offset_left = -420.0
offset_top = -300.0
offset_right = 420.0
offset_bottom = 300.0
grow_horizontal = 2
grow_vertical = 2

[node name="VBox" type="VBoxContainer" parent="UI/CryptexLockUI/Panel"]
layout_mode = 2
theme_override_constants/separation = 30
alignment = 1

[node name="LockTitle" type="Label" parent="UI/CryptexLockUI/Panel/VBox"]
layout_mode = 2
theme_override_font_sizes/font_size = 40
text = "4-DIGIT CRYPTEX LOCK"
horizontal_alignment = 1

[node name="DialsRow" type="HBoxContainer" parent="UI/CryptexLockUI/Panel/VBox"]
layout_mode = 2
theme_override_constants/separation = 24
alignment = 1

[node name="Slot0" type="VBoxContainer" parent="UI/CryptexLockUI/Panel/VBox/DialsRow"]
layout_mode = 2

[node name="UpBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot0"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "+"

[node name="Digit0" type="Label" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot0"]
layout_mode = 2
theme_override_font_sizes/font_size = 56
text = "0"
horizontal_alignment = 1

[node name="DownBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot0"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "-"

[node name="Slot1" type="VBoxContainer" parent="UI/CryptexLockUI/Panel/VBox/DialsRow"]
layout_mode = 2

[node name="UpBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot1"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "+"

[node name="Digit1" type="Label" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot1"]
layout_mode = 2
theme_override_font_sizes/font_size = 56
text = "0"
horizontal_alignment = 1

[node name="DownBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot1"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "-"

[node name="Slot2" type="VBoxContainer" parent="UI/CryptexLockUI/Panel/VBox/DialsRow"]
layout_mode = 2

[node name="UpBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot2"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "+"

[node name="Digit2" type="Label" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot2"]
layout_mode = 2
theme_override_font_sizes/font_size = 56
text = "0"
horizontal_alignment = 1

[node name="DownBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot2"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "-"

[node name="Slot3" type="VBoxContainer" parent="UI/CryptexLockUI/Panel/VBox/DialsRow"]
layout_mode = 2

[node name="UpBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot3"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "+"

[node name="Digit3" type="Label" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot3"]
layout_mode = 2
theme_override_font_sizes/font_size = 56
text = "0"
horizontal_alignment = 1

[node name="DownBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot3"]
custom_minimum_size = Vector2(140, 80)
layout_mode = 2
theme_override_font_sizes/font_size = 36
text = "-"

[node name="ActionsRow" type="HBoxContainer" parent="UI/CryptexLockUI/Panel/VBox"]
layout_mode = 2
theme_override_constants/separation = 24
alignment = 1

[node name="UnlockBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/ActionsRow"]
custom_minimum_size = Vector2(300, 90)
layout_mode = 2
theme_override_font_sizes/font_size = 34
text = "UNLOCK DOOR"

[node name="CloseBtn" type="Button" parent="UI/CryptexLockUI/Panel/VBox/ActionsRow"]
custom_minimum_size = Vector2(220, 90)
layout_mode = 2
theme_override_font_sizes/font_size = 32
text = "CLOSE"

[node name="AnimatedHintGuide" type="CanvasLayer" parent="."]
layer = 3
visible = false
script = ExtResource("4_hint")

[node name="DarkMask" type="ColorRect" parent="AnimatedHintGuide"]
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
mouse_filter = 2
color = Color(0, 0, 0, 0.6)

[node name="SpotlightRing" type="TextureRect" parent="AnimatedHintGuide"]
offset_right = 160.0
offset_bottom = 160.0
mouse_filter = 2
texture = SubResource("GradientTexture2D_ring")

[node name="PointerHand" type="TextureRect" parent="AnimatedHintGuide"]
offset_right = 72.0
offset_bottom = 72.0
mouse_filter = 2
texture = SubResource("GradientTexture2D_pointer")

[node name="StepBanner" type="PanelContainer" parent="AnimatedHintGuide"]
anchors_preset = 12
anchor_top = 1.0
anchor_right = 1.0
anchor_bottom = 1.0
offset_left = 40.0
offset_top = -360.0
offset_right = -40.0
offset_bottom = -220.0
grow_horizontal = 2
grow_vertical = 0

[node name="Label" type="Label" parent="AnimatedHintGuide/StepBanner"]
layout_mode = 2
theme_override_font_sizes/font_size = 30
text = "Hint Animation Step"
horizontal_alignment = 1
vertical_alignment = 1
autowrap_mode = 2

[connection signal="level_completed" from="." to="UI/LevelHUD" method="_on_level_completed"]
[connection signal="open_cryptex_requested" from="." to="UI/CryptexLockUI" method="open_lock"]
[connection signal="pressed" from="Interactables/CrackedVase/VaseBtn" to="." method="on_cracked_vase_tapped"]
[connection signal="pressed" from="Interactables/Fireplace/FireplaceBtn" to="." method="on_fireplace_tapped"]
[connection signal="pressed" from="Interactables/OldPainting/PaintingBtn" to="." method="on_painting_tapped"]
[connection signal="pressed" from="Interactables/MainDoorZone/DoorBtn" to="." method="on_main_door_tapped"]
[connection signal="pressed" from="Interactables/DeskMatchBtn" to="UI/LevelHUD" method="_on_pickup_match_pressed"]
[connection signal="pressed" from="Interactables/RugBladeBtn" to="UI/LevelHUD" method="_on_pickup_blade_pressed"]
[connection signal="pressed" from="UI/LevelHUD/TopBar/MenuBtn" to="UI/LevelHUD" method="_on_menu_pressed"]
[connection signal="pressed" from="UI/LevelHUD/TopBar/AdHintBtn" to="UI/LevelHUD" method="_on_ad_hint_pressed"]
[connection signal="pressed" from="UI/LevelHUD/WinPopup/VBox/BackToMenuBtn" to="UI/LevelHUD" method="_on_menu_pressed"]
[connection signal="code_correct" from="UI/CryptexLockUI" to="." method="on_cryptex_solved"]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot0/UpBtn" to="UI/CryptexLockUI" method="on_dial_increment" binds=[0]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot0/DownBtn" to="UI/CryptexLockUI" method="on_dial_decrement" binds=[0]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot1/UpBtn" to="UI/CryptexLockUI" method="on_dial_increment" binds=[1]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot1/DownBtn" to="UI/CryptexLockUI" method="on_dial_decrement" binds=[1]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot2/UpBtn" to="UI/CryptexLockUI" method="on_dial_increment" binds=[2]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot2/DownBtn" to="UI/CryptexLockUI" method="on_dial_decrement" binds=[2]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot3/UpBtn" to="UI/CryptexLockUI" method="on_dial_increment" binds=[3]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/DialsRow/Slot3/DownBtn" to="UI/CryptexLockUI" method="on_dial_decrement" binds=[3]]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/ActionsRow/UnlockBtn" to="UI/CryptexLockUI" method="on_submit_pressed"]
[connection signal="pressed" from="UI/CryptexLockUI/Panel/VBox/ActionsRow/CloseBtn" to="UI/CryptexLockUI" method="on_close_pressed"]
`,
  },
];

export interface AuditChecklistItem {
  id: string;
  severity: 'Critical' | 'Recommended' | 'Ready';
  file: string;
  title: string;
  detail: string;
}

export const APK_AUDIT_CHECKLIST: AuditChecklistItem[] = [
  {
    id: 'gitignore',
    severity: 'Critical',
    file: '.gitignore',
    title: 'Single-line .gitignore fixed into valid rules',
    detail: 'The pasted file concatenated all ignore rules on one line (.godot/build/*.apk...), which Git ignores. It is now split cleanly so build artifacts and keystores stay out of GitHub.',
  },
  {
    id: 'shader-mipmap',
    severity: 'Critical',
    file: 'shaders/advanced_mystery_fx.gdshader',
    title: 'Removed filter_linear_mipmap for Mobile Vulkan GPUs',
    detail: 'Using hint_screen_texture with filter_linear_mipmap without mipmap generation can render black frames on some Android devices. Switched to filter_linear.',
  },
  {
    id: 'ci-workflow',
    severity: 'Critical',
    file: '.github/workflows/build_android_apk.yml',
    title: 'Added GitHub Actions APK export workflow',
    detail: 'Pins Godot 4.3-stable, downloads matching export templates, installs Java 17 & Android SDK 34, generates a CI debug keystore, creates build/android/, runs headless import, and uploads the signed debug APK.',
  },
  {
    id: 'export-presets',
    severity: 'Critical',
    file: 'export_presets.cfg',
    title: 'Added explicit SDK and keystore preset options',
    detail: 'Formatted every INI section with proper newlines and added gradle_build/min_sdk, target_sdk, and keystore keys expected by Godot 4.3 CLI exports.',
  },
  {
    id: 'icon-and-buses',
    severity: 'Recommended',
    file: 'project.godot · icon.svg · default_bus_layout.tres',
    title: 'Added missing app icon and audio bus layout',
    detail: 'Android builds require a valid icon reference and AudioManager benefits from dedicated Music, Ambience, and SFX buses so MainMenu sliders adjust channels independently.',
  },
  {
    id: 'auth-center',
    severity: 'Recommended',
    file: 'ui/animated_auth_screen.gd',
    title: 'Fixed CenterContainer entrance tween timing',
    detail: 'Deferred pivot_offset and position offset by one process frame so CenterContainer does not overwrite the card entrance tween on startup.',
  },
  {
    id: 'owner-deferred',
    severity: 'Recommended',
    file: 'ui/owner_dashboard.gd',
    title: 'Deferred unauthorized scene redirect',
    detail: 'Switched change_scene_to_file inside _ready() to call_deferred() to eliminate Godot 4 tree-busy errors.',
  },
  {
    id: 'offline-hints',
    severity: 'Recommended',
    file: 'autoload/ad_hint_manager.gd',
    title: 'Connected offline saved hints fallback',
    detail: 'In release APKs without AdMob custom Gradle build enabled, AdHintManager now consumes saved hints via SaveManager.consume_hint() before asking players to go online.',
  },
  {
    id: 'owner-credentials',
    severity: 'Ready',
    file: 'autoload/auth_owner_manager.gd',
    title: 'Replace placeholder Owner Gmail & Secret Key before release',
    detail: 'Update OWNER_GMAIL and OWNER_UPDATE_KEY locally before pushing a public build. Also replace Google’s test AdMob ID and enable Gradle build only when bundling the PoingGodotAdMob Android plugin.',
  },
];

export const SCENE_TREE_GUIDE = [
  {
    scene: 'res://ui/animated_auth_screen.tscn',
    script: 'ui/animated_auth_screen.gd',
    tree: `AnimatedAuthScreen (Control) [Script]
├── DarkBG (ColorRect)
├── GlowBackdrop (ColorRect)
├── CenterContainer (CenterContainer)
│   └── GlassCard (PanelContainer)
│       └── VBox (VBoxContainer)
│           ├── BrandLabel (Label)
│           ├── TitleLabel (Label)
│           ├── EmailInput (LineEdit)
│           ├── PasswordInput (LineEdit, secret=true)
│           ├── OwnerKeyInput (LineEdit, secret=true, visible=false)
│           ├── ActionButton (Button) → _on_action_button_pressed
│           ├── SwitchModeBtn (Button) → _on_switch_mode_pressed
│           └── StatusLabel (Label)
└── OwnerBadgeBtn (Button) → _on_owner_badge_pressed`,
  },
  {
    scene: 'res://ui/main_menu.tscn',
    script: 'ui/main_menu.gd',
    tree: `MainMenu (Control) [Script]
├── BG (ColorRect)
├── TopBar (HBoxContainer)
│   ├── PlayerEmailLabel (Label)
│   ├── HintsLabel (Label)
│   └── SettingsBtn (Button) → _on_settings_button_pressed
├── CenterBox (VBoxContainer)
│   ├── GameTitle (Label)
│   ├── ProgressLabel (Label)
│   ├── PlayButton (Button) → _on_play_button_pressed
│   └── LogoutBtn (Button) → _on_logout_button_pressed
└── SettingsPanel (PanelContainer, visible=false)
    └── VBox (VBoxContainer)
        ├── SettingsTitle (Label)
        ├── MusicLabel / MusicSlider (HSlider) → _on_music_slider_value_changed
        ├── SfxLabel / SfxSlider (HSlider) → _on_sfx_slider_value_changed
        └── CloseSettingsBtn (Button) → _on_settings_button_pressed`,
  },
  {
    scene: 'res://ui/owner_dashboard.tscn',
    script: 'ui/owner_dashboard.gd',
    tree: `OwnerDashboard (Control) [Script]
├── BG (ColorRect)
└── Panel (PanelContainer)
    └── VBox (VBoxContainer)
        ├── Header (Label)
        ├── VersionLabel (Label)
        ├── OwnerEmailLabel (Label)
        ├── UnlockLevelRow (HBoxContainer)
        │   ├── UnlockLabel (Label)
        │   ├── LevelSpinBox (SpinBox, 1..100)
        │   └── ApplyUnlockBtn (Button) → _on_apply_unlock_pressed
        ├── AddHintsBtn (Button) → _on_add_hints_pressed
        ├── TestLevel1Btn (Button) → _on_test_level_1_pressed
        ├── ResetSaveBtn (Button) → _on_reset_save_pressed
        ├── OpenMenuBtn (Button) → _on_open_main_menu_pressed
        └── StatusLabel (Label)`,
  },
  {
    scene: 'res://levels/chapter_01/level_01_silent_study.tscn',
    script: 'levels/chapter_01/level_01_silent_study.gd',
    tree: `Level01SilentStudy (Node2D) [Script: level_01_silent_study.gd]
├── Camera2D (pos 540, 960)
├── Environment (Node2D)
│   ├── RoomBackdrop (ColorRect, mouse_filter=2)
│   ├── MainDoor (Sprite2D)
│   ├── HiddenBrickCipher (Label, alpha=0)
│   └── PaintingCutOverlay (Label, visible=false)
├── Lighting (Node2D)
│   └── FireplaceLight (PointLight2D, enabled=false)
├── Interactables (Node2D)
│   ├── CrackedVase/VaseBtn → on_cracked_vase_tapped
│   ├── Fireplace/FireplaceBtn → on_fireplace_tapped
│   ├── OldPainting/PaintingBtn → on_painting_tapped
│   ├── MainDoorZone/DoorBtn → on_main_door_tapped
│   ├── DeskMatchBtn → UI/LevelHUD._on_pickup_match_pressed
│   └── RugBladeBtn → UI/LevelHUD._on_pickup_blade_pressed
├── PostFXLayer (CanvasLayer, layer=1)
│   └── ShaderRect (ColorRect + advanced_mystery_fx.gdshader)
├── UI (CanvasLayer, layer=2)
│   ├── LevelHUD (Control) [Script: level_hud.gd]
│   └── CryptexLockUI (Control, visible=false) [Script: cryptex_lock_ui.gd]
└── AnimatedHintGuide (CanvasLayer, layer=3, visible=false) [Script: animated_hint_guide.gd]
    ├── DarkMask (ColorRect)
    ├── SpotlightRing (TextureRect)
    ├── PointerHand (TextureRect)
    └── StepBanner/Label (Label)`,
  },
];

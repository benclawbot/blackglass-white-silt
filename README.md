# BLACKGLASS: White Silt

[![White Silt: the quarry approach at the opening of the game](docs/white-silt.jpg)](https://blackglass-white-silt.benclawbot.chatgpt.site/)

[Play White Silt](https://blackglass-white-silt.benclawbot.chatgpt.site/) · [Run locally](#run-locally) · [Credits](#credits)

An original WebGL 2 first-person game prototype. A recovery crew is stranded in
an abandoned winter quarry. Reconnect the basin relay, restore the shelter
breaker, then ride the lift out.

- Three sections, five finite encounters, and 15 opponents.
- No walk-only victory; the breaker has to be held and the lift route cleared.
- In-session checkpoints after the relay and shelter.
- Desktop: WASD, mouse, E to interact, Escape to pause.
- Touch: left stick, drag the world to look, or hold and drag FIRE to aim while
  firing. Hold the contextual interaction key at the breaker.
- Not a remake. No footage, characters, assets or code from Call of Duty are in
  this game.

## Run locally

From the repository root, serve the static game with Python 3:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [localhost:8080](http://127.0.0.1:8080/) in a WebGL 2 browser. No build step, package install or API key is required. All runtime assets and the Three.js modules are in `dist/`. Opening the HTML directly from disk will not serve its ES modules.

## Verification

Run the regression suite from the root with Node.js 24:

```sh
node --test tests/*.mjs
```

The suite covers mission progression, input, rendering budgets, scene details and audio. The banner shows the game’s title scene rendered with OpenGL ES. Neither this render nor the tests measure phone performance.

## Credits
Three.js is bundled under the MIT License; see `dist/vendor/THREE-LICENSE.txt`.
Terrain textures and environment resources are listed in
`dist/assets/terrain/CREDITS.md`. Original sound design incorporates CC0 field recordings of winter footsteps, wind, cloth, breath, metalwork, the lift and fan. See [audio credits](dist/assets/sfx/CREDITS.txt). Other model provenance is recorded in the terrain credits.

## Development notes

<details>
<summary>Earlier builds (V4–V12)</summary>

## Checkpoint V4

Original scene art and sound work: geometry-aware lamp spill, material wear, CC0 photogrammetry terrain, directional sound, planted gait and costume detail. Added frame-time resolution scaling and smoother actor crossings. Verified with 51 automated checks and desktop/portrait native test renders. Target-device performance and visual parity with the reference remain unverified. Owner-only preview.

## Checkpoint V5

Refined walk animation, planted-foot contact, wardrobe silhouettes, pipe wear, cable dressing, lift and pump-house details. The renderer keeps the existing material batches and draw call budget. Earlier checkpoints remain available.

## Checkpoint V6

Terrain-following spindrift and spatial lighting tie the foreground, cast and
practical lights to the outdoor scene. The reduced-motion setting disables
the new drifting snow. Earlier checkpoints remain available.
The quarry has more varied structures, cut-rock benches, and less regular
snow and slush along the road, without changing the playable route.

## Checkpoint V7

Slower and more coordinated head, body and foot turns; better planted turns
and stops. Timber sits into the rendered slope, with more varied winter
silhouettes and softer joins to the snow. Frost and wet sediment break up
the reflected water's edge. The route and game controls are unchanged.

## Checkpoint V8

Reworked the pump house with a worn apron and drain, louvred ends, markings,
gutters and braced canopies. The heater, work light and breaker lamp now
light different surfaces and cast distinct shadows. No route, input or
mission changes. The previous private checkpoints remain recoverable.

## Checkpoint V9

New original first-person prop art: a slimmer matte silhouette, exposed
edge wear and a low-profile dark inset replace the bright dial. Clothing,
faces and goggles have more contrast and grounded contact detail. Distant
ridges and trees separate into layers, with softer frost near the road.
The underlying route, interactions, inputs and reduced-motion option remain.

## Checkpoint V10

Continuous smoke columns attach to their vents and curl with the wind;
spindrift follows banks. Uneven damp aggregate and thaw break up the road.
A tapered silhouette and a lower portrait framing free up the lower
right of the phone view. Route, controls and gameplay are unchanged.

## Checkpoint V11

The first-person window now has transparent glass and a taller open frame,
without changing the camera or controls. Ambient wind quiets inside the pump
house, and the directional fan and wall filters make the doorway sound
different from the outdoor route. No new audio downloads.

## Checkpoint V12 — mobile rendering phase 1

- The original scene's sky and surroundings provide prefiltered environment
  light and reflected highlights. This is a local generated asset; see
  `dist/assets/terrain/CREDITS.md`. Existing fog, contact shading, weather,
  interactions and mission remain.
- Open Graphics before starting or from Pause. **Auto** scales the render
  buffer under sustained load, leaving simulation and input running. At
  larger performance drops it also drops extra sky reflections and the
  optional key shadow. **Low** uses approximate sky and baked shadows at
  70% of device scale, capped at 0.86× / 0.7 MP on touch. **Medium** keeps
  sky reflections and baked shadows at 90%, capped at 1.2× / 1.4 MP on touch.
  **High** keeps sky reflections and may enable one cached 1024² key shadow
  at up to 1.6× / 2.1 MP on touch. These are caps, not guaranteed sizes.
- **FPS OFF / ON** enables in-game frame statistics. F3 toggles it on desktop.
  Exposure and display preferences stay in this browser. GPU memory is not
  available to the in-game meter. The pressure governor does not read device
  temperature. The software timing checks do not guarantee handset FPS.
- No SSAO or added fullscreen effects in this phase.

</details>

## Checkpoint V13 — redesigned foreground art

A visibly slimmer original exterior, rounded clear window, recessed surfaces,
wear and continuous glove contact. Foreground draw count is unchanged and
mesh triangles drop from 22,622 to 11,496 at the matched pose. The mission,
controls, animation timing, and quality settings are unchanged. This is
fictional non-functional game artwork.

## Checkpoint V14 — lighter character art

The four characters now render at about 10.6k–11.9k triangles each,
including contact, down from 15.8k–17.7k. Refined silhouettes and re-baked
contact shading keep clothing readable close up. Same animation, touch
controls, route and mission. No new third-party art.

## Checkpoint V15 — mobile HUD

Phase and distance share the objective line. Radio captions clear after a
brief display; mission instructions remain readable. Health and ammo sit
together away from the first-person model, and the higher-contrast
crosshair keeps the same center. Existing touch controls and graphics
settings remain; portrait, landscape and safe-area layouts are tested.

## Checkpoint V16 — optional mobile edge smoothing

On compatible touch browsers, eligible graphics presets soften thin
high-contrast edges only when both frame cadence and available GPU time
show sustained headroom. Low, desktop, pause, incompatible and overloaded
devices keep the original rendering path. The debug overlay shows AA
only when the pass is active. A single bounded temporary buffer is
released when the filter switches off. No SSAO, MSAA or gameplay changes.

## Checkpoint V17 — launch readiness

Begin Mission now waits for all ten base terrain textures and the first
successful scene draw. The title counts actual image loads, not estimated
download time. Three optional outcrop files (1,084,550 bytes) load afterward
and never block launch. A missing engine or terrain file gives a retry
message. No new assets, controls or changes to mission logic.

Repeat visits use the browser's HTTP cache with server ETag revalidation.
There is no offline shell, permanent asset cache or service worker. Online
access is still required and the browser can evict cached resources.
Run `node --test tests/*.mjs` for the full offline regression suite.

## Checkpoint V18 — touch look sensitivity

Use **Touch look** on the title screen or in Pause to adjust how far a
finger drag turns the view. The range is 0.6×–1.6× in 0.1× steps; 1.0×
keeps the original response. This setting stays in the current browser,
separate from graphics preferences. If saving is blocked, it still works
until reload. Mouse, pen, movement speed and mission flow are unchanged.

## Checkpoint V19 — Ten branching sectors

The level selector adds ten original, connected industrial layouts. Each has
three local recovery or infrastructure tasks and its own exit and concluding
dispatch. Route choices reconnect around the middle of the map instead of
forcing one corridor. The next sector opens from the completion screen; you
can also select any sector from the title screen. Choose a level and press
**Load**, then **Begin Mission**.

Dead Air · Flood Mark · Kiln Row · Glass Works · Last Freight · Spin Down ·
Black Ice · Missing Names · Cage Nine · First Light.

The ten sectors focus on exploration and objectives, not new combat encounters.
**Original Field Record** remains available separately. On touch, use the left
stick to walk, drag to look, and hold the contextual button near each station.
The original record adds two optional detours. Its character entrances are
staged behind visible scene geometry to avoid abruptly appearing in frame.

The route tests exercise each complete sector twice with simulated touch
input, once taking alternate branches. They do not measure physical-device
FPS, heat or battery use.

## Checkpoint V19.1 — In-level menu

**Pause** now responds on touch-down, including when another finger is on the
joystick. The pause screen offers the level selector in both the Original
Field Record and all recovery sectors. **Main Menu** keeps the current run
available under **Resume** until a different level is loaded or the player
restarts. On desktop, press Escape or P; releasing pointer lock pauses too.
## Checkpoint V20 — Different places and missions

The ten branching layouts now have ten purpose-built settings: radio forest,
flooded utility tunnel, furnace yard, greenhouse, container port, wind farm,
aurora ice field, records archive, mine lift and dawn beacon station. Their
geometry, skyline, materials, practical lighting and ambience change with the
setting. They still use the bundled terrain resources and local sound bank.

Each sector also changes what the player does. Examples include racing between
flood markers, holding and releasing heat controls within a band, lining up a
reflection with the camera, shuttling cargo, and finding a missing badge from
the shift register. Timed tasks have recovery or assist paths, and the final
level offers two endings. These are recovery missions, not new combat stages.

On mobile, the renderer skips terrain strips and individual immutable scenery
instances only when their padded bounds are outside the camera view. Reflections
and shadow passes retain complete geometry. Resolution policy, materials and
scene detail are unchanged by the optimization. Paused and result screens
keep one drawn frame until the view needs refreshing, rather than redrawing
continuously. In 80 phone-sized software comparisons across the ten sectors,
optimized frames matched pixel for pixel while submitting 65% fewer triangles
on average. This does not establish frame rate on a physical phone.

### The lower shift: ten mission rules

On a phone, move with the left stick, drag to look and use the contextual control in a lit ring. On desktop use WASD, mouse look and **E**. The arrow suggests a route; choosing a different available ring is allowed where noted.

| Sector | What you actually do |
| --- | --- |
| Dead Air | Choose either aerial first. Power both before linking Dispatch. |
| Flood Mark | Prime the inlet and run through two gates. Timeout? Recharge at the previous gate for ten more seconds per retry, retaining earlier progress. |
| Kiln Row | Release the heat control between 50 and 85%. After two misses on a furnace, simply hold for automatic release. Reach the shelter. |
| Glass Works | Stand inside each mirror ring; drag to align with the signal and keep it in range for just over a second. Call the medics. |
| Last Freight | Carry one crate at a time. Walk through either supply ring, unload at the car, and return for the second crate. |
| Spin Down | Tap on NOW to catch each rotor pulse. Holding for four seconds also works. |
| Black Ice | Stop moving for 2½ seconds in any two survey rings. Moving too far restarts the current reading. |
| Missing Names | Compare badge numbers and file the report at the correct desk. The missing worker can change between runs; an incorrect report can be corrected. |
| Cage Nine | Summon the lift. Wait for the 40-second countdown at the upper gate or visit the western fast winch to bring it up early. |
| First Light | Any two beacons open the central hub. Light all three before entering the hub for the dawn ending. |

The exit is the final destination in each sector. The timer advances only during game simulation, not while paused.
## Checkpoint V21 — Detail pass on sectors 02–10

The nine later sectors now have individual close-up construction kits, worn
finishes and district-specific station signage. Practical lights are baked into
the existing ground mask; outdoor skylines use a small angular profile. The
opener, paths, mission state and mobile quality presets are unchanged. New
detail uses existing material batches and no new external downloads.

## Checkpoint V22 — First-person presentation

- **Field Cam** keeps a steady framing. **Bodycam** adds adjustable floating
  viewmodel motion. On desktop it can add a subtle lens effect in a bounded
  pass; phones use the lighter vignette, not another fullscreen GPU pass.
- Hold **Q** or right mouse on desktop, or tap **FOCUS** on touch. Focus eases
  into a narrower view. The center ray, actor rules, cooldown, collision,
  objective timing, checkpoint and level progression remain unchanged.
- Viewmodel motion uses independent, damped layers. Render-only impulses
  respond to the fictional tool, damage and movement without moving the
  logical aim. Reduced motion skips camera impulses and lens distortion.
- The existing ACES, procedural materials, lighting and surface effects remain.
  Surface cues and short practical flash lighting add feedback without a
  new physics world or external asset downloads.

## Checkpoint V23 — Optional chest-cam capture

Pause, choose **Bodycam**, and resume. **Camera FX** controls the strength; **Bodycam
float** tunes the turn pocket. **REC ON/OFF** toggles the recording-style overlay
and does not start a video recording. Press **Q** or tap **Focus** to narrow
the view. **Field Cam** retains the original camera, clean presentation and mix.

- Bodycam has a lower render-only mount with travel-synced step pulses, breath
  and damage heartbeat. No changes to the hit ray, missions, navigation, AI or maps.
- Desktop Full uses one framebuffer copy and one optional pass for aspect-correct
  barrel distortion, edge softness, colour fringing, sensor noise, practical
  flare, damp-lens marks and pan smear. The scene's ACES look is not applied twice.
  Exposure and white balance ease toward scene-driven light estimates; no frame
  readback. Brief low-bitrate effects do not freeze gameplay.
- Full can step down to Economy or Lite if the framebuffer exceeds the budget,
  GPU lens overhead exceeds 5% repeatedly where timing is supported, or cadence
  suffers. Mobile and Low skip the optical pass and use the lighter framing and
  vignette. Reduced Motion bypasses Bodycam presentation, including sensor
  effects and microphone processing. Title and Pause do not run the lens.
- Bodycam mic uses the bundled bank with filtering, soft saturation, transient
  ducking and shared foot plants. No additional ambient loops or downloads.
- Verification: `node --test tests/*.mjs`. In desktop Chrome use **F3**,
  then compare the same location and quality setting in Field Cam and Bodycam.
  Use **FPS ON** in the settings on touch. In a 1080p software WebGL run with
  Full forced for a matched comparison, median frame time was 118.6 ms Field
  Cam and 134.2 ms Bodycam (13% above the baseline). This does not meet the
  5% target with Full forced; hardware 1080p and physical mobile FPS are unverified.

## Checkpoint V24 — Fit Focus to the actual window

Tap **Focus**, or hold **Q** / right mouse. The clear window now moves to the
center of the frame over roughly a quarter of a second, eases back on release,
and scales by viewport aspect. The near end of the cosmetic foreground model
moves below the center line instead of covering the view. The same spring drives
the foreground, world zoom and fade of the outer reticle marks. Reduced Motion
switches directly. No change to aim, hit detection, mission rules or render passes.

## Checkpoint V25 — Solo Bodycam pass

White Silt remains a single-player browser campaign. No matchmaking, backend
or networked play was added. Missions, checkpoints, input and hit logic are
unchanged.

- The original fictional foreground prop has a narrower profile, visible
  exterior details, and attached hand poses. Its existing recharge timer
  now drives an on-screen animation; Focus still eases into the window.
- Bodycam on supported touch browsers now bends the image in a lightweight
  optical pass. Auto quality can fall back under sustained frame pressure,
  and Low and Reduced Motion do not run it. Use **FPS ON** to check on-device.
- Pause, choose **BODYCAM** and toggle **HUD: MINIMAL** for less on-screen
  chrome. Pause, interaction, captions, critical feedback and touch controls
  remain available. Field Cam keeps its standard HUD.
- Scene dressing, character transitions and room-sensitive sound build on the
  existing levels and assets. No reference game assets were copied.

Verification: `node --test tests/*.mjs`. Actual mobile hardware frame rates
aren’t claimed by the software rendering checks.

## V26 — Solo release quality pass

The [reusable release prompt](docs/AAA-QUALITY-LOOP.md) records how the
current game is audited, implemented, and compared against the previous
build. This release remains single-player.

- Archive cabinetry, landmarks and worn floors have original finishes.
  Kiln and freight surfaces and lighting read more clearly; mobile can
  skip more geometry outside its view.
- Crew silhouettes are easier to tell apart; movement settles through
  the face, shoulders and hands rather than snapping the whole rig.
- Shorter mission guidance follows the route you choose. Timed objectives
  and retry rules behave consistently across tested refresh rates.
- Phone menus are easier to reach, the campaign records completed sectors
  locally, and a launch or audio interruption no longer requires guessing
  what went wrong.
- The 599,960-byte audio bank is outside the blocking module chain and
  warms asynchronously when sound is wanted. Audio remains local to the
  game's own hosted assets.

The portrait and landscape browser checks use software WebGL. They do
not establish frame rates on physical Android hardware.

## V27 — Sector detail and solo field log

[Read the V27 build brief](docs/V27-BUILD-BRIEF.md). The campaign is still
single-player; existing mission and hit rules are unchanged.

- Authored site equipment and signs give the sectors more distinct identities.
- The **Field Log** shows the route already walked and station milestones
  in the pause and debrief menus, without adding a live overlay.
- Cloth moves with its joints, foot contact is more legible, and characters
  settle into less uniform poses after movement.
- Sector ambience and task cues are more distinct. Pause and mute preserve
  loop position, and the room tone does not restart at the same seam.
- Mobile rendering skips more offscreen work when shadows are already
  prepared. Adaptive changes avoid redundant buffer allocation, and the
  puddle stops submitting a reflected scene under sustained frame pressure
  or on Low. Invalid optional artwork stays out of the renderer.

Verification uses regression tests, paired software WebGL scenes and
phone-sized Chromium checks, not physical Android FPS measurements.

## V28 — Mission briefings and graphics recovery

[Build brief](docs/V28-BUILD-BRIEF.md). White Silt remains a solo game;
mission and hit rules are unchanged.

- Selecting another level previews its own rendered location and a concise
  briefing before Load. The Bodycam overlay identifies the actual sector.
- The wash has posted inspection sheets and warning plates, with more
  overhead structure in the Pump Hall, Freight and other interiors.
- Crew silhouettes and settle poses distinguish their loads. Long cues stay
  in the world as you turn; air sounds respond to actual room openings.
- Puddle reflections use a smaller rendered region and cull eligible unseen
  detail. If WebGL can restore, the game redraws successfully before handing
  the interrupted run back in Pause. Reload remains a fallback.

Browser and rendering checks use software WebGL. Physical Android frame rate
has not been measured.

## V29 — Read the room, keep your place

[Build brief](docs/V29-BUILD-BRIEF.md). White Silt remains a solo game;
sector layouts, routes and mission rules are unchanged.

- All ten campaign sectors have their own station hardware and enamel
  identification. The in-world strip now reads **Active**, **Open**,
  **Done**, or **Locked**; the floor inlay reinforces the station state.
- The action cue reflects an availability change even when its percent
  and text stay the same. Recovery and navigation preserve a parked
  run instead of treating it as a new one.
- Crew pouch, strap and boot seams stay closed during movement. The
  room mix rejoins the game without replaying a stale audio cue.
- Mobile rendering can omit room detail that is fully behind a solid
  wall. The verification compares submitted geometry and fixed software
  frames; it does not establish FPS on physical Android hardware.

## V30: Distinct horizons and a clearer return

[Build brief](docs/V30-BUILD-BRIEF.md). White Silt remains a solo game.
Layouts, timing, and mission rules are unchanged.

- The coast, wind farm, reservoir and furnace yard now have distinct
  skyline layers. The baked scenery uses the same sky pass.
- The campaign directory shows cleared sectors and previews unfinished ones
  without discarding a paused run. Field Record keeps the latest relevant
  radio line in its pause log.
- Crew gaze and stance transitions are smoother, and campaign audio gives
  important cues room in the mix.
- If desktop Bodycam cannot run its full lens pass, it eases to the lighter
  framing. Reduced-motion and Field Cam behavior are unchanged.
- Hidden views avoid unnecessary rendering. Browser and render checks use
  software; this is not a physical Android FPS measurement.

## V31: The route at a glance, the terrain up close

[Build brief](docs/V31-BUILD-BRIEF.md). White Silt remains solo. Mission
rules, routes, level collision and the V30 skyline art are retained.

- Open the Field Log to inspect a larger route map, the recent path and
  explicit station states without advancing the mission. Retry labels
  now distinguish a checkpoint from a fresh start.
- Near-field ice, lighthouse coatings and wind farm fixtures have
  distinct material and silhouette detail. Crew wear reads more clearly
  against the light.
- Cold launch can recover from a temporary graphics interruption without
  downloading the same scene again. Controls open only after a successful
  fresh frame. Reload is still available if recovery cannot complete.
- Audio returns at the prior room position after a pause. Quick retries
  fade a closing sound instead of cutting the waveform at the boundary.
- The quarry's lighting bake avoids unnecessary staging while retaining
  the same atlas data. Software checks do not establish Android FPS.

## V32: Weather and wayfinding that fit each sector

[Build brief](docs/V32-BUILD-BRIEF.md). White Silt remains solo; routes,
mission rules, collision and controls are retained.

- Glass Works, Last Freight, and Relay have more distinctive physical
  detail where the player approaches the equipment. No new external art.
- Frost, ash and dust read as properties of the ground, rather than its
  distance from the original quarry centerline. Coastal and open-sector
  gusts stay near the route; sheltered rooms have no ground-level gusts.
- Changing the operating system's reduced-motion preference during play
  clears moving particles and freezes the current animated pose without
  resetting the run. World motion rejoins without an orientation jump.
- The map and live station readout agree on the signed destination.
  Worker gestures look more intentional, and timing chimes are clearer
  without raising their volume.
- The Wash skips fully hidden masonry and avoids drawing a mirror when its
  puddle is fully outside the frame. Matched software rendering and input
  tests do not establish physical phone FPS.

## V33: Cage Nine comes to life

[Build brief](docs/V33-BUILD-BRIEF.md). White Silt remains solo. Objective
timings, checkpoint rules, gate logic and walkable layout are unchanged.

- Cage Nine has a recessed wheel, paired cable lines and a more legible
  suspended carriage. Its lower bell and the hoist sound follow the
  existing call, travel and arrival rather than a generic room cue.
- Pausing releases captured touches. Rotation drops stale gesture
  coordinates, not keyboard state, and a new touch after Resume still
  works. An interrupted contact no longer commits a buffered tap.
- Compact controls and station timing are easier to read and use at
  short screen heights. Focused station actions support ordinary keyboard
  activation as well as the existing control.
- Crew steps and pivots are smoother during repeated pacing. The renderer
  leaves less unused construction data in memory and retains the buffers
  it needs after graphics recovery.
- Software rendering and input verification do not measure Android FPS.

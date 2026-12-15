# V31: Close-range detail and a reliable return

Baseline: public V30, 335 checks, the solo WebGL2 build. Keep the V30
skylines, phase rules, controls and level geometry used by the simulation.

- **Close-range art.** The new distant silhouettes made the repeating
  ice columns and walls, the patchy lighthouse coating and the empty wind
  farm foreground more obvious. Give all three coherent local materials
  and structure. Match start, station and close poses. Preserve collision,
  affordances, and the mobile rendering budget.
- **Roadbook clarity.** On a narrow screen, the current small route map is
  not reliably legible. Give it a full inspection view without advancing
  the simulation or discarding the menu. Distinguish a fresh retry from a
  checkpoint, preserve honest completion and timing, and verify keyboard
  focus as well as finger navigation and reasonable text contrast.
- **Early recovery.** A recoverable graphics interruption during terrain
  loading or the first scene frame presently leaves Reload as the only
  option. Pause the startup gate, retain the current assets and progress,
  require a successful visible frame after restore, and keep Reload as
  a user choice. Check overlapping restore/loss cycles and real asset
  errors. Do not open a failed scene or auto-start play.
- **Living scenes.** Inspect crew readability in backlight and the last
  instant of a turn or stop, and check what the mix does through a retry
  or change of nearby machinery. Improve repeatable issues in original
  animation and sound without changing timings or gameplay rules.
- **Cost and acceptance.** Find repeatable first-frame or high-motion
  work that can be removed without changing visual output. Use fixed
  mobile and desktop software poses, the full suite, all 11 openings,
  and safe recovery. Do not claim physical Android performance without
  measuring it. Verify the existing public Site and GitHub after a fully
  green release; start the next pass from what those checks reveal.

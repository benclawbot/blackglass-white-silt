# V29: Make the job, the room and the crew read together

Baseline: public V28 (300 checks), solo WebGL2. Retest against both
portrait touch and desktop without assuming software speed is phone speed.

1. **Give stations a job-specific silhouette.** V28 inspection showed the
   same suspended dark cube at the first interaction in otherwise distinct
   sectors. Design original, sector-specific fixtures with legible local
   accents. Keep all station anchors, clearance, interaction rules and
   presentation budgets. Compare fixed native frames in all ten sectors.
2. **Keep the UI synchronized with the world.** Audit briefings, pause and
   recovery at different sizes and when switching input methods. Preserve
   in-progress runs when cancelling a preview. Check the action cue across
   a changing availability window while its label and percent are static.
   Keep captions distinct from navigation even against snowy backgrounds.
3. **Inspect visible seams and motion.** Look at back and oblique angles
   during different poses; close the waist pouch seam without new draws.
   Verify changes at gameplay distance as well as in isolation.
4. **Stabilize sound across interruptions.** Verify native WebAudio across
   a short focus change and a longer suspension. Avoid an audible burst
   and duplicate or stale cues on return. Preserve anchored ambience and
   reduced-motion behavior where applicable.
5. **Measure wasted rendering.** Sample quieter rooms and the longest
   sightlines under overlap and reflection pressure. Prefer omitting work
   that is proven outside the composed view; protect real visible surfaces,
   mobile fallbacks, and recovery. Keep each new optimization only if
   correctly reproduced in before/after comparison.
6. **Release only the combined build after verification.** Full regression
   suite, all 11 playable chapters rendered, at least one short touch run
   and one pause/resume path. Check both existing public destinations.
   Retain the constraints: original presentation, solo, no network or
   mission rewrite, no claims of real Android FPS or AAA parity.

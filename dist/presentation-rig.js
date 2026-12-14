// Independent presentation state. Nothing here writes player transforms, changes
// an input vector, or participates in gameplay queries. All angular units are radians.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const finite = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;

function spring() {
  return { value: 0, velocity: 0 };
}

// Exact solution of x'' + 2*w*x' + w*w*(x - target) = 0 for a constant
// target during dt. A missed frame does not destabilize the integrator.
function advance(s, target, w, dt) {
  const error = s.value - target;
  const tangent = s.velocity + w * error;
  const decay = Math.exp(-w * dt);
  s.value = target + (error + tangent * dt) * decay;
  s.velocity = (s.velocity - w * tangent * dt) * decay;
  if (Math.abs(s.value - target) < 1e-8 && Math.abs(s.velocity) < 1e-7) {
    s.value = target;
    s.velocity = 0;
  }
  return s.value;
}

// Render-only pocket of relative motion. The prop settles back after a turn;
// even sustained swipes or a discontinuity in heading cannot ratchet it away.
function carry(value, rate, extent, dt) {
  const blend = -Math.expm1(-7 * dt);
  return clamp(value + (rate * .032 - value) * blend, -extent, extent);
}

// Limit both velocity and displacement: repeated impulses in consecutive
// callbacks must not ratchet a spring past its travel at high refresh rates.
function relax(s, w, dt, limit) {
  advance(s, 0, w, dt);
  if (Math.abs(s.value) > limit) {
    s.value = Math.sign(s.value) * limit;
    if (s.value * s.velocity > 0) s.velocity = 0;
  }
}

function bump(s, value) {
  s.velocity = clamp(s.velocity + value, -2.8, 2.8);
}

/**
 * Reuses one pose object. Add x/y/z and rx/ry/rz to the neutral foreground
 * transform. shakeX/Y are tiny view-local translations; shakeRoll is roll.
 * Apply them only for drawing, never to the simulation or input camera.
 * Pass yawRate/pitchRate in rad/s, lean in [-1,1], gait in [0,1], beat in
 * radians, and optional bodycam deadzone in [0,1]. Focus is a visual blend.
 */
export function createPresentationRig() {
  const pose = { x:0, y:0, z:0, rx:0, ry:0, rz:0, shakeX:0, shakeY:0, shakeRoll:0, focus:0 };
  const focus = spring(), side = spring(), lift = spring(), twist = spring();
  const yaw = spring(), pitch = spring(), roll = spring();
  const push = spring(), bounce = spring(), jolt = spring(), shock = spring();
  const moving = [side, lift, twist, yaw, pitch, roll, push, bounce, jolt, shock];
  let pocketX = 0, pocketY = 0, sign = 1;

  function settle() {
    for (let i = 0; i < moving.length; ++i) {
      moving[i].value = moving[i].velocity = 0;
    }
    pocketX = pocketY = 0;
    sign = 1;
  }
  function reset() {
    settle();
    focus.value = focus.velocity = 0;
    for (const key in pose) pose[key] = 0;
    return pose;
  }
  function impulse(kind, strength = 1) {
    const a = clamp(finite(strength), 0, 1);
    if (!a) return;
    switch (kind) {
      case 'shot':
        bump(push, 1.96 * a);
        bump(jolt, 1.05 * a);
        break;
      case 'blast': case 'damage': case 'impact':
        bump(shock, (kind === 'blast' ? 2.6 : 1.75) * a);
        bump(bounce, -.83 * a);
        break;
      case 'land': case 'jump':
        bump(bounce, (kind === 'land' ? -1.16 : .76) * a);
        bump(jolt, .69 * a);
        break;
      case 'step':
        sign *= -1;
        bump(twist, sign * .42 * a);
        bump(jolt, .29 * a);
        break;
    }
  }

  function update(seconds, input = {}) {
    const dt = clamp(finite(seconds), 0, 1);
    const target = input.focused ? 1 : 0;
    if (input.quiet) {
      settle();
      focus.value = target;
      focus.velocity = 0;
    } else {
      advance(focus, target, target ? 29 : 24, dt);
    }
    const f = pose.focus = clamp(focus.value, 0, 1);
    const loose = 1 - .82 * f;
    const slim = !!input.slim;
    if (!input.quiet) {
      const h = clamp(finite(input.yawRate), -3.5, 3.5);
      const v = clamp(finite(input.pitchRate), -2.8, 2.8);
      const lean = clamp(finite(input.lean), -1, 1);
      const gait = clamp(finite(input.gait), 0, 1);
      const beat = finite(input.beat);
      const stride = Math.sin(beat) * gait;
      const pocket = input.bodycam ? .066 * clamp(finite(input.deadzone, .65), 0, 1) : 0;
      pocketX = carry(pocketX, h, pocket, dt);
      pocketY = carry(pocketY, v, pocket * .72, dt);
      const weight = input.bodycam ? 22 : 32;
      advance(side, -.0037*h - .008*lean + .004*stride - .13*pocketX, weight, dt);
      advance(lift, .0035*v + .008*stride + .15*pocketY, weight, dt);
      advance(yaw, -.014*h - pocketX, weight + 4, dt);
      advance(pitch, -.013*v - pocketY, weight + 4, dt);
      advance(roll, -.027*lean + .0025*h + .005*stride, 20, dt);
      relax(push, 39, dt, .023);
      relax(twist, 28, dt, .012);
      relax(bounce, 25, dt, .023);
      relax(jolt, 42, dt, .021);
      relax(shock, 23, dt, .049);
    }
    const travel = slim ? .79 : 1;
    // Focus is baked into the additive pose, not an edit to camera direction.
    pose.x = side.value * loose * travel - (slim ? .088 : .232) * f;
    pose.y = lift.value * loose + bounce.value + (slim ? .240 : .213) * f;
    pose.z = push.value + .018*f;
    pose.rx = pitch.value * loose + push.value*2.05 + bounce.value*.74 + .018*f;
    pose.ry = yaw.value * loose - .075*f;
    pose.rz = roll.value * loose + twist.value - .018*f;
    pose.shakeX = .046*shock.value + .069*twist.value;
    pose.shakeY = .124*jolt.value - .073*shock.value + .055*bounce.value;
    pose.shakeRoll = .075*shock.value + .167*twist.value - .044*jolt.value;
    return pose;
  }

  return { reset, impulse, update, pose };
}

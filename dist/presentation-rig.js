// Independent presentation state. Nothing here writes player transforms, changes
// an input vector, or participates in gameplay queries. All angular units are radians.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const finite = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;

const TAU = 2 * Math.PI;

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
 * BODYCAM: speed is measured travel/s, harm and strength are normalized.
 * chestY includes the vertical drop, added in world Y so a steep pitch
 * can't push the camera through a wall. chestX/Z and chest rotations are local.
 * All chest* values are already multiplied by strength; don't apply it twice.
 */
export function createPresentationRig() {
  const pose = {
    x:0, y:0, z:0, rx:0, ry:0, rz:0, shakeX:0, shakeY:0, shakeRoll:0, focus:0,
    chestX:0, chestY:0, chestZ:0, chestPitch:0, chestYaw:0, chestRoll:0,
    exertion:0, heartbeat:0, sprint:0
  };
  const focus = spring(), side = spring(), lift = spring(), twist = spring();
  const yaw = spring(), pitch = spring(), roll = spring();
  const push = spring(), bounce = spring(), jolt = spring(), shock = spring();
  const moving = [side, lift, twist, yaw, pitch, roll, push, bounce, jolt, shock];
  let pocketX = 0, pocketY = 0, sign = 1;
  const mountYaw = spring(), mountPitch = spring(), collar = spring();
  const heel = spring(), run = spring();
  let breathPhase = 0, pulsePhase = 0, fatigue = 0, pulse = 0, stepSide = 0;

  function parkChest() {
    mountYaw.value = mountYaw.velocity = mountPitch.value = mountPitch.velocity = 0;
    collar.value = collar.velocity = heel.value = heel.velocity = run.value = run.velocity = 0;
    breathPhase = pulsePhase = fatigue = pulse = stepSide = 0;
    pose.chestX = pose.chestY = pose.chestZ = 0;
    pose.chestPitch = pose.chestYaw = pose.chestRoll = 0;
    pose.exertion = pose.heartbeat = pose.sprint = 0;
  }

  function settle() {
    for (let i = 0; i < moving.length; ++i) {
      moving[i].value = moving[i].velocity = 0;
    }
    parkChest();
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
        if (pulse < .02) pulsePhase = 0;
        pulse = Math.max(pulse, a);
        bump(shock, (kind === 'blast' ? 2.6 : 1.75) * a);
        bump(bounce, -.83 * a);
        break;
      case 'land': case 'jump':
        bump(heel, (kind === 'land' ? -1.45 : .46) * a);
        bump(bounce, (kind === 'land' ? -1.16 : .76) * a);
        bump(jolt, .69 * a);
        break;
      case 'step':
        sign *= -1;
        stepSide = sign;
        bump(heel, -1.18 * a);
        bump(twist, sign * .42 * a);
        bump(jolt, .29 * a);
        break;
    }
  }

  // The mount couples to the same stride, filtered turn and impulse springs
  // as the foreground. The longer breath and pulse clocks only run in play.
  function chest(dt, input, strength, turn, tilt, lean, gait, beat, f) {
    const speed = clamp(finite(input.speed), 0, 8);
    const sprint = input.sprinting === false ? 0 : clamp((speed - 4.18) / 1.04, 0, 1);
    advance(run, sprint, sprint > run.value ? 13 : 9, dt);
    const drive = clamp(run.value, 0, 1);
    const effort = Math.max(sprint, .16 * clamp(speed / 4.2, 0, 1));
    const rate = effort > fatigue ? .9 : .39;
    const change = (effort - fatigue) * -Math.expm1(-rate * dt);
    // Exact integrated breath phase through changes in exertion; the cadence
    // stays smooth on frame hitches and at the end of a sprint.
    breathPhase = (breathPhase + TAU * (.20 * dt + .17 * (effort * dt - change / rate))) % TAU;
    fatigue += change;
    if (fatigue < .0001) fatigue = 0;
    const breath = Math.sin(breathPhase) * (.75 + .25 * Math.cos(breathPhase));
    const inhale = breath * (1 + 1.35 * fatigue);

    // Smooth double beat after an impact, not a persistent camera oscillation.
    const harm = clamp(finite(input.harm), 0, 1);
    if (harm > 0 && pulse === 0) pulsePhase = 0;
    pulse = Math.max(harm, pulse * Math.exp(-1.5 * dt));
    if (pulse < .001) pulse = 0;
    let heart = 0;
    if (pulse > 0) {
      pulsePhase = (pulsePhase + dt * (1.26 + .40 * fatigue)) % 1;
      const a = Math.max(0, 1 - Math.abs(pulsePhase - .086) * 11.5);
      const b = Math.max(0, 1 - Math.abs(pulsePhase - .27) * 9.8);
      heart = pulse * (a * a - .57 * b * b);
    }

    const hold = 1 - .80 * f;
    const motion = strength * hold;
    // Bound lag at the existing deadzone, with a quick catch-up in focus.
    advance(mountYaw, -.17 * pocketX, 25 + f * 10, dt);
    advance(mountPitch, -.15 * pocketY, 26 + f * 10, dt);
    advance(collar, .019 * lean + .003 * turn, 18, dt);
    relax(heel, 24, dt, .027);
    const step = heel.value;
    const stride = Math.sin(beat) * gait;
    const rise = Math.cos(beat) * gait;
    pose.chestX = motion * (stride * (.009 + .005 * drive) + .22 * collar.value + stepSide * step * .16);
    pose.chestY = -.19 * strength + motion * (.006 * inhale + .003 * heart + .009 * rise + step);
    pose.chestZ = motion * (.004 * inhale - .011 * drive + .15 * step);
    pose.chestPitch = motion * (mountPitch.value + .0035 * inhale + .003 * heart +
      .0021 * rise - .007 * drive + .30 * step + .09 * shock.value - .0004 * tilt);
    pose.chestYaw = motion * (mountYaw.value + .0024 * stride + .0008 * inhale);
    pose.chestRoll = motion * (collar.value + .006 * stride + .33 * stepSide * step + .0011 * inhale);
    pose.sprint = strength * drive;
    pose.exertion = strength * fatigue;
    pose.heartbeat = strength * pulse;
    // Slight opposing movement from the very same filtered chest offsets;
    // no second independent clock on the foreground.
    pose.x -= .25 * pose.chestX;
    pose.y += motion * (.002 * inhale - .16 * step + .001 * heart);
    pose.rz -= .22 * pose.chestRoll;
  }

  function update(seconds, input = {}) {
    const dt = clamp(finite(seconds), 0, 1);
    const target = input.focused ? 1 : 0;
    const strength = input.bodycam && !input.quiet ? clamp(finite(input.strength, 1), 0, 1) : 0;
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
      const pocket = strength * .066 * clamp(finite(input.deadzone, .57), 0, 1);
      pocketX = carry(pocketX, h, pocket, dt);
      pocketY = carry(pocketY, v, pocket * .72, dt);
      const weight = 32 - 10 * strength;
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
    // The fitted foreground uses this existing spring as its progress clock.
    // Other consumers still receive the original additive pose by default.
    const optical=input.fitWindow?0:f;
    pose.x = side.value * loose * travel - (slim ? .088 : .232) * optical;
    pose.y = lift.value * loose + bounce.value + (slim ? .240 : .213) * optical;
    pose.z = push.value + .018*optical;
    pose.rx = pitch.value * loose + push.value*2.05 + bounce.value*.74 + .018*optical;
    pose.ry = yaw.value * loose - .075*optical;
    pose.rz = roll.value * loose + twist.value - .018*optical;
    pose.shakeX = .046*shock.value + .069*twist.value;
    pose.shakeY = .124*jolt.value - .073*shock.value + .055*bounce.value;
    pose.shakeRoll = .075*shock.value + .167*twist.value - .044*jolt.value;
    if (strength) {
      chest(dt, input, strength, clamp(finite(input.yawRate), -3.5, 3.5),
        clamp(finite(input.pitchRate), -2.8, 2.8), clamp(finite(input.lean), -1, 1),
        clamp(finite(input.gait), 0, 1), finite(input.beat), f);
    } else if (!input.quiet) parkChest();
    return pose;
  }

  return { reset, impulse, update, pose };
}

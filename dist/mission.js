// WHITE SILT / mission logic. World units are metres; simulation time is in seconds.
// No DOM, renderer, wall clock or random source. Checkpoints replay the same encounter.
const RELAY = {x: 0, z: -14}, BREAKER = {x: 3, z: -40}, LIFT = {x: 0, z: -71.4};
// The cage entrance is at z=-71. Reach its steel threshold, not the road.
const BOARD_RADIUS = 1.45;
const STARTS = [{x: 0, z: 6}, RELAY, {x: 0, z: -40}];
const HOLD = 1.1, RESET = 8, USE_RADIUS = 2.7, DEFEND_RADIUS = 8;
const stats = {
  runner: {hp: 2, speed: 2.8, delay: 2.45, damage: 4},
  guard:  {hp: 3, speed: 2.0, delay: 2.8,  damage: 6},
  heavy:  {hp: 5, speed: 1.5, delay: 3.2,  damage: 8}
};
// Each arrival has a fixed place in the story. There is no respawn timer.
const groups = [
  [[-1.6, -5, 'runner'], [ 2.3, -9, 'guard'],  [-0.6,-13, 'guard']],
  [[ 1.7,-25, 'guard'],  [-2.3,-29, 'runner'], [ 0.3,-35, 'guard']],
  [[-2.4,-49, 'runner'], [ 1.1,-54, 'heavy'],  [ 2.5,-50, 'guard']],
  [[ 2.4,-55, 'guard'],  [-2.2,-58, 'guard'],  [ 0.2,-61, 'runner']],
  [[-2.3,-64, 'runner'], [ 2.2,-67, 'guard'],  [-0.3,-71, 'heavy']]
];
const total = groups.reduce((n,g) => n + g.length, 0);
const dist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const clamp = (v,lo,hi) => Math.max(lo, Math.min(hi,v));

export function createMission(open = null) {
  const s = {};
  let radioTime, held, resetTime, living, chargePaused, halfFov=0.86;
  const free = typeof open === 'function' ? open : () => true;
  function say(line, seconds=4) {
    s.caption = line;
    radioTime = seconds;
  }
  // The pump house has two solid end walls; side portals come directly from
  // the same world data as the opaque panels, so an open yard is never cover.
  const walls = [...(free.entranceWalls || []),[3.42,5.91,-36.96],[3.42,5.91,-43.04]];
  // Initial posed suits (including the heavy coat and raised forearm) have
  // a measured footprint radius <=.76. Keep the whole disc behind both
  // edges of a panel, not just a line from the camera to the actor's feet.
  const radius=.83;
  const portalDepths=[...new Set(walls.map(w=>w[2]))];
  function concealed(p,x,z) {
    for (const [a,b,wall] of walls) {
      const dz=wall-p.z, depth=z-p.z;
      if(dz*depth<=0 || Math.abs(depth)-Math.abs(dz)<radius) continue;
      const lo=Math.min(a,b), hi=Math.max(a,b);
      const at=p.x+(x-p.x)*dz/depth;
      if ((at-lo)*Math.abs(depth)>radius*Math.hypot(lo-p.x,dz)
       && (hi-at)*Math.abs(depth)>radius*Math.hypot(hi-p.x,dz)) return true;
    }
    return false;
  }
  // Only at a story cue. First try the far side of a portal, then the
  // side edges of the live camera. Never appear crouched in the open.
  function entrances(p,direction,crowded,extended=false) {
    const heading=Number.isFinite(p.heading)?p.heading:0;
    const sx=Math.sin(heading),cz=Math.cos(heading),slots=[];
    const start=crowded ? 6.25 : .75;
    function row(z) {
      if (z< -69.85 || z>7.3) return;
      const dz=z-p.z;
      for (const side of [-1,1]) {
        let lo=0,hi=open ? 5.87 : 2.5;
        if (side>0 && Math.abs(z+40)<4.05) hi=2.35;
        if (side<0 && Math.abs(z+14)<1.1) hi=1.25;
        if (side<0 && z< -28.3 && z> -39.7) hi=2.6;
        if (side>0 && z< -57.85 && z> -63.3) hi=2.6;
        for (let j=0;j<6;j++) {
          const x=(lo+hi)*.5, rim=side*(x+.48);
          if(free(rim,z)&&free(rim,z-.36)&&free(rim,z+.36)) lo=x;
          else hi=x;
        }
        // Include the inner and outer marks flanking a wide bay. Checking
        // the walk to the centre also rejects the far side of an island.
        for (const r of [lo,lo-1.68,lo-3.36,4.75]) {
          if(r<1.1 || r>lo) continue;
          const x=side*r,dx=x-p.x,d=Math.hypot(dx,dz);
          if(d<4.3 || (!extended && d>18) || !free(x,z) || (r>3 && !free(side*3.14,z))) continue;
          const angle=Math.acos(clamp((-dx*sx-dz*cz)/d,-1,1));
          const hidden=concealed(p,x,z);
          // Pitched views can see farther sideways at boot level. Cover
          // that extra arc and allow a little roll and camera travel.
          const unseen=angle > halfFov + Math.asin(radius/d) + Math.atan(2.2/d)+.035;
          if(hidden || (unseen && !extended))slots.push({x,z,d,angle,hidden});
        }
      }
    }
    if(!extended)for (let depth=start; depth<=17.5; depth+=.75)row(p.z+depth*direction);
    // Exact inset marks are stable when a frame skips over the threshold.
    for(const z of portalDepths) {
      for(const inset of [1.1,2.92]) {
        const depth=direction*(z-p.z)+inset;
        if(depth>=start && (extended || depth<=17.5))row(z+direction*inset);
      }
    }
    return slots;
  }
  function takeSlot(slots, chosen, lane, mark) {
    let best, score = -Infinity;
    for (const v of slots) {
      if (chosen.some(a => dist(a,v)<1.64)) continue;
      const side = lane*v.x>0 ? 3.5 : 0;
      const spread = chosen.some(a => a.x*v.x>0) ? 0 : 4;
      const framing = v.hidden ? 45 : 32;
      const cost = 0.43*Math.abs(mark-v.z) + 0.7*Math.max(0,8-v.d);
      const overlap = chosen.some(a => a.x*v.x>0 && Math.abs(a.angle-v.angle)<0.13);
      const value = framing + side + spread - cost - (overlap ? 5 : 0);
      if (value>score) { best=v; score=value; }
    }
    if (best) chosen.push(best);
    return best;
  }
  function arrive(index,player) {
    const group = groups[index];
    const firstID = s.cleared + 1;
    // If someone outran the objective, don't materialise an arrival on top of them.
    // Move the whole group to the same clear stretch instead of splitting it in two.
    const crowded = group.some(([,z]) => Math.abs(z-player.z)<6);
    const direction = crowded && player.z < -55 ? 1 : -1;
    const slots=index ? entrances(player,direction,crowded) : [], chosen=[];
    let alternate,distant;
    s.wave = index + 1;
    living = group.length;
    for (let i=0; i<group.length; ++i) {
      const [x,mark,kind] = group[i];
      const markZ = crowded ? player.z + direction*(7+4*i) : mark;
      let slot = takeSlot(slots,chosen,x,markZ);
      // Running past a station or turning back down a very narrow aisle
      // can exhaust its forward shoulder. Check the other end of the set.
      if (!slot && index) {
        alternate ??= entrances(player,-direction,crowded);
        slot=takeSlot(alternate,chosen,x,markZ);
      }
      if (!slot && index) {
        // Exceptional corners at the far end: use a more distant portal
        // rather than relaxing visibility, clearance or cast spacing.
        distant ??= [...entrances(player,direction,crowded,true),...entrances(player,-direction,crowded,true)];
        slot=takeSlot(distant,chosen,x,markZ);
      }
      const z = slot?.z ?? markZ, startX = slot?.x ?? (free(x,z) ? x : 0);
      const entrance = index===0 ? 'opening' : slot?.hidden ? 'wall' : slot ? 'edge' : 'authored';
      s.actors.push({
        id:firstID+i, x:startX, z, kind, hp:stats[kind].hp,
        entrance, entry:index===0 ? 1 : 0, entryYaw:Math.atan2(-startX,0),
        entryTime:Math.max(kind==='runner' ? 1.36 : kind==='guard' ? 1.56 : 1.85,
                           0.4+(Math.abs(startX)-2.5)/stats[kind].speed),
        hit:0, down:0, alert:0, lane:x, ready:1.65+i*0.57, flashes:0, fallen:0,
        wake:index===0 ? 1 : 0, wakeAge:-i*0.16, pulse:0
      });
    }
  }
  function objective(label, target) {
    s.objective = label;
    s.target.x = target.x;
    s.target.z = target.z;
  }
  // A player who outruns an arrival gets a bearing back to the actual obstruction.
  function opposition(label, player) {
    let nearest = null;
    for (const a of s.actors) {
      if (a.hp > 0 && (!nearest || dist(player,a) < dist(player,nearest))) nearest = a;
    }
    objective(label+' · '+living+' left', nearest);
  }
  function checkpoint(id,player) {
    s.checkpoint = s.phase = id;
    s.spawn = {...STARTS[id]};
    s.hp = Math.min(s.maxHp, s.hp+35);
    s.progress = 0;
    if (id === 1) {
      say('Relay linked. The shelter needs power. Find the breaker.');
      s.stage = 'approach';
      arrive(1,player);
    } else {
      say('Lift online. The crew is boarding. Meet them at the gate.');
      s.stage = 'cross';
    }
  }
  function restart(fromCheckpoint=true) {
    const id = (fromCheckpoint && s.checkpoint) || 0;
    Object.assign(s, {
      phase:0, checkpoint:0, spawn:{...STARTS[0]}, stage:'relay', wave:0,
      objective:'', target:{...RELAY}, progress:0, caption:'', prompt:'',
      screen:'', actors:[], shots:[], hp:100, maxHp:100,
      cleared:[0,3,9][id], total, elapsed:0
    });
    radioTime = held = resetTime = living = 0;
    chargePaused = false;
    if (id) {
      checkpoint(id,STARTS[id]);
      if (id===2) s.wave = 3;
      say(id===1 ? 'Back at the relay. Find the shelter breaker.' :
                    'Power restored. Continue from the shelter to the lift.');
    } else {
      say('Lower shift is stranded. Clear the suits at the relay.');
      arrive(0,s.spawn);
    }
    story(0, s.spawn, false);
    return s;
  }

  function story(dt, p, use) {
    s.prompt = '';
    if (s.stage === 'relay') {
      if (living && p.z <= RELAY.z+4) return opposition('Clear the relay',p);
      if (p.z > RELAY.z) return objective('Reach the basin relay',RELAY);
      checkpoint(1,p);
    }
    if (s.stage === 'approach') {
      const distance = dist(p,BREAKER);
      if (living && (distance<9 || p.z < BREAKER.z)) return opposition('Clear the shelter',p);
      if (living || distance>USE_RADIUS) {
        held = s.progress = 0;
        return objective('Reach the shelter breaker',BREAKER);
      }
      held = use ? held+dt : 0;
      s.progress = Math.min(1,held/HOLD);
      s.prompt = 'HOLD · RESET';
      if (held+1e-7 < HOLD) return objective('Reset the breaker',BREAKER);
      s.stage = 'charge';
      s.prompt = '';
      s.progress = 0;
      say('Breaker primed. Stay close until the circuit holds.');
      arrive(2,p);
      dt = 0;
    }
    if (s.stage === 'charge') {
      if (dist(p,BREAKER) > DEFEND_RADIUS) {
        if (!chargePaused) say(resetTime<RESET ?
          'Timer paused. Step back inside the shelter to continue.' :
          'Circuit ready. Return to the breaker.');
        chargePaused = true;
        return objective('Return to the breaker',BREAKER);
      }
      if (chargePaused && resetTime<RESET) say('Timer resumed. Stay close to the breaker.',2);
      chargePaused = false;
      resetTime = resetTime+dt >= RESET-1e-7 ? RESET : resetTime+dt;
      s.progress = resetTime/RESET;
      if (resetTime<RESET)
        return objective('Hold the shelter · '+Math.ceil(RESET-resetTime-1e-7)+'s',BREAKER);
      if (living) return opposition('Clear the shelter',p);
      checkpoint(2,p);
    }
    if (s.stage === 'cross') {
      if (p.z > -44) return objective('Cross to the lift',LIFT);
      arrive(3,p);
      s.stage = 'crossing';
    }
    if (s.stage === 'crossing') {
      if (living) return opposition('Clear the crossing',p);
      if (p.z > -55) return objective('Approach the lift gate',LIFT);
      arrive(4,p);
      say('The cage is here. One last group between you and the crew.');
      s.stage = 'gate';
    }
    if (s.stage === 'gate') {
      if (living) return opposition('Secure the lift',p);
      if (dist(p,LIFT) > BOARD_RADIUS) return objective('Board the lift',LIFT);
      s.stage = 'done';
      s.screen = 'win';
      objective('Crew evacuated',LIFT);
      say('Cage clear. Everyone is accounted for.');
    }
  }

  function hit(id, amount=1) {
    if (s.screen || !(amount>0) || !Number.isFinite(amount)) return false;
    const a = s.actors.find(a => a.id===id);
    if (!a || a.hp<=0) return false;
    a.alert = a.hit = 1;
    a.hp = Math.max(0,a.hp-amount);
    if (!a.hp) {
      --living;
      ++s.cleared;
      a.down = 0.001;
      if (!living) {
        s.hp = Math.min(s.maxHp, s.hp+10);
        if (s.stage==='relay') say('Relay clear. Move down into the basin.',3);
        if (s.stage==='approach') say('Shelter clear. Hold the reset at the breaker.',3);
        if (s.stage==='gate') say('Doors open. Get in the lift.',3);
      }
    }
    return true;
  }

  // Block outgoing effects behind solid scenery. Only checked when a pulse is due.
  function visible(a,p,d) {
    for (let t=0.5; t<d-0.1; t+=0.5) {
      if (!free(a.x+(p.x-a.x)*t/d, a.z+(p.z-a.z)*t/d)) return false;
    }
    return true;
  }
  function updateActor(a,p,dt) {
    a.hit = Math.max(0,a.hit-dt*3.6);
    a.pulse = Math.max(0,a.pulse-dt/0.16);
    if (!a.hp) {
      a.fallen += dt;
      a.down = Math.min(1,a.fallen/0.95);
      return;
    }
    if (a.entry<1) {
      a.wakeAge += dt;
      const t=clamp(a.wakeAge/0.75,0,1);
      a.wake=t*t*(3-2*t);
      const u=clamp(a.wakeAge/a.entryTime,0,1);
      a.entry=u*u*(3-2*u);
    }
    let d = dist(a,p);
    a.alert = Math.min(1,a.alert+dt*(d<20 ? 1.8 : 0.7));
    const spec = stats[a.kind];
    // Keep different silhouettes readable from the centre of the route.
    let lane = clamp(p.x*0.49+a.lane*0.86+0.26*Math.sin(s.elapsed*1.65+a.id),-2.5,2.5);
    let goalZ = clamp(p.z + (a.z>p.z ? 1 : -1)*(3.9+0.75*(a.id%3)),-71.5,7.5);
    // Step clear of the bank before turning down the lane. This keeps the
    // travel on walkable ground even around the pump-house corner.
    if (a.entry<1 || Math.abs(a.x)>2.85) {
      const curve=clamp((2.85-Math.abs(a.x))/0.7,0,1);
      lane=lane*curve+clamp(lane,-1.75,1.75)*(1-curve);
      goalZ=a.z+(goalZ-a.z)*a.entry*curve;
    }
    // Keep animated silhouettes from crossing through each other. Blend a
    // small look-ahead offset into the walk target, not the current pose, so
    // it cannot break foot plants or create a frame of instant movement.
    const lookX = a.x + (lane-a.x)*0.28, lookZ = a.z+(goalZ-a.z)*0.28;
    let slideX=0, slideZ=0;
    for (const b of s.actors) {
      if (b===a || !b.hp || b.wake<0.56) continue;
      const dx=lookX-b.x, dz=lookZ-b.z, d=Math.hypot(dx,dz);
      if (d>=1.17 || Math.hypot(a.x-b.x,a.z-b.z)>1.9) continue;
      const amount=Math.pow(1-d/1.17,2)*2.2;
      slideX += amount*(d>0.08 ? dx/d : (a.id>b.id ? 1 : -1));
      slideZ += amount*(d>0.08 ? dz/d : 0);
    }
    lane += clamp(slideX,-0.65,0.65);
    goalZ += clamp(slideZ,-0.65,0.65);
    if (a.entry<1) a.entryYaw=Math.atan2(lane-a.x,goalZ-a.z);
    const k = Math.min(1,dt*spec.speed*a.alert*a.wake/Math.max(0.5,Math.hypot(lane-a.x,goalZ-a.z)));
    const x = a.x+(lane-a.x)*k, z = a.z+(goalZ-a.z)*k;
    const canStep=(nx,nz)=>free(nx,nz) && s.actors.every(b=>{
      if(b===a || !b.hp) return true;
      const q=(nx-b.x)**2+(nz-b.z)**2;
      return q>=.58**2 || q>=(a.x-b.x)**2+(a.z-b.z)**2;
    });
    if (canStep(x,z)) { a.x=x; a.z=z; }
    else if (canStep(x,a.z)) a.x=x;
    else if (canStep(a.x,z)) a.z=z;
    else if (canStep(a.x*(1-k),a.z)) a.x*=(1-k);
    d = dist(a,p);
    if (d>19) return;
    // Carry fractional frames between pulses so the mobile and desktop clocks agree.
    a.ready -= dt;
    if (a.ready>1e-7 || a.alert<1) return;
    if (a.entry<1) { a.ready=0; return; }
    if (!visible(a,p,d)) { a.ready=0.3; return; }
    const connected = (a.id + a.flashes++)%3 !== 0;
    s.shots.push({id:a.id,x:a.x,z:a.z,hit:connected});
    a.ready += spec.delay;
    a.pulse = 1;
    if (connected) {
      s.hp = Math.max(0,s.hp-spec.damage);
      if (!s.hp) {
        s.screen = 'fail';
        s.prompt = '';s.progress=0;
        say('Signal lost.');
      }
    }
  }
  function tick(dt,p,action=false) {
    s.shots.length = 0;
    if (s.screen || !Number.isFinite(dt) || !Number.isFinite(p?.x) || !Number.isFinite(p?.z)) return s;
    if (Number.isFinite(p.halfFov)) halfFov=clamp(p.halfFov,0.1,1.48);
    // Small integration steps keep hold windows and animation stable at phone frame rates.
    dt = clamp(dt,0,1);
    const count = Math.max(1, Math.ceil(dt*30)), step = dt/count;
    for (let n=0; n<count; ++n) {
      s.elapsed += step;
      radioTime -= step;
      if (radioTime<=0) s.caption = '';
      for (let j=s.actors.length-1; j>=0; --j) {
        const a = s.actors[j];
        updateActor(a,p,step);
        if (a.fallen>=4) s.actors.splice(j,1);
        if (s.screen) return s;
      }
      story(step,p,action);
      if (s.screen) break;
    }
    return s;
  }
  restart(false);
  return {state:s, tick, hit, restart};
}

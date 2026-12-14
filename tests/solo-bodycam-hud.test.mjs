import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const load = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const source = load('main.js'), css = load('screen.css'), html = load('index.html');
test('Minimal HUD selection is inert in Field Cam, during the pause menu, and with reduced-motion capture disabled', () => {
  const button = {setAttribute(key,val){ this[key]=val; }};
  const states = new Map();
  const sandbox = vm.createContext({
    quietHud: true, bodycam: false, captureStrength: 0,
    $: () => button, activeCapture(){return sandbox.captureStrength;},
    text(id,label){button.label = label;},
    document:{body:{classList:{toggle(k,v){states.set(k,v);}}}}
  });
  const start = source.indexOf('function syncCaptureHud');
  const sync = vm.runInContext(source.slice(start, source.indexOf('function syncFocus',start))+'\nsyncCaptureHud',sandbox);
  sync();
  assert.equal(button.disabled,true);
  assert.equal(states.get('capture-minimal'),false);
  sandbox.bodycam=true;sync();
  assert.equal(button.disabled,false);
  assert.equal(states.get('capture-minimal'),false);
  sandbox.captureStrength=.86;sync();
  assert.equal(button.label,'HUD: MINIMAL');
  assert.equal(button['aria-pressed'],'true');
  assert.equal(states.get('capture-minimal'),true);
  sandbox.quietHud=false;sync();
  assert.equal(states.get('capture-minimal'),false);
  assert.equal(button.label,'HUD: STANDARD');
  assert.match(source, /quietHud=pref\.minimalHud===true/);
  assert.match(source, /minimalHud:quietHud/);
});
test('Minimal HUD preserves interactive controls and critical feedback', () => {
  for(const id of ['menu','use','focus','stick','fire','impact','captureHud','bodycamQuietHud']) assert.match(html,new RegExp('id="'+id+'"'));
  assert.doesNotMatch(css,/\.capture-minimal[^\n]*#(?:controls|focus|menu|fire|stick|use|impact|captureHud)\b/);
  assert.match(css,/\.capture-minimal #vitals:not\(\.critical\)/);
  assert.match(css,/\.capture-minimal #reticle:not\(\.hit\)/);
});

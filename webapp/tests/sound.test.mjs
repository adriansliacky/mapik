import test from 'node:test';
import assert from 'node:assert/strict';

import { SOUND_KEY, isMuted, setMuted, unlocksAudio } from '../js/sound.js';

test('sound preference starts unmuted and can be toggled in memory', () => {
  assert.equal(SOUND_KEY, 'editorMap2.sound.v1');
  assert.equal(isMuted(), false);
  setMuted(true);
  assert.equal(isMuted(), true);
  setMuted(false);
  assert.equal(isMuted(), false);
});

test('audio unlocks only on a user activation', () => {
  // With navigator.userActivation the browser decides.
  assert.equal(unlocksAudio({ type: 'keydown', key: 'Shift' }, { isActive: false }), false);
  assert.equal(unlocksAudio({ type: 'keydown', key: '?' }, { isActive: true }), true);
  // Without it: "?" is typed as Shift, then the key. Shift alone must not count.
  assert.equal(unlocksAudio({ type: 'keydown', key: 'Shift' }, null), false);
  assert.equal(unlocksAudio({ type: 'keydown', key: 'Escape' }, null), false);
  assert.equal(unlocksAudio({ type: 'keydown', key: '?' }, null), true);
  assert.equal(unlocksAudio({ type: 'pointerdown', pointerType: 'mouse' }, null), true);
  assert.equal(unlocksAudio({ type: 'pointerdown', pointerType: 'touch' }, null), false);
  assert.equal(unlocksAudio({ type: 'pointerup', pointerType: 'touch' }, null), true);
  assert.equal(unlocksAudio({ type: 'pointerup', pointerType: 'mouse' }, null), false);
});

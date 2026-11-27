import test from 'node:test';
import assert from 'node:assert/strict';
import {previewState, messageSettings, withMicrophonePermission} from './controller-data.js';
import {config, createState} from './gaze.js';

test('preview contains scene positions and displayed message, with no capture objects', () => {
  const state = createState(config());
  state.top = 123; state.bottom = 456;
  state.messages = ['first', 'currently displayed']; state.message = 1;
  state.bubbles.push({radius: 12, max: 100});
  state.video = {private: true};
  const preview = previewState(state);
  assert.equal(preview.top, 123); assert.equal(preview.bottom, 456);
  assert.deepEqual(preview.messages, ['currently displayed']);
  assert.equal(preview.video, undefined); assert.equal(preview.rawYaw, undefined);
  preview.bubbles[0].radius = 30;
  assert.equal(state.bubbles[0].radius, 12);
});

test('message edits replace the list and validate timing and payload size', () => {
  const patch = messageSettings(' first\r\n\nsecond ', '2.5');
  assert.deepEqual(patch, {text: {messages: ['first', 'second'], seconds_per_message: 2.5}});
  for (const text of ['', ' \n ', 'x'.repeat(501), Array(101).fill('a').join('\n')])
    assert.throws(() => messageSettings(text, 2));
  for (const seconds of ['', 0, -1, 'no', Infinity, 3601])
    assert.throws(() => messageSettings('hello', seconds));
});

test('permission workaround keeps capture local and stops every track after success or failure', async () => {
  for (const fail of [false, true]) {
    let stopped = 0, calls = 0;
    const mediaDevices = {async getUserMedia(constraints) {
      assert.deepEqual(constraints, {audio: true, video: false});
      return {getTracks: () => [{stop(){stopped++;}}, {stop(){stopped++;}}]};
    }};
    const action = async () => {calls++; assert.equal(stopped, 0); if(fail)throw Error('ICE failure'); return 'pairing text';};
    if(fail)await assert.rejects(withMicrophonePermission(action, mediaDevices), /ICE failure/);
    else assert.equal(await withMicrophonePermission(action, mediaDevices), 'pairing text');
    assert.equal(stopped, 2); assert.equal(calls, 1);
  }
});

test('denied permission never starts pairing', async () => {
  let paired = false;
  await assert.rejects(withMicrophonePermission(() => {paired = true;}, {async getUserMedia(){throw Error('Permission denied');}}), /Permission denied/);
  assert.equal(paired, false);
});

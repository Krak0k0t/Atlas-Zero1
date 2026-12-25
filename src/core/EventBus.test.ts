import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from './EventBus';

test('EventBus delivers payloads to listeners and supports unsubscribe', () => {
  const bus = new EventBus();
  const received: boolean[] = [];
  const off = bus.on('pause:changed', ({ paused }) => received.push(paused));

  bus.emit('pause:changed', { paused: true });
  bus.emit('pause:changed', { paused: false });
  off();
  bus.emit('pause:changed', { paused: true });

  assert.deepEqual(received, [true, false]);
});

test('EventBus isolates listener errors so sibling listeners still run', () => {
  const bus = new EventBus();
  let called = false;

  bus.on('pause:changed', () => {
    throw new Error('listener boom');
  });
  bus.on('pause:changed', ({ paused }) => {
    called = paused;
  });

  const origError = console.error;
  console.error = () => {};
  try {
    bus.emit('pause:changed', { paused: true });
  } finally {
    console.error = origError;
  }

  assert.equal(called, true);
});

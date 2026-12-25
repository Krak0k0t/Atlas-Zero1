import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../core/EventBus';
import { JournalSystem } from './JournalSystem';

test('JournalSystem tracks required progress separately from optional objectives', () => {
  const bus = new EventBus();
  const journal = new JournalSystem(bus);

  assert.deepEqual(journal.getProgressStats(), { completed: 0, total: 4 });
  assert.equal(journal.getUnreadCount(), 0);
  assert.equal(journal.getUnlockedEntries().length, 1);

  const changed = journal.unlockDiscovery('entry_atlas_zero', 'obj_inspect_atlas');
  assert.equal(changed, true);
  assert.equal(journal.getUnreadCount(), 1);
  assert.deepEqual(journal.getProgressStats(), { completed: 1, total: 4 });

  // Duplicate unlock is a no-op
  assert.equal(journal.unlockDiscovery('entry_atlas_zero', 'obj_inspect_atlas'), false);
  assert.equal(journal.getUnreadCount(), 1);

  // Optional objective does not increment required total or completed count
  assert.equal(journal.unlockDiscovery('entry_watch_log', 'obj_ship_log'), true);
  assert.deepEqual(journal.getProgressStats(), { completed: 1, total: 4 });
  assert.equal(journal.getUnreadCount(), 2);

  journal.markAllRead();
  assert.equal(journal.getUnreadCount(), 0);
});

test('JournalSystem emits journal:updated event when discovery unlocks', () => {
  const bus = new EventBus();
  const journal = new JournalSystem(bus);
  let lastUnread = -1;
  let lastTitle: string | undefined;

  bus.on('journal:updated', ({ unreadCount, newlyUnlockedTitle }) => {
    lastUnread = unreadCount;
    lastTitle = newlyUnlockedTitle;
  });

  journal.unlockDiscovery('entry_captain_chest', 'obj_captain_letter');
  assert.equal(lastUnread, 1);
  assert.ok(lastTitle && lastTitle.length > 0);
});

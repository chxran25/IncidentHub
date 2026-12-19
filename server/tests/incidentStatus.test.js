import { describe, it, expect } from 'vitest';
import { canTransition, allowedNext, TRANSITIONS, STATUSES } from '../src/utils/incidentStatus.js';

// Pure unit tests: no DB, no HTTP.
describe('incident state machine', () => {
  it('allows the normal path open → investigating → identified → monitoring → resolved', () => {
    expect(canTransition('open', 'investigating')).toBe(true);
    expect(canTransition('investigating', 'identified')).toBe(true);
    expect(canTransition('identified', 'monitoring')).toBe(true);
    expect(canTransition('monitoring', 'resolved')).toBe(true);
  });

  it('allows the quick fix, the regression and the reopen', () => {
    expect(canTransition('investigating', 'resolved')).toBe(true);
    expect(canTransition('monitoring', 'investigating')).toBe(true);
    expect(canTransition('resolved', 'investigating')).toBe(true);
  });

  it('rejects skipping steps and staying in place', () => {
    expect(canTransition('open', 'resolved')).toBe(false);
    expect(canTransition('open', 'monitoring')).toBe(false);
    expect(canTransition('resolved', 'open')).toBe(false);
    expect(canTransition('open', 'open')).toBe(false);
  });

  it('defines transitions for every status, and only to real statuses', () => {
    for (const status of STATUSES) {
      expect(TRANSITIONS[status]).toBeDefined();
      for (const next of allowedNext(status)) expect(STATUSES).toContain(next);
    }
    expect(allowedNext('bogus')).toEqual([]);
  });
});

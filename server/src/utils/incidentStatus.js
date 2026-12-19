// The incident workflow as a state machine. This map is the single source of
// truth: the service layer enforces it, and the API returns `allowedNext` so the
// frontend only shows buttons for legal moves.
//
//  open ─▶ investigating ─▶ identified ─▶ monitoring ─▶ resolved
//               │  ▲                          │            │
//               │  └──────── fix didn't hold ─┘            │
//               └──────────▶ resolved (quick fix)          │
//                  ▲                                       │
//                  └──────────────── reopen ───────────────┘

export const STATUSES = ['open', 'investigating', 'identified', 'monitoring', 'resolved'];

export const SEVERITIES = ['SEV1', 'SEV2', 'SEV3', 'SEV4']; // SEV1 = most critical

export const TRANSITIONS = {
  open: ['investigating'],
  investigating: ['identified', 'resolved'],
  identified: ['monitoring'],
  monitoring: ['resolved', 'investigating'],
  resolved: ['investigating'], // reopen
};

export function allowedNext(status) {
  return TRANSITIONS[status] ?? [];
}

export function canTransition(from, to) {
  return allowedNext(from).includes(to);
}

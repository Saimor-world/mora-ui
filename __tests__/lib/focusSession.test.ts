import { begin, change, minute, remaining, restore, sessionFields } from '@/lib/os-prototype/focus';

test('pause freezes the deadline and extension survives reload in this company only', () => {
  const started = begin(25,0);
  const paused = change(started,'pause',minute)!;
  const longer = change(paused,'extend',5*minute)!;
  expect(remaining(longer,200*minute)).toBe(29*minute);
  const raw = JSON.stringify({owner:'A',session:longer});
  expect(restore(raw,'B',0)).toBeNull();
  expect(restore('broken','A',0)).toBeNull();
  expect(restore(raw,'A',123)).toEqual(longer);
  expect(change(longer,'resume',minute)?.end).toBe(30*minute);
  expect(change(longer,'stop',minute)).toBeNull();
});
test('sleep and duplicate expiry only count once and breaks never activate quiet mode', () => {
  const done = change(begin(15,0),'finish',16*minute)!;
  expect(change(done,'finish',20*minute)).toEqual(done);
  const rest = change(done,'break',20*minute)!;
  expect(rest.total).toBe(5*minute);
  expect(sessionFields(rest).focusUntil).toBeNull();
  expect(change(rest,'repeat',26*minute)).toEqual(begin(15,26*minute,1));
  expect(change(begin(15,0,3),'break',16*minute)?.total).toBe(15*minute);
});
test('expired saved timers return completed and cannot be extended', () => {
  const old = JSON.stringify({owner:'A',session:begin(25,0)});
  const done = restore(old,'A',60*minute)!;
  expect(done).toMatchObject({end:null,left:0,rounds:1});
  expect(change(done,'extend',60*minute)).toEqual(done);
});

// shared/math.js (t640u step 8; PLAN "shared/math.js: NOT a planned sweep"). Created by the step that gives a maths helper its
// second user, and holding ONLY that helper, with its caller's exact algorithm. Pure: no DOM, no THREE. No math tripwire.
//
//   damp(k, dt)   frame-rate-independent smoothing factor 1 - e^(-k dt), moved word for word from index.html (f13fb07:3124).
//                 Users: index.html (walker look / eye height / velocity / side fill) and shared/orbit.js (the orbit's damp 12).

export const damp = (k, dt) => 1 - Math.exp(-k * dt);

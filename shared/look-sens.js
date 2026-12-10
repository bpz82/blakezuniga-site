// shared/look-sens.js — the look-around sensitivities (radians of yaw/pitch per dragged / moved pixel). The ONE place these numbers live.
// Read by index.html lookBy (home orbit drag and the guitar walker look), amp13/amp-walk.js and the legacy amp10/amp-walk.js (GUITAR_WALK.SENS_*, the amp walker look).
// t967u / t689u (Blake, Dec 2 2026: "turn down the sensitivity 2 or 3 notches ... the actual look around"): 0.6x of the values before this change.
export const LOOK_SENS = Object.freeze({ touch: .00288, mouse: .00156 });
// Default export = the same frozen object: index.html takes this default as J (shortest form; its gzip budget is tight; J is unused elsewhere in that module script) and reads J.touch / J.mouse.
export default LOOK_SENS;

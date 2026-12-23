/* MicroStrata domain module: SOLDERING (solder joints, IMC layers). Detection part.
 * The detection engine itself (built-in sample-3 detector + configurable layer stacks + contours + U-Net) is still in core.js
 * (it is the original IMC layer studio engine); this module declares the domain and uses it. The Soldering thread can move code here step by step. */
(function (IMC) {
'use strict';
IMC.registerDomain({ id: 'soldering', name: 'Soldering', note: 'Solder joints, IMC layers (sample 3, reflow, your stacks)', detect: true, version: 1,
  stacks: null,   // null = the layer stacks of core.js (Sample 3, Reflow, the user's own stacks)
  analyse: null,  // null = core.js engine (IMC.analyse / IMC.analyseStack), called by worker.js as before
  lines: true });  // layer lines, Fix tab, contours, training export
})(typeof IMC !== 'undefined' ? IMC : typeof self !== 'undefined' && self.IMC ? self.IMC : require('../../core.js'));

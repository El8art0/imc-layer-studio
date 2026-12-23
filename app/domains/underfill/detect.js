/* MicroStrata domain module: UNDERFILL. No detection yet: images open for viewing and annotation.
 * To add detection: set detect: true and give analyse / pack / render (see domains/crimp/detect.js and domains/README.md). */
(function (IMC) {
'use strict';
IMC.registerDomain({ id: 'underfill', name: 'Underfill', note: 'No automatic detection yet: view, annotate', detect: false, version: 0 });
})(typeof IMC !== 'undefined' ? IMC : typeof self !== 'undefined' && self.IMC ? self.IMC : require('../../core.js'));

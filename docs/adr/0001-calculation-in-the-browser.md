# ADR 0001: calculate in the browser, without a server

- Date: 2026-12-22
- Status: in place since v0.1.0

## Context

Layer measurement existed as a panel for Fiji (Java). A web interface was needed that works without installing Fiji,
on work micrographs that should not be sent anywhere else.

## Decision

- The Java detection is **ported to JavaScript** (`app/core.js`) and runs in a Web Worker. There is no server.
- **No framework and no build step** for `app/`: four files read directly by the browser.
- The app is distributed as **one offline HTML file**, generated from these files (`scripts/build-offline.mjs`), never edited separately.
- One dependency: JSZip, for zip exports.

## Consequences

- (+) Images stay on the PC, and the app works without internet.
- (+) One file to share, with nothing to install or host.
- (−) Two implementations of the detection (Java and JavaScript) to keep in agreement.
- (−) Speed depends on the user's PC.

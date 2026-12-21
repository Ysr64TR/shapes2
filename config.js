"use strict";
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ShapeConfig = factory();
})(typeof window === "object" ? window : globalThis, () => Object.freeze({
  version: "1.1.2-demo", schemaVersion: 1, rendererVersion: "polyline-2",
  totalGames: 80, minGames: 10,
  radiusMin: 80, radiusMax: 180, minWidth: 640, minHeight: 540,
  sampleIntervalMs: 50, targetOpacity: 0.18, targetWidth: 3,
  targetColor: "#263b37", inkColor: "#087f72", inkWidth: 3,
  background: "#f8f9f5", lineCap: "round", lineJoin: "round"
}));

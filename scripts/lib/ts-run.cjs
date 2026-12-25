// Kleiner Lader: TypeScript aus dem Repo direkt in Node ausführen (sucrase + "@/"-Alias).
const path = require('path');
const Module = require('module');
const ROOT = path.resolve(__dirname, '../..');
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req.startsWith('@/')) req = path.join(ROOT, req.slice(2));
  return orig.call(this, req, ...rest);
};
require('sucrase/register');

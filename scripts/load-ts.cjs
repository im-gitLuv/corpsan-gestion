const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const cache = new Map();
module.exports = function load(file) {
  const resolved = path.resolve(file.endsWith('.ts') ? file : file + '.ts');
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const mod = { exports: {} }; cache.set(resolved, mod);
  const src = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const dep = (name) => name.startsWith('.') ? load(path.resolve(path.dirname(resolved), name)) : require(name);
  new Function('require', 'module', 'exports', src)(dep, mod, mod.exports);
  return mod.exports;
};

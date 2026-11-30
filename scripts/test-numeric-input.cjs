const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const ctx={exports:{},Date,Intl,Number,Error};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/numeric-input.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,ctx);
const p=ctx.exports.parseDecimalInput;
// Decimales con punto y con coma
assert.equal(p('1234.56'),1234.56);assert.equal(p('1234,56'),1234.56);
assert.equal(p('1.5'),1.5);assert.equal(p('1,5'),1.5);assert.equal(p('1.50'),1.5);assert.equal(p('1,50'),1.5);
assert.equal(p('0.5'),0.5);assert.equal(p('0,5'),0.5);
// Miles en ambos formatos de locale
assert.equal(p('1.234,56'),1234.56);assert.equal(p('1,234.56'),1234.56);
assert.equal(p('1.234.567,89'),1234567.89);assert.equal(p('1,234,567.89'),1234567.89);
assert.equal(p('1.234.567'),1234567);assert.equal(p('1,234,567'),1234567);
assert.equal(p('1.500'),1500);assert.equal(p('1,500'),1500);
assert.equal(p('12.500'),12500);assert.equal(p('0.500'),0.5);
// Escritura parcial: el punto o la coma suelta no reinicia el campo
assert.equal(p('12.'),12);assert.equal(p('12,'),12);
assert.equal(p('.5'),0.5);assert.equal(p(',5'),0.5);
// Negativos y espacios
assert.equal(p('-1.234,5'),-1234.5);assert.equal(p('-12,5'),-12.5);assert.equal(p(' 1 234,56 '),1234.56);
// Inválidos
assert.equal(p(''),null);assert.equal(p('abc'),null);assert.equal(p('-'),null);assert.equal(p('.'),null);
assert.equal(p('1.2.3.4'),null);assert.equal(p('12,34,56'),null);assert.equal(p('12,34.56abc'),null);
// Valor canónico para guardar
assert.equal(ctx.exports.numericInputValue('1.234,56'),'1234.56');assert.equal(ctx.exports.numericInputValue('12,'),'12');assert.equal(ctx.exports.numericInputValue('abc'),'');
console.log('Números: parser tolerante de decimales (punto, coma y miles) verificado.');

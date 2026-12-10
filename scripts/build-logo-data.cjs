// Regenera src/lib/logo-data.ts desde public/logo-santamaria.png (lo embebe en base64).
// Uso: node scripts/build-logo-data.cjs
const sharp = require("sharp"), fs = require("fs"), path = require("path");
const raiz = path.join(__dirname, "..");
sharp(path.join(raiz, "public/logo-santamaria.png"))
  .resize({ width: 560 }).png({ palette: true, colours: 256, compressionLevel: 9 }).toBuffer()
  .then((b) => {
    const sal = path.join(raiz, "src/lib/logo-data.ts");
    fs.writeFileSync(sal, fs.readFileSync(sal, "utf8").replace(/base64,[A-Za-z0-9+/=]+/, "base64," + b.toString("base64")));
    console.log("logo-data.ts actualizado (" + b.length + " bytes)");
  });

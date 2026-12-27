const fs = require('node:fs');
const path = require('node:path');

const projectDir = __dirname;
const outputDir = path.join(projectDir, 'dist');
fs.mkdirSync(outputDir, { recursive: true });
for (const file of ['index.html', 'style.css', 'game.js']) {
  fs.copyFileSync(path.join(projectDir, file), path.join(outputDir, file));
}
console.log(`Built static app in ${outputDir}`);

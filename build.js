// Bundle Three.js + game into one self-contained offline HTML file.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

(async () => {
  const result = await esbuild.build({
    entryPoints: [path.join(__dirname, 'src/main.js')],
    bundle: true, minify: true, write: false, format: 'iife',
    target: ['es2020'],
  });
  const bundle = result.outputFiles[0].text;
  const template = fs.readFileSync(path.join(__dirname, 'src/template.html'), 'utf8');
  const coffee = fs.readFileSync(path.join(__dirname, 'src/coffee.js'), 'utf8');
  const apps = fs.readFileSync(path.join(__dirname, '../moje-aplikace/apps-snippet.js'), 'utf8');
  const html = template.replace('/*__APPS__*/', () => apps).replace('/*__COFFEE__*/', () => coffee).replace('/*__BUNDLE__*/', () => bundle);
  fs.writeFileSync(path.join(__dirname, 'hra.html'), html);
  console.log('hra.html', (html.length / 1024).toFixed(0), 'KB');
})();

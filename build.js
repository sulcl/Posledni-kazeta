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
  let coffee = fs.readFileSync(path.join(__dirname, 'src/coffee.js'), 'utf8');
  const apps = fs.readFileSync(path.join(__dirname, '../moje-aplikace/apps-snippet.js'), 'utf8');
  const mereni = fs.readFileSync(path.join(__dirname, '../mereni-aplikaci/mereni-snippet.js'), 'utf8');
  const verze = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version;
  const mereniInit = mereni + "\nMereni.init({app:'posledni-kazeta',verze:'" + verze + "'});\n";
  const napady = fs.readFileSync(path.join(__dirname, '../mereni-aplikaci/feedback-snippet.js'), 'utf8');
  const i18n = fs.readFileSync(path.join(__dirname, '../jazyky-plan/i18n-snippet.js'), 'utf8')
    + '\n' + fs.readFileSync(path.join(__dirname, 'src/texty.js'), 'utf8');
  coffee = coffee.replace('__VERZE__', verze);
  const html = template.replace('/*__I18N__*/', () => i18n).replace('/*__MERENI__*/', () => mereniInit).replace('/*__NAPADY__*/', () => napady).replace('/*__APPS__*/', () => apps).replace('/*__COFFEE__*/', () => coffee).replace('/*__BUNDLE__*/', () => bundle);
  fs.writeFileSync(path.join(__dirname, 'hra.html'), html);
  console.log('hra.html', (html.length / 1024).toFixed(0), 'KB');
})();

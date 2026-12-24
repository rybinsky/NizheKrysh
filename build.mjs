import { build } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync as read, writeFileSync } from 'node:fs';
const { outputFiles } = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  write: false,
  minify: true,
  target: 'es2020',
  format: 'iife',
  legalComments: 'inline',
});
const html = read('src/index.html', 'utf8')
  .replace('@woodland', () =>
    readdirSync('assets/woodland')
      .filter((name) => name.endsWith('_1k.jpg'))
      .sort()
      .map(
        (name) =>
          '<img hidden data-botany id="' +
          name.slice(0, -7) +
          '" alt="" src="data:image/jpeg;base64,' +
          read('assets/woodland/' + name).toString('base64') +
          '">',
      )
      .join('\n'),
  )
  .replace('@people', () =>
    readdirSync('assets/people')
      .filter((name) => /\.(jpg|glb)$/.test(name))
      .map(
        (name) =>
          '<script type="application/octet-stream" id="' +
          name +
          '">' +
          read('assets/people/' + name).toString('base64') +
          '</script>',
      )
      .join(''),
  )

  .replace(
    /@(leaves_diff|leaves_nor_gl|leaves_rough)/g,
    (_, key) => 'data:image/jpeg;base64,' + read('assets/' + key + '.jpg').toString('base64'),
  )
  .replace(
    '/*CSS*/',
    () => read('src/ui.css', 'utf8') + read('src/survival.css', 'utf8') + read('src/community.css', 'utf8'),
  )
  .replace(
    /@(locals|crew|field|city|call|horizon|facade|surfaces|interior|cabin)/g,
    (_, key) => 'data:image/png;base64,' + read('assets/' + key + '.png').toString('base64'),
  )
  .replace('/*GAME*/', () => outputFiles[0].text.replaceAll('</script', '<\\/script'));
mkdirSync('dist', { recursive: true });
const mac = process.argv.includes('--mac');
writeFileSync(mac ? 'dist/Ниже крыш.app/Contents/Resources/world.html' : 'dist/Ниже крыш.html', html);

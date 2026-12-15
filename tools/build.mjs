// Build: map data -> bundle -> single self-contained index.html
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import * as esbuild from 'esbuild';
execFileSync('node', ['tools/build-map.mjs'], { stdio: 'inherit' });
const r = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', write: false, minify: true, target: 'es2020', loader: { '.json': 'json' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('src/index.html', 'utf8').replace('<script>/*APP*/</script>', () => '<script>' + js + '</script>');
writeFileSync('index.html', html);
console.log('index.html', (html.length / 1024).toFixed(0) + 'KB');

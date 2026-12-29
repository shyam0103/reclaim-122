// Run after the Vite build. Only the compiled CSS and fonts are reused.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const result = await build({
  entryPoints: ['src/main.tsx'], bundle: true, minify: true, write: false,
  format: 'iife', jsx: 'automatic', loader: {'.css':'empty'},
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': JSON.stringify({ VITE_DEMO_MODE: 'true' })
  }
})
const styles = readdirSync('dist/assets').find(name => name.endsWith('.css'))
const css = readFileSync('dist/assets/'+styles,'utf8').replace(
  /url\(\/?assets\/([^)]+)\)/g, (_,font) =>
    'url(data:font/'+font.split('.').pop()+';base64,'+readFileSync('dist/assets/'+font).toString('base64')+')'
)
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RECLAIM 122 · V3 review</title><style>${css}</style>
<body><div style="padding:10px;text-align:center;background:#172c49;color:white;font:14px system-ui">
<label>Preview date <input style="margin-left:8px;background:white;color:#172c49;padding:6px;border-radius:6px" type="date" min="2026-09-01" max="2099-12-31"></label>
</div><div id="root"></div><script>
const url = new URL(location.href)
const picker = document.querySelector('input')
picker.value = url.searchParams.get('previewDate') || '2027-08-14'
url.searchParams.set('previewDate',picker.value)
if (!location.search) location.replace(url.href)
picker.onchange = () => {
  if (picker.value && picker.validity.valid) {
    url.searchParams.set('previewDate',picker.value)
    location.assign(url.href)
  }
}
</script><script>${result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script></body></html>`
writeFileSync('Reclaim-V3.html',html)

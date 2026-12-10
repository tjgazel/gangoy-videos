// Gera out/video-bundle/ (bundle do Remotion). A documentação do Remotion para Electron manda
// não chamar bundle() no app empacotado: o build já o deixa pronto e o electron-builder o leva
// por extraResources (GANGOY_DIR_VIDEO_BUNDLE).
const path = require('node:path')
const { bundle } = require('@remotion/bundler')

async function main() {
  const raiz = path.resolve(__dirname, '../..')
  const saida = path.join(raiz, 'out', 'video-bundle')
  await bundle({
    entryPoint: path.join(raiz, 'compartilhado', 'video', 'raiz.tsx'),
    outDir: saida,
    rootDir: raiz,
  })
  console.log(`Bundle do vídeo gerado em ${saida}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})

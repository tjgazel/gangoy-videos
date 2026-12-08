// video-ken-burns · 3.1 · "ffmpeg fake" para os testes de executar_ffmpeg (design D-3).
// Roda com `process.execPath`. Sem argumentos: imprime frame=30, frame=60 e frame=120 e sai 0.
// `--falha`: escreve no stderr e sai com código 3.
// `--longo`: imprime `pid=<process.pid>` e `frame=1` e fica vivo até ser morto.
const args = process.argv.slice(2)

if (args.includes('--falha')) {
  process.stderr.write('erro simulado do ffmpeg fake\n')
  process.exit(3)
}

if (args.includes('--longo')) {
  process.stdout.write(`pid=${process.pid}\nframe=1\n`)
  setInterval(() => {}, 1000)
} else {
  for (const frame of [30, 60, 120]) process.stdout.write(`frame=${frame}\n`)
  process.exit(0)
}

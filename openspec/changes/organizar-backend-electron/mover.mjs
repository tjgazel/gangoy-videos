// Ferramenta de mudança de lugar da change organizar-backend-electron (design D9).
// Uso (na raiz do projeto, ou de qualquer pasta):
//   node mover.mjs --conferir           confere o mapa.json contra o disco
//   node mover.mjs --simular <chave>    mostra o que mudaria, sem gravar
//   node mover.mjs <chave>              git mv dos arquivos da chave + reescrita de imports
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const raiz = path.resolve(aqui, '..', '..', '..')
const { grupos } = JSON.parse(fs.readFileSync(path.join(aqui, 'mapa.json'), 'utf8'))
const norm = (p) => p.split(path.sep).join('/')
const existe = (rel) => fs.existsSync(path.join(raiz, rel))
const ehArquivo = (rel) => { try { return fs.statSync(path.join(raiz, rel)).isFile() } catch { return false } }

const PASTAS = ['backend', 'electron', 'app', 'scripts', 'testes', 'compartilhado']
const IGNORAR = ['testes/web/', 'testes/ui/', 'node_modules/']
const EXT_ARQ = /\.(ts|tsx|cjs|mjs|js)$/
const EXTS = ['', '.ts', '.tsx', '.cjs', '.d.cts']

function listar(dir, acc = []) {
  const abs = path.join(raiz, dir)
  if (!fs.existsSync(abs)) return acc
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = dir + '/' + e.name
    if (e.isDirectory()) { if (e.name !== 'node_modules') listar(rel, acc) }
    else if (EXT_ARQ.test(e.name) && !IGNORAR.some((i) => rel.startsWith(i))) acc.push(rel)
  }
  return acc
}

function conferir() {
  const problemas = []
  const destinos = new Map()
  let total = 0
  for (const [chave, itens] of Object.entries(grupos)) {
    for (const [o, d] of itens) {
      total++
      if (!existe(o) && !existe(d)) problemas.push(`origem inexistente: ${o} (${chave})`)
      if (destinos.has(d)) problemas.push(`destino repetido: ${d} (${chave} e ${destinos.get(d)})`)
      destinos.set(d, chave)
    }
  }
  console.log(`entradas: ${total}`)
  for (const [k, v] of Object.entries(grupos)) console.log(`  ${k}: ${v.length}`)
  return problemas
}

function planejar(chave) {
  const itens = grupos[chave]
  if (!itens) throw new Error(`chave desconhecida: ${chave}`)
  // Retomada: entradas cujo destino já existe (git mv feito, escrita interrompida) entram no mapa
  // e o arquivo é lido do destino, resolvendo os imports a partir do lugar antigo.
  const mapa = new Map(itens.filter(([o, d]) => o !== d && (existe(o) || existe(d))).map(([o, d]) => [o, d]))
  const reverso = new Map([...mapa].filter(([o, d]) => !existe(o) && existe(d)).map(([o, d]) => [d, o]))
  const existeAlvo = (a) => ehArquivo(a) || (mapa.has(a) && ehArquivo(mapa.get(a)))
  const arquivos = new Set([...PASTAS.flatMap((p) => listar(p)), 'electron.vite.config.ts'])
  const escritas = [] // { antigo, novo, conteudo, trocas }
  const RE = /(['"`])(\.{1,2}\/[^'"`\n]*?)\1/g
  for (const atual of arquivos) {
    if (!existe(atual)) continue
    const antigo = reverso.get(atual) ?? atual
    const novo = mapa.get(antigo) ?? antigo
    const texto = fs.readFileSync(path.join(raiz, atual), 'utf8')
    const trocas = []
    const saida = texto.replace(RE, (todo, asp, lit) => {
      const base = path.posix.dirname(antigo)
      const alvoSemExt = path.posix.normalize(path.posix.join(base, lit))
      for (const ext of EXTS) {
        const alvo = alvoSemExt + ext
        if (!existeAlvo(alvo)) continue
        const alvoNovo = mapa.get(alvo) ?? alvo
        let rel = path.posix.relative(path.posix.dirname(novo), alvoNovo)
        if (ext) {
          if (!alvoNovo.endsWith(ext)) return todo
          rel = rel.slice(0, -ext.length)
        }
        if (!rel.startsWith('.')) rel = './' + rel
        if (rel === lit) return todo
        trocas.push(`${lit} -> ${rel}`)
        return asp + rel + asp
      }
      return todo
    })
    if (novo !== atual || saida !== texto) escritas.push({ antigo, novo, conteudo: saida, trocas, mudou: saida !== texto })
  }
  return { mapa, escritas }
}

function gravar(arq, conteudo) {
  for (let i = 0; ; i++) {
    try { return fs.writeFileSync(arq, conteudo) } catch (e) { if (i >= 5) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300) }
  }
}

const [a1, a2] = process.argv.slice(2)
if (a1 === '--conferir') {
  const p = conferir()
  if (p.length) { console.log(p.join('\n')); process.exit(1) }
  console.log('sem apontamentos')
} else if (a1 === '--simular') {
  const { mapa, escritas } = planejar(a2)
  console.log(`${mapa.size} arquivos para mover; ${escritas.filter((e) => e.mudou).length} arquivos com imports reescritos`)
  for (const e of escritas.slice(0, 40)) {
    console.log(`${e.antigo}${e.novo !== e.antigo ? ' => ' + e.novo : ''}`)
    for (const t of e.trocas.slice(0, 5)) console.log('    ' + t)
  }
} else if (a1) {
  const { mapa, escritas } = planejar(a1)
  for (const [o, d] of mapa) {
    if (!existe(o)) continue
    fs.mkdirSync(path.dirname(path.join(raiz, d)), { recursive: true })
    execFileSync('git', ['mv', o, d], { cwd: raiz })
  }
  for (const e of escritas) if (e.mudou) gravar(path.join(raiz, e.novo), e.conteudo)
  console.log(`${mapa.size} movidos; ${escritas.filter((e) => e.mudou).length} reescritos`)
} else {
  console.log('uso: node mover.mjs --conferir | --simular <chave> | <chave>')
}

// Procura sobras no projeto (sem dependências: só node). Usado por testes/ui/estrutura/sem_orfaos.test.ts
// e executável à mão: `node testes/apoio/orfaos.mjs` (sai com 1 se achar algo).
//  1. arquivos de frontend/src que nenhuma entrada alcança pelo grafo de imports (resolvendo '@/');
//  2. testes que importam arquivo inexistente (relativo ou pelo alias '@/', 'vi.mock' incluído);
//  3. dependências do package.json que nenhum código, configuração ou script usa.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const src = path.join(raiz, 'frontend/src')
const IGNORADAS = new Set(['node_modules', 'out', 'graphify-out', 'openspec', '.claude', '.git', 'dados', 'dist', 'coverage', 'ferramentas'])
const EXT_CODIGO = /\.(ts|tsx|js|mjs|cjs|mts|cts)$/
const EXT_TEXTO = /\.(ts|tsx|js|mjs|cjs|mts|cts|json|yml|yaml|css|html|sh|md)$/

function listar(pasta) {
  if (!existsSync(pasta)) return []
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    if (IGNORADAS.has(e.name) || e.name.startsWith('.tmp')) return []
    const p = path.join(pasta, e.name)
    return e.isDirectory() ? listar(p) : [p]
  })
}
const rel = (p) => path.relative(raiz, p).split(path.sep).join('/')
const ler = (p) => readFileSync(p, 'utf8')

// Especificadores: from '...', import '...', import('...'), vi.mock('...'), vi.importActual('...'), @import "..." (css).
const RE_ESPEC = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bmock\s*\(\s*|\bimportActual\s*\(\s*|@import\s+(?:url\()?\s*)(['"])([^'"\n]+)\1/g

function especificadores(arquivo) {
  const texto = ler(arquivo)
  const achados = []
  for (const m of texto.matchAll(RE_ESPEC)) achados.push(m[2])
  return achados
}

// Resolve um especificador local (relativo ou '@/') para um arquivo existente; null se não existe.
function resolver(espec, de) {
  let base
  if (espec.startsWith('@/')) base = path.join(src, espec.slice(2))
  else if (espec.startsWith('.')) base = path.resolve(path.dirname(de), espec)
  else return undefined // pacote: não é local
  const candidatos = ['', '.ts', '.tsx', '.js', '.css', '.json', '/index.ts', '/index.tsx']
  for (const c of candidatos) {
    const f = base + c
    if (existsSync(f) && statSync(f).isFile()) return f
  }
  return null
}

// 1. Órfãos de frontend/src: o que main.tsx (e o index.html) não alcança.
function orfaos_do_src() {
  const alcancados = new Set()
  const fila = [path.join(src, 'main.tsx')]
  while (fila.length) {
    const atual = fila.pop()
    if (alcancados.has(atual) || !existsSync(atual)) continue
    alcancados.add(atual)
    if (!/\.(ts|tsx|css)$/.test(atual)) continue
    for (const e of especificadores(atual)) {
      const r = resolver(e, atual)
      if (r) fila.push(r)
    }
  }
  // .d.ts é ambiente (tipos globais), não importado.
  return listar(src)
    .filter((f) => !f.endsWith('.d.ts') && !alcancados.has(f))
    .map(rel)
}

// 2. Testes que importam arquivo inexistente.
function imports_quebrados() {
  const falhas = []
  for (const arquivo of listar(path.join(raiz, 'testes')).filter((f) => EXT_CODIGO.test(f))) {
    const dentro_de_ui = rel(arquivo).startsWith('testes/ui/')
    for (const e of especificadores(arquivo)) {
      const local = e.startsWith('.') || e.startsWith('@/')
      if (!local) continue
      if (!dentro_de_ui && !/frontend\//.test(e)) continue // os de backend/electron são de outra área
      if (resolver(e, arquivo) === null) falhas.push(`${rel(arquivo)}: '${e}'`)
    }
  }
  return falhas
}

// 3. Dependências sem uso.
function dependencias_sem_uso() {
  const pkg = JSON.parse(ler(path.join(raiz, 'package.json')))
  const nomes = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
  const textos = listar(raiz)
    .filter((f) => EXT_TEXTO.test(f) && !/package(-lock)?\.json$/.test(f) && !/\.md$/.test(f))
    .map((f) => ler(f))
  const scripts = Object.values(pkg.scripts ?? {}).join('\n')
  const todo = textos.join('\n') + '\n' + scripts
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  const usa = (nome) => {
    // especificador de import/require/mock/@import, ou referência em string de config (plugin, types, binário no script)
    const re = new RegExp(`(['"\`])${esc(nome)}(/[^'"\`]*)?\\1|@import\\s+["']${esc(nome)}|(^|[\\s;&|"'])${esc(nome)}(\\s|$)`, 'm')
    return re.test(todo)
  }
  const sem_uso = []
  for (const nome of nomes) {
    if (usa(nome)) continue
    if (nome.startsWith('@types/')) {
      const alvo = nome.slice(7)
      if (alvo === 'node' && /['"]node:/.test(todo)) continue
      if (usa(alvo.replace('__', '/'))) continue
    }
    sem_uso.push(nome)
  }
  return sem_uso
}

export function achar_sobras() {
  return {
    arquivos_sem_entrada: orfaos_do_src(),
    imports_quebrados: imports_quebrados(),
    dependencias_sem_uso: dependencias_sem_uso(),
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = achar_sobras()
  console.log(JSON.stringify(r, null, 2))
  process.exit(Object.values(r).some((l) => l.length > 0) ? 1 : 0)
}

// configuracao-provedores · 1.2 · Registro declarativo de provedores (D3), tabela `provedores`
// (D2) e resolução banco → ambiente → padrão lida a cada uso (D4).
import type { DatabaseSync } from 'node:sqlite'
import type { CifraSegredos } from './segredos'

export type TipoCampo = 'texto' | 'numero' | 'segredo'
export type SecaoProvedor = 'voz_ia' | 'publicacao'
export type OrigemValor = 'banco' | 'ambiente' | 'padrao' | 'nenhuma'

export interface CampoProvedor {
  id: string
  rotulo: string
  tipo: TipoCampo
  env?: string
  padrao?: number | string
  // Só para número: exige > 0 (o câmbio), além de finito e >= 0.
  positivo?: boolean
}

export interface DefinicaoProvedor {
  id: string
  nome: string
  secao: SecaoProvedor
  testavel?: boolean
  campos: CampoProvedor[]
}

// D3: a `vozes-gratis` e a `publicacao-automatica` só acrescentam entradas aqui.
export const REGISTRO_PROVEDORES: readonly DefinicaoProvedor[] = [
  {
    id: 'elevenlabs',
    nome: 'ElevenLabs',
    secao: 'voz_ia',
    testavel: true,
    campos: [
      { id: 'api_key', rotulo: 'Chave da API', tipo: 'segredo', env: 'ELEVENLABS_API_KEY' },
      { id: 'cota_creditos_mensal', rotulo: 'Cota mensal de créditos', tipo: 'numero', env: 'ELEVENLABS_COTA_CREDITOS', padrao: 10000 },
      { id: 'preco_credito_usd', rotulo: 'Preço do crédito (US$)', tipo: 'numero', env: 'ELEVENLABS_PRECO_CREDITO_USD', padrao: 0 },
      { id: 'cambio_brl', rotulo: 'Câmbio (R$ por US$)', tipo: 'numero', env: 'ELEVENLABS_CAMBIO_BRL', padrao: 1, positivo: true },
    ],
  },
  {
    id: 'youtube',
    nome: 'YouTube',
    secao: 'publicacao',
    campos: [
      { id: 'client_id', rotulo: 'Client ID', tipo: 'texto' },
      { id: 'client_secret', rotulo: 'Client Secret', tipo: 'segredo' },
    ],
  },
]

export const ERRO_LER_SEGREDO = 'Erro ao ler a chave, salve de novo'

export interface ValorResolvido {
  valor: string | number | null
  origem: OrigemValor
  erro?: string
}

export interface CampoListado {
  id: string
  rotulo: string
  tipo: TipoCampo
  configurado: boolean
  origem: OrigemValor
  final?: string
  valor?: string | number | null
  erro?: string
}

export interface ProvedorListado {
  id: string
  nome: string
  secao: SecaoProvedor
  testavel: boolean
  campos: CampoListado[]
}

// Mesmo formato dos campos do ElevenLabs em `Config` (backend/config.ts).
export interface ConfigEleven {
  elevenlabs_api_key: string | null
  elevenlabs_cota_creditos_mensal: number
  elevenlabs_preco_credito_usd: number
  elevenlabs_cambio_brl: number
}

type Ambiente = Record<string, string | undefined>
export type ValorEntrada = string | number | null | undefined

export interface OpcoesRepoProvedores {
  banco: DatabaseSync
  cifra: CifraSegredos
  env?: Ambiente
  agora?: () => number
}

// Mesma regra de `valor()` em backend/config.ts: trim, vazio vira indefinido.
function texto_definido(v: string | undefined): string | undefined {
  return v !== undefined && v.trim() !== '' ? v.trim() : undefined
}

function numero_aceito(campo: CampoProvedor, n: number): boolean {
  return Number.isFinite(n) && (campo.positivo ? n > 0 : n >= 0)
}

function definicao(provedor: string): DefinicaoProvedor {
  const def = REGISTRO_PROVEDORES.find((p) => p.id === provedor)
  if (!def) throw new Error(`Provedor desconhecido: ${provedor}`)
  return def
}

function definicao_campo(provedor: string, campo: string): CampoProvedor {
  const def = definicao(provedor).campos.find((c) => c.id === campo)
  if (!def) throw new Error(`Campo desconhecido no provedor ${provedor}: ${campo}`)
  return def
}

// Converte a entrada de `salvar` no texto a gravar; undefined = não mexer no campo.
function normalizar_entrada(provedor: string, campo: CampoProvedor, entrada: ValorEntrada): string | undefined {
  if (entrada === null || entrada === undefined) return undefined
  const bruto = typeof entrada === 'number' ? String(entrada) : entrada.trim()
  if (bruto === '') return undefined
  if (campo.tipo !== 'numero') return bruto
  const n = typeof entrada === 'number' ? entrada : Number(bruto)
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`${campo.rotulo} (${provedor}) precisa ser um número maior ou igual a zero.`)
  }
  if (campo.positivo && n <= 0) throw new Error(`${campo.rotulo} (${provedor}) precisa ser maior que zero.`)
  return String(n)
}

export function criar_repo_provedores(opcoes: OpcoesRepoProvedores) {
  const { banco, cifra } = opcoes
  const env = opcoes.env ?? process.env
  const agora = opcoes.agora ?? Date.now
  // Cache do segredo decifrado por (provedor, campo); guarda o cifrado para conferir.
  const cache = new Map<string, { cifrado: string; valor: string }>()
  const chave_cache = (provedor: string, campo: string) => `${provedor}\u0000${campo}`

  const ler_linha = banco.prepare('SELECT valor, secreto FROM provedores WHERE provedor = ? AND campo = ?')
  const gravar_linha = banco.prepare(
    `INSERT INTO provedores (provedor, campo, valor, secreto, atualizado_em) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (provedor, campo) DO UPDATE SET valor = excluded.valor, secreto = excluded.secreto,
       atualizado_em = excluded.atualizado_em`,
  )
  const apagar_linha = banco.prepare('DELETE FROM provedores WHERE provedor = ? AND campo = ?')

  // Grava os campos conhecidos; segredo vazio/ausente mantém o atual. Cifra tudo antes e
  // grava numa transação só: se a cifra ou a validação falhar, nada da chamada é gravado.
  async function salvar(provedor: string, campos: Record<string, ValorEntrada>): Promise<void> {
    definicao(provedor)
    const pendentes: { campo: string; valor: string; secreto: 0 | 1 }[] = []
    for (const [id, entrada] of Object.entries(campos)) {
      const def = definicao_campo(provedor, id)
      const texto = normalizar_entrada(provedor, def, entrada)
      if (texto === undefined) continue
      pendentes.push({ campo: id, valor: texto, secreto: def.tipo === 'segredo' ? 1 : 0 })
    }
    for (const p of pendentes) {
      if (!p.secreto) continue
      try {
        p.valor = await cifra.cifrar(p.valor)
      } catch {
        // Não repassa a causa: pode conter o segredo.
        throw new Error('Não foi possível cifrar a credencial. Nada foi salvo.')
      }
    }
    if (pendentes.length === 0) return
    const momento = agora()
    banco.exec('BEGIN')
    try {
      for (const p of pendentes) gravar_linha.run(provedor, p.campo, p.valor, p.secreto, momento)
      banco.exec('COMMIT')
    } catch (erro) {
      banco.exec('ROLLBACK')
      throw erro
    } finally {
      for (const p of pendentes) cache.delete(chave_cache(provedor, p.campo))
    }
  }

  function remover(provedor: string, campo: string): void {
    definicao_campo(provedor, campo)
    apagar_linha.run(provedor, campo)
    cache.delete(chave_cache(provedor, campo))
  }

  async function valor(provedor: string, campo: string): Promise<ValorResolvido> {
    const def = definicao_campo(provedor, campo)
    const linha = ler_linha.get(provedor, campo) as { valor: string; secreto: number } | undefined
    if (linha) {
      if (linha.secreto) {
        const chave = chave_cache(provedor, campo)
        const em_cache = cache.get(chave)
        if (em_cache && em_cache.cifrado === linha.valor) return { valor: em_cache.valor, origem: 'banco' }
        try {
          const decifrado = await cifra.decifrar(linha.valor)
          cache.set(chave, { cifrado: linha.valor, valor: decifrado })
          return { valor: decifrado, origem: 'banco' }
        } catch {
          return { valor: null, origem: 'banco', erro: ERRO_LER_SEGREDO }
        }
      }
      if (def.tipo === 'numero') {
        const n = Number(linha.valor)
        if (numero_aceito(def, n)) return { valor: n, origem: 'banco' }
      } else {
        return { valor: linha.valor, origem: 'banco' }
      }
    }
    // Ambiente lido a cada chamada (D4), nunca memoizado.
    const bruto = def.env ? texto_definido(env[def.env]) : undefined
    if (bruto !== undefined) {
      if (def.tipo !== 'numero') return { valor: bruto, origem: 'ambiente' }
      const n = Number(bruto)
      // Como em config.ts: número inválido no ambiente cai no padrão.
      if (numero_aceito(def, n)) return { valor: n, origem: 'ambiente' }
    }
    if (def.padrao !== undefined) return { valor: def.padrao, origem: 'padrao' }
    return { valor: null, origem: 'nenhuma' }
  }

  // Para a API (D5): nunca o segredo inteiro, só os 4 últimos caracteres.
  async function listar(): Promise<ProvedorListado[]> {
    const saida: ProvedorListado[] = []
    for (const prov of REGISTRO_PROVEDORES) {
      const campos: CampoListado[] = []
      for (const def of prov.campos) {
        const r = await valor(prov.id, def.id)
        const item: CampoListado = {
          id: def.id,
          rotulo: def.rotulo,
          tipo: def.tipo,
          configurado: r.origem === 'banco' || r.origem === 'ambiente',
          origem: r.origem,
        }
        if (def.tipo === 'segredo') {
          if (typeof r.valor === 'string' && r.valor !== '') item.final = r.valor.slice(-4)
        } else {
          item.valor = r.valor
        }
        if (r.erro) item.erro = r.erro
        campos.push(item)
      }
      saida.push({ id: prov.id, nome: prov.nome, secao: prov.secao, testavel: prov.testavel ?? false, campos })
    }
    return saida
  }

  async function numero_eleven(campo: string): Promise<number> {
    const r = await valor('elevenlabs', campo)
    if (typeof r.valor === 'number') return r.valor
    return Number(definicao_campo('elevenlabs', campo).padrao ?? 0)
  }

  async function config_eleven(): Promise<ConfigEleven> {
    const chave = await valor('elevenlabs', 'api_key')
    return {
      elevenlabs_api_key: typeof chave.valor === 'string' ? chave.valor : null,
      elevenlabs_cota_creditos_mensal: await numero_eleven('cota_creditos_mensal'),
      elevenlabs_preco_credito_usd: await numero_eleven('preco_credito_usd'),
      elevenlabs_cambio_brl: await numero_eleven('cambio_brl'),
    }
  }

  return { salvar, remover, valor, listar, config_eleven }
}

export type RepoProvedores = ReturnType<typeof criar_repo_provedores>

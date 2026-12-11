// narracao-primeiro · 4.4 · Apoio dos testes da linha do tempo: servidor temporário, projeto com cenas,
// áudio WAV mínimo e palavras gravadas direto no banco.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type DepsServidor, type InstanciaServidor } from '../../backend/nucleo/servidor'
import { fonte_sistema } from '../../backend/sistema/perfil_recursos'
import { pasta_cena } from '../../backend/nucleo/caminhos'
import { canal_padrao } from './canal_padrao'

export interface CenaFalsa {
  fala: string | null
  // Duração do áudio em segundos; null = sem áudio.
  audio_s: number | null
  // Palavras relativas à cena; null = sem palavras.
  palavras: Array<{ texto: string; inicio: number; fim: number }> | null
  imagem?: boolean
}

export interface Ambiente {
  dir: string
  workspace: string
  inst: InstanciaServidor
  base: string
  parar: () => Promise<void>
}

export function wav(segundos: number): Buffer {
  const taxa = 8000
  const dados = Buffer.alloc(taxa * segundos)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0, 'ascii')
  h.writeUInt32LE(36 + dados.length, 4)
  h.write('WAVEfmt ', 8, 'ascii')
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(taxa, 24)
  h.writeUInt32LE(taxa, 28)
  h.writeUInt16LE(1, 32)
  h.writeUInt16LE(8, 34)
  h.write('data', 36, 'ascii')
  h.writeUInt32LE(dados.length, 40)
  return Buffer.concat([h, dados])
}

export async function criar_ambiente(extra: Partial<DepsServidor> = {}): Promise<Ambiente> {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-linha-'))
  const workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  const inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    sondar: async () => 9,
    ...extra,
  })
  await inst.iniciar()
  const base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  if (res.status !== 200) throw new Error(`workspace: ${res.status}`)
  return {
    dir, workspace, inst, base,
    parar: async () => {
      await inst.parar()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

// Cria o projeto (episódio 1) com as cenas dadas; a assinatura de voz de cada cena é `voz-<ordem>`.
export async function criar_projeto_com_cenas(amb: Ambiente, cenas: CenaFalsa[]): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${amb.base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Linha', num_cenas: cenas.length, canal_id: await canal_padrao(amb.base), formato_id: 'pronto:ficcao' }),
  })
  const { projeto } = (await res.json()) as { projeto: { id: string; alias: string } }
  const insere = amb.inst.banco.prepare(
    `INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em, episodio, duracao_s,
       assinatura_voz, voz_palavras, voz_palavras_assinatura) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  cenas.forEach((c, i) => {
    const ordem = i + 1
    insere.run(
      `cena-${projeto.id}-${ordem}`, projeto.id, ordem, `desc ${ordem}`, c.fala, 'narrador', '1', Date.now(), 1, 5,
      `voz-${ordem}`, c.palavras ? JSON.stringify(c.palavras) : null, c.palavras ? `voz-${ordem}` : null,
    )
    const pasta = pasta_cena(amb.workspace, projeto.alias, ordem)
    mkdirSync(pasta, { recursive: true })
    if (c.audio_s !== null) writeFileSync(path.join(pasta, 'audio.wav'), wav(c.audio_s))
    if (c.imagem) writeFileSync(path.join(pasta, 'imagem.png'), 'x')
  })
  return projeto
}

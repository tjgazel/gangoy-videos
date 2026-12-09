// configuracao-provedores · 1.1 · Cifra de segredos (design D1):
//  - a cifra injetável (falsa) faz a volta completa e o cifrado não contém o texto puro;
//  - a cifra DPAPI manda o segredo pela entrada padrão, nunca por argumento;
//  - um erro do processo vira um erro em pt-BR sem o texto original nem o stderr cru;
//  - só no Windows: volta completa com a DPAPI real.
import { describe, expect, it } from 'vitest'
import { cifra_falsa, criar_cifra_dpapi, type ExecutarProcessoSegredos } from '../../../backend/provedores/segredos'

const SEGREDO = 'chave-super-secreta-çãé-123'

describe('cifra_falsa', () => {
  it('faz a volta completa e o cifrado não contém o texto puro', async () => {
    const cifra = cifra_falsa()
    const cifrado = await cifra.cifrar(SEGREDO)
    expect(cifrado).not.toContain(SEGREDO)
    expect(cifrado).not.toContain('secreta')
    expect(await cifra.decifrar(cifrado)).toBe(SEGREDO)
  })

  it('recusa decifrar algo que não veio dela', async () => {
    await expect(cifra_falsa().decifrar('qualquer-coisa')).rejects.toThrow(/credencial/)
  })
})

describe('criar_cifra_dpapi com executar falso', () => {
  it('manda o segredo pela entrada padrão (em base64) e nunca por argumento', async () => {
    const chamadas: { binario: string; args: string[]; entrada: string }[] = []
    const executar: ExecutarProcessoSegredos = async (binario, args, entrada) => {
      chamadas.push({ binario, args, entrada })
      return '  QUJD\r\n'
    }
    const cifrado = await criar_cifra_dpapi(executar).cifrar(SEGREDO)

    expect(cifrado).toBe('QUJD')
    expect(chamadas).toHaveLength(1)
    const [chamada] = chamadas
    expect(chamada.binario).toMatch(/powershell/i)
    expect(chamada.args).toContain('-NoProfile')
    expect(chamada.args).toContain('-NonInteractive')
    const base64_segredo = Buffer.from(SEGREDO, 'utf8').toString('base64')
    for (const arg of chamada.args) {
      expect(arg).not.toContain(SEGREDO)
      expect(arg).not.toContain(base64_segredo)
    }
    expect(chamada.args.join(' ')).toContain('Protect')
    expect(chamada.entrada.trim()).toBe(base64_segredo)
  })

  it('decifra: manda o cifrado pela entrada padrão e decodifica a saída em UTF-8', async () => {
    const chamadas: { args: string[]; entrada: string }[] = []
    const executar: ExecutarProcessoSegredos = async (_binario, args, entrada) => {
      chamadas.push({ args, entrada })
      return Buffer.from(SEGREDO, 'utf8').toString('base64') + '\r\n'
    }
    const texto = await criar_cifra_dpapi(executar).decifrar('Q0lGUkFETw==')

    expect(texto).toBe(SEGREDO)
    expect(chamadas[0].args.join(' ')).toContain('Unprotect')
    expect(chamadas[0].args.join(' ')).not.toContain('Q0lGUkFETw==')
    expect(chamadas[0].entrada.trim()).toBe('Q0lGUkFETw==')
  })

  it('erro do processo vira erro em pt-BR sem o segredo nem o stderr cru', async () => {
    const executar: ExecutarProcessoSegredos = async () => {
      throw new Error(`falhou: stderr com ${SEGREDO}`)
    }
    const cifra = criar_cifra_dpapi(executar)

    const erro_cifrar = await cifra.cifrar(SEGREDO).catch((e: unknown) => e)
    expect(erro_cifrar).toBeInstanceOf(Error)
    expect((erro_cifrar as Error).message).toBe('Não foi possível cifrar a credencial com a proteção do Windows.')
    expect(String((erro_cifrar as Error).stack)).not.toContain(SEGREDO)

    const erro_decifrar = await cifra.decifrar('QUJD').catch((e: unknown) => e)
    expect((erro_decifrar as Error).message).toBe('Não foi possível decifrar a credencial com a proteção do Windows.')
    expect((erro_decifrar as Error).message).not.toContain(SEGREDO)
  })

  it('saída vazia do processo também vira erro em pt-BR', async () => {
    const executar: ExecutarProcessoSegredos = async () => '   '
    await expect(criar_cifra_dpapi(executar).cifrar(SEGREDO)).rejects.toThrow(
      'Não foi possível cifrar a credencial com a proteção do Windows.',
    )
  })
})

describe('criar_cifra_dpapi real', () => {
  it.skipIf(process.platform !== 'win32')(
    'faz a volta completa com a DPAPI do Windows',
    async () => {
      const cifra = criar_cifra_dpapi()
      const texto = 'teste-çãé-123'
      const cifrado = await cifra.cifrar(texto)
      expect(cifrado).not.toContain(texto)
      expect(cifrado).toMatch(/^[A-Za-z0-9+/]+=*$/)
      expect(await cifra.decifrar(cifrado)).toBe(texto)
    },
    15_000,
  )
})

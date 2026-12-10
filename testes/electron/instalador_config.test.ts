// endurecer-app · 6.1 · Configuração do instalador NSIS por usuário (D12).
// Lê o electron-builder.yml como texto (sem parser de YAML) e confere as chaves que importam.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.join(__dirname, '..', '..')

function ler(relativo: string): string {
  return readFileSync(path.join(raiz, relativo), 'utf8')
}

// Bloco de uma chave de primeiro nível: da linha `chave:` até a próxima chave sem recuo.
function bloco(yaml: string, chave: string): string {
  const linhas = yaml.split(/\r?\n/)
  const inicio = linhas.findIndex((l) => l.startsWith(`${chave}:`))
  if (inicio < 0) return ''
  const fim = linhas.findIndex((l, i) => i > inicio && /^[A-Za-z]/.test(l))
  return linhas.slice(inicio, fim < 0 ? undefined : fim).join('\n')
}

describe('electron-builder.yml', () => {
  const yaml = ler('electron-builder.yml')

  it('instala por usuário, sem elevação e sem trocar a pasta', () => {
    const nsis = bloco(yaml, 'nsis')
    expect(nsis).toMatch(/^\s+perMachine:\s*false\s*$/m)
    expect(nsis).toMatch(/^\s+oneClick:\s*false\s*$/m)
    expect(nsis).toMatch(/^\s+allowToChangeInstallationDirectory:\s*false\s*$/m)
  })

  it('não põe o bundle do Remotion no asar (ele vai por extraResources)', () => {
    expect(bloco(yaml, 'files')).toMatch(/!out\/video-bundle\/\*\*/)
    expect(bloco(yaml, 'extraResources')).toMatch(/out\/video-bundle/)
  })

  it('leva as migrations em extraResources', () => {
    expect(bloco(yaml, 'extraResources')).toMatch(/banco\/migrations/)
  })

  it('leva o script de TTS em extraFiles para ferramentas/tts', () => {
    const extra = bloco(yaml, 'extraFiles')
    expect(extra).toMatch(/from:\s*ferramentas\/tts/)
    expect(extra).toMatch(/to:\s*ferramentas\/tts/)
  })

  // 6.2 · Atualização preserva ferramentas\ (D12).
  it('nsis.include aponta para electron/instalador/installer.nsh', () => {
    expect(bloco(yaml, 'nsis')).toMatch(/^\s+include:\s*electron\/instalador\/installer\.nsh\s*$/m)
  })

  it('o installer.nsh define customRemoveFiles e preserva ferramentas na atualização', () => {
    const nsh = ler('electron/instalador/installer.nsh')
    expect(nsh).toMatch(/^!macro customRemoveFiles\s*$/m)
    expect(nsh).toMatch(/\$\{isUpdated\}/)
    expect(nsh).toMatch(/StrCmp \$R1 "ferramentas" gangoy_remover_proximo/)
    expect(nsh).toMatch(/StrCmp \$R1 "dados" gangoy_remover_proximo/)
  })

  it('o package.json tem o script dist (build completo, com o video-bundle, antes do instalador)', () => {
    const pkg = JSON.parse(ler('package.json')) as { scripts: Record<string, string> }
    expect(pkg.scripts.dist).toMatch(/npm run build && electron-builder --win nsis/)
  })
})

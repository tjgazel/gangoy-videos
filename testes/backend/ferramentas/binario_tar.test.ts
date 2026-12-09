// O tar do PATH pode ser o GNU tar do Git Bash, que lê "D:\..." como host remoto
// ("Cannot connect to D: resolve failed"). No Windows, a extração usa o bsdtar do System32.
import { describe, expect, it } from 'vitest'
import { binario_tar } from '../../../backend/ferramentas/instalar_ferramentas'

describe('binario_tar', () => {
  it('Windows: usa o tar.exe do System32 quando ele existe', () => {
    expect(binario_tar('win32', 'C:\\Windows', () => true)).toBe('C:\\Windows\\System32\\tar.exe')
  })

  it('Windows sem SystemRoot: usa C:\\Windows', () => {
    expect(binario_tar('win32', '', () => true)).toBe('C:\\Windows\\System32\\tar.exe')
  })

  it('Windows sem o tar.exe do sistema, ou outra plataforma: cai no tar do PATH', () => {
    expect(binario_tar('win32', 'C:\\Windows', () => false)).toBe('tar')
    expect(binario_tar('linux', undefined, () => true)).toBe('tar')
  })
})

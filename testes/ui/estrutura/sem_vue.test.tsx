// O renderer é só React: sem Vue, Vuetify, Pinia nem arquivo .vue (change frontend-react, D2).
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.resolve(__dirname, '../../..')
const pacotes_vue = ['vue', 'vuetify', 'pinia', 'vue-router', 'reka-ui', '@vue/test-utils', '@vitejs/plugin-vue', '@lucide/vue', '@vueuse/core', 'vue-tsc']

function listar(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(pasta, e.name)
    return e.isDirectory() ? listar(p) : [p]
  })
}

describe('sem Vue', () => {
  it('o package.json não declara nenhum pacote do ecossistema Vue', () => {
    const pkg = JSON.parse(readFileSync(path.join(raiz, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const declarados = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(declarados.filter((n) => pacotes_vue.includes(n))).toEqual([])
  })

  it('não há .vue em frontend/src nem em testes', () => {
    const vues = [...listar(path.join(raiz, 'frontend')), ...listar(path.join(raiz, 'testes'))].filter((f) => f.endsWith('.vue'))
    expect(vues).toEqual([])
  })

  it('nenhum arquivo do renderer ou dos testes importa pacote Vue', () => {
    const re = new RegExp(`from\s+['"](${pacotes_vue.map((n) => n.replace(/[/@]/g, '\$&')).join('|')})(/[^'"]*)?['"]`)
    const achados = [...listar(path.join(raiz, 'frontend/src')), ...listar(path.join(raiz, 'testes/ui'))]
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('sem_vue.test.tsx'))
      .filter((f) => re.test(readFileSync(f, 'utf8')))
    expect(achados).toEqual([])
  })

  it('o index.html aponta para main.tsx e o typecheck do web não usa vue-tsc', () => {
    expect(readFileSync(path.join(raiz, 'frontend/index.html'), 'utf8')).toContain('/src/main.tsx')
    const pkg = JSON.parse(readFileSync(path.join(raiz, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(pkg.scripts.typecheck).toContain('tsc --noEmit -p tsconfig.web.json')
    expect(pkg.scripts.typecheck).not.toContain('vue-tsc')
  })
})

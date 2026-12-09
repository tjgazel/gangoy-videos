// Kit de interface (estudio-base, tarefa 3.1): alias '@', CSS do tema e montagem
// de um componente com classes do Tailwind dentro do contêiner `.estudio`.
// O happy-dom não processa o Tailwind; aqui garantimos a ligação (alias, import,
// montagem) e, lendo o arquivo, que o tema não traz o preflight global (D1).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
// Import via alias: prova que '@' → frontend/src no projeto de UI.
import '@/estilos/estudio.css'
import { rotulo_job } from '@/rotulos'

const CAMINHO_CSS = path.resolve(__dirname, '../../frontend/src/estilos/estudio.css')

const Painel = defineComponent({
  setup: () => () =>
    h('div', { class: 'estudio' }, [
      h('section', { class: 'bg-background text-foreground p-4 rounded-lg' }, 'Estúdio'),
    ]),
})

describe('tema do estúdio', () => {
  it('resolve o alias @ para frontend/src', () => {
    expect(typeof rotulo_job).toBe('function')
  })

  it('monta o componente com as classes utilitárias dentro de .estudio', () => {
    const w = mount(Painel)
    expect(w.classes()).toContain('estudio')
    const secao = w.get('section')
    expect(secao.classes()).toEqual(
      expect.arrayContaining(['bg-background', 'text-foreground', 'p-4', 'rounded-lg']),
    )
    expect(secao.text()).toBe('Estúdio')
  })

  it('estudio.css importa o Tailwind sem preflight, restringe as fontes e define o tema no :root', () => {
    const css = readFileSync(CAMINHO_CSS, 'utf8')
    expect(css).not.toMatch(/preflight/i)
    expect(css).not.toContain('@import "tailwindcss";')
    expect(css).toContain('@import "tailwindcss/theme.css" layer(theme);')
    // D1b: utilitários sem varredura automática; só as pastas novas por @source.
    expect(css).toContain('@import "tailwindcss/utilities.css" layer(utilities) source(none) important;')
    expect(css).toContain('@source "../components";')
    // D1b: variáveis no :root (escuro) e :root.claro (claro), para o conteúdo teleportado.
    expect(css).toMatch(/^:root \{/m)
    expect(css).toMatch(/^:root\.claro \{/m)
    expect(css).not.toContain('.estudio.claro')
    expect(css).toContain('@theme inline')
    expect(css).toContain('--background:')
  })
})

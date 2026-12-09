// Kit base do shadcn-vue (estudio-base, tarefa 3.2): button, card, badge, input,
// label e textarea copiados para frontend/src/components/ui. O happy-dom não
// processa o Tailwind; conferimos a montagem, as classes de variante (cva + cn)
// e o comportamento (as-child do Reka, v-model).
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

describe('cn', () => {
  it('junta classes e resolve conflitos do Tailwind', () => {
    expect(cn('px-2 py-1', false && 'hidden', 'px-4')).toBe('py-1 px-4')
  })
})

describe('kit base do estúdio', () => {
  it('Button com variant outline e size sm renderiza <button> com as classes da variante', () => {
    const w = mount(Button, {
      props: { variant: 'outline', size: 'sm' },
      slots: { default: () => 'Salvar' },
    })
    expect(w.element.tagName).toBe('BUTTON')
    expect(w.text()).toBe('Salvar')
    expect(w.classes()).toEqual(expect.arrayContaining(['border', 'bg-background', 'h-8', 'px-3']))
    expect(w.classes()).not.toContain('bg-primary')
    expect(w.attributes('data-variant')).toBe('outline')
  })

  it('Button com as-child repassa as classes para o <a> filho', () => {
    const w = mount(Button, {
      props: { asChild: true },
      slots: { default: () => h('a', { href: '#canais' }, 'Canais') },
    })
    expect(w.element.tagName).toBe('A')
    expect(w.attributes('href')).toBe('#canais')
    expect(w.classes()).toContain('bg-primary')
    expect(w.find('button').exists()).toBe(false)
  })

  it('Card monta header, título e conteúdo com os data-slot', () => {
    const w = mount(Card, {
      slots: {
        default: () => [
          h(CardHeader, () => h(CardTitle, () => 'Canal')),
          h(CardContent, () => 'Conteúdo'),
        ],
      },
    })
    expect(w.attributes('data-slot')).toBe('card')
    expect(w.classes()).toContain('bg-card')
    expect(w.get('[data-slot="card-title"]').text()).toBe('Canal')
    expect(w.get('[data-slot="card-content"]').text()).toBe('Conteúdo')
  })

  it('Badge renderiza com a variante padrão e aceita secondary', () => {
    const padrao = mount(Badge, { slots: { default: () => 'novo' } })
    expect(padrao.text()).toBe('novo')
    expect(padrao.classes()).toContain('bg-primary')
    const sec = mount(Badge, { props: { variant: 'secondary' }, slots: { default: () => 'x' } })
    expect(sec.classes()).toContain('bg-secondary')
  })

  it('Input e Textarea funcionam com v-model; Label aponta para o campo', async () => {
    const nome = ref('Gangoy')
    const texto = ref('')
    const Form = defineComponent({
      setup: () => () =>
        h('div', [
          h(Label, { for: 'nome' }, () => 'Nome'),
          h(Input, {
            id: 'nome',
            modelValue: nome.value,
            'onUpdate:modelValue': (v: string | number) => (nome.value = String(v)),
          }),
          h(Textarea, {
            modelValue: texto.value,
            'onUpdate:modelValue': (v: string | number) => (texto.value = String(v)),
          }),
        ]),
    })
    const w = mount(Form)
    const label = w.get('label')
    expect(label.text()).toBe('Nome')
    expect(label.attributes('for')).toBe('nome')

    const input = w.get('input')
    // O tsconfig.node (que inclui os testes) não tem a lib DOM.
    expect((input.element as unknown as { value: string }).value).toBe('Gangoy')
    await input.setValue('Estúdio')
    expect(nome.value).toBe('Estúdio')

    const area = w.get('textarea')
    expect(area.attributes('data-slot')).toBe('textarea')
    await area.setValue('Roteiro')
    expect(texto.value).toBe('Roteiro')
  })
})

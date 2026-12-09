// Kit interativo do shadcn-vue (estudio-base, tarefa 3.3): dialog, tabs, switch e
// sidebar (Reka UI por baixo). O conteúdo do Dialog é teleportado para o body,
// então montamos com attachTo e procuramos em document.body.
import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '@/components/ui/sidebar'

// O tsconfig.node (que inclui os testes) não tem a lib DOM.
type CorpoDom = { querySelector(s: string): { textContent: string | null } | null; innerHTML: string }
const corpo = (globalThis as unknown as { document: { body: CorpoDom } }).document.body

let montados: VueWrapper[] = []
afterEach(() => {
  montados.forEach((w) => w.unmount())
  montados = []
  corpo.innerHTML = ''
})

describe('kit interativo do estúdio', () => {
  it('Dialog abre ao clicar no gatilho e mostra o título no body', async () => {
    const Tela = defineComponent({
      setup: () => () =>
        h(Dialog, null, () => [
          h(DialogTrigger, null, () => 'Abrir'),
          h(DialogContent, null, () => [
            h(DialogTitle, null, () => 'Novo canal'),
            h(DialogDescription, null, () => 'Preencha os dados'),
          ]),
        ]),
    })
    const w = mount(Tela, { attachTo: corpo as never })
    montados.push(w)
    expect(corpo.querySelector('[data-slot="dialog-title"]')).toBeNull()

    await w.get('button').trigger('click')
    await flushPromises()

    const titulo = corpo.querySelector('[data-slot="dialog-title"]')
    expect(titulo?.textContent).toBe('Novo canal')
    expect(corpo.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('Tabs troca o conteúdo ao pressionar outro gatilho', async () => {
    const aba = ref('geral')
    const Tela = defineComponent({
      setup: () => () =>
        h(
          Tabs,
          { modelValue: aba.value, 'onUpdate:modelValue': (v: string | number) => (aba.value = String(v)) },
          () => [
            h(TabsList, null, () => [
              h(TabsTrigger, { value: 'geral' }, () => 'Geral'),
              h(TabsTrigger, { value: 'vozes' }, () => 'Vozes'),
            ]),
            h(TabsContent, { value: 'geral' }, () => 'Conteúdo geral'),
            h(TabsContent, { value: 'vozes' }, () => 'Conteúdo vozes'),
          ],
        ),
    })
    const w = mount(Tela, { attachTo: corpo as never })
    montados.push(w)
    expect(w.text()).toContain('Conteúdo geral')
    expect(w.text()).not.toContain('Conteúdo vozes')

    const gatilhos = w.findAll('[role="tab"]')
    // O TabsTrigger do Reka ativa a aba no mousedown (botão esquerdo, sem ctrl).
    await gatilhos[1].trigger('mousedown', { button: 0, ctrlKey: false })
    await flushPromises()

    expect(aba.value).toBe('vozes')
    expect(gatilhos[1].attributes('data-state')).toBe('active')
    expect(w.text()).toContain('Conteúdo vozes')
    expect(w.text()).not.toContain('Conteúdo geral')
  })

  it('Switch liga com clique e emite o novo valor', async () => {
    const ligado = ref(false)
    const Tela = defineComponent({
      setup: () => () =>
        h(Switch, {
          modelValue: ligado.value,
          'onUpdate:modelValue': (v: boolean) => (ligado.value = v),
        }),
    })
    const w = mount(Tela)
    const botao = w.get('[role="switch"]')
    expect(botao.attributes('data-state')).toBe('unchecked')

    await botao.trigger('click')
    await flushPromises()

    expect(ligado.value).toBe(true)
    expect(w.get('[role="switch"]').attributes('data-state')).toBe('checked')
  })

  it('SidebarProvider com Sidebar e menu monta sem erro', () => {
    const Tela = defineComponent({
      setup: () => () =>
        h(SidebarProvider, null, () =>
          h(Sidebar, null, () =>
            h(SidebarContent, null, () =>
              h(SidebarMenu, null, () =>
                h(SidebarMenuItem, null, () => h(SidebarMenuButton, null, () => 'Canais')),
              ),
            ),
          ),
        ),
    })
    const w = mount(Tela, { attachTo: corpo as never })
    montados.push(w)
    expect(w.find('[data-slot="sidebar-wrapper"]').exists()).toBe(true)
    expect(w.text()).toContain('Canais')
  })
})

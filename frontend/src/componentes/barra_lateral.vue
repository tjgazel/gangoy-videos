<script setup lang="ts">
// Barra lateral do estúdio (estudio-base, D4): Sidebar do shadcn-vue recolhível em ícones
// (56 px recolhida, 220 px aberta), destinos com o item ativo pelo primeiro segmento da rota,
// rodapé com Configurações e alternar tema. A preferência aberta/recolhida fica no localStorage.
import type { Component } from 'vue'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Boxes, Clapperboard, Compass, House, ListChecks, Moon, PanelLeft, Settings, Sun, Tv, Wrench } from '@lucide/vue'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '@/components/ui/sidebar'
import { useTemaStore } from '../stores/tema'

const emit = defineEmits<{
  // Largura atual em px, para o App reservar o espaço no layout do Vuetify.
  largura: [px: number]
}>()

const LARGURA_ABERTA = 220
const LARGURA_RECOLHIDA = 56
const CHAVE_ABERTA = 'gangoy.barra_lateral.aberta'

type Destino = 'inicio' | 'canais' | 'descobrir' | 'fila' | 'modelos' | 'sistema' | 'configuracoes'

interface Item {
  id: Destino
  rotulo: string
  caminho: string
  icone: Component
}

const itens: Item[] = [
  { id: 'inicio', rotulo: 'Início', caminho: '/inicio', icone: House },
  { id: 'canais', rotulo: 'Canais', caminho: '/canais', icone: Tv },
  { id: 'descobrir', rotulo: 'Descobrir', caminho: '/descobrir', icone: Compass },
  { id: 'fila', rotulo: 'Fila e GPU', caminho: '/fila', icone: ListChecks },
  { id: 'modelos', rotulo: 'Modelos', caminho: '/modelos', icone: Boxes },
  { id: 'sistema', rotulo: 'Sistema', caminho: '/sistema', icone: Wrench },
]
const configuracoes: Item = { id: 'configuracoes', rotulo: 'Configurações', caminho: '/configuracoes', icone: Settings }

// Primeiro segmento da rota → destino marcado (rotas filhas e telas da série marcam Canais).
const MAPA_SEGMENTOS: Record<string, Destino> = {
  inicio: 'inicio',
  canais: 'canais',
  projetos: 'canais',
  series: 'canais',
  descobrir: 'descobrir',
  referencias: 'descobrir',
  fila: 'fila',
  jobs: 'fila',
  modelos: 'modelos',
  sistema: 'sistema',
  configuracoes: 'configuracoes',
}

const rota = useRoute()
const ativo = computed<Destino | undefined>(() => {
  const segmento = rota.path.split('/').filter(Boolean)[0] ?? ''
  return MAPA_SEGMENTOS[segmento]
})

function ler_preferencia(): boolean {
  try {
    return localStorage.getItem(CHAVE_ABERTA) !== 'false'
  } catch {
    return true
  }
}

const aberta = ref(ler_preferencia())
watch(
  aberta,
  (valor, anterior) => {
    if (anterior !== undefined) {
      try {
        localStorage.setItem(CHAVE_ABERTA, String(valor))
      } catch {
        /* sem localStorage: a preferência só vale nesta sessão */
      }
    }
    emit('largura', valor ? LARGURA_ABERTA : LARGURA_RECOLHIDA)
  },
  { immediate: true },
)

const tema = useTemaStore()
const rotulo_tema = computed(() => (tema.atual === 'claro' ? 'Usar tema escuro' : 'Usar tema claro'))

async function alternar_tema() {
  try {
    await tema.alternar()
  } catch (erro) {
    // API fora do ar: o tema não persiste; o usuário ainda vê o estado local.
    console.error('Falha ao alternar o tema:', erro)
  }
}

const estilo_larguras = {
  '--sidebar-width': `${LARGURA_ABERTA}px`,
  '--sidebar-width-icon': `${LARGURA_RECOLHIDA}px`,
}
</script>

<template>
  <div class="estudio contents" data-testid="barra-lateral">
    <!-- O style vai no Provider: ele mesmo define --sidebar-width inline, e o style passado por fora vence. -->
    <SidebarProvider v-model:open="aberta" class="contents" :style="estilo_larguras">
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem class="flex items-center gap-1">
              <div class="flex h-10 min-w-0 flex-1 items-center gap-2 px-2 group-data-[collapsible=icon]:hidden">
                <Clapperboard class="size-5 shrink-0 text-sidebar-primary" aria-hidden="true" />
                <span class="truncate text-sm font-semibold">Gangoy Vídeos</span>
              </div>
              <SidebarMenuButton
                class="w-8 shrink-0 justify-center"
                :aria-label="aberta ? 'Recolher a barra lateral' : 'Abrir a barra lateral'"
                :tooltip="aberta ? undefined : 'Gangoy Vídeos · abrir a barra'"
                data-testid="recolher-barra"
                @click="aberta = !aberta"
              >
                <PanelLeft />
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem v-for="item in itens" :key="item.id">
                  <SidebarMenuButton as-child :is-active="ativo === item.id" :tooltip="item.rotulo">
                    <RouterLink
                      :to="item.caminho"
                      :aria-current="ativo === item.id ? 'page' : undefined"
                      :data-testid="`barra-${item.id}`"
                    >
                      <component :is="item.icone" />
                      <span>{{ item.rotulo }}</span>
                    </RouterLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton as-child :is-active="ativo === 'configuracoes'" :tooltip="configuracoes.rotulo">
                <RouterLink
                  :to="configuracoes.caminho"
                  :aria-current="ativo === 'configuracoes' ? 'page' : undefined"
                  data-testid="barra-configuracoes"
                >
                  <Settings />
                  <span>{{ configuracoes.rotulo }}</span>
                </RouterLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                :tooltip="rotulo_tema"
                :aria-label="rotulo_tema"
                data-testid="alternar-tema"
                @click="alternar_tema"
              >
                <Moon v-if="tema.atual === 'claro'" />
                <Sun v-else />
                <span>{{ tema.atual === 'claro' ? 'Tema escuro' : 'Tema claro' }}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    </SidebarProvider>
  </div>
</template>

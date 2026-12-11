// Barra lateral do estúdio: Sidebar do kit recolhível em ícones
// (56 px recolhida, 220 px aberta), item ativo pelo primeiro segmento da rota, rodapé com Configurações e tema.
// Recebe o conteúdo da página como filhos, porque o SidebarProvider precisa envolver a barra e o SidebarInset.
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { Boxes, Compass, House, LayoutTemplate, ListChecks, Moon, PanelLeft, Settings, Sun, Tv, Wrench } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import simbolo from '@/marca/simbolo.svg'
import angoy from '@/marca/angoy.svg'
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
import { useTemaStore } from '@/stores/tema'

const LARGURA_ABERTA = 220
const LARGURA_RECOLHIDA = 56
const CHAVE_ABERTA = 'gangoy.barra_lateral.aberta'

type Destino = 'inicio' | 'canais' | 'descobrir' | 'formatos' | 'fila' | 'modelos' | 'sistema' | 'configuracoes'

interface Item {
  id: Destino
  rotulo: string
  caminho: string
  Icone: LucideIcon
}

const itens: Item[] = [
  { id: 'inicio', rotulo: 'Início', caminho: '/inicio', Icone: House },
  { id: 'canais', rotulo: 'Canais', caminho: '/canais', Icone: Tv },
  { id: 'descobrir', rotulo: 'Descobrir', caminho: '/descobrir', Icone: Compass },
  { id: 'formatos', rotulo: 'Formatos', caminho: '/formatos', Icone: LayoutTemplate },
  { id: 'fila', rotulo: 'Fila e GPU', caminho: '/fila', Icone: ListChecks },
  { id: 'modelos', rotulo: 'Modelos', caminho: '/modelos', Icone: Boxes },
  { id: 'sistema', rotulo: 'Sistema', caminho: '/sistema', Icone: Wrench },
]

// Primeiro segmento da rota → destino marcado (rotas filhas e telas da série marcam Canais).
const MAPA_SEGMENTOS: Record<string, Destino> = {
  inicio: 'inicio',
  canais: 'canais',
  projetos: 'canais',
  series: 'canais',
  descobrir: 'descobrir',
  referencias: 'descobrir',
  formatos: 'formatos',
  fila: 'fila',
  jobs: 'fila',
  modelos: 'modelos',
  sistema: 'sistema',
  configuracoes: 'configuracoes',
}

function ler_preferencia(): boolean {
  try {
    return localStorage.getItem(CHAVE_ABERTA) !== 'false'
  } catch {
    return true
  }
}

function salvar_preferencia(valor: boolean): void {
  try {
    localStorage.setItem(CHAVE_ABERTA, String(valor))
  } catch {
    /* sem localStorage: a preferência só vale nesta sessão */
  }
}

function ItemLink({ item, ativo }: { item: Item; ativo: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={ativo} tooltip={item.rotulo}>
        <Link to={item.caminho} aria-current={ativo ? 'page' : undefined} data-testid={`barra-${item.id}`}>
          <item.Icone />
          <span>{item.rotulo}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function BarraLateral({ children }: { children?: ReactNode }) {
  const { pathname } = useLocation()
  const ativo: Destino | undefined = MAPA_SEGMENTOS[pathname.split('/').filter(Boolean)[0] ?? '']
  const [aberta, definir_aberta] = useState(ler_preferencia)
  const tema_atual = useTemaStore((s) => s.atual)
  const alternar = useTemaStore((s) => s.alternar)

  const claro = tema_atual === 'claro'
  const rotulo_tema = claro ? 'Usar tema escuro' : 'Usar tema claro'

  function mudar_aberta(valor: boolean) {
    definir_aberta(valor)
    salvar_preferencia(valor)
  }

  function alternar_tema() {
    // API fora do ar: o tema não persiste; o usuário ainda vê o estado local.
    alternar().catch((erro: unknown) => console.error('Falha ao alternar o tema:', erro))
  }

  // O style vai no Provider: ele mesmo define --sidebar-width inline, e o style passado por fora vence.
  const estilo = {
    '--sidebar-width': `${LARGURA_ABERTA}px`,
    '--sidebar-width-icon': `${LARGURA_RECOLHIDA}px`,
  } as React.CSSProperties

  return (
    <SidebarProvider open={aberta} onOpenChange={mudar_aberta} style={estilo} data-testid="barra-lateral">
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem className="flex items-center gap-1">
              <div className="flex h-10 min-w-0 flex-1 items-center gap-1.5 px-2 group-data-[collapsible=icon]:hidden">
                {/* Marca do site (gangoy-videos-site): o símbolo faz o G e "angoy" vem em pixels, pintado pela cor do tema. */}
                <img src={simbolo} alt="" className="size-5 shrink-0 rounded-[4px]" data-testid="marca-simbolo" />
                <span className="sr-only">Gangoy Vídeos</span>
                <span
                  aria-hidden="true"
                  data-testid="marca-angoy"
                  className="-ml-1 h-2.5 w-[58px] shrink-0 bg-sidebar-foreground"
                  style={{ mask: `url(${angoy}) no-repeat center / contain`, WebkitMask: `url(${angoy}) no-repeat center / contain` }}
                />
                <span aria-hidden="true" className="shrink-0 text-sm font-semibold">Vídeos</span>
              </div>
              <SidebarMenuButton
                className="w-8 shrink-0 justify-center"
                aria-label={aberta ? 'Recolher a barra lateral' : 'Abrir a barra lateral'}
                tooltip={aberta ? undefined : 'Gangoy Vídeos · abrir a barra'}
                data-testid="recolher-barra"
                onClick={() => mudar_aberta(!aberta)}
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
                {itens.map((item) => (
                  <ItemLink key={item.id} item={item} ativo={ativo === item.id} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <ItemLink
              item={{ id: 'configuracoes', rotulo: 'Configurações', caminho: '/configuracoes', Icone: Settings }}
              ativo={ativo === 'configuracoes'}
            />
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={rotulo_tema}
                aria-label={rotulo_tema}
                data-testid="alternar-tema"
                onClick={alternar_tema}
              >
                {claro ? <Moon /> : <Sun />}
                <span>{claro ? 'Tema escuro' : 'Tema claro'}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      {children}
    </SidebarProvider>
  )
}

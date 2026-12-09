# Design

## Context

O frontend é Vue 3 + Vuetify 3 (`frontend/src/main.ts` instala `vuetify/styles`, `estilos.css` e `estilos/tokens.css`), com roteador em hash (`frontend/src/router.ts`), rail em `componentes/rail_app.vue` e topo com migalhas em `componentes/topo_app.vue`. O renderer é montado pelo `electron.vite.config.ts` (raiz `frontend`, alias `@compartilhado`). O backend é Express com SQLite (`node:sqlite`), migrations numeradas em `banco/migrations/` (a última é a 040), e todas as FKs para `projetos` já usam `ON DELETE CASCADE`. As Referências ficam nas tabelas `referencias` e `referencias_videos` (migration 039).

O Electron 45 embute o Node 24.22. O Node do sistema (22.23) só roda as ferramentas de desenvolvimento (vite, vitest, tsc).

## Goals / Non-Goals

**Goals**
- Kit de interface novo pronto para as próximas changes, sem quebrar as telas em Vuetify.
- Canal como entidade de primeira classe, com marca, séries e referências.
- Navegação nova, e as telas Início, Canais e Canal no visual novo.

**Non-Goals**
- Migrar as telas internas da série, Sistema, Fila e Configurações para o kit novo.
- Renomear `projeto` para `serie` no código e no banco.
- Conta do YouTube, playlists e publicação; busca de canais em Descobrir.

## Decisions

### D1. Tailwind v4 sem preflight global
Entram `tailwindcss` e `@tailwindcss/vite` (o plugin vai em `renderer.plugins` do `electron.vite.config.ts`). O CSS de entrada (`frontend/src/estilos/estudio.css`) importa só `tailwindcss/theme.css` e `tailwindcss/utilities.css`, **sem** `preflight.css`, para não desfazer o reset do Vuetify. As telas novas ficam dentro de um contêiner `.estudio`, que recebe um reset mínimo escrito à mão (box-sizing, margens de título e parágrafo, botão sem estilo nativo). Quando a última tela em Vuetify sair, o preflight completo entra e o `.estudio` vira o `body`.
*Alternativa descartada:* prefixo `tw:` em todas as classes, porque polui os componentes copiados do shadcn-vue, que esperam as classes sem prefixo.

### D1b. Ajustes do kit (descobertos na 3.1)
- **Fontes do Tailwind restritas:** o Tailwind varreria as telas antigas e geraria utilitários com nomes iguais aos do Vuetify (`hidden`, `flex`, `mb-4`). Os utilitários são importados com `source(none)`, e só as pastas novas entram por `@source` (`components/ui`, `componentes/canal`, `telas/canal`, a barra lateral e as telas Início e Canais).
- **Variáveis no `:root`:** diálogos, popovers e tooltips do Reka são teleportados para o `body` e ficariam fora do `.estudio`. Por isso as variáveis do tema ficam em `:root` (escuro) e `:root.claro` (claro, com a classe no `<html>`); o `.estudio` guarda só o reset e a base. As variáveis do shadcn não colidem com as do Vuetify (`--v-*`).
- **Variante `dark` ligada ao tema do app:** os componentes do shadcn usam `dark:`. O `estudio.css` declara `@custom-variant dark (&:where(:root:not(.claro), :root:not(.claro) *))`, para seguir a escolha do app e não o tema do Windows.
- **Ícones:** `@lucide/vue` (o `lucide-vue-next` foi descontinuado). O `@vueuse/core` entrou porque Input, Textarea, Label e Badge dependem dele.

### D2. shadcn-vue copiado, sem a CLI interativa
Os componentes ficam em `frontend/src/components/ui/<nome>/` (o padrão do shadcn-vue, em inglês, para casar com a documentação), com `components.json` (estilo `new-york`, ícones `lucide`) e `frontend/src/lib/utils.ts` (`cn` com `clsx` + `tailwind-merge`). O alias `@` aponta para `frontend/src` no vite e no `tsconfig.web.json`. Entram só os componentes usados nesta change: button, card, dialog, input, label, textarea, select, switch, tabs, badge, separator, tooltip, sidebar, avatar e skeleton. A CLI (`npx shadcn-vue add`) pode ser usada para copiar, mas o resultado é conferido e versionado como código nosso.

### D3. Tema por variáveis CSS
`estilos/estudio.css` define as variáveis do shadcn (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring`, `--radius`…) em `.estudio` (escuro, padrão) e em `.estudio.claro`, ligadas ao Tailwind por `@theme inline`. Paleta escura de estúdio: fundo quase preto neutro, superfícies em 2 níveis, um acento único e texto em 3 níveis de contraste. As fontes continuam Inter e JetBrains Mono locais. O `useTemaStore` atual passa a pôr ou tirar a classe `claro` do contêiner, além de trocar o tema do Vuetify.

### D4. Barra lateral nova envolvendo o `v-app`
O `App.vue` continua com `<v-app>` (as telas antigas dependem dele), mas o `rail_app.vue` é trocado por `componentes/barra_lateral.vue`. Para o Vuetify reservar o espaço da barra, um `<v-layout-item position="left">` invisível acompanha a largura que a barra emite (56 ou 220 px); assim `v-main`, topo e dock começam depois dela sem mudanças. A barra é feita feito com o `Sidebar` do shadcn-vue no modo recolhível (ícones com rótulo, 56 px recolhida e 220 px aberta, preferência salva no localStorage). O destino ativo vem do primeiro segmento da rota, com um mapa: `canais`, `projetos` e `series` marcam Canais; `descobrir` e `referencias` marcam Descobrir; `fila` e `jobs` marcam Fila. `/fila` reaproveita a tela `jobs.vue`, `/modelos` reaproveita `secao_modelos.vue` numa tela simples e `/descobrir` reaproveita `referencias.vue`. As rotas antigas `/jobs` e `/referencias` redirecionam para as novas.

### D5. Tabelas `canais` e `canal_referencias` (migration 041)
```sql
CREATE TABLE canais (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  nome_chave TEXT NOT NULL UNIQUE,     -- minúsculas, sem acento
  publico TEXT NOT NULL DEFAULT '',
  feito_para_criancas INTEGER NOT NULL DEFAULT 0,
  idioma TEXT NOT NULL DEFAULT 'pt' CHECK (idioma IN ('pt','en')),
  marca TEXT NOT NULL,                 -- JSON
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE canal_referencias (
  canal_id TEXT NOT NULL REFERENCES canais(id) ON DELETE CASCADE,
  referencia_id TEXT NOT NULL REFERENCES referencias(id) ON DELETE CASCADE,
  PRIMARY KEY (canal_id, referencia_id)
);
DELETE FROM jobs WHERE EXISTS (       -- jobs ligados a projetos (voz:<id>:…, enredo:<id>:…)
  SELECT 1 FROM projetos p WHERE jobs.referencia LIKE '%' || p.id || '%');
DELETE FROM projetos;                  -- cascata apaga episódios, cenas, personagens…
ALTER TABLE projetos ADD COLUMN canal_id TEXT REFERENCES canais(id);
```
A obrigatoriedade do `canal_id` fica no contrato zod e no módulo, e não no banco: o `ALTER TABLE` do SQLite não aceita `NOT NULL` sem default. Os jobs com `projeto_id` de um projeto, ou cuja `referencia` contém o id dele, são apagados antes dos projetos, e os de referências e vozes ficam. Como o `abrir_banco` roda as migrations com `foreign_keys = OFF`, a 041 apaga os filhos explicitamente (`fatos_documento`, `sugestoes_cena`, `documento_paginas`, `personagens`, `cenas`, `episodios`) antes de `projetos`. A marca padrão é `{ cor_principal: "#7C5CFF", cor_destaque: "#F5B700", fonte_titulos: "Inter", logo: null }`.
*Alternativa descartada:* recriar o banco do zero com um arquivo novo, porque perderia as referências estudadas e as vozes desenhadas, que custaram GPU.

### D6. Fontes dos títulos
A marca aceita uma lista fechada de fontes empacotadas pelo `@fontsource`: Inter, JetBrains Mono, mais Bebas Neue, Oswald, Playfair Display e Cinzel (estilos comuns em canais dark e bíblicos). A lista fica em `compartilhado/contratos/canal.ts`, e o frontend importa os `.woff2` só dessas fontes. A marca é usada nesta change apenas na prévia e no cabeçalho do canal. O uso no vídeo vem com os tipos de cena.

### D7. Logo no workspace
`PUT /api/canais/:id/logo` recebe o arquivo bruto (`express.raw`, limite de 2 MB), confere a assinatura (PNG, JPEG ou WebP pelos primeiros bytes, sem confiar no `Content-Type`) e grava em `<workspace>/canais/<id>/logo.<ext>`, apagando o anterior. `GET /api/canais/:id/logo` serve o arquivo com o tipo certo. Excluir o canal apaga a pasta.

### D8. Módulo e rotas
`backend/modulos/canais.ts` concentra criar, listar (com `num_series`), ler (com referências), editar, excluir (409 com séries), vincular referências e trocar o logo. `backend/rotas/canais.ts` faz a validação com `backend/contratos/esquema_canal.ts`. O módulo de projetos ganha o filtro `?canal=` e o `canal_nome` na leitura, e o `POST /api/projetos` passa a exigir `canal_id` no contrato zod (400 sem). O módulo `criar_projeto` aceita `canal_id` opcional e confere se o canal existe (404), para não obrigar os 33 testes de módulo que criam projetos a criar um canal antes.

### D9. Telas e estado no frontend
- `stores/canais.ts` (Pinia): a lista e o canal aberto.
- `telas/inicio.vue`, `telas/canais.vue` e `telas/canal/layout_canal.vue`, com as abas `visao_geral.vue`, `series.vue`, `identidade.vue` e `referencias_canal.vue`, todas dentro de `.estudio` e só com componentes de `components/ui`.
- A aba Séries reaproveita a lógica de busca, os cards e os 6 pontos de etapa da `telas/projetos.vue` atual, reescrita no kit novo. A `telas/projetos.vue` sai.
- O wizard (`telas/novo_projeto.vue`) passa a viver em `/canais/:id/series/nova`, recebe o canal pela rota e o mostra no topo. Por dentro continua em Vuetify.
- O `topo_app.vue` monta a migalha "Canal › Série" usando o `canal_nome` do `projeto_atual`, com o canal como link.

### D10. Testes
O backend segue o padrão de supertest com banco em memória. A UI segue o padrão de `testes/ui` (vitest + @vue/test-utils com happy-dom, setup em `testes/ui/setup.ts`). Os componentes do shadcn-vue usam Reka UI, que depende de `ResizeObserver` e `PointerEvent`. O setup dos testes de UI ganha polyfills simples desses dois, se faltarem no happy-dom.

### D11. Bibliotecas atualizadas (registro da execução)
- Subiram dentro das faixas: Electron 45.7 (Node 24.23 embutido), Vue 3.5.47, vue-router 5.6, Vitest 5.1, vue-tsc 3.4, plugin-vue 6.1 e Vuetify 3.13.8; `@types/node` foi para a linha 24, igual ao Node do Electron.
- Vite 8 e unpdf 3 entraram sem mudar código nem configuração.
- O npm 11 bloqueia os scripts de instalação por padrão: sem eles, o binário do Electron não é baixado. O `package.json` ganhou `allowScripts` para `electron`, `esbuild` e `@swc/core` (presos à versão; ao subir uma delas, rodar `npm install-scripts approve <pacote>` de novo).
- TypeScript 7: o `tsc` do backend passa, mas o `vue-tsc` 3.4 não roda com ele (procura `typescript/lib/tsc`, que o compilador nativo não exporta). Ficamos na 5.9 até o `vue-tsc` suportar o 7. O `baseUrl` foi removido do `tsconfig.base.json` (os `paths` agora são relativos), o que já deixa o projeto pronto para o 7.

### D12. Ajustes do tema achados na verificação em tela (5.1)
- **Utilitários com `important`:** o Vuetify gera classes globais de mesmo nome (`bg-primary`, `px-4`, `border`, `text-center`…) fora de camadas, e elas venciam os utilitários do Tailwind dentro de `@layer` (botão primário saía âmbar). O import virou `tailwindcss/utilities.css layer(utilities) source(none) important`. Estilos inline de cor passaram a usar variável (`--cor-canal` com `bg-(--cor-canal)`), porque o `!important` do utilitário venceria o `style`.
- **Reset de `a`, `ul/ol` e campos no `.estudio`:** sem preflight, os links da barra lateral saíam azuis e sublinhados.
- **`.estudio` sem fundo próprio:** as telas novas usam o fundo do app, igual às telas antigas.
- **Largura da barra:** `--sidebar-width` vai no `SidebarProvider` (o estilo inline dele vencia o do contêiner).
- **Faixa de abas do canal:** `overflow-y-hidden` para não mostrar rolagem vertical.

## Risks / Trade-offs

- **Dois sistemas de estilo ao mesmo tempo:** o CSS do Vuetify (global) pode vazar para as telas novas. Mitigação: o reset do `.estudio` e o cenário "Convivência visual" verificado na tela; a convivência termina quando as próximas changes migrarem as telas.
- **Bundle maior** durante a transição (Vuetify mais Tailwind e Reka). É aceitável num app desktop local.
- **Apagar os projetos é irreversível.** O usuário pediu isso (os projetos são testes), e a migration roda uma vez só. Os arquivos de mídia antigos ficam no disco até o usuário limpar a pasta.
- **Componentes copiados** não recebem atualização automática; o ganho é poder editar à vontade.

## Migration Plan

1. A migration 041 roda no boot seguinte e apaga os projetos e os jobs ligados a eles.
2. O app abre no Início vazio, com "Criar primeiro canal".
3. Não há volta: para desfazer, seria preciso restaurar o `gangoy.sqlite` de um backup feito antes.

## Open Questions

- Nenhuma que bloqueie. A paleta exata do tema será ajustada na verificação na tela (tarefa final).

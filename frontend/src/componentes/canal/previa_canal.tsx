import { familia_fonte } from '@compartilhado/video/familia_fonte'
import { iniciais } from '@/componentes/comum/avatar_canal'

export interface PreviaCanalProps {
  nome: string
  publico: string
  idioma: string
  infantil: boolean
  cor_principal: string
  cor_destaque: string
  fonte: string
  logo: string | null
}

// Prévia ao vivo: cabeçalho de canal sobre fundo escuro, com a fonte e as cores escolhidas.
export function PreviaCanal({ nome, publico, idioma, infantil, cor_principal, cor_destaque, fonte, logo }: PreviaCanalProps) {
  return (
    <aside className="flex flex-col gap-2 lg:sticky lg:top-6 lg:self-start">
      <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Prévia</span>
      {/* Fundo escuro fixo de propósito: simula o YouTube escuro, independente do tema do estúdio. */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0b0b0f] text-white shadow-lg">
        <div
          data-testid="previa-faixa"
          className="h-24 w-full"
          style={{ background: `linear-gradient(135deg, ${cor_principal}, ${cor_destaque})` }}
        />
        <div className="flex items-end gap-4 px-5 pb-5">
          <div className="-mt-8 flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full ring-4 ring-[#0b0b0f]">
            {logo ? (
              <img src={logo} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-lg font-semibold" style={{ backgroundColor: cor_principal }}>
                {iniciais(nome)}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1 pt-3">
            <p data-testid="previa-nome" className="truncate text-2xl leading-tight" style={{ fontFamily: familia_fonte(fonte), color: '#ffffff' }}>
              {nome.trim() || 'Nome do canal'}
            </p>
            <p className="truncate text-xs" style={{ color: cor_destaque }}>
              {idioma === 'en' ? 'English' : 'Português'}
              {infantil && ' · Feito para crianças'}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
          <span className="truncate text-xs text-white/60">{publico.trim() || 'Público do canal'}</span>
          <span className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-white" style={{ backgroundColor: cor_principal }}>
            Inscrever-se
          </span>
        </div>
      </div>
    </aside>
  )
}

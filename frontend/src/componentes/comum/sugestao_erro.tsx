// modelo-padrao · 5.3 · D8 · Texto da sugestão de um erro de job. Quando é a sugestão "sem modelo de IA",
// acrescenta o link "Abrir Sistema". Não traz elemento próprio: o chamador põe o <p>/<div> em volta.
import { Link } from 'react-router'
import { SUGESTAO_SEM_MODELO_IA } from '@compartilhado/contratos/modelo_ia'

export function SugestaoErro({ sugestao }: { sugestao: string }) {
  if (sugestao !== SUGESTAO_SEM_MODELO_IA) return <>{sugestao}</>
  return (
    <>
      {sugestao}{' '}
      <Link to="/sistema" className="underline underline-offset-2 hover:text-foreground">
        Abrir Sistema
      </Link>
    </>
  )
}

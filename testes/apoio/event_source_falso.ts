// Dublê de `EventSource` para os testes de UI: registra as instâncias e deixa o teste
// abrir a conexão, derrubá-la e emitir quadros nomeados (`emitir('job_atualizado', {...})`).
type Ouvinte = (evento: { data: string }) => void

export class EventSourceFalso {
  static instancias: EventSourceFalso[] = []

  readonly url: string
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  fechada = false
  private ouvintes = new Map<string, Ouvinte[]>()

  constructor(url: string) {
    this.url = url
    EventSourceFalso.instancias.push(this)
  }

  addEventListener(tipo: string, fn: Ouvinte): void {
    this.ouvintes.set(tipo, [...(this.ouvintes.get(tipo) ?? []), fn])
  }

  close(): void {
    this.fechada = true
  }

  // Usados pelo teste para simular o servidor e a rede.
  abrir(): void {
    this.onopen?.()
  }

  falhar(): void {
    this.onerror?.()
  }

  emitir(tipo: string, dados: unknown): void {
    for (const fn of this.ouvintes.get(tipo) ?? []) fn({ data: JSON.stringify(dados) })
  }

  temOuvinte(tipo: string): boolean {
    return (this.ouvintes.get(tipo) ?? []).length > 0
  }

  static reiniciar(): void {
    EventSourceFalso.instancias = []
  }
}

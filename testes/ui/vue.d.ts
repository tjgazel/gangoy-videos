// Declara os módulos .vue para o tsconfig.node (que checa os testes de componente).
declare module '*.vue' {
  import type { Component } from 'vue'
  const componente: Component
  export default componente
}

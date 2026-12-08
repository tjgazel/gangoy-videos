<script setup lang="ts">
// Diálogo de "Replanejar os próximos episódios": instrução opcional; emite `confirmar` com o texto aparado
// (ou undefined). Não chama a API.
import { ref, watch } from 'vue'

const aberto = defineModel<boolean>({ required: true })
const emit = defineEmits<{ confirmar: [instrucao: string | undefined] }>()

const instrucao = ref('')
watch(aberto, (v) => {
  if (v) instrucao.value = ''
})

function confirmar(): void {
  const texto = instrucao.value.trim()
  aberto.value = false
  emit('confirmar', texto || undefined)
}
</script>

<template>
  <v-dialog v-model="aberto" max-width="520">
    <v-card data-testid="dialogo-replanejar">
      <v-card-title>Replanejar os próximos episódios</v-card-title>
      <v-card-text>
        <v-textarea
          v-model="instrucao"
          label="Para onde a história deve ir?"
          counter="1000"
          maxlength="1000"
          rows="3"
          auto-grow
          variant="outlined"
          data-testid="campo-replanejar"
        />
        <p class="text-body-2 mb-0">Os episódios ainda não gerados serão substituídos pelo plano novo.</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn data-testid="cancelar-replanejar" @click="aberto = false">Cancelar</v-btn>
        <v-btn color="primary" variant="flat" data-testid="confirmar-replanejar" @click="confirmar">Replanejar</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

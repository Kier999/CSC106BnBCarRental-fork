<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  reference: { type: String, required: true },
  passcode: { type: String, required: true },
})

const copied = ref('')
const feedback = ref('')

watch(() => [props.reference, props.passcode], () => {
  copied.value = ''
  feedback.value = ''
})

async function copyCredential(field, value) {
  copied.value = ''
  feedback.value = ''
  try {
    await navigator.clipboard.writeText(value)
    copied.value = field
    feedback.value = field === 'reference' ? 'Booking reference copied.' : 'Passcode copied.'
  } catch {
    feedback.value = 'Could not copy automatically. Select the code and copy it manually.'
  }
}
</script>

<template>
  <div class="credential-list">
    <div class="credential-card">
      <div class="credential-content">
        <span class="credential-label">Booking reference</span>
        <strong class="credential-value">{{ reference }}</strong>
      </div>
      <button type="button" class="credential-copy" aria-label="Copy booking reference" @click="copyCredential('reference', reference)">
        {{ copied === 'reference' ? 'COPIED!' : 'COPY' }}
      </button>
    </div>
    <div class="credential-card">
      <div class="credential-content">
        <span class="credential-label">Passcode</span>
        <strong class="credential-value">{{ passcode }}</strong>
      </div>
      <button type="button" class="credential-copy" aria-label="Copy booking passcode" @click="copyCredential('passcode', passcode)">
        {{ copied === 'passcode' ? 'COPIED!' : 'COPY' }}
      </button>
    </div>
    <p class="credential-feedback" role="status">{{ feedback }}</p>
  </div>
</template>

<style scoped>
.credential-list {
  display: grid;
  gap: 12px;
  margin: 20px 0 12px;
}
.credential-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 18px;
  background: #f7faf4;
  border: 1px solid #b8d5a3;
  border-radius: 14px;
}
.credential-content {
  flex: 1 1 220px;
  min-width: 0;
}
.credential-label {
  display: block;
  color: #43553a;
  font-weight: 700;
  font-size: 1rem;
  margin-bottom: 6px;
}
.credential-value {
  display: block;
  color: #1d2b18;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: clamp(1.3rem, 3.4vw, 2rem);
  line-height: 1.3;
  letter-spacing: 0.015em;
  overflow-wrap: anywhere;
  user-select: all;
}
.credential-copy {
  flex: 0 0 auto;
  min-width: 112px;
  min-height: 48px;
  padding: 10px 20px;
  border: 2px solid #709b25;
  border-radius: 999px;
  background: linear-gradient(180deg, #4f7f0d, #3a6508);
  box-shadow: inset 0 2px 0 #91bf48, 0 2px 0 #2f5505;
  color: #fff;
  font: inherit;
  font-size: 1.05rem;
  font-weight: 850;
  letter-spacing: 0.035em;
  cursor: pointer;
}
.credential-copy:hover { background: #315b05; }
.credential-copy:active { transform: translateY(1px); }
.credential-copy:focus-visible {
  outline: 3px solid #274706;
  outline-offset: 3px;
}
.credential-feedback {
  min-height: 1.4em;
  margin: 0;
  font-size: 0.88rem;
  color: #345322;
}
@media (max-width: 520px) {
  .credential-card { padding: 14px; }
  .credential-content { flex-basis: 100%; }
  .credential-copy { width: 100%; }
}
</style>

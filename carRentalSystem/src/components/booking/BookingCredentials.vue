<script setup>
import { computed, ref, watch } from 'vue'
import { copyText, formatBookingCredentials } from '../../services/bookingClipboard'

const props = defineProps({
  reference: { type: String, required: true },
  passcode: { type: String, required: true },
  automaticCopyStatus: { type: String, default: '' },
})

const copied = ref('')
const feedback = ref('')
const manualCopyStarted = ref(false)
const displayFeedback = computed(() => {
  if (manualCopyStarted.value) return feedback.value
  if (props.automaticCopyStatus === 'copied') return 'Both codes automatically copied to your clipboard!'
  if (props.automaticCopyStatus === 'blocked') return 'Automatic copy was unavailable. Tap COPY BOTH to copy your codes.'
  if (props.automaticCopyStatus === 'pending') return 'Trying to copy both codes to your clipboard…'
  return ''
})

watch(() => [props.reference, props.passcode], () => {
  copied.value = ''
  feedback.value = ''
  manualCopyStarted.value = false
})

async function copyCredential(field, value) {
  copied.value = ''
  feedback.value = ''
  manualCopyStarted.value = true
  if (await copyText(value)) {
    copied.value = field
    feedback.value = field === 'both'
      ? 'Booking reference and passcode copied.'
      : field === 'reference' ? 'Booking reference copied.' : 'Passcode copied.'
  } else {
    feedback.value = 'Could not copy automatically. Select the codes and copy them manually.'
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
    <button type="button" class="credential-copy credential-copy-both" aria-label="Copy both booking reference and passcode" @click="copyCredential('both', formatBookingCredentials(reference, passcode))">
      {{ copied === 'both' ? 'COPIED BOTH!' : 'COPY BOTH' }}
    </button>
    <p class="credential-feedback" role="status">{{ displayFeedback }}</p>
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
  border: 2px solid var(--color-primary);
  border-radius: 999px;
  background: linear-gradient(180deg, var(--color-primary), #99111b);
  box-shadow: inset 0 2px 0 #df5962, 0 2px 0 #7d0e15;
  color: #fff;
  font: inherit;
  font-size: 1.05rem;
  font-weight: 850;
  letter-spacing: 0.035em;
  cursor: pointer;
}
.credential-copy-both { width: 100%; min-height: 52px; }
.credential-copy:hover { background: #95111a; }
.credential-copy:active { transform: translateY(1px); }
.credential-copy:focus-visible {
  outline: 3px solid var(--color-primary);
  outline-offset: 3px;
}
.credential-feedback {
  min-height: 1.4em;
  margin: 0;
  font-size: 0.88rem;
  color: #345322;
}
@media (max-width: 520px) {
  .credential-list { gap: 10px; }
  .credential-card {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px 10px;
    padding: 12px;
  }
  .credential-content { display: contents; }
  .credential-label {
    grid-column: 1;
    grid-row: 1;
    margin-bottom: 0;
  }
  .credential-value {
    grid-column: 1 / -1;
    grid-row: 2;
  }
  .credential-card .credential-copy {
    grid-column: 2;
    grid-row: 1;
  }
  .credential-copy {
    width: auto;
    min-width: 84px;
    min-height: 44px;
    padding: 7px 12px;
    font-size: 0.82rem;
  }
  .credential-copy-both {
    justify-self: center;
    min-width: 144px;
    padding-inline: 18px;
  }
}
</style>

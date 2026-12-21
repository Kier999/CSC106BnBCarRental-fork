<script setup>
import { RouterView, useRoute } from 'vue-router'

const route = useRoute()
const customerPages = ['home', 'book-rental', 'track-booking', 'driver-license', 'payment']
</script>

<template>
  <v-app>
    <aside v-if="customerPages.includes(route.name)" class="demo-notice" aria-label="Academic demonstration notice">
      <div class="demo-notice-inner">
        <strong>Academic demo</strong>
        <span>The booking flow still uses sample records and rates. Use fictional details only; do not upload real IDs or send payments.</span>
      </div>
    </aside>
    <RouterView />
  </v-app>
</template>

<style scoped>
.demo-notice {
  background: #fff1e8;
  color: #6b2c14;
  border-bottom: 1px solid #f3d8c9;
}
.demo-notice-inner {
  box-sizing: border-box;
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  max-width: 1180px;
  margin-inline: auto;
  padding: 11px 24px;
  font-size: 0.84rem;
  line-height: 1.5;
}
.demo-notice-inner strong { white-space: nowrap; font-weight: 800; }
.demo-notice-inner span { flex: 1 1 260px; min-width: 0; }
@media (max-width: 520px) {
  .demo-notice-inner { padding: 10px 18px; gap: 2px 8px; }
  .demo-notice-inner span { flex-basis: 100%; }
}
</style>

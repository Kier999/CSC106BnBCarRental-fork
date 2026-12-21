<script setup>
import { formatDate, formatRate } from '../../services/rentals'
import { destinationLabel } from '../../data/itinerary'

defineProps({
  quote: { type: Object, required: true },
  compact: Boolean,
})
</script>

<template>
  <section class="price-breakdown" aria-label="Rental price breakdown">
    <h3>Rental price breakdown</h3>
    <details :open="!compact" class="price-days">
      <summary>Daily itinerary ({{ quote.rental_days }} {{ Number(quote.rental_days) === 1 ? 'day' : 'days' }})</summary>
      <div v-for="(day, index) in quote.daily_breakdown" :key="index" class="price-line">
        <span><strong>{{ formatDate(day.date) }}</strong><small>{{ destinationLabel(day.destination) }}</small></span>
        <span>{{ formatRate(day.daily_rate) }}<small v-if="Number(day.discount) > 0">−{{ formatRate(day.discount) }} discount</small></span>
      </div>
    </details>
    <dl class="price-summary">
      <div><dt>Rental subtotal</dt><dd>{{ formatRate(quote.rental_subtotal) }}</dd></div>
      <div v-if="Number(quote.discount_total) > 0"><dt>Multi-day discount</dt><dd class="discount">−{{ formatRate(quote.discount_total) }}</dd></div>
      <div><dt>One-time carwash fee</dt><dd>{{ formatRate(quote.carwash_fee) }}</dd></div>
      <div class="price-total"><dt>Total rental price</dt><dd>{{ formatRate(quote.rental_total) }}</dd></div>
      <div><dt>Required downpayment</dt><dd>{{ formatRate(quote.required_downpayment) }}</dd></div>
      <div><dt>Balance at pickup after verified downpayment</dt><dd>{{ formatRate(quote.balance_after_downpayment) }}</dd></div>
    </dl>
  </section>
</template>

<style scoped>
.price-breakdown { margin:16px 0; padding:16px; border:1px solid var(--color-border); border-radius:12px; background:var(--color-surface); color:var(--color-text); min-width:0; }
.price-breakdown h3 { margin:0 0 12px; font-size:1rem; }
.price-days summary { cursor:pointer; font-weight:650; color:var(--color-primary); padding:8px 0; }
.price-line, .price-summary > div { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:9px 0; border-bottom:1px solid var(--color-border); }
.price-line > span:last-child, .price-summary dd { text-align:right; flex-shrink:0; font-variant-numeric:tabular-nums; }
.price-line small { display:block; color:var(--color-muted); font-size:.8rem; }
.price-summary { margin-top:10px; font-size:.9rem; }
.price-summary dd { margin:0; font-weight:700; }
.price-summary .discount { color:#166534; }
.price-total { font-size:1.12rem; font-weight:750; color:var(--color-primary); }
.price-summary > div:last-child { border:0; }
</style>

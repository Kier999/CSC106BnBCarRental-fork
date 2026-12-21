<script setup>
const logoUrl = import.meta.env.BASE_URL + 'brand/bnb-logo.webp'
</script>

<template>
  <img :src="logoUrl" class="shared-brand-logo" alt="BnB Car Rental Services" width="168" height="68" />
</template>

<style scoped>
.shared-brand-logo {
  flex: 0 0 auto;
  width: 168px;
  height: 68px;
  max-width: 100%;
  object-fit: cover;
  object-position: center 51%;
  background: #fff;
  border-radius: 6px;
}
@media (max-width: 520px) {
  .shared-brand-logo {
    width: 148px;
    height: 60px;
  }
}
</style>

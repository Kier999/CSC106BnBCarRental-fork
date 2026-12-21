<script setup>
import { computed, ref, watch } from 'vue'
import { vehiclePhotos } from '../../data/fleetPhotos'
const props = defineProps({
  name: { type: String, required: true },
  compact: Boolean,
})
const photos = computed(() => vehiclePhotos(props.name))
const failed = ref(false)
watch(() => props.name, () => { failed.value = false })
</script>

<template>
  <figure class="model-photo" :class="{ compact }">
    <img v-if="photos.files.length && !failed" :src="photos.files[0]"
      :alt="photos.reference || name + ' — client-provided model example'"
      width="640" height="480" loading="lazy" @error="failed = true" />
    <span v-else class="photo-placeholder">Photo not available</span>
    <figcaption v-if="photos.reference && !failed" class="photo-reference">{{ compact ? 'Reference only' : photos.reference }}</figcaption>
  </figure>
</template>

<style scoped>
.model-photo {
  position: relative;
  margin: 0;
  display: grid;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  place-items: center;
  background: #e8e6e5;
  color: #59575b;
  min-width: 0;
}
.model-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 60%;
  display: block;
}
.photo-placeholder { font-size: .8rem; padding: 8px; text-align: center; }
.photo-reference {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 7px 9px;
  background: rgba(25,25,28,.94);
  color: white;
  font-size: .72rem;
  line-height: 1.4;
}
.compact { width: 110px; flex: 0 0 110px; border-radius: 7px; align-self: center; }
.compact .photo-reference { padding: 3px 4px; font-size: .66rem; text-align: center; }
@media (max-width: 520px) {
  .compact { width: 76px; flex-basis: 76px; }
}
</style>

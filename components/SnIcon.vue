<script setup lang="ts">
const props = defineProps<{ name: string }>()
const paths: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6 20 20"/>',
  bell: '<path d="M6.5 17h11l-1.2-2.2V10a4.3 4.3 0 1 0-8.6 0v4.8L6.5 17Z"/><path d="M10 19.2a2 2 0 0 0 4 0"/>',
  upload: '<path d="M12 16V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  arrow: '<path d="M4 12h15"/><path d="m14 7 5 5-5 5"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m6.5 10.5 5.5-5.5 5.5 5.5"/>',
  arrowDown: '<path d="M12 5v14"/><path d="m6.5 13.5 5.5 5.5 5.5-5.5"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M3.5 7h17M3.5 12h17M3.5 17h17"/>',
  bookmark: '<path d="M7 4.5h10v16l-5-3.4-5 3.4z"/>',
  clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.5V12l3 2"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.4 3.1-5.6 7-5.6s7 2.2 7 5.6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l1.7-1.3-2-3.4-2 .8a7 7 0 0 0-2-1.2L14.3 3h-4.6l-.3 2.7a7 7 0 0 0-2 1.2l-2-.8-2 3.4L3.1 10.8A7 7 0 0 0 3 12a7 7 0 0 0 .1 1.2l-1.7 1.3 2 3.4 2-.8a7 7 0 0 0 2 1.2l.3 2.7h4.6l.3-2.7a7 7 0 0 0 2-1.2l2 .8 2-3.4-1.7-1.3A7 7 0 0 0 19 12Z"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="m4.5 7 7.5 6 7.5-6"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.2 4.2 4.2 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
  comment: '<path d="M4 5.5h16v10H9l-5 4z"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.2"/>',
  lock: '<rect x="5.5" y="10" width="13" height="9.5" rx="1"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  external: '<path d="M14 4h6v6"/><path d="m20 4-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  flag: '<path d="M6 20V4h11l-2.2 4L17 12H6"/>',
  edit: '<path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M7 7l1 13h8l1-13"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="1"/><path d="M4 9.5h16M8 3.5v4M16 3.5v4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  folder: '<path d="M3.5 6.5h6l2 2h9v10h-17z"/>',
  users: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c0-3 2.5-4.8 5.5-4.8s5.5 1.8 5.5 4.8"/><path d="M15.5 6.2a3 3 0 0 1 0 5.6M17 14.8c2.1.5 3.5 1.9 3.5 4.2"/>',
  shield: '<path d="M12 3.5 19 6v6c0 4.2-3 7-7 8.5-4-1.5-7-4.3-7-8.5V6z"/>',
  file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9 12h6M9 15.5h6"/>',
  layers: '<path d="m12 3.5 8 4.5-8 4.5-8-4.5z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16 8 4.5 8-4.5"/>',
  message: '<path d="M4 4.5h16v11H9l-5 4z"/>',
  audit: '<path d="M5 3.5h14v17H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  role: '<circle cx="12" cy="7.5" r="3"/><path d="M5.5 20c0-3.2 2.9-5.2 6.5-5.2s6.5 2 6.5 5.2"/><path d="m17 3 2 2 3-3"/>',
  logout: '<path d="M9 4H5v16h4"/><path d="M14 8l4 4-4 4M8 12h10"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
}
</script>

<template>
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" v-html="paths[props.name] || ''" />
</template>

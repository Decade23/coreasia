<script setup lang="ts">
const props = defineProps<{
    text: string
    speed?: number
}>()

const charCount = computed(() => Math.max(1, props.text.length))
const duration = computed(() => {
    const ms = Math.min(650, (props.speed || 24) * charCount.value)
    return `${ms}ms`
})
</script>

<template>
    <span
        class="typewriter-reveal"
        :style="{ '--tw-chars': charCount, '--tw-duration': duration }"
    >{{ text }}<span class="typewriter-cursor" aria-hidden="true">|</span></span>
</template>

<style scoped>
.typewriter-reveal {
    display: inline-block;
    overflow: hidden;
    white-space: nowrap;
    max-width: 100%;
    vertical-align: bottom;
    clip-path: inset(0 100% 0 0);
    animation: typewriter-expand var(--tw-duration, 650ms) steps(var(--tw-chars, 20)) forwards;
}

.typewriter-cursor {
    animation: blink 1s step-end infinite;
}

@keyframes typewriter-expand {
    to { clip-path: inset(0 0 0 0); }
}

@keyframes blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
    .typewriter-reveal {
        animation: none;
        clip-path: none;
        max-width: 100%;
    }
    .typewriter-cursor {
        animation: none;
        display: none;
    }
}
</style>

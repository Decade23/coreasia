<script setup lang="ts">
import { KEBIJAKAN_APLIKASI } from '~/utils/kebijakan-aplikasi'

useCoreSeo({
    title: 'Kebijakan privasi aplikasi Android',
    description: 'Kebijakan privasi RapiKontak, BerkasKilat, dan CetakKilat.',
    path: '/privasi',
})
</script>

<template>
    <section class="ca-section pt-6 sm:pt-8">
        <div class="ca-container">
            <h1 class="font-display text-4xl font-bold text-[var(--ca-text)] sm:text-5xl">
                Kebijakan privasi aplikasi Android
            </h1>
            <ul class="ca-prose mt-8">
                <li v-for="k in KEBIJAKAN_APLIKASI" :key="k.slug">
                    <NuxtLink :to="`/privasi/${k.slug}`">{{ k.judul }}</NuxtLink>
                </li>
            </ul>
        </div>
    </section>
</template>

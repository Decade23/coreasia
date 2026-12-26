<script setup lang="ts">
import { KEBIJAKAN_APLIKASI } from '~/utils/kebijakan-aplikasi'

const slug = String(useRoute().params.aplikasi)
const kebijakan = KEBIJAKAN_APLIKASI.find(k => k.slug === slug)
if (!kebijakan) throw createError({ statusCode: 404, statusMessage: 'Halaman tidak ditemukan', fatal: true })

useCoreSeo({
    title: kebijakan.judul,
    description: kebijakan.pembuka,
    path: `/privasi/${slug}`,
})
</script>

<template>
    <section class="ca-section pt-6 sm:pt-8">
        <div class="ca-container">
            <h1 class="font-display text-4xl font-bold text-[var(--ca-text)] sm:text-5xl">
                {{ kebijakan.judul }}
            </h1>
            <p class="ca-copy mt-4">{{ kebijakan.pembuka }}</p>
            <article class="ca-card ca-prose mt-8 max-w-none p-6 sm:p-8 lg:p-10">
                <div v-for="bagian in kebijakan.bagian" :key="bagian.judul" class="mt-6 first:mt-0">
                    <h2>{{ bagian.judul }}</h2>
                    <p v-for="paragraf in bagian.isi" :key="paragraf">{{ paragraf }}</p>
                </div>
            </article>
        </div>
    </section>
</template>

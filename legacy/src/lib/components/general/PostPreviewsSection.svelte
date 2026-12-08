<script lang="ts">
  import { resolve } from '$app/paths';
  import { Category } from '$lib/enums/Category';
  import type { Ride } from '$lib/models/content/Ride';

  const { category, posts }: { category: Category; posts: Ride[] } = $props();

  const title: string = $derived(
    {
      [Category.BLOG]: 'Блог',
      [Category.RIDES]: 'Велоотчеты'
    }[category]
  );

  function getFormattedDate(date: string) {
    return Intl.DateTimeFormat('ru-RU', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }).format(new Date(date));
  }
</script>

<section>
  <h2
    class="
      mb-5
      font-raleway
      text-xl
      font-semibold
      lg:text-2xl"
  >
    <a href={resolve(`/${category}`)} class="underline underline-offset-6 hover:no-underline"
      >{title}</a
    >
  </h2>

  <div class="-mx-4">
    <ul class="flex overflow-x-auto pl-4">
      {#each posts.slice(0, 3) as { slug, title, image, category, date } (slug)}
        {@const src = `https://ik.imagekit.io/sakalou/${category}/${slug}/${image}`}
        <li class="w-85 shrink-0 pr-4 lg:w-1/3">
          <a href={resolve(`/${category}/${slug}`)} class="relative block dark:text-black">
            <img
              class="block aspect-4/3 w-full border-b-transparent"
              {src}
              sizes="(min-width: 600px) 368px, 100vw"
              srcset="{src}?tr=w-1440,h-1080,f-webp,q-70 1440w, {src}?tr=w-1080,h-810,f-webp,q-70 1080w, {src}?tr=w-736,h-552,f-webp,q-70 736w, {src}?tr=w-368,h-276,f-webp,q-70 368w"
              alt={title}
            />

            <span class="absolute bottom-0 left-0 max-w-full p-3 text-base">
              <span class="block">
                <time datetime={date} class="bg-white/90 px-1 py-0.5 text-sm"
                  >{getFormattedDate(date)}</time
                >
              </span>
              <span class="bg-white/90 box-decoration-clone px-1 py-0.5 font-raleway font-semibold"
                >{title}</span
              >
            </span>
          </a>
        </li>
      {/each}
    </ul>
  </div>
</section>

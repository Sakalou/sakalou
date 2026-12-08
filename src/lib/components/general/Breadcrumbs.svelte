<script lang="ts">
  import { resolve } from '$app/paths';
  import { posts } from '$lib/content/posts';
  import { Category } from '$lib/enums/Category';
  import { content } from '$lib/store/content.svelte.js';

  const categoryName: string | undefined = $derived(
    content.crumbs[0] &&
      {
        [Category.BLOG]: 'Блог',
        [Category.RIDES]: 'Велоотчеты'
      }[content.crumbs[0]]
  );
  const postName: string | undefined = $derived(
    content.crumbs[0] &&
      content.crumbs[1] &&
      posts[content.crumbs[0]]?.find(({ slug }) => slug === content.crumbs[1])?.title
  );
</script>

<nav class="col-2">
  <ul class="flex flex-wrap gap-x-3 gap-y-1 text-sm text-neutral-500 dark:text-neutral-400">
    <li class="flex gap-3 not-last:after:content-['›']">
      <a
        href={resolve('/')}
        aria-label="Главная"
        class="text-black hover:text-neutral-500 dark:text-white dark:hover:text-neutral-400"
      >
        <svg class="block h-5 w-5">
          <use href="/sprite.svg#home" />
        </svg>
      </a>
    </li>

    {#if content.crumbs[0] && categoryName}
      <li class="flex gap-3 not-last:after:content-['›']">
        {#if postName}
          <a
            href={resolve(`/${content.crumbs[0]}`)}
            class="text-black hover:text-neutral-500 dark:text-white dark:hover:text-neutral-400"
          >
            {categoryName}
          </a>
        {:else}
          {categoryName}
        {/if}
      </li>
    {/if}

    {#if postName}
      <li class="flex gap-3 not-last:after:content-['›']">
        {postName}
      </li>
    {/if}
  </ul>
</nav>

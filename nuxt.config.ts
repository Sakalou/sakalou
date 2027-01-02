import tailwindcss from '@tailwindcss/vite';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  modules: ['@nuxt/eslint', 'nitro-cloudflare-dev'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()]
  },
  nitro: {
    preset: 'cloudflare_module',
    cloudflare: {
      deployConfig: true,
      nodeCompat: true
    }
  },
  runtimeConfig: {
    public: {
      maptilerKey: '',
      siteUrl: 'https://sakalou.by',
      umamiWebsiteId: 'dbf71ddc-70f1-475c-9ce7-2570ff7deadc',
      cloudflareBeaconToken: 'bdead58b51744fb7b451fe5367277c6f',
      imageKitUrl: 'https://ik.imagekit.io/sakalou',
      mediaUrl: 'https://media.sakalou.by'
    }
  },
  $development: { runtimeConfig: { public: { mediaUrl: '/media' } } },
  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      bodyAttrs: {
        class:
          'flex min-h-full flex-col bg-white font-ibm-plex-sans dark:bg-neutral-900 dark:text-white'
      },
      link: [
        { rel: 'icon', href: '/favicon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,100..700;1,100..700&family=Raleway:ital,wght@0,100..900;1,100..900&display=swap'
        }
      ],
      meta: [{ name: 'telegram:channel', content: '@sakalounotes' }],
      script: [
        {
          // Ставит класс `dark` до отрисовки, чтобы тема не мигала.
          innerHTML: `{let t;try{t=localStorage.getItem('theme')}catch{}document.documentElement.classList.toggle('dark',t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))}`,
          tagPosition: 'head'
        }
      ]
    }
  }
});

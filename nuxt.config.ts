export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  ssr: true,
  css: [
    '~/assets/css/tokens.css',
    '~/assets/css/base.css',
    '~/assets/css/layout.css',
    '~/assets/css/components.css',
    '~/assets/css/pages.css',
    '~/assets/css/polish.css',
    '~/assets/css/feedback.css',
    '~/assets/css/app.css'
  ],
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'color-scheme', content: 'light' },
        { name: 'description', content: '把虚构世界，写成可被引用的文献。' }
      ],
      link: [
        { rel: 'icon', href: 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 64 64\'%3E%3Crect width=\'64\' height=\'64\' fill=\'%23f6f4ee\'/%3E%3Crect x=\'8\' y=\'8\' width=\'48\' height=\'48\' fill=\'none\' stroke=\'%23191d1a\' stroke-width=\'2\'/%3E%3Ctext x=\'32\' y=\'41\' font-family=\'Georgia,serif\' font-size=\'22\' text-anchor=\'middle\' fill=\'%23191d1a\'%3ESN%3C/text%3E%3C/svg%3E' }
      ]
    }
  },
  runtimeConfig: {
    public: {
      siteName: 'Super Nature'
    }
  }
})

import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt(
  { ignores: ['legacy/**'] },
  {
    rules: {
      // Prettier сам ставит `/>` у void-элементов, правило с ним конфликтует.
      'vue/html-self-closing': ['warn', { html: { void: 'any' } }]
    }
  }
);

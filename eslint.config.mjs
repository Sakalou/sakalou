import stylistic from '@stylistic/eslint-plugin';
import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt(
  { ignores: ['legacy/**'] },
  {
    files: ['**/*.{ts,vue}'],
    plugins: { '@stylistic': stylistic },
    rules: {
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: 'import', next: '*' },
        { blankLine: 'any', prev: 'import', next: 'import' },
        { blankLine: 'always', prev: '*', next: 'function' },
        { blankLine: 'always', prev: 'function', next: '*' }
      ]
    }
  },
  {
    files: ['**/*.vue'],
    rules: {
      'vue/block-order': ['error', { order: ['script', 'template', 'style'] }],
      'vue/padding-line-between-blocks': ['error', 'always'],
      'vue/attributes-order': 'error',
      // Prettier сам ставит `/>` у void-элементов, правило с ним конфликтует.
      'vue/html-self-closing': ['warn', { html: { void: 'any' } }]
    }
  }
);

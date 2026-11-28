/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard', 'stylelint-config-recommended-vue'],
  ignoreFiles: ['dist/**', 'node_modules/**'],
  rules: {
    // BEM (block__element--modifier) を許可する
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(-[a-z0-9]+)*(__[a-z0-9]+(-[a-z0-9]+)*)?(--[a-z0-9]+(-[a-z0-9]+)*)?$',
      { message: 'クラス名は kebab-case / BEM で書く' },
    ],
    // DADS のトークンや Vuetify の変数名は外部仕様のため命名規則を強制しない
    'custom-property-pattern': null,
    // Vuetify の内部クラスを上書きするため詳細度の順序は強制しない
    'no-descending-specificity': null,
    // CSS レイヤーで Vuetify の !important を上書きする必要がある
    'declaration-no-important': null,
  },
}

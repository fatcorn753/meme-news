import { defineConfig } from 'astro/config';

// 公開先に合わせて環境変数で切り替える(GitHub Pages なら SITE_URL=https://<user>.github.io BASE_PATH=/<repo>)
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  build: { format: 'directory' },
});

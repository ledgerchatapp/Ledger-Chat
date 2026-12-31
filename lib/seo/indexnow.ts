/**
 * lib/seo/indexnow.ts: the key with which we tell Bing, Yandex, Naver, Seznam and Yep which pages changed (31 Dec 2026, www.indexnow.org).
 * It is not a secret: anybody can read it at this address, and that is how they know that who writes to them is this site. After each
 * deployment, scripts/seo/indexnow.mjs. Google does not take part; it reads the sitemap.
 */
export const INDEXNOW_KEY = '203ca17ffd371d6a592c00a9ba379782'; // gitleaks:allow: it is public, and has to be (above)
export const INDEXNOW_KEY_PATH = `/${INDEXNOW_KEY}.txt`;

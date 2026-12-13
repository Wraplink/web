# Homepage release validation

## Automated checks

CI run 49088182468 passed 94 browser tests in Chromium and WebKit, including Persian and English homepages, widths 320–1280px, and native mobile navigation without JavaScript.

## Legacy device acceptance

Target devices: iPhone 6s Plus running iOS 15 Safari; Android 8 with Chrome 90 or newer; Samsung Internet 15 or newer. These are proposed targets, not certified support. Current Playwright engines do not reproduce those historical browser versions.

On a staging deployment, verify:

- Original hero artwork loads; no horizontal scrolling or clipped text at 320, 375 and 414 CSS pixels.
- Persian RTL and English LTR, consistent WrapLink dark public theme under both light and dark system preferences, readable contrast and font fallback. Existing authenticated theme settings must remain unchanged.
- Mobile menu opens and closes, language switching, pricing and registration links work.
- Login, registration, CAPTCHA and Google authentication complete successfully where enabled.
- Dashboard, connection modes and account navigation remain usable.
- No JavaScript syntax errors, missing browser APIs, hydration errors or failed CSS parsing in remote browser developer tools.

## Framework limitations

Next.js 16 and Tailwind CSS 4 remain unchanged. Tailwind 4 targets modern browsers; fallback colors and native HTML disclosure alone do not establish full legacy support. Audit the actual production JavaScript and CSS bundles and test real historical engines before claiming compatibility. Do not downgrade dependencies without a separate impact assessment.

## Release gate

Record device model, OS and browser version, tested commit, screenshots and results. Keep PR #157 unmerged until visual review and legacy-device acceptance are complete or the owner explicitly accepts the remaining limitations.

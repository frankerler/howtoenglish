// Lists every English text the app can read aloud -> tools/texts.json
// Run: node tools/extract-texts.js   (needs Playwright + Chromium)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  const texts = await p.evaluate(() => allSpeakTexts());
  fs.writeFileSync(path.join(__dirname, 'texts.json'), JSON.stringify(texts, null, 1));
  console.log(texts.length + ' texts');
  await b.close();
})();

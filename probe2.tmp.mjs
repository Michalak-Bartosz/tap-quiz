import { chromium } from 'playwright';
import fs from 'node:fs';
const pic = fs.readFileSync('/tmp/pic.txt','utf8');
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript((pic) => {
  localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'rp', quiz: { title: 'Reveal picture quiz', description: '', questions: [{ id: 'z', text: 'What is in the corner?', options: ['A tree','A house','A boat','A cat'], correctOptionIndex: 0, timeLimit: 30, imageUrl: pic, imageFocus: {x:.25,y:.25}, imageZoom: 3 }] } }]));
}, pic);
await page.goto('http://127.0.0.1:4174/tap-quiz/');
await page.locator('.quiz-card').filter({ hasText: 'Reveal picture quiz' }).getByRole('button', { name: /Practice solo/ }).click();
await page.getByRole('button', { name: /Start practice/ }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/q-play.png' });
await page.locator('.image-stage').click();
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/q-cinema.png' });
await b.close();

// Draws the logo and writes every picture Android needs. Change the logo here, never in the PNG files.
// Needs Playwright with Chromium, which is not part of the app: npx -y -p playwright node assets/make-logo.mjs
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = dirname(fileURLToPath(import.meta.url));

const GREEN = "#0a6a5c"; // brand in src/ui/theme.ts
const COLOURS = { photo: "#ffffff", stack: "#a9d8cd", sun: "#ffc24b" };
const ONE_COLOUR = { photo: "#ffffff", stack: "#ffffff", sun: "none" };

// A crooked photo lands on a neat stack. Android's canvas is 108 by 108, and only the middle circle of 66 is always seen.
const TURN = "translate(54 45) rotate(-13)";
const logo = (c) => `
  <defs>
    <mask id="under"><rect width="108" height="108" fill="#fff"/><rect transform="${TURN}" x="-22.5" y="-17.5" width="45" height="35" rx="7.5" fill="#000"/></mask>
    <mask id="holes" maskUnits="userSpaceOnUse" x="-30" y="-30" width="60" height="60"><rect x="-30" y="-30" width="60" height="60" fill="#fff"/>
      <circle cx="10" cy="-6" r="4" fill="#000"/>
      <path d="M-14.5 9.5 L-4 -4.8 L4 3.8 L7.5 0.8 L14.5 9.5 Z" fill="#000" stroke="#000" stroke-width="2" stroke-linejoin="round"/></mask>
  </defs>
  <path mask="url(#under)" d="M34 44 h40 v22.5 a5 5 0 0 1 -5 5 h-30 a5 5 0 0 1 -5 -5 z" fill="${c.stack}"/>
  <rect x="37.5" y="74" width="33" height="4" rx="2" fill="${c.stack}"/>
  <g transform="${TURN}">
    <rect mask="url(#holes)" x="-20" y="-15" width="40" height="30" rx="5" fill="${c.photo}"/>
    <circle cx="10" cy="-6" r="4" fill="${c.sun}"/>
  </g>`;
const green = `<rect width="108" height="108" fill="${GREEN}"/>`;
const WHOLE = "0 0 108 108";
const CLOSE = "18 18 72 72"; // what a phone shows of the canvas

const files = [
  ["android-icon-foreground.png", 1024, WHOLE, logo(COLOURS)],
  ["android-icon-background.png", 1024, WHOLE, green],
  ["android-icon-monochrome.png", 1024, WHOLE, logo(ONE_COLOUR)],
  ["icon.png", 1024, CLOSE, green + logo(COLOURS)],
  ["favicon.png", 48, CLOSE, green + logo(COLOURS)],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, box, inside] of files) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}">${inside}</svg>`);
  await page.screenshot({ path: join(here, name), omitBackground: true });
}
await browser.close();

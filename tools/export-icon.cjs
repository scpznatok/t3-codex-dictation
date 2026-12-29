const fs = require("node:fs");
const { chromium } = require("playwright");

async function exportIcon() {
  const icon = fs.readFileSync("assets/icon.svg", "utf8");
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const images = [];
  let offset = header.length;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(
      "<style>body {margin:0} svg{display:block}</style>" + icon,
    );
    for (const [index, size] of sizes.entries()) {
      await page.setViewportSize({ width: size, height: size });
      const png = await page.screenshot({ omitBackground: true });
      const entry = 6 + index * 16;
      header[entry] = header[entry + 1] = size % 256;
      header.writeUInt16LE(1, entry + 4);
      header.writeUInt16LE(32, entry + 6);
      header.writeUInt32LE(png.length, entry + 8);
      header.writeUInt32LE(offset, entry + 12);
      images.push(png);
      offset += png.length;
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync("assets/icon.ico", Buffer.concat([header, ...images]));
}
exportIcon().catch((error) => {
  console.error(error.name);
  process.exitCode = 1;
});

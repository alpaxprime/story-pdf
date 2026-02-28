/**
 * Story PDF Generator
 * Creates PDFs with story text and AI-generated images
 * 
 * Usage:
 *   node src/index.js --story story.md --images "prompt1" "prompt2"
 *   node src/index.js --help
 */

import { writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Parse args
const args = process.argv.slice(2);
const options = {
  story: args.find(a => a.startsWith('--story='))?.split('=')[1],
  images: args.filter(a => a.startsWith('--image=')).map(a => a.split('=')[1]),
  output: args.find(a => a.startsWith('--output='))?.split('=')[1] || 'output.pdf',
  title: args.find(a => a.startsWith('--title='))?.split('=')[1] || 'Story',
  author: args.find(a => a.startsWith('--author='))?.split('=')[1] || 'Alpax',
  help: args.includes('--help'),
};

// Generate image using alpax-image-generator
async function generateImage(prompt, outputPath) {
  console.log(`🎨 Generating: "${prompt}"`);
  
  return new Promise((resolve, reject) => {
    const proc = spawn('node', [
      join(__dirname, '..', 'alpax-image-generator', 'src', 'index.js'),
      '--nano',
      '--output=' + outputPath,
      prompt
    ], { shell: true });
    
    proc.stdout.on('data', d => console.log(d.toString().trim()));
    proc.stderr.on('data', d => console.log(d.toString().trim()));
    proc.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`Image gen failed: ${code}`));
    });
  });
}

// Generate PDF with images using reportlab
async function buildPDF(storyPath, imagePaths, outputPath, title, author) {
  console.log('📄 Building PDF with images...');
  
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 } }); // A4
  
  // Read story content
  let storyContent = '';
  if (existsSync(storyPath)) {
    storyContent = require('fs').readFileSync(storyPath, 'utf-8');
  }
  
  // Build HTML with images
  const imagesHtml = imagePaths.map((img, i) => 
    `<div class="image"><img src="file://${img}" alt="Scene ${i+1}"/></div>`
  ).join('');
  
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        @page { margin: 40px; }
        body { font-family: Georgia, serif; font-size: 14px; line-height: 1.8; color: #333; }
        h1 { color: #1a1a2e; font-size: 28px; text-align: center; margin-bottom: 40px; }
        h2 { color: #16213e; font-size: 20px; margin-top: 40px; }
        p { text-align: justify; margin: 12px 0; }
        .image { text-align: center; margin: 30px 0; }
        .image img { max-width: 100%; height: auto; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
        .cover { display: flex; align-items: center; justify-content: center; height: 100vh; }
        .cover h1 { font-size: 42px; margin: 0; }
        .cover p { font-size: 18px; color: #666; }
        .footer { position: fixed; bottom: 20px; right: 40px; font-size: 10px; color: #999; }
      </style>
    </head>
    <body>
      <div class="cover">
        <div>
          <h1>${title}</h1>
          <p>by ${author}</p>
        </div>
      </div>
      <div class="content">
        ${storyContent.replace(/\n\n/g, '</p><p>').replace(/^/, '<p>').replace(/$/, '</p>')}
      </div>
      ${imagesHtml}
      <div class="footer">Generated with Story PDF</div>
    </body>
    </html>
  `;
  
  await page.setContent(html);
  await page.waitForTimeout(2000);
  await page.pdf({ path: outputPath, format: 'A4', printBackground: true });
  await browser.close();
  
  console.log(`✅ PDF saved: ${outputPath}`);
}

async function main() {
  if (options.help) {
    console.log(`
Story PDF Generator
===================

Usage: node src/index.js [options]

Options:
  --story=<file>      Markdown story file
  --image=<prompt>   Image prompt (can repeat for multiple)
  --output=<file>   Output PDF file
  --title=<title>   Story title
  --author=<name>   Author name

Examples:
  node src/index.js --story=story.md --image="A sunset" --output=story.pdf
  node src/index.js --story=story.md --image="Scene 1" "Scene 2" --title="My Story"
`);
    return;
  }
  
  if (!options.story) {
    console.log('Error: --story is required. Use --help for usage.');
    return;
  }
  
  // Generate images
  const imagePaths = [];
  for (let i = 0; i < options.images.length; i++) {
    const imgPath = join(__dirname, 'output', `scene-${i+1}.png`);
    if (!existsSync(join(__dirname, 'output'))) {
      mkdirSync(join(__dirname, 'output'), { recursive: true });
    }
    try {
      await generateImage(options.images[i], imgPath);
      imagePaths.push(imgPath);
    } catch (e) {
      console.log(`⚠️ Image ${i+1} failed:`, e.message);
    }
  }
  
  // Build PDF
  await buildPDF(options.story, imagePaths, options.output, options.title, options.author);
  console.log('✨ Done!');
}

main().catch(console.error);

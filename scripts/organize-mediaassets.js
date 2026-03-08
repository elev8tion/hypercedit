#!/usr/bin/env node
/**
 * Organize mediaassets/ into a clean category-based structure.
 *
 * Usage: node scripts/organize-mediaassets.js [--dry-run]
 *
 * Creates:
 *   mediaassets/
 *   ├── overlays/      ← FX PNGs, glitch frames
 *   ├── transitions/   ← Transition videos, scribbles
 *   ├── videos/        ← MP4/MOV clips, openers, logo reveals
 *   ├── stickers/      ← 3D icons, animated emojis, GIFs
 *   ├── audio/         ← WAV, MP3 sound effects
 *   ├── luts/          ← .cube color grading files
 *   ├── fonts/         ← TTF, OTF
 *   ├── templates/     ← MOGRT (After Effects only)
 *   └── manifest.json  ← Full index for ClipWise to browse
 */

import { readdirSync, statSync, mkdirSync, copyFileSync, writeFileSync, existsSync } from 'fs';
import { join, extname, basename, relative } from 'path';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';

const MEDIA_DIR = join(process.cwd(), 'mediaassets');
const DRY_RUN = process.argv.includes('--dry-run');

// ── Category rules ──────────────────────────────────────────────────────────

const EXT_MAP = {
  // Video
  '.mp4': 'videos', '.mov': 'videos', '.webm': 'videos', '.mkv': 'videos',
  // Audio
  '.mp3': 'audio', '.wav': 'audio', '.aac': 'audio', '.ogg': 'audio', '.flac': 'audio',
  // Images/Overlays
  '.png': 'overlays', '.jpg': 'overlays', '.jpeg': 'overlays',
  // GIFs → stickers
  '.gif': 'stickers',
  // Fonts
  '.ttf': 'fonts', '.otf': 'fonts', '.woff': 'fonts', '.woff2': 'fonts',
  // LUTs
  '.cube': 'luts',
  // Templates
  '.mogrt': 'templates',
  // Adobe (skip)
  '.ai': null, '.psd': null, '.aep': null, '.prproj': null,
};

// Folder name patterns that override the extension-based category
const FOLDER_OVERRIDES = [
  { pattern: /transition/i, category: 'transitions' },
  { pattern: /scribble/i, category: 'transitions' },
  { pattern: /opener/i, category: 'transitions' },
  { pattern: /glitch.*text/i, category: 'transitions' },
  { pattern: /logo.*open/i, category: 'videos' },
  { pattern: /3d\s*icon/i, category: 'stickers' },
  { pattern: /emoji/i, category: 'stickers' },
  { pattern: /sticker/i, category: 'stickers' },
  { pattern: /font/i, category: 'fonts' },
  { pattern: /old\s*film/i, category: 'luts' },
];

// Skip these files
const SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', '.gitkeep', 'desktop.ini']);
const SKIP_EXTS = new Set(['.ai', '.psd', '.aep', '.prproj', '.txt', '.pdf', '.html', '.zip']);

// ── Helpers ─────────────────────────────────────────────────────────────────

function walkDir(dir) {
  const results = [];
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...walkDir(fullPath));
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  } catch (e) {
    // skip unreadable dirs
  }
  return results;
}

function fileHash(path) {
  try {
    const buf = readFileSync(path);
    return createHash('md5').update(buf).digest('hex');
  } catch {
    return null;
  }
}

function getCategoryFromPath(filePath) {
  const ext = extname(filePath).toLowerCase();
  const name = basename(filePath);

  // Skip junk
  if (SKIP_FILES.has(name) || SKIP_EXTS.has(ext)) return null;

  // Check folder name overrides
  const relPath = relative(MEDIA_DIR, filePath);
  for (const { pattern, category } of FOLDER_OVERRIDES) {
    if (pattern.test(relPath)) {
      // But still respect ext — don't put a .ttf in transitions
      if (ext === '.ttf' || ext === '.otf') return 'fonts';
      if (ext === '.cube') return 'luts';
      if (ext === '.mogrt') return 'templates';
      return category;
    }
  }

  // Fall back to extension
  const mapped = EXT_MAP[ext];
  if (mapped === null) return null; // explicitly skip
  return mapped || null;
}

function sanitizeFilename(name) {
  return name
    .replace(/\s*\(\d+\)\s*/g, '') // remove (1), (2) etc
    .replace(/[^\w\s\-_.]/g, '')   // remove special chars
    .replace(/\s+/g, '-')          // spaces to dashes
    .replace(/-+/g, '-')           // collapse dashes
    .replace(/^-|-$/g, '');        // trim dashes
}

// ── Main ────────────────────────────────────────────────────────────────────

console.log(`\nScanning ${MEDIA_DIR}...\n`);

const allFiles = walkDir(MEDIA_DIR);
console.log(`Found ${allFiles.length} total files\n`);

// Categorize
const categories = {};
const skipped = [];
const seenHashes = new Map(); // hash → destination path (dedup)

for (const filePath of allFiles) {
  const category = getCategoryFromPath(filePath);
  if (!category) {
    skipped.push(relative(MEDIA_DIR, filePath));
    continue;
  }
  if (!categories[category]) categories[category] = [];
  categories[category].push(filePath);
}

// Print summary
console.log('Category breakdown:');
for (const [cat, files] of Object.entries(categories).sort()) {
  console.log(`  ${cat.padEnd(15)} ${files.length} files`);
}
console.log(`  ${'(skipped)'.padEnd(15)} ${skipped.length} files`);
console.log('');

if (DRY_RUN) {
  console.log('DRY RUN — no files will be moved. Remove --dry-run to execute.\n');
}

// Create category dirs and move files
const manifest = {};
let movedCount = 0;
let dupeCount = 0;

for (const [category, files] of Object.entries(categories)) {
  const destDir = join(MEDIA_DIR, category);

  if (!DRY_RUN) {
    mkdirSync(destDir, { recursive: true });
  }

  manifest[category] = [];

  for (const srcPath of files) {
    // Skip if already in the right category dir
    const relSrc = relative(MEDIA_DIR, srcPath);
    if (relSrc.startsWith(category + '/')) {
      // Already organized — just add to manifest
      manifest[category].push({
        filename: basename(srcPath),
        path: relSrc,
        size: statSync(srcPath).size,
      });
      continue;
    }

    // Build clean filename: category/OriginalFolder-filename.ext
    const relParts = relative(MEDIA_DIR, srcPath).split('/');
    const parentFolder = relParts.length > 1 ? sanitizeFilename(relParts[0]) : '';
    const cleanName = sanitizeFilename(basename(srcPath, extname(srcPath)));
    const ext = extname(srcPath).toLowerCase();

    let destName = parentFolder ? `${parentFolder}_${cleanName}${ext}` : `${cleanName}${ext}`;

    // Dedup by content hash (skip exact duplicates)
    const hash = fileHash(srcPath);
    if (hash && seenHashes.has(`${category}:${hash}`)) {
      dupeCount++;
      continue;
    }
    if (hash) seenHashes.set(`${category}:${hash}`, destName);

    // Handle name collisions
    let destPath = join(destDir, destName);
    let counter = 1;
    while (!DRY_RUN && existsSync(destPath)) {
      destName = `${parentFolder ? parentFolder + '_' : ''}${cleanName}_${counter}${ext}`;
      destPath = join(destDir, destName);
      counter++;
    }

    if (!DRY_RUN) {
      copyFileSync(srcPath, destPath);
    }

    manifest[category].push({
      filename: destName,
      path: `${category}/${destName}`,
      size: statSync(srcPath).size,
      originalPath: relSrc,
    });

    movedCount++;
  }

  // Sort manifest entries by filename
  manifest[category].sort((a, b) => a.filename.localeCompare(b.filename));
}

// Write manifest
const manifestPath = join(MEDIA_DIR, 'manifest.json');
if (!DRY_RUN) {
  const summary = {
    generatedAt: new Date().toISOString(),
    totalFiles: movedCount,
    duplicatesSkipped: dupeCount,
    categories: {},
  };
  for (const [cat, files] of Object.entries(manifest)) {
    summary.categories[cat] = {
      count: files.length,
      files,
    };
  }
  writeFileSync(manifestPath, JSON.stringify(summary, null, 2));
}

console.log(`Organized ${movedCount} files into ${Object.keys(categories).length} categories`);
console.log(`Skipped ${dupeCount} duplicates`);
if (!DRY_RUN) {
  console.log(`Manifest written to ${manifestPath}`);
  console.log(`\nOriginal files are untouched — new copies are in the category folders.`);
  console.log(`Once verified, you can delete the old folders manually.`);
}
console.log('');

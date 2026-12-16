// Build a minified copy of the static site into _site/.
//
// - Copies every non-HTMl/JS/CSS asset byte-for-byte, preserving paths.
// - Minifies .js/.mjs and .css with esbuild.
// - Minifies .html with html-minifier-terser, using esbuild for inline
//   classic scripts; module scripts are pre-extracted and transformed with
//   format: 'esm'. <script type="importmap"> is re-serialised as valid JSON,
//   and x-shader/*, application/json and application/ld+json blocks are left
//   byte-identical.
//
// Node 20+, ES module.

import { readdir, readFile, writeFile, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '_site');

// Directories / root files that are never emitted into _site.
const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'scripts', '_site']);
const SKIP_FILES = new Set(['package.json', 'package-lock.json', '.gitignore']);

const HTML_EXT = new Set(['.html', '.htm']);
const JS_EXT = new Set(['.js', '.mjs']);
const CSS_EXT = new Set(['.css']);

const TARGET = 'es2020';

// Script blocks whose contents must never be altered, plus importmap.
const PRESERVE_TYPES = [
  /^\s*x-shader\//i,
  /^\s*application\/json\s*$/i,
  /^\s*application\/ld\+json\s*$/i,
];

const stats = { files: 0, html: 0, js: 0, css: 0, copied: 0 };
let totalOriginal = 0;
let totalMinified = 0;
const warnings = [];

function warn(file, message) {
  const line = `WARN ${file}: ${message}`;
  warnings.push(line);
  console.warn(line);
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full).split(path.sep).join('/');
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...(await walk(full)));
    } else if (entry.isFile()) {
      if (path.dirname(rel) === '.' && SKIP_FILES.has(entry.name)) continue;
      files.push(full);
    }
  }
  return files;
}

function fmt(bytes) {
  return `${bytes.toLocaleString('en-US')} B`;
}

async function emit(rel, data) {
  const dest = path.join(OUT, rel);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, data);
}

function minifyClassicJs(code, file) {
  // Safe fallback: if esbuild cannot parse it, keep the original text.
  try {
    const out = esbuild.transformSync(code, {
      loader: 'js',
      minify: true,
      legalComments: 'none',
      target: TARGET,
    });
    return out.code;
  } catch (err) {
    warn(file, `classic script left as-is (${err.message.split('\n')[0]})`);
    return code;
  }
}

function minifyModuleJs(code, file) {
  try {
    const out = esbuild.transformSync(code, {
      loader: 'js',
      format: 'esm',
      minify: true,
      legalComments: 'none',
      target: TARGET,
    });
    return out.code;
  } catch (err) {
    warn(file, `module script left as-is (${err.message.split('\n')[0]})`);
    return code;
  }
}

function minifyCss(code, file) {
  try {
    const out = esbuild.transformSync(code, {
      loader: 'css',
      minify: true,
      legalComments: 'none',
      target: TARGET,
    });
    return out.code;
  } catch (err) {
    warn(file, `css left as-is (${err.message.split('\n')[0]})`);
    return code;
  }
}

// Inline style="..." attributes are bare declarations, not stylesheets.
// html-minifier-terser passes them to minifyCSS with type === 'inline'; wrap them in a
// rule so esbuild parses them as declarations, then unwrap again.
function minifyInlineStyle(code, file) {
  const wrapped = minifyCss('a{' + code + '}', file);
  const m = /^a\{([\s\S]*?);?\}\s*$/.exec(wrapped);
  return m ? m[1] : code;
}

// --- HTML handling -------------------------------------------------------

// Matches <script ...> ... </script> non-greedily; attributes parsed below.
const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

function attr(attrs, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = re.exec(attrs);
  if (!m) return undefined;
  return m[2] ?? m[3] ?? m[4] ?? '';
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pre-extract script blocks we must control, replacing each with an inert
 * text sentinel that html-minifier-terser leaves untouched.
 * Returns { html, restore(fn) }.
 */
function extractScripts(html, file) {
  const placeholders = [];
  let index = 0;

  const replaced = html.replace(SCRIPT_RE, (whole, attrs, body) => {
    const type = (attr(attrs, 'type') || '').trim();
    const hasSrc = /\bsrc\s*=/.test(attrs);

    // Importmap: re-serialise as valid JSON, keep the tag as-is.
    if (/^importmap$/i.test(type)) {
      let json = body.trim();
      try {
        json = JSON.stringify(JSON.parse(json));
      } catch (err) {
        throw new Error(`${file}: invalid importmap JSON (${err.message})`);
      }
      const tag = `<script${attrs}>${json}</script>`;
      return placeholder(tag);
    }

    // Shader / JSON / JSON-LD blocks: leave contents byte-identical.
    if (PRESERVE_TYPES.some((re) => re.test(type))) {
      return placeholder(whole);
    }

    // External or empty scripts: leave untouched.
    if (hasSrc || body.trim() === '') {
      return placeholder(whole);
    }

    // Inline module script: transform with format: 'esm'.
    if (/^module$/i.test(type)) {
      const minified = minifyModuleJs(body, file);
      return placeholder(`<script${attrs}>${minified}</script>`);
    }

    // Inline classic script: leave for html-minifier's minifyJS callback.
    return whole;
  });

  function placeholder(tag) {
    const sentinel = `@@HTMLMIN_PH_${index}@@`;
    placeholders.push({ sentinel, tag });
    index += 1;
    return sentinel;
  }

  return {
    html: replaced,
    restore(text) {
      let out = text;
      for (const { sentinel, tag } of placeholders) {
        out = out.split(sentinel).join(tag);
      }
      return out;
    },
  };
}

async function processHtml(rel, original) {
  const file = rel;
  const { html: prepared, restore } = extractScripts(original, file);

  const minified = await minifyHtml(prepared, {
    removeComments: true,
    collapseWhitespace: true,
    conservativeCollapse: false,
    removeAttributeQuotes: false,
    removeOptionalTags: false,
    removeEmptyAttributes: false,
    keepClosingSlash: true,
    // html-minifier-terser awaits (and .then-chains) these callbacks, so they
    // must be async even though esbuild.transformSync returns synchronously.
    minifyCSS: async (text, type) => (type === 'inline' ? minifyInlineStyle(text, file) : minifyCss(text, file)),
    minifyJS: async (text) => minifyClassicJs(text, file),
    ignoreCustomFragments: [/@@HTMLMIN_PH_\d+@@/g],
  });

  return restore(minified);
}

// --- Self-check ----------------------------------------------------------

function stripCodeBlocks(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
}

async function selfCheck() {
  const htmls = (await walk(OUT)).filter((f) => HTML_EXT.has(path.extname(f).toLowerCase()));
  const problems = [];

  for (const full of htmls) {
    const rel = path.relative(OUT, full).split(path.sep).join('/');
    const html = await readFile(full, 'utf8');

    // Every importmap body must be valid JSON.
    const importRe = /<script\b[^>]*type\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script\s*>/gi;
    let m;
    while ((m = importRe.exec(html)) !== null) {
      try {
        JSON.parse(m[1]);
      } catch (err) {
        problems.push(`${rel}: importmap is not valid JSON (${err.message})`);
      }
    }

    // No leftover HTML comment openers outside script/style bodies.
    if (stripCodeBlocks(html).includes('<!--')) {
      problems.push(`${rel}: leftover "<!--" sequence`);
    }
  }

  return problems;
}

// --- Main ----------------------------------------------------------------

async function main() {
  const started = Date.now();
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  const files = (await walk(ROOT)).sort();
  if (files.length === 0) throw new Error('No files found to build.');

  for (const full of files) {
    const rel = path.relative(ROOT, full).split(path.sep).join('/');
    const ext = path.extname(full).toLowerCase();
    const info = await stat(full);
    const before = info.size;

    let after;

    if (HTML_EXT.has(ext)) {
      const original = await readFile(full, 'utf8');
      const minified = await processHtml(rel, original);
      await emit(rel, minified);
      after = Buffer.byteLength(minified);
      stats.html += 1;
    } else if (JS_EXT.has(ext)) {
      const original = await readFile(full, 'utf8');
      // Standalone files that esbuild cannot transform at this target (for example Node
      // scripts with top-level await) are copied unchanged, with a warning.
      let code = original;
      try {
        code = esbuild.transformSync(original, {
          loader: 'js',
          minify: true,
          legalComments: 'none',
          target: TARGET,
        }).code;
      } catch (err) {
        warn(rel, `js left as-is (${err.message.split('\n')[0]})`);
      }
      await emit(rel, code);
      after = Buffer.byteLength(code);
      stats.js += 1;
    } else if (CSS_EXT.has(ext)) {
      const original = await readFile(full, 'utf8');
      const result = esbuild.transformSync(original, {
        loader: 'css',
        minify: true,
        legalComments: 'none',
        target: TARGET,
      });
      await emit(rel, result.code);
      after = Buffer.byteLength(result.code);
      stats.css += 1;
    } else {
      // Byte-for-byte copy (images, fonts, txt, json, .nojekyll, dotfiles...).
      const buf = await readFile(full);
      await emit(rel, buf);
      after = buf.length;
      stats.copied += 1;
    }

    totalOriginal += before;
    totalMinified += after;
    stats.files += 1;
    console.log(`${rel}: ${fmt(before)} -> ${fmt(after)}`);
  }

  const saved = totalOriginal - totalMinified;
  const pct = totalOriginal === 0 ? 0 : (saved / totalOriginal) * 100;
  console.log('');
  console.log(`Files: ${stats.files} (html ${stats.html}, js ${stats.js}, css ${stats.css}, copied ${stats.copied})`);
  console.log(`Total: ${fmt(totalOriginal)} -> ${fmt(totalMinified)}`);
  console.log(`Saved: ${fmt(saved)} (${pct.toFixed(2)}%)`);

  const problems = await selfCheck();
  if (problems.length > 0) {
    console.error('');
    console.error('Self-check failed:');
    for (const p of problems) console.error(` - ${p}`);
    process.exitCode = 1;
    return;
  }

  console.log('');
  console.log(`Self-check passed: importmaps valid, no leftover HTML comments.`);
  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(2)}s.`);
}

main().catch((err) => {
  console.error(`Build failed: ${err.stack || err.message}`);
  process.exit(1);
});

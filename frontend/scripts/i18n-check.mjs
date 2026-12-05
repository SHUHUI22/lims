import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');
const enPath = path.join(frontendRoot, 'src', 'i18n', 'en.json');
const bmPath = path.join(frontendRoot, 'src', 'i18n', 'bm.json');
const srcDir = path.join(frontendRoot, 'src');

const args = new Set(process.argv.slice(2));
const showDups = args.has('--dups');
const showUnused = args.has('--unused');
const showRoot = args.has('--root');
const strict = args.has('--strict');

/**
 * Top-level keys allowed to hold nested groups. Any other top-level entry
 * (a plain string at the root) is reported as "ungrouped" so the migration
 * into namespaces can be tracked until it reaches zero.
 */
const NAMESPACES = new Set([
   'common',
   'auth',
   'profile',
   'nav',
   'roles',
   'api',
   'dashboard',
   'credit',
   'lab',
   'equipment',
   'booking',
   'results',
   'reports',
   'star',
   'notification',
]);

/**
 * Recursively flatten nested translation objects using dot notation.
 * Supports both flat keys and nested module objects as the repo evolves.
 */
function flatten(obj, prefix = '') {
   const out = {};
   for (const [k, v] of Object.entries(obj)) {
      const fullKey = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
         Object.assign(out, flatten(v, fullKey));
      } else {
         out[fullKey] = v;
      }
   }
   return out;
}

/**
 * Collect all .ts and .tsx source files under dir, excluding src/i18n.
 */
function collectSourceFiles(dir) {
   const files = [];
   for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
         if (fullPath === path.join(srcDir, 'i18n')) continue;
         files.push(...collectSourceFiles(fullPath));
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
         files.push(fullPath);
      }
   }
   return files;
}

const enRaw = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const bmRaw = JSON.parse(fs.readFileSync(bmPath, 'utf8'));
const en = flatten(enRaw);
const bm = flatten(bmRaw);

const rootKeys = Object.entries(enRaw)
   .filter(([k, v]) => !(v && typeof v === 'object') || !NAMESPACES.has(k))
   .map(([k]) => k);

const enKeys = Object.keys(en);
const bmKeys = Object.keys(bm);
const enSet = new Set(enKeys);
const bmSet = new Set(bmKeys);

const missingInBm = enKeys.filter((k) => !bmSet.has(k));
const missingInEn = bmKeys.filter((k) => !enSet.has(k));

// Scan source files for key references and files without useTranslation
const sourceFiles = collectSourceFiles(srcDir);
const literalSet = new Set();
const usedTKeys = new Set();
const dynamicPrefixes = [];
const pagesWithoutI18n = [];

const literalRegex = /['"]([a-zA-Z0-9_.-]+)['"]/g;
// Static key: t('a.b') or t('a.b', ...) — the string must be the whole first argument
const tCallRegex = /\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]\s*[,)]/g;
// Dynamic keys: t(`a.${x}`) and t('a.' + x)
const dynamicTRegex = /\bt\(\s*`([^`]+)`/g;
const concatTRegex = /\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]\s*\+/g;
// Namespaced key prefix built outside t(), e.g. const key = `api.${code}` (needs a dot to avoid noise)
const namespacedTemplateRegex = /`([a-z][a-zA-Z0-9_]*\.[a-zA-Z0-9_.]*)\$\{/g;

for (const file of sourceFiles) {
   const content = fs.readFileSync(file, 'utf8');
   let match;
   while ((match = literalRegex.exec(content)) !== null) {
      literalSet.add(match[1]);
   }
   while ((match = tCallRegex.exec(content)) !== null) {
      usedTKeys.add(match[1]);
   }
   while ((match = dynamicTRegex.exec(content)) !== null) {
      const tpl = match[1];
      const prefix = tpl.split('${')[0];
      if (prefix) dynamicPrefixes.push(prefix);
   }
   while ((match = namespacedTemplateRegex.exec(content)) !== null) {
      dynamicPrefixes.push(match[1]);
   }
   while ((match = concatTRegex.exec(content)) !== null) {
      dynamicPrefixes.push(match[1]);
   }

   const rel = path.relative(frontendRoot, file).replace(/\\/g, '/');
   if (
      (rel.startsWith('src/pages/') || rel.startsWith('src/components/')) &&
      !content.includes('useTranslation')
   ) {
      pagesWithoutI18n.push(rel);
   }
}

const missingInJson = [...usedTKeys].filter((k) => !enSet.has(k)).sort();

const unusedKeys = enKeys.filter((k) => {
   if (literalSet.has(k)) return false;
   // Treat keys matching a dynamic template prefix (e.g. `status_${x}`) as potentially used
   return !dynamicPrefixes.some((prefix) => k.startsWith(prefix));
});

// Group duplicate English values
const byEnValue = new Map();
for (const [k, v] of Object.entries(en)) {
   const norm = String(v).trim();
   if (!byEnValue.has(norm)) byEnValue.set(norm, []);
   byEnValue.get(norm).push(k);
}
const duplicateValues = [...byEnValue.entries()]
   .filter(([, keys]) => keys.length > 1)
   .sort((a, b) => b[1].length - a[1].length);

console.log('=== i18n Audit Summary ===');
console.log(`EN keys: ${enKeys.length} | BM keys: ${bmKeys.length}`);
console.log(`Missing in BM: ${missingInBm.length} | Missing in EN: ${missingInEn.length}`);
console.log(`Used t() keys missing in JSON: ${missingInJson.length}`);
console.log(`Potentially unused keys: ${unusedKeys.length} (run with --unused to list)`);
console.log(`Duplicate EN values: ${duplicateValues.length} (run with --dups to list)`);
console.log(`Pages/components without useTranslation: ${pagesWithoutI18n.length}`);
console.log(`Ungrouped root keys: ${rootKeys.length} (run with --root to list)`);

if (missingInJson.length > 0) {
   console.error('\nUsed t() keys missing in en.json:');
   missingInJson.forEach((k) => console.error(`  - ${k}`));
}

if (missingInBm.length > 0) {
   console.error('\nMissing in bm.json:');
   missingInBm.forEach((k) => console.error(`  - ${k}`));
}
if (missingInEn.length > 0) {
   console.error('\nMissing in en.json:');
   missingInEn.forEach((k) => console.error(`  - ${k}`));
}
if (showUnused && unusedKeys.length > 0) {
   console.log('\nPotentially unused keys:');
   unusedKeys.forEach((k) => console.log(`  - ${k}`));
}
if (showRoot && rootKeys.length > 0) {
   console.log('\nUngrouped root keys:');
   rootKeys.forEach((k) => console.log(`  - ${k}`));
}
if (showDups && duplicateValues.length > 0) {
   console.log('\nDuplicate English values:');
   duplicateValues.forEach(([val, keys]) => {
      console.log(`  ${JSON.stringify(val)} (${keys.length}): ${keys.join(', ')}`);
   });
}

const hasParityError =
   missingInBm.length > 0 || missingInEn.length > 0 || missingInJson.length > 0;
const hasStrictError = strict && unusedKeys.length > 0;
if (hasParityError || hasStrictError) {
   process.exit(1);
}

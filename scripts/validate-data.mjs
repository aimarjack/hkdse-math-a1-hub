import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const dataDir = path.join(repoRoot, 'data');

const LATEX_LEAK_REGEX = /\$\$|\\(?:frac|times|div|sqrt|pm|le|ge|ne|cdot|left|right|text|\(|\[)|\$(?![\s\d<])[^$\n]{1,60}\$/;
const LOG_FORBIDDEN_REGEX = /\b(?:log|logarithm|logarithms|lg|ln)\b/i;

const REQUIRED_TOP_KEYS = ['code', 'slug', 'title', 'sub_skills', 'formulas', 'questions'];
const REQUIRED_QUESTION_KEYS = [
  'id',
  'tier',
  'level_num',
  'linked_skill_id',
  'question_html',
  'target_answer_html',
  'acceptable_plain_answers',
  'hint_html',
  'common_error_note',
  'worked_solution_steps_html'
];

function isNonEmptyValue(val) {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') return Object.keys(val).length > 0;
  return true;
}

function collectStrings(node, currentPath, out = []) {
  if (typeof node === 'string') {
    out.push({ path: currentPath, value: node });
    return out;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      collectStrings(node[i], `${currentPath}[${i}]`, out);
    }
    return out;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      collectStrings(v, currentPath ? `${currentPath}.${k}` : k, out);
    }
  }
  return out;
}

function fail(file, location, reason, detail = '') {
  console.error(`[FAIL] ${file} (${location}): ${reason}${detail ? ` -> ${detail}` : ''}`);
  process.exitCode = 1;
}

function main() {
  if (!fs.existsSync(dataDir) || !fs.statSync(dataDir).isDirectory()) {
    console.error(`[FAIL] data/ directory not found at ${dataDir}`);
    process.exit(1);
  }

  const files = fs
    .readdirSync(dataDir)
    .filter((f) => f.endsWith('.json'))
    .sort();

  if (files.length === 0) {
    console.error('[FAIL] No *.json files found in data/');
    process.exit(1);
  }

  let hasErrors = false;

  for (const filename of files) {
    const filePath = path.join(dataDir, filename);
    let parsed;
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      parsed = JSON.parse(raw);
    } catch (err) {
      fail(filename, 'root', 'Invalid JSON', err.message);
      hasErrors = true;
      continue;
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      fail(filename, 'root', 'Top-level JSON must be an object');
      hasErrors = true;
      continue;
    }

    let fileFailed = false;

    for (const key of REQUIRED_TOP_KEYS) {
      if (!isNonEmptyValue(parsed[key])) {
        fail(filename, key, `Missing or empty required v1.0 key "${key}"`);
        fileFailed = true;
      }
    }

    for (const arrKey of ['sub_skills', 'formulas', 'questions']) {
      if (!Array.isArray(parsed[arrKey]) || parsed[arrKey].length === 0) {
        fail(filename, arrKey, `"${arrKey}" must be a non-empty array`);
        fileFailed = true;
      }
    }

    if (Array.isArray(parsed.questions)) {
      parsed.questions.forEach((q, idx) => {
        const qPath = `questions[${idx}]`;
        if (!q || typeof q !== 'object') {
          fail(filename, qPath, 'Question must be an object');
          fileFailed = true;
          return;
        }
        for (const qKey of REQUIRED_QUESTION_KEYS) {
          if (!isNonEmptyValue(q[qKey])) {
            fail(filename, `${qPath}.${qKey}`, `Missing or empty required question key "${qKey}"`);
            fileFailed = true;
          }
        }
        if (![1, 2, 3].includes(q.level_num)) {
          fail(filename, `${qPath}.level_num`, 'level_num must be 1, 2, or 3', String(q.level_num));
          fileFailed = true;
        }
        if (!Array.isArray(q.acceptable_plain_answers) || q.acceptable_plain_answers.length === 0) {
          fail(filename, `${qPath}.acceptable_plain_answers`, 'acceptable_plain_answers must be a non-empty array');
          fileFailed = true;
        }
        if (!Array.isArray(q.worked_solution_steps_html) || q.worked_solution_steps_html.length === 0) {
          fail(filename, `${qPath}.worked_solution_steps_html`, 'worked_solution_steps_html must be a non-empty array');
          fileFailed = true;
        }
      });
    }

    const strings = collectStrings(parsed, '');
    const isIndicesTopic =
      filename.includes('04-laws-of-indices') ||
      (typeof parsed.slug === 'string' && parsed.slug.includes('04-laws-of-indices'));

    for (const { path: jsonPath, value } of strings) {
      const latexMatch = value.match(LATEX_LEAK_REGEX);
      if (latexMatch) {
        fail(filename, jsonPath, 'LaTeX syntax leak detected', JSON.stringify(latexMatch[0]));
        fileFailed = true;
      }
      if (isIndicesTopic) {
        const logMatch = value.match(LOG_FORBIDDEN_REGEX);
        if (logMatch) {
          fail(filename, jsonPath, 'Forbidden logarithm reference in 04-laws-of-indices', JSON.stringify(logMatch[0]));
          fileFailed = true;
        }
      }
    }

    if (fileFailed) {
      hasErrors = true;
    } else {
      console.log(
        `[PASS] ${filename} (${parsed.questions.length} questions, ${parsed.sub_skills.length} sub-skills, ${parsed.formulas.length} formulas)`
      );
    }
  }

  if (hasErrors) {
    process.exit(1);
  }
  console.log(`[PASS] All ${files.length} data file(s) validated.`);
}

main();

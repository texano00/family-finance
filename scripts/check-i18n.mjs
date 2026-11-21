import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const en = JSON.parse(fs.readFileSync(path.join(root, "messages", "en.json"), "utf8"));
const it = JSON.parse(fs.readFileSync(path.join(root, "messages", "it.json"), "utf8"));

function flatten(value, prefix = "", out = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof child === "string") out.set(full, child);
    else if (child && typeof child === "object") flatten(child, full, out);
  }
  return out;
}

function argsOf(message) {
  const args = new Set();
  for (const match of message.matchAll(/\{\s*([a-zA-Z0-9_]+)/g)) args.add(match[1]);
  return args;
}

const enKeys = flatten(en);
const itKeys = flatten(it);
const problems = [];

for (const key of enKeys.keys()) {
  if (!itKeys.has(key)) problems.push(`missing in it: ${key}`);
}
for (const key of itKeys.keys()) {
  if (!enKeys.has(key)) problems.push(`extra in it: ${key}`);
}

for (const [key, value] of enKeys) {
  if (!value.trim()) problems.push(`empty en: ${key}`);
  const itValue = itKeys.get(key);
  if (itValue === undefined) continue;
  if (!itValue.trim()) problems.push(`empty it: ${key}`);
  const enArgs = [...argsOf(value)].sort().join(",");
  const itArgs = [...argsOf(itValue)].sort().join(",");
  if (enArgs !== itArgs) problems.push(`argument mismatch: ${key} (${enArgs} vs ${itArgs})`);
}

const sources = [];
function collect(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) sources.push(full);
  }
}
collect(path.join(root, "src"));
const corpus = sources.map((file) => fs.readFileSync(file, "utf8")).join("\n");

for (const key of enKeys.keys()) {
  // Error codes are resolved dynamically as errors.<CODE> by the shared error banner.
  if (key.startsWith("errors.")) continue;
  const quoted = [`"${key}"`, `'${key}'`, `\`${key}\``];
  if (!quoted.some((token) => corpus.includes(token))) {
    problems.push(`unused key: ${key}`);
  }
}

if (problems.length > 0) {
  console.error("i18n check failed:");
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}

console.log(`i18n ok: ${enKeys.size} keys in both locales, all referenced`);

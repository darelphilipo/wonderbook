/**
 * Shared helper for the new look step scripts. A step first checks every
 * change it wants to make. If one place cannot be found it says which one and
 * writes nothing, so the app is never left half changed.
 */
import fs from 'node:fs';

export function startStep(name) {
  const files = new Map();
  const missing = [];
  const read = (file) => {
    if (!files.has(file)) files.set(file, fs.readFileSync(file, 'utf8'));
    return files.get(file);
  };
  return {
    read,
    set(file, text) {
      read(file);
      files.set(file, text);
    },
    /** Swap one piece of text. Already swapped counts as fine. */
    swap(file, from, to) {
      const text = read(file);
      if (text.includes(from)) {
        files.set(file, text.replace(from, () => to));
      } else if (!text.includes(to)) {
        missing.push(`${file}: ${from.trim().split('\n')[0].slice(0, 90)}`);
      }
    },
    /** Set `--name: value;` in one part of tokens.css. */
    token(file, start, end, name, value) {
      const text = read(file);
      const from = start ? text.indexOf(start) : 0;
      const to = end ? text.indexOf(end) : text.length;
      const part = text.slice(from, to);
      const pattern = new RegExp(`(\\n  ${name}: )[^;]+;`);
      if (from < 0 || to < 0 || !pattern.test(part)) {
        missing.push(`${file}: ${name}`);
        return;
      }
      const next = part.replace(pattern, (_, head) => `${head}${value};`);
      files.set(file, text.slice(0, from) + next + text.slice(to));
    },
    finish() {
      if (missing.length > 0) {
        console.error(`${name}: nothing changed. Could not find:`);
        for (const line of missing) console.error(`  ${line}`);
        console.error('Make these changes by hand, following the script.');
        process.exit(1);
      }
      let changed = 0;
      for (const [file, text] of files) {
        if (fs.readFileSync(file, 'utf8') === text) continue;
        fs.writeFileSync(file, text);
        changed += 1;
      }
      console.log(
        changed > 0 ? `${name}: ${changed} files changed.` : `${name}: already in place.`,
      );
    },
  };
}

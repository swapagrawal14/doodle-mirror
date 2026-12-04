/** Pure helpers for scripts/gen-readme-features.mjs. Deterministic: same input, same output. */

export const START = '<!-- features:start -->';
export const END = '<!-- features:end -->';

const humanize = (dir) => dir.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** Title from the first heading (without a trailing ": requirements"), else the folder name. */
export function specTitle(dir, md) {
  const h = md.split('\n').find((l) => /^#\s+/.test(l));
  const t = h ? h.replace(/^#\s+/, '').replace(/:\s*requirements\s*$/i, '').trim() : '';
  return t && !/^requirements document$/i.test(t) ? t : humanize(dir);
}

/** First sentence of the first prose line (list markers and bold removed; a short label gets the next sentence too), capped at 160 characters. */
export function specSummary(md) {
  const line = md
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '' && !l.startsWith('#'));
  if (!line) return '';
  const plain = line.replace(/^(\d+\.|[-*])\s+/, '').replace(/\*\*/g, '');
  const first = plain.match(/^.*?[.!?](?=\s|$)/);
  let sentence = first ? first[0] : plain;
  // A short first sentence is only a list label ("Voices."), so add the next sentence.
  if (first && sentence.length < 25) {
    const next = plain.slice(sentence.length).trimStart().match(/^.*?[.!?](?=\s|$)/);
    if (next) sentence = `${sentence} ${next[0]}`;
  }
  return sentence.length > 160 ? `${sentence.slice(0, 157).trimEnd()}...` : sentence;
}

/** specs: [{ dir, requirements }]. Sorted by folder name. */
export function buildFeatureList(specs) {
  return [...specs]
    .sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0))
    .map((s) => {
      const summary = specSummary(s.requirements);
      return `- **${specTitle(s.dir, s.requirements)}** (\`.kiro/specs/${s.dir}/\`)${summary ? `: ${summary}` : ''}`;
    })
    .join('\n');
}

/** Replaces the text between the markers. Throws when a marker is missing. */
export function replaceFeatures(readme, list) {
  const a = readme.indexOf(START);
  const b = readme.indexOf(END);
  if (a === -1 || b === -1 || b < a) throw new Error(`README.md needs ${START} and ${END} markers`);
  return `${readme.slice(0, a + START.length)}\n${list}\n${readme.slice(b)}`;
}

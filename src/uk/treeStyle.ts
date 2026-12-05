// Ryan's skill tree screen on the UK map, styled exactly as in his game. Its styles live in his
// main stylesheet (src/style.css) alongside everything else of his, so rather than copy them
// (and drift), this takes just the skill tree's rules (and his colour variables) from that
// sheet when the page loads.
import css from '../style.css?raw';

/** Selectors that belong to the skill tree screen. */
const TREE = /#skill-tree|^\.(st-|hub|tree|lines|ln|col-label|node|tile|badge|legend|sw\b|detail|d-|tag|row|needs|chip|or\b|buy-btn)/;

function keep(rule: CSSRule): string {
  if (rule instanceof CSSStyleRule) {
    if (rule.selectorText === ':root') {
      const vars = [...rule.style].filter((p) => p.startsWith('--')).map((p) => `${p}: ${rule.style.getPropertyValue(p)};`);
      return `:root { ${vars.join(' ')} }`;
    }
    return rule.selectorText.split(',').some((s) => TREE.test(s.trim())) ? rule.cssText : '';
  }
  if (rule instanceof CSSKeyframesRule) return rule.cssText;
  if (rule instanceof CSSMediaRule) {
    const inner = [...rule.cssRules].map(keep).join('\n');
    return inner ? `@media ${rule.conditionText} { ${inner} }` : '';
  }
  return '';
}

export function addTreeStyles() {
  const all = new CSSStyleSheet();
  all.replaceSync(css.replace(/@import[^;]+;/g, ''));
  const sheet = new CSSStyleSheet();
  sheet.replaceSync([...all.cssRules].map(keep).filter(Boolean).join('\n'));
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

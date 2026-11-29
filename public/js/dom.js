/**
 * Tiny DOM helpers. Everything goes through textContent / setAttribute, so
 * untrusted text can never be interpreted as HTML.
 */

const isEmpty = (value) => value === undefined || value === null || value === false;

/** Apply one property: `class`, `text`, an `onClick`-style handler, or a plain attribute. */
function applyProp(node, key, value) {
  if (key === 'class') node.className = value;
  else if (key === 'text') node.textContent = value;
  else if (/^on[A-Z]/.test(key)) node.addEventListener(key.slice(2).toLowerCase(), value);
  else node.setAttribute(key, value === true ? '' : String(value));
}

/**
 * @param {string} tag
 * @param {Record<string, *>} [props] `class`, `text`, `onClick`-style handlers, or attributes
 * @param {...(Node|string|null|undefined|Array<Node|string|null|undefined>)} children
 * @returns {HTMLElement}
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) if (!isEmpty(value)) applyProp(node, key, value);
  for (const child of children.flat()) if (child !== null && child !== undefined) node.append(child);
  return node;
}

/**
 * @param {string} tag
 * @param {Record<string, string|number>} attrs
 * @returns {SVGElement}
 */
export function svgEl(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/** @param {Element} node */
export function clear(node) {
  node.replaceChildren();
}

/**
 * Make GreenShift counters readable by crawlers / LLMs.
 *
 * WordPress ships counter markup with the final value only in `data-end`, while
 * the visible text node is a placeholder "0":
 *
 *   <div class="gs-counter" data-start="0" data-end="51000" data-duration="1">0</div>
 *
 * The client script (ScriptLoader.handleCounters) swaps that "0" for data-end at
 * runtime — but a crawler or no-JS client only ever sees "0". This rewrites the
 * placeholder to the real `data-end` value in the HTML string on the server, so
 * the correct figure is in the delivered markup. The client animation still runs
 * unchanged (it also writes data-end), so there is no behavioural regression.
 *
 * Operates on the raw WP HTML string before it is parsed/rendered.
 *
 * @param {string} html page/content HTML
 * @returns {string} HTML with counter text set to data-end
 */
export function injectCounterEndValues(html) {
  if (!html || typeof html !== 'string') return html;

  // Match an element carrying class "gs-counter" and a data-end attribute, then
  // replace its immediate text content with the data-end value. Attribute order
  // varies, so capture data-end wherever it sits in the opening tag.
  return html.replace(
    /(<(\w+)[^>]*\bclass="[^"]*\bgs-counter\b[^"]*"[^>]*>)([^<]*)(<\/\2>)/gi,
    (match, openTag, _tagName, _inner, closeTag) => {
      const endMatch = openTag.match(/\bdata-end="([^"]*)"/i);
      if (!endMatch) return match; // no data-end: leave untouched
      const end = endMatch[1];
      return `${openTag}${end}${closeTag}`;
    }
  );
}

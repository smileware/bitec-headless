import { jsonLdString } from '../lib/structuredData';

/**
 * Render a JSON-LD <script> tag from a schema.org object.
 * Server component — the markup is in the server HTML so crawlers/LLMs read it
 * without executing JS.
 *
 * @param {{ data: object, id?: string }} props
 */
export default function JsonLd({ data, id }) {
  if (!data) return null;
  return (
    <script
      type="application/ld+json"
      id={id}
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: jsonLdString(data) }}
    />
  );
}

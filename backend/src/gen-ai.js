/**
 * Gen AI: call LLM to extract store name and products (name, price) from a text prompt.
 * Uses OpenAI API if OPENAI_API_KEY is set; otherwise returns null (caller can use fallback).
 */

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const EXTRACT_SYSTEM = `You are a parser. Extract the store name and list of products with prices from the user message.
Return ONLY valid JSON in this exact shape, no other text:
{"storeName": "string", "products": [{"name": "string", "price": number}]}
- storeName: the name the user wants for the store. If not mentioned, use "My Store".
- products: array of objects with "name" (string) and "price" (number, no currency symbol). If no products mentioned, use [].
- Price must be a number (e.g. 10 not "10").`;

/**
 * Call OpenAI chat completions and return parsed JSON or null.
 * @param {string} userPrompt
 * @returns {Promise<{ storeName: string, products: Array<{ name: string, price: number }> } | null>}
 */
async function extractStoreAndProducts(userPrompt) {
  if (!OPENAI_API_KEY || !userPrompt || typeof userPrompt !== 'string') return null;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [
        { role: 'system', content: EXTRACT_SYSTEM },
        { role: 'user', content: userPrompt.trim() },
      ],
      temperature: 0.2,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OpenAI API error: ${res.status} ${err}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error('Empty response from OpenAI');

  const jsonStr = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(jsonStr);
}

module.exports = { extractStoreAndProducts };

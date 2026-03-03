/**
 * JSON validation layer for Gen AI response.
 * Validates { storeName, products } and returns normalized object or throws.
 */

/**
 * @param {unknown} data - Raw parsed AI response
 * @returns {{ storeName: string, products: Array<{ name: string, price: number }> }}
 * @throws {Error} if validation fails
 */
function validateAiResponse(data) {
  if (data === null || typeof data !== 'object') {
    throw new Error('Invalid AI response: expected an object');
  }

  const obj = /** @type {Record<string, unknown>} */ (data);

  let storeName = obj.storeName;
  if (typeof storeName !== 'string') {
    storeName = String(storeName ?? '').trim() || 'My Store';
  } else {
    storeName = storeName.trim() || 'My Store';
  }

  let products = obj.products;
  if (!Array.isArray(products)) {
    products = [];
  }

  const validated = products.map((item, i) => {
    if (item === null || typeof item !== 'object') {
      throw new Error(`Invalid AI response: products[${i}] must be an object`);
    }
    const p = /** @type {Record<string, unknown>} */ (item);
    const name = typeof p.name === 'string' ? p.name.trim() : String(p.name ?? '').trim();
    if (!name) {
      throw new Error(`Invalid AI response: products[${i}].name is required and must be non-empty`);
    }
    let price = p.price;
    if (typeof price === 'string') price = parseFloat(price);
    if (typeof price !== 'number' || Number.isNaN(price) || price < 0) {
      throw new Error(`Invalid AI response: products[${i}].price must be a non-negative number`);
    }
    return { name, price: Number(price) };
  });

  return { storeName, products: validated };
}

module.exports = { validateAiResponse };

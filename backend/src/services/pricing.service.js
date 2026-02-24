function n(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

function safeParse(s) {
  try {
    return JSON.parse(s || "{}");
  } catch {
    return {};
  }
}

// Determine how many base units are in ONE pack (box/bottle/box-of-tubes)
function unitsPerPack(product) {
  const form = String(product?.form_type || "").toLowerCase();
  const pack = String(product?.store_packaging || "").toLowerCase();
  const conv = product?.conversion_json ? safeParse(product.conversion_json) : {};

  if (pack === "box" && (form === "tablet" || form === "capsule")) {
    return n(conv.box_to_cards) * n(conv.card_to_units);
  }
  if (pack === "bottle" && (form === "tablet" || form === "capsule")) {
    return n(conv.bottle_to_units);
  }
  if (pack === "bottle" && (form === "syrup" || form === "drop")) {
    return n(conv.bottle_to_ml);
  }
  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) {
    return n(conv.box_to_tubes);
  }
  if (pack === "tube") return 1;
  return 1;
}

function calcBaseUnitPrice(product) {
  const packPrice = n(product?.price_per_pack_lkr);
  const upp = unitsPerPack(product);
  if (packPrice <= 0) return 0;
  if (!upp || upp <= 0) return 0;
  return packPrice / upp;
}

module.exports = { unitsPerPack, calcBaseUnitPrice };

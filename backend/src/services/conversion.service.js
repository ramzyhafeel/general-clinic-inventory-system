function n(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

// Decide base unit label by product scenario (for display only)
function baseUnitLabel(product) {
  const form = String(product?.form_type || "").toLowerCase();
  const pack = String(product?.store_packaging || "").toLowerCase();
  const conv = product?.conversion_json ? safeParse(product.conversion_json) : {};

  if (pack === "bottle" && (form === "syrup" || form === "drop")) return "ml";
  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) return "tube";
  // tablets/capsules default to units
  if (form === "tablet" || form === "capsule") return "unit";
  // fallback
  if (conv?.bottle_to_ml) return "ml";
  if (conv?.box_to_tubes) return "tube";
  return "unit";
}

function safeParse(s) {
  try {
    return JSON.parse(s || "{}");
  } catch {
    return {};
  }
}

/**
 * Convert mixed quantity input to base units.
 * Input supports:
 *  - boxes, cards, units (tablets/capsules)
 *  - bottles_units (capsules/tablets bottle)
 *  - ml (syrup/drop)
 *  - boxes_tubes (cream box)
 *  - tubes (direct)
 */
function toBaseUnits(product, input) {
  const form = String(product?.form_type || "").toLowerCase();
  const pack = String(product?.store_packaging || "").toLowerCase();
  const conv = product?.conversion_json ? safeParse(product.conversion_json) : {};

  const boxes = n(input?.boxes);
  const cards = n(input?.cards);
  const units = n(input?.units);

  const bottles = n(input?.bottles);
  const ml = n(input?.ml);

  const tubes = n(input?.tubes);

  // Validation: no negatives
  const allVals = [boxes, cards, units, bottles, ml, tubes];
  if (allVals.some((x) => x < 0)) {
    return { ok: false, error: "Quantities cannot be negative." };
  }

  // Box tablets/capsules: boxes + cards + units
  if (pack === "box" && (form === "tablet" || form === "capsule")) {
    const box_to_cards = n(conv.box_to_cards);
    const card_to_units = n(conv.card_to_units);
    if (box_to_cards <= 0 || card_to_units <= 0) {
      return { ok: false, error: "Missing conversion: box_to_cards and card_to_units are required." };
    }
    const unitsPerBox = box_to_cards * card_to_units;
    const total = boxes * unitsPerBox + cards * card_to_units + units;
    return { ok: true, base: Math.trunc(total) };
  }

  // Bottle tablets/capsules: bottles
  if (pack === "bottle" && (form === "tablet" || form === "capsule")) {
    const bottle_to_units = n(conv.bottle_to_units);
    if (bottle_to_units <= 0) {
      return { ok: false, error: "Missing conversion: bottle_to_units is required." };
    }
    const total = bottles * bottle_to_units + units; // allow extra loose units if needed
    return { ok: true, base: Math.trunc(total) };
  }

  // Bottle syrup/drop: ml (and optional bottles)
  if (pack === "bottle" && (form === "syrup" || form === "drop")) {
    const bottle_to_ml = n(conv.bottle_to_ml);
    if (bottle_to_ml <= 0) {
      return { ok: false, error: "Missing conversion: bottle_to_ml is required." };
    }
    const total = bottles * bottle_to_ml + ml;
    return { ok: true, base: Math.trunc(total) };
  }

  // Cream/ointment stored as box -> tubes, or direct tubes
  if (pack === "box" && (form === "cream" || form === "ointment" || form === "tube")) {
    const box_to_tubes = n(conv.box_to_tubes);
    if (box_to_tubes <= 0) {
      return { ok: false, error: "Missing conversion: box_to_tubes is required." };
    }
    const total = boxes * box_to_tubes + tubes;
    return { ok: true, base: Math.trunc(total) };
  }

  // Direct tube packaging
  if (pack === "tube") {
    return { ok: true, base: Math.trunc(tubes) };
  }

  // Fallback: treat `units` as base
  return { ok: true, base: Math.trunc(units) };
}

module.exports = { toBaseUnits, baseUnitLabel };

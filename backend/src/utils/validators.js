function isStrongPassword(pw) {
  // min 8 chars, at least 1 uppercase, at least 1 number
  if (typeof pw !== "string") return false;
  if (pw.length < 8) return false;
  if (!/[A-Z]/.test(pw)) return false;
  if (!/[0-9]/.test(pw)) return false;
  return true;
}

function safeJson(obj) {
  try {
    return JSON.stringify(obj ?? null);
  } catch {
    return null;
  }
}

module.exports = { isStrongPassword, safeJson };

const crypto = require('crypto');

const stableStringify = (value) => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
};

const fingerprint = (value) => crypto.createHash('sha256').update(stableStringify(value)).digest('hex');

const sortedFingerprints = (items, getDay) => {
  const result = {};
  for (const item of items) {
    const day = Number(getDay(item));
    if (Number.isFinite(day) && day > 0) result[day] = fingerprint(item);
  }
  return result;
};

const isPrefixValid = (currentItems, getDay, previousFingerprints = {}) => {
  for (const item of currentItems) {
    const day = Number(getDay(item));
    if (previousFingerprints[day] && previousFingerprints[day] !== fingerprint(item)) return false;
  }
  return true;
};

const canUseAppendOnly = (currentItems, getDay, consolidation) => {
  if (!consolidation || !consolidation.fingerprints) return false;
  const sorted = [...currentItems].sort((a, b) => Number(getDay(a)) - Number(getDay(b)));
  for (const item of sorted) {
    const day = Number(getDay(item));
    if (consolidation.fingerprints[day] && consolidation.fingerprints[day] !== fingerprint(item)) return false;
  }

  const previousMaxDay = Number(consolidation.lastDay || 0);
  return sorted.every((item) => Number(getDay(item)) <= previousMaxDay)
    || sorted.every((item, index) => {
      const day = Number(getDay(item));
      if (day <= previousMaxDay) return consolidation.fingerprints[day] === fingerprint(item);
      return true;
    });
};

module.exports = { fingerprint, sortedFingerprints, isPrefixValid, canUseAppendOnly };

/**
 * Keeps a result under a byte budget by dropping screenshot image data once
 * the budget is spent (MongoDB documents max out at 16 MB, and the free
 * Atlas tier holds 512 MB in total). Dropped screenshots keep their label and
 * metadata, with data:null and omitted:true, so the UI can say so.
 *
 * Screenshots are any object with a base64 `data` string and an image `mime`
 * (or the legacy PNG shape without mime). Earlier ones are kept first.
 */
const BUDGET = Number(process.env.SCREENSHOT_BUDGET_BYTES || 6 * 1024 * 1024);

function isShot(o) {
  return o && typeof o === 'object' && typeof o.data === 'string' && o.data.length > 200 &&
    (typeof o.mime === 'string' ? o.mime.startsWith('image/') : /^[A-Za-z0-9+/]/.test(o.data));
}

function limitScreenshots(result, budget = BUDGET) {
  let used = 0;
  let omitted = 0;
  const seen = new WeakSet();
  const walk = (o) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return o;
    seen.add(o);
    if (isShot(o)) {
      if (used + o.data.length > budget) { o.data = null; o.omitted = true; omitted++; }
      else used += o.data.length;
      return o;
    }
    for (const k of Object.keys(o)) walk(o[k]);
    return o;
  };
  walk(result);
  return { result, omitted, bytes: used };
}

module.exports = { limitScreenshots };

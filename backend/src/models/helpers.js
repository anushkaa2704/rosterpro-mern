export function normalizeIdFields(ret, idKeys = []) {
  if (ret._id !== undefined && ret._id !== null) {
    ret.id = ret._id.toString();
  }
  for (const key of idKeys) {
    if (ret[key] !== undefined && ret[key] !== null && typeof ret[key] !== 'string') {
      if (typeof ret[key].toString === 'function' && ret[key]._id === undefined) {
        ret[key] = ret[key].toString();
      }
    }
  }
  delete ret._id;
  delete ret.__v;
  return ret;
}

export function buildTransformOptions(idKeys = []) {
  const transform = (_doc, ret) => normalizeIdFields(ret, idKeys);
  return {
    toJSON: { virtuals: true, transform },
    toObject: { virtuals: true, transform }
  };
}

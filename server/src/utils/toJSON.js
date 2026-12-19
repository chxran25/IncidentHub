// Shared JSON shape for every model: `id` (string) instead of `_id`, no `__v`.
// Used as schema.set('toJSON', toJSONOptions). Extra fields to hide can be
// removed in a model's own transform.
export const toJSONOptions = {
  transform(doc, ret) {
    if (ret._id) ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
};

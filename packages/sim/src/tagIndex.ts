export class TagIndex {
  private readonly byTag = new Map<string, Set<string>>();
  private readonly tagsById = new Map<string, Set<string>>();

  add(id: string, tags: readonly string[]): void {
    this.remove(id);
    const uniqueTags = new Set(tags);
    this.tagsById.set(id, uniqueTags);
    for (const tag of uniqueTags) {
      let ids = this.byTag.get(tag);
      if (ids === undefined) {
        ids = new Set<string>();
        this.byTag.set(tag, ids);
      }
      ids.add(id);
    }
  }

  remove(id: string): void {
    const oldTags = this.tagsById.get(id);
    if (oldTags === undefined) {
      return;
    }
    for (const tag of oldTags) {
      const ids = this.byTag.get(tag);
      ids?.delete(id);
      if (ids?.size === 0) {
        this.byTag.delete(tag);
      }
    }
    this.tagsById.delete(id);
  }

  query(required: readonly string[], forbidden: readonly string[] = []): Set<string> {
    if (required.length === 0) {
      return new Set();
    }
    const candidateSets = required.map((tag) => this.byTag.get(tag) ?? new Set<string>());
    const rarest = candidateSets.reduce((left, right) =>
      right.size < left.size ? right : left,
    );
    const result = new Set<string>();
    for (const id of rarest) {
      const tags = this.tagsById.get(id);
      if (
        tags !== undefined &&
        required.every((tag) => tags.has(tag)) &&
        forbidden.every((tag) => !tags.has(tag))
      ) {
        result.add(id);
      }
    }
    return result;
  }
}

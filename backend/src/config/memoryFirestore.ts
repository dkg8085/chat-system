type StoredDocument = Record<string, unknown>;

const documents = new Map<string, StoredDocument>();

class MemoryTimestamp {
  constructor(private readonly value: Date = new Date()) {}

  toDate() {
    return this.value;
  }
}

const convertValue = (value: unknown) => {
  if (value && typeof value === 'object' && (value as { __serverTimestamp?: boolean }).__serverTimestamp) {
    return new MemoryTimestamp();
  }
  return value;
};

export class MemoryDocumentSnapshot {
  readonly exists: boolean;

  constructor(public readonly id: string, private readonly value?: StoredDocument) {
    this.exists = value !== undefined;
  }

  data() {
    return this.value;
  }
}

class MemoryDocumentReference {
  constructor(private readonly path: string) {}

  collection(name: string) {
    return new MemoryCollectionReference(`${this.path}/${name}`);
  }

  async get() {
    return new MemoryDocumentSnapshot(this.path.split('/').pop() ?? '', documents.get(this.path));
  }

  async set(value: StoredDocument, options?: { merge?: boolean }) {
    const converted = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, convertValue(item)]));
    documents.set(this.path, options?.merge ? { ...(documents.get(this.path) ?? {}), ...converted } : converted);
  }

  async update(value: StoredDocument) {
    const existing = documents.get(this.path);
    if (!existing) throw new Error(`Document does not exist: ${this.path}`);
    const converted = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, convertValue(item)]));
    documents.set(this.path, { ...existing, ...converted });
  }
}

class MemoryCollectionReference {
  constructor(private readonly path: string) {}

  doc(id: string) {
    return new MemoryDocumentReference(`${this.path}/${id}`);
  }

  async add(value: StoredDocument) {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const reference = this.doc(id);
    await reference.set(value);
    return reference;
  }

  orderBy(field: string, direction: 'asc' | 'desc' = 'asc') {
    return new MemoryQuery(this.path, field, direction);
  }

  async get() {
    return new MemoryQuery(this.path).get();
  }
}

class MemoryQuery {
  private rowLimit = Number.POSITIVE_INFINITY;

  constructor(
    private readonly path: string,
    private readonly field?: string,
    private readonly direction: 'asc' | 'desc' = 'asc',
  ) {}

  limit(limit: number) {
    this.rowLimit = limit;
    return this;
  }

  async get() {
    let rows = [...documents.entries()]
      .filter(([path]) => path.startsWith(`${this.path}/`) && path.slice(this.path.length + 1).indexOf('/') === -1)
      .map(([path, value]) => new MemoryDocumentSnapshot(path.split('/').pop() ?? '', value));

    const field = this.field;
    if (field) {
      rows = rows.sort((left, right) => {
        const leftValue = left.data()?.[field] as MemoryTimestamp | undefined;
        const rightValue = right.data()?.[field] as MemoryTimestamp | undefined;
        const leftTime = leftValue?.toDate().getTime() ?? 0;
        const rightTime = rightValue?.toDate().getTime() ?? 0;
        return this.direction === 'desc' ? rightTime - leftTime : leftTime - rightTime;
      });
    }

    return { docs: rows.slice(0, this.rowLimit) };
  }
}

export const memoryFirestore = {
  collection(path: string) {
    return new MemoryCollectionReference(path);
  },
};

export const memoryFieldValue = {
  serverTimestamp() {
    return { __serverTimestamp: true };
  },
};

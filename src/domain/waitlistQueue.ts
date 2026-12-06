interface QueueNode<T> {
  key: string;
  value: T;
  prev: QueueNode<T> | null;
  next: QueueNode<T> | null;
}

/**
 * Doubly-linked-list FIFO queue with O(1) enqueue, O(1) dequeue,
 * and O(1) arbitrary removal by key via a backing Map.
 */
export class WaitlistQueue<T> {
  private head: QueueNode<T> | null = null;
  private tail: QueueNode<T> | null = null;
  private readonly index = new Map<string, QueueNode<T>>();

  get size(): number {
    return this.index.size;
  }

  enqueue(key: string, value: T): boolean {
    if (this.index.has(key)) {
      return false;
    }
    const node: QueueNode<T> = { key, value, prev: this.tail, next: null };
    if (this.tail) {
      this.tail.next = node;
    } else {
      this.head = node;
    }
    this.tail = node;
    this.index.set(key, node);
    return true;
  }

  peek(): T | undefined {
    return this.head?.value;
  }

  dequeue(): T | undefined {
    if (!this.head) {
      return undefined;
    }
    const node = this.head;
    this.unlink(node);
    this.index.delete(node.key);
    return node.value;
  }

  remove(key: string): T | undefined {
    const node = this.index.get(key);
    if (!node) {
      return undefined;
    }
    this.unlink(node);
    this.index.delete(key);
    return node.value;
  }

  has(key: string): boolean {
    return this.index.has(key);
  }

  get(key: string): T | undefined {
    return this.index.get(key)?.value;
  }

  toArray(): T[] {
    const result: T[] = [];
    let current = this.head;
    while (current) {
      result.push(current.value);
      current = current.next;
    }
    return result;
  }

  private unlink(node: QueueNode<T>): void {
    if (node.prev) {
      node.prev.next = node.next;
    } else {
      this.head = node.next;
    }
    if (node.next) {
      node.next.prev = node.prev;
    } else {
      this.tail = node.prev;
    }
    node.prev = null;
    node.next = null;
  }
}

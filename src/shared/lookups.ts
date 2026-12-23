export function present<T>(value: T | null | undefined, name: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Missing ${name}`);
  }

  return value;
}

export function findIn<T extends Element = Element>(root: ParentNode, selector: string): T {
  return present(root.querySelector<T>(selector), selector);
}

export function itemAt<T>(items: ArrayLike<T | null>, index: number): T {
  return present(items[index], `item ${index}`);
}

/** Forms of a counted Arabic noun. */
export interface ArNoun {
  one: string;
  two: string;
  /** Plural used with 3–10. */
  few: string;
  /** Accusative singular used with 11–99. */
  many: string;
  /** Singular used with round hundreds (100, 200…). */
  hundred: string;
}

/** Counted Arabic noun with the right agreement, e.g. 3 أجهزة، 15 جهازاً، 100 جهاز. */
export function arCount(n: number, noun: ArNoun): string {
  if (n === 1) return noun.one;
  if (n === 2) return noun.two;
  const lastTwo = n % 100;
  if (lastTwo >= 3 && lastTwo <= 10) return `${n} ${noun.few}`;
  if (lastTwo >= 11) return `${n} ${noun.many}`;
  return `${n} ${noun.hundred}`;
}

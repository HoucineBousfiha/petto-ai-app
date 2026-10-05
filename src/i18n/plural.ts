// Plural forms from the Unicode CLDR rules, written out rather than taken from
// Intl.PluralRules, so they don't depend on the JS engine's locale data.
// Shared with the server: keep it free of React Native imports.

/**
 * An Arabic noun after each kind of count, with "#" where the number goes:
 * zero (0), one (1), two (2, the dual), few (3–10, a plural), many (11–99,
 * a singular in the accusative) and other (100, 101, 102…, a singular).
 */
export type ArabicCountForms = {
  zero: string;
  one: string;
  two: string;
  few: string;
  many: string;
  other: string;
};

/** The form for `n`; what decides it is n's last two digits, so 103 is "few" and 111 "many". */
export function arabicCount(n: number, forms: ArabicCountForms): string {
  const lastTwo = n % 100;
  const form =
    n === 0
      ? forms.zero
      : n === 1
        ? forms.one
        : n === 2
          ? forms.two
          : lastTwo >= 3 && lastTwo <= 10
            ? forms.few
            : lastTwo >= 11 && lastTwo <= 99
              ? forms.many
              : forms.other;
  return form.replace("#", String(n));
}

/** French treats 0 and 1 as singular: "0 animal", "1 animal", "2 animaux". */
export function frenchCount(n: number, one: string, other: string): string {
  return (n <= 1 ? one : other).replace("#", String(n));
}

/** English: "1 pet", "0 pets", "2 pets". */
export function englishCount(n: number, one: string, other: string): string {
  return (n === 1 ? one : other).replace("#", String(n));
}

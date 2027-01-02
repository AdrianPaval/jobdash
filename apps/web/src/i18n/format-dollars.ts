const LOCALES: Record<string, string> = { en: "en-GB", it: "it-IT" };

/** An amount such as "US$0.25", and "<US$0.01" for what is more than nothing but less than a cent. */
export function formatDollars(amount: number, language: string) {
  const format = new Intl.NumberFormat(LOCALES[language], { style: "currency", currency: "USD" });
  return amount > 0 && amount < 0.01 ? `<${format.format(0.01)}` : format.format(amount);
}

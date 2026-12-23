/** "2026-08" as the reader writes it: "אוגוסט 2026". */
export const monthLabel = (month: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    new Date(`${month}-15T12:00:00`),
  );

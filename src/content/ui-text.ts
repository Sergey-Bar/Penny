import fr from "./ui-text.fr.json";
import ru from "./ui-text.ru.json";

type Text = { he: string; en: string };

/** Russian and French wording for content written in the code as { he, en }, keyed by the English text. */
const TRANSLATIONS: Record<string, Record<string, string>> = { fr, ru };

/** The reader's language for a { he, en } text; English when a translation is missing. */
export const uiText = (text: Text, locale: string): string =>
  locale === "he" ? text.he : (TRANSLATIONS[locale]?.[text.en] ?? text.en);

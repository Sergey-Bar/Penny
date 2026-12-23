import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "./routing";
import { mergeMessages } from "./messages-merge";

export default getRequestConfig(async () => {
  const store = await cookies();
  const cookieValue = store.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieValue) ? cookieValue : defaultLocale;
  const messages = (await import(`./messages/${locale}.json`)).default as Record<string, unknown>;
  // Russian is merged over English; every other locale (including French) is complete on its own.
  const merged =
    locale === "ru"
      ? mergeMessages(
          (await import("./messages/en.json")).default as Record<string, unknown>,
          messages,
        )
      : messages;
  return {
    locale,
    messages: merged,
    timeZone: "Asia/Jerusalem",
  };
});

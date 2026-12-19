import { getRequestConfig } from "next-intl/server";

export const SUPPORTED_LOCALES = ["en"] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export default getRequestConfig(async () => {
  const locale: AppLocale = "en";

  return {
    locale,
    messages: (await import(`../../messages/en.json`)).default,
  };
});

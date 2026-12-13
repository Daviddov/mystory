import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BrowseView } from "@/components/library/BrowseView";
import type { RawSearchParams } from "@/components/library/filters";
import { listingRobots } from "@/components/library/queries";
import { routes } from "@/lib/routes";
import { pageMetadata } from "@/lib/seo";
import { libraryMessages } from "@/lib/i18n/library";
import { taxonomyText } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import { AGE_GROUP_INFO, getAgeGroup } from "@/lib/taxonomy";
import { localizeTitle } from "@/lib/i18n/metadata";

// Static and cached (ISR) for signed-out visitors; see src/lib/library-cache.ts.
// Query strings and signed-in visitors go to the dynamic twin in src/app/live.
export const dynamic = "force-static";
export const revalidate = 86400; // once a day; edits made in the app revalidate at once (src/lib/library-cache.ts)

/** Every age group is built at deploy time. */
export function generateStaticParams(): { group: string }[] {
  return AGE_GROUP_INFO.map((age) => ({ group: age.slug }));
}

interface Props {
  params: Promise<{ group: string }>;
  searchParams: Promise<RawSearchParams>;
}

/** Titles and descriptions in the words parents search with ("סיפורים לגיל 3", "סיפורים לגיל הרך", "לגן"). */
const AGE_SEARCH: Record<string, { title: string; description: string }> = {
  "0-2": {
    title: "סיפורים לפעוטות ולגיל הרך: גילאי 0 עד 2",
    description:
      "סיפורי ילדים לתינוקות ופעוטות, לגיל שנה ולגיל שנתיים: משפטים קצרים, חזרות וצלילים, עם איורים גדולים, ניקוד והקראה. לקריאה ולהאזנה, בחינם.",
  },
  "3-5": {
    title: "סיפורים לגיל הרך ולגן: גילאי 3 עד 5",
    description:
      "סיפורי ילדים לגיל 3, לגיל 4 ולגיל 5, לבית ולגן: סיפורים פשוטים עם התחלה, אמצע וסוף, עם ניקוד והקראה. לקריאה ולהאזנה לפני השינה, בחינם.",
  },
  "6-8": {
    title: "סיפורי ילדים לגילאי 6 עד 10 ולבית הספר",
    description:
      "סיפורי ילדים לגיל 6 עד 10: עלילה עשירה לקוראים צעירים, עם ניקוד מלא לקריאה עצמאית בכיתות א עד ד, והקראה להאזנה. בחינם.",
  },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const age = getAgeGroup((await params).group);
  if (!age) return localizeTitle({ title: "הדף לא נמצא", robots: { index: false } });
  const search = AGE_SEARCH[age.slug] ?? {
    title: `סיפורי ילדים ל${age.label}`,
    description: `סיפורי ילדים ל${age.label}: ${age.description}. עם ניקוד והקראה, לקריאה ולהאזנה בחינם.`,
  };
  return localizeTitle(
    { ...pageMetadata({ ...search, path: routes.age(age.slug) }), robots: await listingRobots({ ageGroup: age.slug }) },
    `Children's stories for ${taxonomyText("en", "age", age.slug, age).label.toLowerCase()}`,
  );
}

export default async function AgePage({ params, searchParams }: Props) {
  const age = getAgeGroup((await params).group);
  if (!age) notFound();
  const locale = await getLocale();
  const t = libraryMessages(locale);
  const text = taxonomyText(locale, "age", age.slug, age);

  return (
    <BrowseView
      path={routes.age(age.slug)}
      searchParams={await searchParams}
      base={{ ageGroup: age.slug }}
      ageFilter={false}
      eyebrow={t.age.eyebrow}
      title={t.age.title(text.label)}
      emoji={age.emoji}
      description={text.description}
      crumbs={[{ label: t.allBooksCrumb, href: routes.books() }, { label: text.label }]}
      siblingsLabel={t.age.siblings}
      siblings={AGE_GROUP_INFO.map((item) => ({
        label: taxonomyText(locale, "age", item.slug, item).label,
        href: routes.age(item.slug),
        emoji: item.emoji,
        selected: item.slug === age.slug,
      }))}
      refineHref={routes.books({ age: age.slug })}
      emptyTitle={t.age.empty}
    />
  );
}

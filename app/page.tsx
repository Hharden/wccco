import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import fs from "fs";
import path from "path";
import matter from "gray-matter";
import ProductCard from "@/components/ProductCard";
import { CATEGORY_TREE } from "@/app/constants/categories";

export const revalidate = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const safeCategoryTree = Array.isArray(CATEGORY_TREE) ? CATEGORY_TREE : [];

// 1. Select exact article slugs (matching app/content/articles/<slug>.mdx) for slots 1–8.
// Leave a slot as "" to auto-fill from remaining articles in app/content/articles.
const FEATURED_ARTICLE_SLUGS: string[] = [
  "fun-gifts-for-him-that-arent-boring", // Slot 1 (Top Left)
  "holiday-office-party-outfits-for-women-polished-yet-festive-looks-for-work-celebrations", // Slot 2 (Top Right)
  "the-best-practical-gifts-for-outdoorsmen-craftsmen-and-adventurers", // Slot 3 (Before Category Block 1 - Left)
  "dark-holiday-dressing-how-to-wear-dark-colors-to-holiday-parties-womens-edition", // Slot 4 (Before Category Block 1 - Right)
  "top-20-under-20-mens-winter-accessories", // Slot 5 (Before Category Block 2 - Left)
  "womens-holiday-guide-what-to-wear-to-a-casual-chic-holiday-party-when-you-want-to-stand-out", // Slot 6 (Before Category Block 2 - Right)
  "the-best-mens-boxer-briefs-with-cool-designs-and-bold-prints", // Slot 7 (Before Category Block 3 - Left)
  "the-all-black-holiday-edit-elevated-womens-dark-clothing-and-apparel-layers-for-winter-nights", // Slot 8 (Before Category Block 3 - Right)
];

// 2. Select 3 category or subcategory slugs from CATEGORY_TREE for the 3 stacked blocks.
// Leave any entry as "" to auto-fill a distinct subcategory from CATEGORY_TREE.
const SELECTED_CATEGORY_SLUGS: [string, string, string] = ["mens-jackets-coats", "womens-coats-jackets-vests", "mens-shirts-tops"];

interface GuideItem {
  slug: string;
  title: string;
  description: string;
  coverImage: string;
}

interface CategoryBlock {
  name: string;
  slug: string;
  fullUrl: string;
  products: any[];
}

async function getAllGuides(): Promise<GuideItem[]> {
  const articlesDirectory = path.join(process.cwd(), "app", "content", "articles");

  if (!fs.existsSync(articlesDirectory)) {
    return [];
  }

  const filenames = fs.readdirSync(articlesDirectory);

  return filenames
    .filter((filename) => filename.endsWith(".mdx"))
    .map((filename) => {
      const slug = filename.replace(/\.mdx$/, "");
      const filePath = path.join(articlesDirectory, filename);
      const fileContent = fs.readFileSync(filePath, "utf-8");
      const { data } = matter(fileContent);

      return {
        slug,
        title: data.title || slug,
        description: data.description || "",
        coverImage: data.coverImage || "",
      };
    });
}

function resolveSelectedGuides(allGuides: GuideItem[], slots: string[]): GuideItem[] {
  const bySlug = new Map(allGuides.map((g) => [g.slug, g]));
  const usedSlugs = new Set<string>();
  const resolved: GuideItem[] = [];

  for (const rawSlug of slots) {
    const cleanSlug = rawSlug.trim();
    if (cleanSlug && bySlug.has(cleanSlug) && !usedSlugs.has(cleanSlug)) {
      const match = bySlug.get(cleanSlug)!;
      usedSlugs.add(match.slug);
      resolved.push(match);
    }
  }

  for (const guide of allGuides) {
    if (resolved.length >= slots.length) break;
    if (!usedSlugs.has(guide.slug)) {
      usedSlugs.add(guide.slug);
      resolved.push(guide);
    }
  }

  return resolved;
}

function getCategoryTitle(
  section?: string,
  category?: string,
  subcategory?: string
) {
  if (subcategory) {
    for (const sec of safeCategoryTree) {
      for (const cat of sec?.categories || []) {
        const foundSub = (cat?.subcategories || []).find((s) => s.slug === subcategory);
        if (foundSub) return foundSub.name;
      }
    }
  }

  if (category) {
    for (const sec of safeCategoryTree) {
      const foundCat = (sec?.categories || []).find((c) => c.slug === category);
      if (foundCat) return foundCat.name;
    }
  }

  if (section) {
    const foundSec = safeCategoryTree.find((s) => s.slug === section);
    if (foundSec) return foundSec.name;
  }

  return "Shop Men's & Womens Clothing, Shoes & Accessories";
}

function findCategoryMeta(targetSlug: string) {
  for (const sec of safeCategoryTree) {
    for (const cat of sec?.categories || []) {
      const foundSub = (cat?.subcategories || []).find((s) => s.slug === targetSlug);
      if (foundSub) {
        return {
          name: foundSub.name,
          slug: foundSub.slug,
          filterType: "subcategory" as const,
          fullUrl: `/category/${sec.slug}/${cat.slug}/${foundSub.slug}`,
        };
      }
    }
  }

  for (const sec of safeCategoryTree) {
    const foundCat = (sec?.categories || []).find((c) => c.slug === targetSlug);
    if (foundCat) {
      return {
        name: foundCat.name,
        slug: foundCat.slug,
        filterType: "category" as const,
        fullUrl: `/category/${sec.slug}/${foundCat.slug}`,
      };
    }
  }

  const foundSec = safeCategoryTree.find((s) => s.slug === targetSlug);
  if (foundSec) {
    return {
      name: foundSec.name,
      slug: foundSec.slug,
      filterType: "section" as const,
      fullUrl: `/category/${foundSec.slug}`,
    };
  }

  return null;
}

function getProductsForCategory(
  masterPool: any[],
  meta: NonNullable<ReturnType<typeof findCategoryMeta>>
) {
  if (meta.filterType === "subcategory") {
    return masterPool
      .filter((p) => {
        const subValue = p["subcategory.slug"] || p.subcategory_slug || p.subcategory;
        return subValue === meta.slug;
      })
      .slice(0, 8);
  }

  if (meta.filterType === "category") {
    return masterPool
      .filter((p) => {
        const catValue = p["category.slug"] || p.category_slug || p.category;
        const tags = Array.isArray(p.tags) ? p.tags : [];
        return catValue === meta.slug || tags.includes(meta.slug);
      })
      .slice(0, 8);
  }

  return masterPool.filter((p) => p.section === meta.slug).slice(0, 8);
}

function ArticleBannerPair({
  guides,
  compact = false,
}: {
  guides: GuideItem[];
  compact?: boolean;
}) {
  if (!guides.length) return null;

  return (
    <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {guides.map((guide) => (
        <div
          key={guide.slug}
          className={`relative rounded-2xl overflow-hidden bg-neutral-900 text-white group flex flex-col justify-end ${
            compact ? "h-64" : "h-80"
          }`}
        >
          {guide.coverImage && (
            <img
              src={guide.coverImage}
              alt={guide.title}
              className="absolute inset-0 w-full h-full object-cover opacity-60 group-hover:scale-105 transition duration-500"
            />
          )}
          <div
            className={`absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/30 to-transparent ${
              compact ? "p-6" : "p-6 sm:p-8"
            }`}
          >
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Featured Guide
            </span>
            <h2
              className={
                compact ? "text-lg font-bold mt-1" : "text-xl sm:text-2xl font-bold mt-1"
              }
            >
              {guide.title}
            </h2>
            {!compact && guide.description && (
              <p className="text-xs sm:text-sm text-neutral-300 mt-2 line-clamp-2">
                {guide.description}
              </p>
            )}
            <Link
              href={`/articles/${guide.slug}`}
              className={`inline-flex items-center font-semibold text-white hover:underline ${
                compact ? "mt-2 text-xs" : "mt-3 text-sm"
              }`}
            >
              Read Guide &rarr;
            </Link>
          </div>
        </div>
      ))}
    </section>
  );
}

function StackedProductGrid({ products }: { products: any[] }) {
  if (!products.length) {
    return (
      <p className="text-xs text-neutral-500">
        No products available in this section right now.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string;
    category?: string;
    subcategory?: string;
  }>;
}) {
  const resolvedParams = await searchParams;
  const pageTitle = getCategoryTitle(
    resolvedParams?.section,
    resolvedParams?.category,
    resolvedParams?.subcategory
  );

  return {
    title: `${pageTitle} | West Coast Clothing Co.`,
    description: `Explore our handpicked collection of ${pageTitle.toLowerCase()} built for coastal living.`,
  };
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string;
    category?: string;
    subcategory?: string;
  }>;
}) {
  const resolvedParams = await searchParams;
  const { section, category, subcategory } = resolvedParams || {};
  const currentTitle = getCategoryTitle(section, category, subcategory);

  const allGuides = await getAllGuides();
  const selectedGuides = resolveSelectedGuides(allGuides, FEATURED_ARTICLE_SLUGS);

  const topPair = selectedGuides.slice(0, 2);
  const midPair1 = selectedGuides.slice(2, 4);
  const midPair2 = selectedGuides.slice(4, 6);
  const midPair3 = selectedGuides.slice(6, 8);

  const { data: allProductsPool } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  const masterPool = allProductsPool || [];

  const mensProducts = masterPool
    .filter((p) => p.section === "mens")
    .slice(0, 8);

  const womensProducts = masterPool
    .filter((p) => p.section === "womens")
    .slice(0, 8);

  // Build 3 distinct selected category blocks
  const usedCategorySlugs = new Set<string>();
  const fallbackSubcategories: NonNullable<ReturnType<typeof findCategoryMeta>>[] = [];

  for (const sec of safeCategoryTree) {
    for (const cat of sec?.categories || []) {
      for (const sub of cat?.subcategories || []) {
        const meta = findCategoryMeta(sub.slug);
        if (meta) fallbackSubcategories.push(meta);
      }
    }
  }

  const categoryBlocks: CategoryBlock[] = SELECTED_CATEGORY_SLUGS.map((rawSlug) => {
    let meta = rawSlug.trim() ? findCategoryMeta(rawSlug.trim()) : null;

    if (!meta || usedCategorySlugs.has(meta.slug)) {
      meta =
        fallbackSubcategories.find((item) => !usedCategorySlugs.has(item.slug)) || null;
    }

    if (!meta) {
      return {
        name: "Featured Collection",
        slug: "featured",
        fullUrl: "/",
        products: masterPool.slice(0, 8),
      };
    }

    usedCategorySlugs.add(meta.slug);

    return {
      name: meta.name,
      slug: meta.slug,
      fullUrl: meta.fullUrl,
      products: getProductsForCategory(masterPool, meta),
    };
  });

  const [catBlock1, catBlock2, catBlock3] = categoryBlocks;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-16">
      {/* Header Banner */}
      <div>
        <h1 className="text-3xl font-bold text-neutral-900">{currentTitle}</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Handpicked west-coast inspired style clothing and outdoor essentials.
        </p>
      </div>

      {/* [Selected Article/Banner 1] [Selected Article/Banner 2] */}
      <ArticleBannerPair guides={topPair} />

      {/* 8x Latest Men's Items (Stacked 4 per row) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-neutral-900">Latest Men&apos;s</h2>
            <p className="text-xs text-neutral-500">
              Newly added gear built for rugged coastal exploration.
            </p>
          </div>
          <Link
            href="/category/mens"
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Shop All Men&apos;s &rarr;
          </Link>
        </div>
        <StackedProductGrid products={mensProducts} />
      </section>

      {/* 8x Latest Women's Items (Stacked 4 per row) */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold text-neutral-900">Latest Women&apos;s</h2>
            <p className="text-xs text-neutral-500">
              Newly added minimalist style meets technical performance.
            </p>
          </div>
          <Link
            href="/category/womens"
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Shop All Women&apos;s &rarr;
          </Link>
        </div>
        <StackedProductGrid products={womensProducts} />
      </section>

      {/* [Selected Article/Banner 3] [Selected Article/Banner 4] */}
      <ArticleBannerPair guides={midPair1} compact />

      {/* 8x Selected Category 1 (Stacked 4 per Row) */}
      {catBlock1 && (
        <section>
          <div className="flex items-center justify-between tracking-tight mb-4">
            <div>
              <h2 className="text-2xl font-bold text-neutral-900">{catBlock1.name}</h2>
              <p className="text-xs text-neutral-500">
                Handpicked recent selections from our catalog.
              </p>
            </div>
            <Link
              href={catBlock1.fullUrl}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              View Collection &rarr;
            </Link>
          </div>
          <StackedProductGrid products={catBlock1.products} />
        </section>
      )}

      {/* [Selected Article/Banner 5] [Selected Article/Banner 6] */}
      <ArticleBannerPair guides={midPair2} compact />

      {/* 8x Selected Category 2 (Stacked 4 per Row) */}
      {catBlock2 && (
        <section>
          <div className="flex items-center justify-between tracking-tight mb-4">
            <div>
              <h2 className="text-2xl font-bold text-neutral-900">{catBlock2.name}</h2>
              <p className="text-xs text-neutral-500">
                Handpicked recent selections from our catalog.
              </p>
            </div>
            <Link
              href={catBlock2.fullUrl}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              View Collection &rarr;
            </Link>
          </div>
          <StackedProductGrid products={catBlock2.products} />
        </section>
      )}

      {/* [Selected Article/Banner 7] [Selected Article/Banner 8] */}
      <ArticleBannerPair guides={midPair3} compact />

      {/* 8x Selected Category 3 (Stacked 4 per Row) */}
      {catBlock3 && (
        <section>
          <div className="flex items-center justify-between tracking-tight mb-4">
            <div>
              <h2 className="text-2xl font-bold text-neutral-900">{catBlock3.name}</h2>
              <p className="text-xs text-neutral-500">
                Handpicked recent selections from our catalog.
              </p>
            </div>
            <Link
              href={catBlock3.fullUrl}
              className="text-xs font-semibold text-emerald-800 hover:underline"
            >
              View Collection &rarr;
            </Link>
          </div>
          <StackedProductGrid products={catBlock3.products} />
        </section>
      )}
    </main>
  );
}
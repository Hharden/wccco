import fs from "fs";
import path from "path";
import matter from "gray-matter";
import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import ProductCard from "../../../components/ProductCard";
import { CATEGORY_TREE } from "../../constants/categories";

export const revalidate = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabase = createClient(supabaseUrl, supabaseAnonKey);

type GuideRef = {
  slug: string;
  title: string;
  description?: string;
  coverImage?: string;
  category?: string;
  publishedAt?: string;
};

function toSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toPlainSummary(text?: string | null, maxLength = 155) {
  if (!text) return "";
  const cleaned = text
    .replace(/<[^>]*>?/gm, " ")
    .replace(/[#*_`>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 3).trimEnd()}...`;
}

function getCategoryNames(
  sectionSlug?: string,
  categorySlug?: string,
  subcategorySlug?: string
) {
  let sectionName = "";
  let categoryName = "";
  let subcategoryName = "";

  if (sectionSlug) {
    const sec = CATEGORY_TREE.find((s) => s.slug === sectionSlug);
    if (sec) {
      sectionName = sec.name;
      if (categorySlug) {
        const cat = sec.categories?.find((c) => c.slug === categorySlug);
        if (cat) {
          categoryName = cat.name;
          if (subcategorySlug) {
            const sub = cat.subcategories?.find((s) => s.slug === subcategorySlug);
            if (sub) subcategoryName = sub.name;
          }
        }
      }
    }
  }

  return { sectionName, categoryName, subcategoryName };
}

function formatRetailerName(product: {
  merchant_id?: string | null;
  retailer?: string | null;
  brand?: string | null;
}) {
  const raw = product.merchant_id || product.retailer || product.brand || "Amazon";
  return raw.toLowerCase() === "amazon" ? "Amazon" : raw;
}

function resolveArticlesDirectory(): string | null {
  const appDir = path.join(process.cwd(), "app", "content", "articles");
  if (fs.existsSync(appDir)) return appDir;

  const rootDir = path.join(process.cwd(), "content", "articles");
  if (fs.existsSync(rootDir)) return rootDir;

  return null;
}

function getGuidesForProduct(
  productSlug: string,
  categoryHint?: string,
  suggestedLimit = 3
): { featured: GuideRef[]; suggested: GuideRef[] } {
  const dir = resolveArticlesDirectory();
  if (!dir) return { featured: [], suggested: [] };

  const escapedSlug = productSlug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const slugPattern = new RegExp(`slug=["']${escapedSlug}["']`);
  const normalizedHint = (categoryHint || "").toLowerCase().trim();

  const featured: GuideRef[] = [];
  const candidates: Array<{ guide: GuideRef; score: number }> = [];

  for (const filename of fs.readdirSync(dir)) {
    if (!filename.endsWith(".mdx")) continue;

    const slug = filename.replace(/\.mdx$/, "");
    const raw = fs.readFileSync(path.join(dir, filename), "utf-8");
    const { data, content } = matter(raw);

    const guide: GuideRef = {
      slug,
      title: data.title || slug,
      description: data.description,
      coverImage: data.coverImage,
      category: data.category,
      publishedAt: data.publishedAt,
    };

    if (slugPattern.test(content)) {
      featured.push(guide);
      continue;
    }

    let score = 0;
    const guideCategory = String(data.category || "").toLowerCase().trim();
    if (normalizedHint && guideCategory && guideCategory.includes(normalizedHint)) {
      score += 20;
    }
    const dateMs = Date.parse(String(data.publishedAt || ""));
    if (!Number.isNaN(dateMs)) {
      score += dateMs / 1e13;
    }

    candidates.push({ guide, score });
  }

  const featuredSlugs = new Set(featured.map((g) => g.slug));
  const suggested = candidates
    .filter((item) => !featuredSlugs.has(item.guide.slug))
    .sort((a, b) => b.score - a.score)
    .slice(0, suggestedLimit)
    .map((item) => item.guide);

  return { featured, suggested };
}

function BuyButton({
  href,
  retailerName,
}: {
  href: string;
  retailerName: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="w-full inline-flex items-center justify-center gap-2 bg-emerald-800 hover:bg-emerald-900 text-white font-semibold py-3 px-6 rounded-xl text-sm transition shadow-sm"
    >
      Buy at {retailerName}
      <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
        />
      </svg>
    </a>
  );
}

function GuideGrid({
  title,
  badge,
  guides,
}: {
  title: string;
  badge: "Featured Guide" | "Suggested Guide";
  guides: GuideRef[];
}) {
  if (guides.length === 0) return null;

  const gridColsClass =
    guides.length === 1
      ? "grid-cols-1 max-w-md"
      : guides.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-3";

  return (
    <section className="border-t border-neutral-200 pt-12 mt-12">
      <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-6">
        {title}
      </h2>
      <div className={`grid ${gridColsClass} gap-6`}>
        {guides.map((guide) => (
          <Link
            key={guide.slug}
            href={`/articles/${guide.slug}`}
            className="relative rounded-2xl overflow-hidden bg-neutral-900 text-white group h-64 flex flex-col justify-end"
          >
            {guide.coverImage ? (
              <img
                src={guide.coverImage}
                alt={guide.title}
                className="absolute inset-0 w-full h-full object-cover opacity-60 group-hover:scale-105 transition duration-500"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-neutral-800 to-neutral-950" />
            )}
            <div className="relative z-10 p-6 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/35 to-transparent h-full">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                {badge}
              </span>
              <h3 className="text-lg sm:text-xl font-bold mt-1 line-clamp-2">
                {guide.title}
              </h3>
              {guide.description && (
                <p className="text-xs sm:text-sm text-neutral-300 mt-1.5 line-clamp-2">
                  {guide.description}
                </p>
              )}
              <span className="mt-3 inline-flex items-center text-sm font-semibold text-white group-hover:underline">
                Read Guide &rarr;
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  const { data: product } = await supabase
    .from("products")
    .select("title, description, image_url")
    .eq("slug", slug)
    .single();

  if (!product) {
    return {
      title: "Product Not Found | West Coast Clothing Co.",
    };
  }

  const description =
    toPlainSummary(product.description) ||
    `Explore ${product.title} at West Coast Clothing Co.`;

  return {
    title: `${product.title} | West Coast Clothing Co.`,
    description,
    openGraph: {
      title: product.title,
      description,
      images: product.image_url ? [{ url: product.image_url }] : [],
    },
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const resolvedParams = await params;

  // 1. Fetch the main product by slug
  const { data: product } = await supabase
    .from("products")
    .select("*")
    .eq("slug", resolvedParams.slug)
    .single();

  if (!product) {
    notFound();
  }

  // 2. Fetch recommended products: prioritize exact subcategory, fill up to 8 from category
  let { data: relatedProducts } = await supabase
    .from("products")
    .select("*")
    .eq("category", product.category)
    .eq("subcategory_slug", product.subcategory_slug)
    .neq("slug", resolvedParams.slug)
    .limit(8);

  if (!relatedProducts || relatedProducts.length < 8) {
    const existingIds = [
      product.id,
      ...(relatedProducts?.map((p) => p.id) || []),
    ].filter((id) => id !== null && id !== undefined);
    const needed = 8 - (relatedProducts?.length || 0);

    let fallbackQuery = supabase
      .from("products")
      .select("*")
      .eq("category", product.category)
      .neq("slug", resolvedParams.slug)
      .limit(needed);

    if (existingIds.length > 0) {
      fallbackQuery = fallbackQuery.not("id", "in", `(${existingIds.join(",")})`);
    }

    const { data: fallbackProducts } = await fallbackQuery;
    relatedProducts = [...(relatedProducts || []), ...(fallbackProducts || [])];
  }

  const { sectionName, categoryName, subcategoryName } = getCategoryNames(
    product.section,
    product.category,
    product.subcategory_slug
  );

  const { featured: featuredGuides, suggested: suggestedGuides } =
    getGuidesForProduct(product.slug, categoryName || product.category, 3);

  const retailerName = formatRetailerName(product);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: toPlainSummary(product.description, 300) || undefined,
    image: product.image_url ? [product.image_url] : undefined,
    brand: product.brand
      ? { "@type": "Brand", name: product.brand }
      : undefined,
    url: product.affiliate_url || undefined,
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Top Header: Title & Breadcrumbs */}
      <div className="mb-8 min-w-0">
        <h1 className="text-3xl sm:text-4xl font-bold text-neutral-900 tracking-tight">
          {product.title}
        </h1>

        <nav className="flex items-center gap-1.5 text-xs text-neutral-500 mt-2 flex-wrap min-w-0">
          <Link href="/" className="hover:text-neutral-900 transition">
            West Coast Clothing Co.
          </Link>
          {sectionName && (
            <>
              <span>&gt;</span>
              <Link
                href={`/category/${product.section}`}
                className="hover:text-neutral-900 transition"
              >
                {sectionName}
              </Link>
            </>
          )}
          {categoryName && (
            <>
              <span>&gt;</span>
              <Link
                href={`/category/${product.section}/${product.category}`}
                className="hover:text-neutral-900 transition"
              >
                {categoryName}
              </Link>
            </>
          )}
          {subcategoryName && (
            <>
              <span>&gt;</span>
              <Link
                href={`/category/${product.section}/${product.category}/${product.subcategory_slug}`}
                className="hover:text-neutral-900 transition"
              >
                {subcategoryName}
              </Link>
            </>
          )}
          <span>&gt;</span>
          <span className="text-neutral-800 font-medium truncate max-w-full sm:max-w-[400px]">
            {product.title}
          </span>
        </nav>
      </div>

      {/* Main Grid: Sticky Image + Linked Specs | Description & CTAs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 shadow-sm mb-14 items-start">
        {/* Left Column: Image + Brand / Color / Tags */}
        <div className="md:sticky md:top-24 space-y-5">
          <div className="aspect-square relative w-full bg-neutral-100 rounded-xl overflow-hidden flex items-center justify-center">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.title}
                className="w-full h-full object-contain object-center"
              />
            ) : (
              <span className="text-xs text-neutral-400">No image available</span>
            )}
            {product.brand && (
              <span className="absolute top-4 left-4 bg-black/60 backdrop-blur-md text-white text-xs font-medium px-3 py-1 rounded-full z-10">
                {product.brand}
              </span>
            )}
          </div>

          {(product.brand || product.color || (product.tags && product.tags.length > 0)) && (
            <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4 space-y-3">
              {product.brand && (
                <div className="flex items-center justify-between gap-4 text-xs">
                  <span className="text-neutral-500">Brand</span>
                  <Link
                    href={`/brands/${toSlug(product.brand)}`}
                    className="font-medium text-neutral-900 hover:text-emerald-800 underline-offset-2 hover:underline transition"
                  >
                    {product.brand}
                  </Link>
                </div>
              )}

              {product.color && (
                <div className="flex items-center justify-between gap-4 text-xs">
                  <span className="text-neutral-500">Color</span>
                  <Link
                    href={`/colors/${toSlug(product.color)}`}
                    className="font-medium text-neutral-900 hover:text-emerald-800 underline-offset-2 hover:underline transition"
                  >
                    {product.color}
                  </Link>
                </div>
              )}

              {product.tags && product.tags.length > 0 && (
                <div className="pt-2 border-t border-neutral-200/70">
                  <span className="block text-xs text-neutral-500 mb-2">Tags</span>
                  <div className="flex flex-wrap gap-2">
                    {product.tags.map((tag: string) => (
                      <Link
                        key={tag}
                        href={`/tags/${toSlug(tag)}`}
                        className="text-xs bg-white border border-neutral-200 text-neutral-700 hover:border-emerald-800 hover:text-emerald-800 px-2.5 py-1 rounded-md transition"
                      >
                        {tag}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: CTAs, Disclosure & Description */}
        <div className="flex flex-col justify-between min-w-0">
          <div>
            {/* Top Primary CTA Button + Disclosure */}
            <div className="mb-6">
              <BuyButton href={product.affiliate_url} retailerName={retailerName} />
              <p className="mt-2 text-[11px] leading-snug text-neutral-500">
                As an Amazon Associate and affiliate partner, West Coast Clothing Co. may earn
                from qualifying purchases at no extra cost to you.
              </p>
            </div>

            {/* Formatted Description with ReactMarkdown */}
            <div className="text-sm leading-relaxed text-neutral-600">
              <ReactMarkdown
                components={{
                  h2: ({ children }) => (
                    <h2 className="text-lg font-bold text-neutral-900 mt-5 mb-2">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="text-base font-semibold text-neutral-900 mt-4 mb-1.5">
                      {children}
                    </h3>
                  ),
                  strong: ({ children }) => (
                    <strong className="font-semibold text-neutral-900">{children}</strong>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc pl-5 my-3 space-y-1">{children}</ul>
                  ),
                  li: ({ children }) => <li className="text-neutral-600">{children}</li>,
                  p: ({ children }) => <p className="mb-2">{children}</p>,
                }}
              >
                {product.description || ""}
              </ReactMarkdown>
            </div>
          </div>

          {/* Secondary CTA Button at Bottom */}
          <div className="mt-8 pt-6 border-t border-neutral-100">
            <BuyButton href={product.affiliate_url} retailerName={retailerName} />
          </div>
        </div>
      </div>

      {/* Recommended Products Section */}
      {relatedProducts && relatedProducts.length > 0 && (
        <section className="border-t border-neutral-200 pt-12">
          <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-6">
            Recommended Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {relatedProducts.map((relatedProduct) => (
              <ProductCard key={relatedProduct.id} product={relatedProduct} />
            ))}
          </div>
        </section>
      )}

      {/* Mutually Exclusive Guides Section */}
      {featuredGuides.length > 0 ? (
        <GuideGrid
          title="Featured In Guides"
          badge="Featured Guide"
          guides={featuredGuides}
        />
      ) : (
        <GuideGrid
          title="Suggested Guides"
          badge="Suggested Guide"
          guides={suggestedGuides}
        />
      )}
    </main>
  );
}
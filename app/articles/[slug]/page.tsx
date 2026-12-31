import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import Link from "next/link";
import ArticleProductCard from "@/components/ArticleProductCard";

const mdxComponents = {
  ArticleProductCard,
};

interface ArticleMeta {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
  coverImage: string;
  gender: "men" | "women" | "unisex";
  category: string;
  tags: string[];
  relatedArticles: string[];
}

interface ArticleData extends ArticleMeta {
  content: string;
}

function normalizeTags(tags: unknown): string[] {
  if (Array.isArray(tags)) {
    return tags
      .map((tag) => String(tag).toLowerCase().trim())
      .filter(Boolean);
  }
  if (typeof tags === "string") {
    return tags
      .split(",")
      .map((tag) => tag.toLowerCase().trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeSlugs(related: unknown): string[] {
  if (Array.isArray(related)) {
    return related.map((slug) => String(slug).trim()).filter(Boolean);
  }
  if (typeof related === "string") {
    return related
      .split(",")
      .map((slug) => slug.trim())
      .filter(Boolean);
  }
  return [];
}

// Helper function to detect gender from frontmatter, slug, or title
function determineGender(
  data: { gender?: string; title?: string },
  slug: string
): "men" | "women" | "unisex" {
  if (data.gender) {
    const g = data.gender.toLowerCase();
    if (g.includes("men") || g === "m" || g.includes("mens")) return "men";
    if (
      g.includes("women") ||
      g === "w" ||
      g.includes("womens") ||
      g.includes("ladies") ||
      g.includes("female")
    ) {
      return "women";
    }
  }

  const textToCheck = `${slug} ${data.title || ""}`.toLowerCase();

  if (
    textToCheck.includes("women") ||
    textToCheck.includes("womens") ||
    textToCheck.includes("ladies") ||
    textToCheck.includes("female") ||
    textToCheck.includes("beanies")
  ) {
    return "women";
  }

  if (
    textToCheck.includes("men") ||
    textToCheck.includes("mens") ||
    textToCheck.includes("male") ||
    textToCheck.includes("gentlemen") ||
    textToCheck.includes("flannel")
  ) {
    return "men";
  }

  return "unisex";
}

function stableTieBreaker(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) % 100000;
  }
  return hash / 100000;
}

function scoreRelatedArticle(current: ArticleMeta, candidate: ArticleMeta): number {
  let score = 0;

  if (current.gender !== "unisex") {
    if (candidate.gender === current.gender) score += 100;
    else if (candidate.gender === "unisex") score += 25;
    else score -= 60;
  } else if (candidate.gender === "unisex") {
    score += 20;
  }

  if (
    current.category &&
    candidate.category &&
    current.category === candidate.category
  ) {
    score += 45;
  }

  const currentTags = new Set(current.tags);
  const sharedTags = candidate.tags.filter((tag) => currentTags.has(tag)).length;
  score += sharedTags * 20;

  const currentWords = new Set(
    `${current.slug} ${current.title}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3)
  );
  const candidateWords = `${candidate.slug} ${candidate.title}`
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  const wordOverlap = candidateWords.filter((word) => currentWords.has(word)).length;
  score += Math.min(wordOverlap, 4) * 5;

  return score + stableTieBreaker(candidate.slug);
}

function getAllArticleMeta(): ArticleMeta[] {
  const articlesDirectory = path.join(process.cwd(), "app", "content", "articles");

  if (!fs.existsSync(articlesDirectory)) {
    return [];
  }

  return fs
    .readdirSync(articlesDirectory)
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
        publishedAt: data.publishedAt || "",
        updatedAt: data.updatedAt || "",
        coverImage: data.coverImage || "",
        gender: determineGender(data, slug),
        category: String(data.category || "").toLowerCase().trim(),
        tags: normalizeTags(data.tags),
        relatedArticles: normalizeSlugs(data.relatedArticles),
      };
    });
}

async function getArticleBySlug(slug: string): Promise<ArticleData | null> {
  const articlesDirectory = path.join(process.cwd(), "app", "content", "articles");
  const filePath = path.join(articlesDirectory, `${slug}.mdx`);

  if (!fs.existsSync(filePath)) {
    return null;
  }

  const fileContent = fs.readFileSync(filePath, "utf-8");
  const { data, content } = matter(fileContent);
  const gender = determineGender(data, slug);

  return {
    slug,
    title: data.title || slug,
    description: data.description || "",
    publishedAt: data.publishedAt || "",
    updatedAt: data.updatedAt || "",
    coverImage: data.coverImage || "",
    gender,
    category: String(data.category || "").toLowerCase().trim(),
    tags: normalizeTags(data.tags),
    relatedArticles: normalizeSlugs(data.relatedArticles),
    content,
  };
}

async function getRelatedArticles(
  current: ArticleMeta,
  limit = 3
): Promise<ArticleMeta[]> {
  const candidates = getAllArticleMeta().filter((a) => a.slug !== current.slug);
  const bySlug = new Map(candidates.map((a) => [a.slug, a]));

  const picked: ArticleMeta[] = [];
  for (const targetSlug of current.relatedArticles) {
    const match = bySlug.get(targetSlug);
    if (match && !picked.some((p) => p.slug === match.slug)) {
      picked.push(match);
    }
    if (picked.length === limit) {
      return picked;
    }
  }

  const remaining = candidates.filter(
    (candidate) => !picked.some((p) => p.slug === candidate.slug)
  );
  const sameOrUnisex = remaining.filter((candidate) =>
    current.gender === "unisex"
      ? true
      : candidate.gender === current.gender || candidate.gender === "unisex"
  );
  const pool = sameOrUnisex.length > 0 ? sameOrUnisex : remaining;

  const filled = pool.sort(
    (a, b) => scoreRelatedArticle(current, b) - scoreRelatedArticle(current, a)
  );

  return [...picked, ...filled].slice(0, limit);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);

  if (!article) return {};

  return {
    title: `${article.title} | West Coast Clothing Co.`,
    description: article.description,
    openGraph: {
      title: article.title,
      description: article.description,
      images: article.coverImage ? [{ url: article.coverImage }] : [],
    },
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const relatedArticles = await getRelatedArticles(article, 3);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Title & Dates */}
      <div className="mb-6">
        <h1 className="text-3xl sm:text-4xl font-bold text-neutral-900 tracking-tight">
          {article.title}
        </h1>

        {(article.publishedAt || article.updatedAt) && (
          <p className="text-sm text-neutral-500 mt-2">
            {article.publishedAt && <span>Published {article.publishedAt}</span>}
            {article.publishedAt &&
              article.updatedAt &&
              article.updatedAt !== article.publishedAt && (
                <span className="mx-2 text-neutral-300">•</span>
              )}
            {article.updatedAt && article.updatedAt !== article.publishedAt && (
              <span className="font-medium text-neutral-300">
                Updated {article.updatedAt}
              </span>
            )}
          </p>
        )}
      </div>

      {/* Main Cover Image */}
      {article.coverImage && (
        <div className="mb-8 w-full h-[400px] relative rounded-2xl overflow-hidden bg-neutral-900">
          <img
            src={article.coverImage}
            alt={article.title}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Article Body Content */}
      <article className="prose prose-neutral max-w-none text-neutral-800 leading-relaxed text-lg">
        <MDXRemote source={article.content} components={mdxComponents} />
      </article>

      {/* Related Articles Section */}
      {relatedArticles.length > 0 && (
        <section className="mt-16 border-t border-neutral-200 pt-12">
          <h2 className="text-2xl font-bold text-neutral-900 mb-6">
            Related Articles & Guides
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {relatedArticles.map((related) => (
              <Link
                key={related.slug}
                href={`/articles/${related.slug}`}
                className="group bg-white border border-neutral-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
              >
                {related.coverImage && (
                  <div className="aspect-video w-full relative bg-neutral-100 overflow-hidden">
                    <img
                      src={related.coverImage}
                      alt={related.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  </div>
                )}
                <div className="p-5 flex flex-col flex-grow">
                  <h3 className="font-semibold text-neutral-900 text-base group-hover:text-emerald-800 transition line-clamp-2">
                    {related.title}
                  </h3>
                  {related.description && (
                    <p className="mt-2 text-sm text-neutral-600 line-clamp-2">
                      {related.description}
                    </p>
                  )}
                  {(related.updatedAt || related.publishedAt) && (
                    <span className="mt-4 text-xs text-neutral-400">
                      {related.updatedAt && related.updatedAt !== related.publishedAt
                        ? `Updated ${related.updatedAt}`
                        : related.publishedAt}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
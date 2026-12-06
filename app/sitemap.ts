import { MetadataRoute } from "next";
import fs from "fs";
import path from "path";
import matter from "gray-matter";

// Helper to fetch all articles so the sitemap updates automatically when you add new MDX files
async function getAllArticles() {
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
        publishedAt: data.publishedAt,
      };
    });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://westcoastclothingco.com";

  // Fetch all dynamic article slugs and publish dates
  const articles = await getAllArticles();

  // Map articles to sitemap URL objects
  const articleUrls = articles.map((article) => {
    const parsedDate = article.publishedAt ? new Date(article.publishedAt) : new Date();
    const lastModified = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    return {
      url: `${baseUrl}/articles/${article.slug}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    };
  });

  // Static pages on your site
  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/articles`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...articleUrls,
  ];
}
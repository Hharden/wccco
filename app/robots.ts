import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
      },
    ],
    sitemap: "https://westcoastclothingco.com/sitemap.xml",
    host: "https://westcoastclothingco.com",
  };
}
import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";

export const revalidate = 60;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const metadata = {
  title: "All Products | West Coast Clothing Co.",
  description:
    "Browse all products from West Coast Clothing Co., sorted from latest to oldest.",
};

export default async function AllProductsPage() {
  const { data: products } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-neutral-900">All Products</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Showing all products from latest to oldest.
        </p>
      </div>

      {!products || products.length === 0 ? (
        <div className="text-center py-20 bg-white border border-neutral-200 rounded-2xl">
          <p className="text-neutral-500 text-sm">No products found.</p>
          <Link
            href="/"
            className="inline-block mt-4 text-xs font-semibold text-emerald-800 hover:underline"
          >
            Return Home
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}
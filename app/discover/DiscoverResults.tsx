"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";

interface Collection {
  collection?: string | { collection?: string; slug?: string; name?: string };
  slug?: string;
  name?: string;
  image_url?: string;
  imageUrl?: string;
  chain?: string;
  opensea_url?: string;
}

interface SearchResponse {
  collections?: Collection[];
  error?: string;
}

function SearchContent() {
  const params = useSearchParams();
  const query = params.get("q")?.trim() ?? "";

  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    if (!query) {
      setCollections([]);
      setLoading(false);
      setError("");
      return () => controller.abort();
    }

    async function fetchCollections() {
      setLoading(true);
      setError("");
      setCollections([]);

      try {
        const res = await fetch(
          `/api/opensea-search?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );

        const data: SearchResponse = await res.json();

        if (!res.ok) {
          throw new Error(data.error || `Search failed (${res.status}).`);
        }

        console.log("OpenSea search response:", data);

        const results = Array.isArray(data.collections) ? data.collections : [];

        setCollections(results);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        console.error("Search failed:", err);

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load collections. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchCollections();

    return () => controller.abort();
  }, [query]);

  return (
    <div className="pt-32 px-10 pb-32">
      <h1 className="text-4xl font-bold mb-8">Discover Collections</h1>

      {!query && (
        <p className="text-zinc-400 mb-6">
          Search for an NFT collection using the search bar above.
        </p>
      )}

      {loading && (
        <p className="text-lime-400 animate-pulse mb-6">Searching OpenSea...</p>
      )}

      {error && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4">
          <p className="text-red-400">{error}</p>

          <button
            onClick={() => {
              window.location.reload();
            }}
            className="mt-3 text-sm font-semibold text-lime-400 hover:text-lime-300"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !error && query && collections.length === 0 && (
        <p className="text-zinc-400">
          No collections found for &quot;{query}&quot;. Try another search.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-8">
        {collections.map((item, index) => {
          // Support both direct collection objects and nested results.
          const nested =
            typeof item.collection === "object" && item.collection !== null
              ? item.collection
              : undefined;

          const slug =
            (typeof item.collection === "string"
              ? item.collection
              : undefined) ||
            nested?.slug ||
            nested?.collection ||
            item.slug ||
            "";

          const name =
            item.name ||
            nested?.name ||
            nested?.slug ||
            slug ||
            "Unnamed Collection";

          const image = item.image_url || item.imageUrl || "/placeholder.png";

          // Prefer OpenSea's actual URL. Never use the search query as a slug.
          const openSeaUrl =
            item.opensea_url ||
            (slug
              ? `https://opensea.io/collection/${encodeURIComponent(slug)}`
              : "");

          return (
            <div
              key={slug || `${name}-${index}`}
              className="group overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/70 backdrop-blur-xl hover:border-lime-500/50 hover:shadow-lg hover:shadow-lime-500/10 transition duration-300"
            >
              <div className="overflow-hidden">
                <img
                  src={image}
                  alt={`${name} collection`}
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = "/placeholder.png";
                  }}
                  className="h-64 w-full object-cover group-hover:scale-105 transition duration-500"
                />
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-2xl font-bold truncate">{name}</h2>

                  {item.chain && (
                    <span className="text-xs uppercase px-2 py-1 bg-lime-400/10 text-lime-400 rounded-full font-semibold border border-lime-400/20">
                      {item.chain}
                    </span>
                  )}
                </div>

                <p className="text-zinc-500 mt-2 truncate">
                  {slug || "OpenSea collection"}
                </p>

                {openSeaUrl ? (
                  <a
                    href={openSeaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 flex items-center justify-center rounded-2xl h-12 bg-lime-400 hover:bg-lime-300 text-black font-bold transition shadow-lg shadow-lime-500/20"
                  >
                    View on OpenSea
                  </a>
                ) : (
                  <button
                    disabled
                    className="mt-6 flex items-center justify-center rounded-2xl h-12 w-full bg-zinc-700 text-zinc-400 font-bold cursor-not-allowed"
                  >
                    Link unavailable
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function DiscoverResults() {
  return (
    <Suspense
      fallback={
        <div className="pt-32 px-10 text-lime-400">Loading search...</div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}

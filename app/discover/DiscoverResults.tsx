"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { Search, Loader2, AlertCircle } from "lucide-react";

interface Collection {
  collection?:
    | string
    | {
        collection?: string;
        slug?: string;
        name?: string;
      };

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
  const [retryCount, setRetryCount] = useState(0);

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
          {
            signal: controller.signal,
          },
        );

        const data: SearchResponse = await res.json();

        if (!res.ok) {
          throw new Error(data.error || `Search failed (${res.status}).`);
        }

        if (controller.signal.aborted) return;

        const results = Array.isArray(data.collections) ? data.collections : [];

        setCollections(results);
      } catch (err) {
        if (controller.signal.aborted) return;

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

    void fetchCollections();

    return () => controller.abort();
  }, [query, retryCount]);

  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 pb-32 pt-44 sm:px-6 lg:px-10 lg:pt-32">
      {/* PAGE HEADER */}
      <div className="mb-6 sm:mb-8">
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
          Discover Collections
        </h1>

        {query && (
          <p className="mt-3 break-words text-sm text-zinc-400 sm:text-base">
            Search results for{" "}
            <span className="font-semibold text-lime-400">
              &quot;{query}&quot;
            </span>
          </p>
        )}

        {!loading && !error && query && collections.length > 0 && (
          <p className="mt-2 text-xs text-zinc-500 sm:text-sm">
            {collections.length}{" "}
            {collections.length === 1 ? "collection" : "collections"} found
          </p>
        )}
      </div>

      {/* EMPTY SEARCH STATE */}
      {!query && (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/40 px-5 py-14 text-center sm:py-20">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-lime-400/20 bg-lime-400/10">
            <Search size={28} className="text-lime-400" />
          </div>

          <h2 className="text-lg font-bold text-white sm:text-xl">
            Explore NFT Collections
          </h2>

          <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
            Search for an NFT collection using the search bar above.
          </p>
        </div>
      )}

      {/* LOADING STATE */}
      {loading && (
        <div
          role="status"
          className="flex flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/40 py-16"
        >
          <Loader2 size={30} className="animate-spin text-lime-400" />

          <p className="mt-4 text-sm font-semibold text-lime-400">
            Searching OpenSea...
          </p>

          <p className="mt-2 text-xs text-zinc-500">
            Retrieving NFT collections
          </p>
        </div>
      )}

      {/* ERROR STATE */}
      {error && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-5"
        >
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="shrink-0 text-red-400" />

            <p className="break-words text-sm text-red-400">{error}</p>
          </div>

          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="mt-4 rounded-xl border border-lime-400/20 bg-lime-400/10 px-4 py-2 text-sm font-semibold text-lime-400 transition hover:bg-lime-400/20"
          >
            Try again
          </button>
        </div>
      )}

      {/* NO RESULTS */}
      {!loading && !error && query && collections.length === 0 && (
        <div className="rounded-3xl border border-white/10 bg-zinc-900/40 px-5 py-12 text-center">
          <Search size={32} className="mx-auto mb-4 text-zinc-600" />

          <h2 className="text-lg font-bold text-white">No collections found</h2>

          <p className="mt-3 break-words text-sm text-zinc-400">
            No results for &quot;{query}&quot;. Try another collection name.
          </p>
        </div>
      )}

      {/* COLLECTION RESULTS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
        {collections.map((item, index) => {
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

          const openSeaUrl =
            item.opensea_url ||
            (slug
              ? `https://opensea.io/collection/${encodeURIComponent(slug)}`
              : "");

          return (
            <div
              key={slug || `${name}-${index}`}
              className="group min-w-0 overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/70 backdrop-blur-xl transition duration-300 hover:border-lime-500/50 hover:shadow-lg hover:shadow-lime-500/10"
            >
              {/* COLLECTION IMAGE */}
              <div className="aspect-square overflow-hidden bg-zinc-800">
                <img
                  src={image}
                  alt={`${name} collection`}
                  loading="lazy"
                  decoding="async"
                  onError={(event) => {
                    const target = event.currentTarget;

                    if (target.getAttribute("src") !== "/placeholder.png") {
                      target.src = "/placeholder.png";
                    }
                  }}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>

              {/* COLLECTION DETAILS */}
              <div className="p-4 sm:p-5">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <h2
                    title={name}
                    className="min-w-0 truncate text-lg font-bold text-white sm:text-xl"
                  >
                    {name}
                  </h2>

                  {item.chain && (
                    <span className="shrink-0 rounded-full border border-lime-400/20 bg-lime-400/10 px-2 py-1 text-[10px] font-semibold uppercase text-lime-400">
                      {item.chain}
                    </span>
                  )}
                </div>

                <p className="mt-2 truncate text-xs text-zinc-500 sm:text-sm">
                  {slug || "OpenSea collection"}
                </p>

                {openSeaUrl ? (
                  <a
                    href={openSeaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 flex h-11 items-center justify-center rounded-xl bg-lime-400 text-sm font-bold text-black shadow-lg shadow-lime-500/20 transition hover:bg-lime-300 active:scale-[0.98]"
                  >
                    View on OpenSea
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="mt-5 flex h-11 w-full cursor-not-allowed items-center justify-center rounded-xl bg-zinc-700 text-sm font-bold text-zinc-400"
                  >
                    Link unavailable
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}

export default function DiscoverResults() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-3 px-4 pt-44 text-lime-400 sm:px-6 lg:px-10 lg:pt-32">
          <Loader2 size={20} className="animate-spin" />
          Loading search...
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}

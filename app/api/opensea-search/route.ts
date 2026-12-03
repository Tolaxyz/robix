import { NextResponse } from "next/server";

interface OpenSeaCollection {
  collection?: string;
  name?: string;
  description?: string;
  image_url?: string | null;
  opensea_url?: string;
  chain?: string;
}

interface OpenSeaSearchResult {
  type?: string;
  collection?: OpenSeaCollection;
}

interface OpenSeaSearchResponse {
  results?: OpenSeaSearchResult[];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();

  if (!query) {
    return NextResponse.json(
      { collections: [], error: "Search query is required." },
      { status: 400 },
    );
  }

  const apiKey = process.env.OPENSEA_API_KEY;

  if (!apiKey) {
    console.error("OPENSEA_API_KEY is not configured.");

    return NextResponse.json(
      { error: "OpenSea API key is not configured." },
      { status: 500 },
    );
  }

  try {
    const url = new URL("https://api.opensea.io/api/v2/search");

    url.searchParams.set("query", query);
    url.searchParams.append("asset_types", "collection");
    url.searchParams.set("limit", "20");

    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-API-KEY": apiKey,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const details = await response.text();

      console.error("OpenSea search failed:", {
        status: response.status,
        details,
      });

      return NextResponse.json(
        { error: `OpenSea search failed (${response.status}).` },
        { status: response.status >= 500 ? 502 : response.status },
      );
    }

    const data: OpenSeaSearchResponse = await response.json();

    const collections = (data.results ?? [])
      .filter(
        (result) =>
          result.type === "collection" &&
          result.collection &&
          typeof result.collection === "object",
      )
      .map((result) => {
        const item = result.collection!;
        const slug = item.collection?.trim() || "";

        return {
          ...item,
          slug,
          name: item.name || slug || "Unnamed Collection",
          image_url: item.image_url || "",
          opensea_url:
            item.opensea_url ||
            (slug
              ? `https://opensea.io/collection/${encodeURIComponent(slug)}`
              : ""),
        };
      })
      .filter((item) => item.slug && item.opensea_url);

    console.log(
      `OpenSea search "${query}" returned ${collections.length} collections.`,
    );

    return NextResponse.json(
      { collections },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error("OpenSea collection search error:", error);

    return NextResponse.json(
      { error: "Unable to search OpenSea collections." },
      { status: 500 },
    );
  }
}

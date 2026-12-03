import { NextRequest, NextResponse } from "next/server";

import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  keccak256,
  parseEther,
  stringToBytes,
  type Abi,
  type Hex,
} from "viem";

import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

import { NFT_PERPS_ADDRESS, NFT_PERPS_ABI } from "@/lib/contracts/nftPerps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const priceTypes = {
  PriceUpdate: [
    { name: "collectionId", type: "bytes32" },
    { name: "price", type: "uint256" },
    { name: "timestamp", type: "uint256" },
  ],
} as const;

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function POST(request: NextRequest) {
  try {
    // --------------------------------------------------
    // 1. Validate the requested NFT collection
    // --------------------------------------------------

    const body: unknown = await request.json();

    const slug = (body as { slug?: unknown } | null)?.slug;

    if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,100}$/.test(slug)) {
      return jsonError("Invalid collection slug.", 400);
    }

    // --------------------------------------------------
    // 2. Verify collection is allowed for trading
    // --------------------------------------------------

    const allowed = (process.env.ORACLE_ALLOWED_SLUGS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!allowed.includes(slug)) {
      return jsonError("Collection is not enabled for Sepolia trading.", 403);
    }

    // --------------------------------------------------
    // 3. Validate server-side oracle configuration
    // --------------------------------------------------

    const key = process.env.ORACLE_PRIVATE_KEY;
    const rpc = process.env.SEPOLIA_RPC_URL;

    if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key) || !rpc) {
      return jsonError("Server-side oracle is not configured.", 503);
    }

    // --------------------------------------------------
    // 4. Validate deployed NFTPerps contract address
    // --------------------------------------------------

    const contractAddress = NFT_PERPS_ADDRESS;

    if (!contractAddress || !isAddress(contractAddress)) {
      return jsonError("NFTPerps contract address is missing or invalid.", 503);
    }

    // --------------------------------------------------
    // 5. Initialize signer and Sepolia client
    // --------------------------------------------------

    const signer = privateKeyToAccount(key as Hex);

    const client = createPublicClient({
      chain: sepolia,
      transport: http(rpc),
    });

    // --------------------------------------------------
    // 6. Verify authorized oracle signer
    // --------------------------------------------------

    const configuredSigner = await client.readContract({
      address: contractAddress,
      abi: NFT_PERPS_ABI as Abi,
      functionName: "priceSigner",
    });

    if (typeof configuredSigner !== "string" || !isAddress(configuredSigner)) {
      return jsonError("Contract returned an invalid price signer.", 503);
    }

    if (getAddress(configuredSigner) !== getAddress(signer.address)) {
      return jsonError(
        "Oracle key does not match the deployed contract's priceSigner.",
        503,
      );
    }

    // --------------------------------------------------
    // 7. Fetch NFT floor price from trusted server route
    // --------------------------------------------------

    // Never accept a price supplied by the browser.
    const response = await fetch(
      `${request.nextUrl.origin}/api/opensea/${encodeURIComponent(slug)}`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      },
    );

    if (!response.ok) {
      return jsonError(
        `NFT price provider unavailable (${response.status}).`,
        503,
      );
    }

    const market: unknown = await response.json();

    const priceRaw = (
      market as {
        total?: {
          floor_price?: unknown;
        };
      } | null
    )?.total?.floor_price;

    // --------------------------------------------------
    // 8. Validate floor price
    // --------------------------------------------------

    if (typeof priceRaw !== "number" && typeof priceRaw !== "string") {
      return jsonError("NFT provider returned an invalid floor price.", 503);
    }

    const numeric = Number(priceRaw);

    if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 1_000_000) {
      return jsonError("NFT provider returned an invalid floor price.", 503);
    }

    // Normalize to 12 decimal places.
    const priceWei = parseEther(numeric.toFixed(12));

    if (priceWei <= 0n) {
      return jsonError("NFT floor price must be greater than zero.", 503);
    }

    // --------------------------------------------------
    // 9. Generate collection identifier
    // --------------------------------------------------

    const collectionId = keccak256(stringToBytes(slug));

    // --------------------------------------------------
    // 10. Retrieve latest Sepolia block timestamp
    // --------------------------------------------------

    const latestBlock = await client.getBlock();

    const timestamp = latestBlock.timestamp;

    const now = BigInt(Math.floor(Date.now() / 1000));

    if (timestamp > now + 30n || now - timestamp > 240n) {
      return jsonError(
        "Sepolia block data is not fresh enough for an oracle signature.",
        503,
      );
    }

    // --------------------------------------------------
    // 11. Sign verified NFT floor price using EIP-712
    // --------------------------------------------------

    const signature = await signer.signTypedData({
      domain: {
        name: "NFTPerps",
        version: "1",
        chainId: sepolia.id,
        verifyingContract: contractAddress,
      },

      types: priceTypes,

      primaryType: "PriceUpdate",

      message: {
        collectionId,
        price: priceWei,
        timestamp,
      },
    });

    // --------------------------------------------------
    // 12. Return signed price to trading hook
    // --------------------------------------------------

    return NextResponse.json(
      {
        collectionId,
        priceWei: priceWei.toString(),
        timestamp: Number(timestamp),
        signature,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    console.error(
      "Oracle signing failed:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return jsonError("Unable to issue a fresh signed NFT price.", 503);
  }
}

import nftPerpsAbi from "./NFTPerpsABI.json";
import { isAddress, type Address } from "viem";

const configuredAddress = process.env.NEXT_PUBLIC_NFT_PERPS_ADDRESS ?? "";

export const NFT_PERPS_ADDRESS: Address | undefined = isAddress(
  configuredAddress,
)
  ? (configuredAddress as Address)
  : undefined;

export const NFT_PERPS_ABI = nftPerpsAbi;

export const SEPOLIA_CHAIN_ID = 11155111;

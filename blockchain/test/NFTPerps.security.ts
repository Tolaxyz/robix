import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import { parseEther, keccak256, stringToBytes } from "viem";

describe("NFTPerps security regression tests", () => {
  let publicClient: any;
  let contract: any;
  let traderContract: any;
  let outsiderContract: any;

  let owner: any;
  let trader: any;
  let priceSigner: any;
  let outsider: any;

  let chainId: number;

  const collectionId = keccak256(stringToBytes("boredapeyachtclub"));

  const ONE_ETH = parseEther("1");

  beforeEach(async () => {
    const connection = await network.connect();
    const viem = connection.viem;

    publicClient = await viem.getPublicClient();
    const wallets = await viem.getWalletClients();

    owner = wallets[0];
    trader = wallets[1];
    priceSigner = wallets[2];
    outsider = wallets[3];

    chainId = await publicClient.getChainId();

    contract = await viem.deployContract("NFTPerps", [
      priceSigner.account.address,
    ]);

    traderContract = await viem.getContractAt("NFTPerps", contract.address, {
      client: { wallet: trader },
    });

    outsiderContract = await viem.getContractAt("NFTPerps", contract.address, {
      client: { wallet: outsider },
    });
  });

  async function sendTransaction(transaction: Promise<`0x${string}`>) {
    const hash = await transaction;
    await publicClient.waitForTransactionReceipt({ hash });
  }

  async function signPrice(
    price: bigint,
    timestamp?: bigint,
    signer: any = priceSigner,
  ) {
    if (timestamp === undefined) {
      const latestBlock = await publicClient.getBlock({
        blockTag: "latest",
      });
      timestamp = latestBlock.timestamp;
    }

    const signature = await signer.signTypedData({
      account: signer.account,
      domain: {
        name: "NFTPerps",
        version: "1",
        chainId,
        verifyingContract: contract.address,
      },
      types: {
        PriceUpdate: [
          { name: "collectionId", type: "bytes32" },
          { name: "price", type: "uint256" },
          { name: "timestamp", type: "uint256" },
        ],
      },
      primaryType: "PriceUpdate",
      message: {
        collectionId,
        price,
        timestamp,
      },
    });

    return { timestamp, signature };
  }

  async function deposit(amount: bigint) {
    await sendTransaction(traderContract.write.deposit([], { value: amount }));
  }

  async function openPosition(
    options: {
      margin?: bigint;
      leverage?: bigint;
      price?: bigint;
      isLong?: boolean;
    } = {},
  ) {
    const {
      margin = ONE_ETH,
      leverage = 2n,
      price = 100n,
      isLong = true,
    } = options;

    const signed = await signPrice(price);

    await sendTransaction(
      traderContract.write.openPosition([
        collectionId,
        isLong,
        margin,
        leverage,
        price,
        signed.timestamp,
        signed.signature,
      ]),
    );
  }

  it("rejects P&L values that cannot fit in int256", async () => {
    await deposit(1n);
    await openPosition({
      margin: 1n,
      leverage: 1n,
      price: 1n,
    });

    const tooLargeForInt256 = (1n << 255n) + 1n;

    await assert.rejects(
      () => contract.read.calculatePnl([1n, tooLargeForInt256]),
      /Pnl exceeds int256/,
    );
  });

  it("rejects P&L multiplication that would overflow uint256", async () => {
    await deposit(ONE_ETH);
    await openPosition({
      margin: ONE_ETH,
      leverage: 1n,
      price: 1n,
    });

    const maxUint256 = (1n << 256n) - 1n;

    await assert.rejects(
      () => contract.read.calculatePnl([1n, maxUint256]),
      /Pnl multiplication overflow/,
    );
  });

  it("allows liquidation exactly at the maintenance-margin threshold", async () => {
    await deposit(ONE_ETH);
    await openPosition({
      margin: ONE_ETH,
      leverage: 25n,
      price: 10_000n,
      isLong: true,
    });

    // 3.5% adverse movement leaves exactly 0.5% maintenance equity.
    const signed = await signPrice(9_650n);

    await sendTransaction(
      outsiderContract.write.liquidatePosition([
        1n,
        9_650n,
        signed.timestamp,
        signed.signature,
      ]),
    );

    const position = await contract.read.getPosition([1n]);
    assert.equal(position.isOpen, false);
  });

  it("does not allow liquidation just above the maintenance-margin threshold", async () => {
    await deposit(ONE_ETH);
    await openPosition({
      margin: ONE_ETH,
      leverage: 25n,
      price: 10_000n,
      isLong: true,
    });

    // This leaves slightly more than the 0.5% maintenance requirement.
    const signed = await signPrice(9_651n);

    await assert.rejects(
      () =>
        outsiderContract.write.liquidatePosition([
          1n,
          9_651n,
          signed.timestamp,
          signed.signature,
        ]),
      /Position not liquidatable/,
    );
  });

  it("rejects a stale signed price", async () => {
    const latestBlock = await publicClient.getBlock({
      blockTag: "latest",
    });

    const staleTimestamp = latestBlock.timestamp - 301n;
    const signed = await signPrice(100n, staleTimestamp);

    await assert.rejects(
      () =>
        contract.write.updatePrice([
          collectionId,
          100n,
          staleTimestamp,
          signed.signature,
        ]),
      /Stale price/,
    );
  });

  it("rejects a future-dated signed price", async () => {
    const latestBlock = await publicClient.getBlock({
      blockTag: "latest",
    });

    const futureTimestamp = latestBlock.timestamp + 60n;
    const signed = await signPrice(100n, futureTimestamp);

    await assert.rejects(
      () =>
        contract.write.updatePrice([
          collectionId,
          100n,
          futureTimestamp,
          signed.signature,
        ]),
      /Future price/,
    );
  });

  it("rejects an older signed price after a newer update", async () => {
    const block = await publicClient.getBlock({ blockTag: "latest" });
    const latest = await signPrice(101n, block.timestamp);
    await sendTransaction(
      contract.write.updatePrice([
        collectionId,
        101n,
        latest.timestamp,
        latest.signature,
      ]),
    );

    const older = await signPrice(100n, block.timestamp - 1n);
    await assert.rejects(
      () =>
        contract.write.updatePrice([
          collectionId,
          100n,
          older.timestamp,
          older.signature,
        ]),
      /Older price update/,
    );
  });

  it("rejects conflicting signed prices at the same timestamp", async () => {
    const block = await publicClient.getBlock({ blockTag: "latest" });
    const first = await signPrice(100n, block.timestamp);
    await sendTransaction(
      contract.write.updatePrice([
        collectionId,
        100n,
        first.timestamp,
        first.signature,
      ]),
    );

    const conflict = await signPrice(101n, block.timestamp);
    await assert.rejects(
      () =>
        contract.write.updatePrice([
          collectionId,
          101n,
          conflict.timestamp,
          conflict.signature,
        ]),
      /Conflicting price update/,
    );
  });

  it("rejects an unauthorized price-signer change", async () => {
    await assert.rejects(
      () => outsiderContract.write.setPriceSigner([outsider.account.address]),
      /Not owner/,
    );
  });

  it("rejects setting the price signer to the zero address", async () => {
    await assert.rejects(
      () =>
        contract.write.setPriceSigner([
          "0x0000000000000000000000000000000000000000",
        ]),
      /Invalid signer/,
    );
  });

  it("rejects setting max price age to zero", async () => {
    await assert.rejects(
      () => contract.write.setMaxPriceAge([0n]),
      /Invalid age/,
    );
  });

  it("keeps available and reserved balances consistent while a position is open", async () => {
    await deposit(parseEther("2"));
    await openPosition({
      margin: ONE_ETH,
      leverage: 3n,
      price: 100n,
    });

    const account = await contract.read.getAccount([trader.account.address]);

    assert.equal(account[0] + account[1], account[2]);
    assert.equal(account[0], ONE_ETH);
    assert.equal(account[1], ONE_ETH);
  });
});

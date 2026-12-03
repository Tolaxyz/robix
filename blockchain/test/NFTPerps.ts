import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import {
  parseEther,
  keccak256,
  stringToBytes,
} from "viem";

describe("NFTPerps", () => {
  let publicClient: any;
  let contract: any;
  let traderContract: any;
  let outsiderContract: any;

  let owner: any;
  let trader: any;
  let priceSigner: any;
  let outsider: any;

  let chainId: number;

  const collectionId = keccak256(
    stringToBytes("boredapeyachtclub")
  );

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

    traderContract = await viem.getContractAt(
      "NFTPerps",
      contract.address,
      {
        client: { wallet: trader },
      }
    );

    outsiderContract = await viem.getContractAt(
      "NFTPerps",
      contract.address,
      {
        client: { wallet: outsider },
      }
    );
  });

  async function sendTransaction(
    transaction: Promise<`0x${string}`>
  ) {
    const hash = await transaction;

    await publicClient.waitForTransactionReceipt({
      hash,
    });
  }

  async function signPrice(
    price: bigint,
    signer: any = priceSigner,
    marketId: `0x${string}` = collectionId
  ) {
    const latestBlock = await publicClient.getBlock({
      blockTag: "latest",
    });

    const timestamp = latestBlock.timestamp;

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
        collectionId: marketId,
        price,
        timestamp,
      },
    });

    return {
      timestamp,
      signature,
    };
  }

  async function deposit(amount: bigint) {
    await sendTransaction(
      traderContract.write.deposit([], {
        value: amount,
      })
    );
  }

  async function openPosition(
    options: {
      isLong?: boolean;
      margin?: bigint;
      leverage?: bigint;
      price?: bigint;
    } = {}
  ) {
    const {
      isLong = true,
      margin = ONE_ETH,
      leverage = 2n,
      price = 100n,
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
      ])
    );

    return 1n;
  }

  describe("Deployment", () => {
    it("should assign the correct owner", async () => {
      const deployedOwner = await contract.read.owner();

      assert.equal(
        deployedOwner.toLowerCase(),
        owner.account.address.toLowerCase()
      );
    });

    it("should assign the configured price signer", async () => {
      const signer = await contract.read.priceSigner();

      assert.equal(
        signer.toLowerCase(),
        priceSigner.account.address.toLowerCase()
      );
    });
  });

  describe("Deposits", () => {
    it("should allow a user to deposit ETH", async () => {
      await deposit(ONE_ETH);

      const account = await contract.read.getAccount([
        trader.account.address,
      ]);

      assert.equal(account[0], ONE_ETH);
      assert.equal(account[1], 0n);
      assert.equal(account[2], ONE_ETH);

      assert.equal(
        await contract.read.totalUserClaims(),
        ONE_ETH
      );
    });

    it("should reject a zero deposit", async () => {
      await assert.rejects(
        () =>
          traderContract.write.deposit([], {
            value: 0n,
          }),
        /Zero deposit/
      );
    });
  });

  describe("Withdrawals", () => {
    it("should allow withdrawal of available funds", async () => {
      await deposit(ONE_ETH);

      await sendTransaction(
        traderContract.write.withdraw([
          parseEther("0.4"),
        ])
      );

      const account = await contract.read.getAccount([
        trader.account.address,
      ]);

      assert.equal(
        account[0],
        parseEther("0.6")
      );

      assert.equal(
        await contract.read.totalUserClaims(),
        parseEther("0.6")
      );
    });

    it("should reject withdrawals exceeding available balance", async () => {
      await deposit(ONE_ETH);

      await assert.rejects(
        () =>
          traderContract.write.withdraw([
            parseEther("2"),
          ]),
        /Insufficient available balance/
      );
    });

    it("should reject a zero withdrawal", async () => {
      await deposit(ONE_ETH);

      await assert.rejects(
        () => traderContract.write.withdraw([0n]),
        /Zero withdrawal/
      );
    });
  });

  describe("Price verification", () => {
    it("should accept a valid signed price update", async () => {
      const signed = await signPrice(100n);

      await sendTransaction(
        contract.write.updatePrice([
          collectionId,
          100n,
          signed.timestamp,
          signed.signature,
        ])
      );

      const market = await contract.read.marketPrices([
        collectionId,
      ]);

      assert.equal(market[0], 100n);
      assert.equal(market[1], signed.timestamp);
    });

    it("should reject a price signed by an unauthorized signer", async () => {
      const signed = await signPrice(100n, outsider);

      await assert.rejects(
        () =>
          contract.write.updatePrice([
            collectionId,
            100n,
            signed.timestamp,
            signed.signature,
          ]),
        /Invalid price signature/
      );
    });

    it("should reject an invalid price of zero", async () => {
      const signed = await signPrice(0n);

      await assert.rejects(
        () =>
          contract.write.updatePrice([
            collectionId,
            0n,
            signed.timestamp,
            signed.signature,
          ]),
        /Invalid price/
      );
    });
  });

  describe("Position management", () => {
    it("should open a leveraged LONG position", async () => {
      await deposit(parseEther("2"));

      await openPosition({
        isLong: true,
        margin: ONE_ETH,
        leverage: 2n,
        price: 100n,
      });

      const position = await contract.read.getPosition([1n]);

      assert.equal(position.trader.toLowerCase(), trader.account.address.toLowerCase());
      assert.equal(position.isLong, true);
      assert.equal(position.isOpen, true);
      assert.equal(position.margin, ONE_ETH);
      assert.equal(position.leverage, 2n);
      assert.equal(position.notional, parseEther("2"));
      assert.equal(position.entryPrice, 100n);

      const account = await contract.read.getAccount([
        trader.account.address,
      ]);

      assert.equal(account[0], ONE_ETH);
      assert.equal(account[1], ONE_ETH);
    });

    it("should calculate LONG profit correctly", async () => {
      await deposit(parseEther("2"));

      await openPosition({
        isLong: true,
        leverage: 2n,
        price: 100n,
      });

      const pnl = await contract.read.calculatePnl([
        1n,
        110n,
      ]);

      assert.equal(pnl, parseEther("0.2"));
    });

    it("should calculate LONG loss correctly", async () => {
      await deposit(parseEther("2"));

      await openPosition({
        isLong: true,
        leverage: 2n,
        price: 100n,
      });

      const pnl = await contract.read.calculatePnl([
        1n,
        90n,
      ]);

      assert.equal(pnl, -parseEther("0.2"));
    });

    it("should calculate SHORT profit correctly", async () => {
      await deposit(parseEther("2"));

      await openPosition({
        isLong: false,
        leverage: 2n,
        price: 100n,
      });

      const pnl = await contract.read.calculatePnl([
        1n,
        90n,
      ]);

      assert.equal(pnl, parseEther("0.2"));
    });

    it("should reject leverage above 25x", async () => {
      await deposit(ONE_ETH);

      const signed = await signPrice(100n);

      await assert.rejects(
        () =>
          traderContract.write.openPosition([
            collectionId,
            true,
            ONE_ETH,
            26n,
            100n,
            signed.timestamp,
            signed.signature,
          ]),
        /Invalid leverage/
      );
    });

    it("should reject opening a position without sufficient balance", async () => {
      const signed = await signPrice(100n);

      await assert.rejects(
        () =>
          traderContract.write.openPosition([
            collectionId,
            true,
            ONE_ETH,
            2n,
            100n,
            signed.timestamp,
            signed.signature,
          ]),
        /Insufficient balance/
      );
    });
  });

  describe("Position settlement", () => {
    it("should close a losing LONG position and update balances", async () => {
      await deposit(parseEther("2"));

      await openPosition({
        isLong: true,
        margin: ONE_ETH,
        leverage: 2n,
        price: 100n,
      });

      const signed = await signPrice(90n);

      await sendTransaction(
        traderContract.write.closePosition([
          1n,
          90n,
          signed.timestamp,
          signed.signature,
        ])
      );

      const position = await contract.read.getPosition([1n]);

      const account = await contract.read.getAccount([
        trader.account.address,
      ]);

      assert.equal(position.isOpen, false);
      assert.equal(account[0], parseEther("1.8"));
      assert.equal(account[1], 0n);
      assert.equal(account[2], parseEther("1.8"));
    });

    it("should reject a profitable close without sufficient liquidity", async () => {
      await deposit(ONE_ETH);

      await openPosition({
        isLong: true,
        margin: ONE_ETH,
        leverage: 2n,
        price: 100n,
      });

      const signed = await signPrice(110n);

      await assert.rejects(
        () =>
          traderContract.write.closePosition([
            1n,
            110n,
            signed.timestamp,
            signed.signature,
          ]),
        /Insufficient settlement liquidity/
      );

      const position = await contract.read.getPosition([1n]);

      assert.equal(position.isOpen, true);
    });

    it("should reject closing a position owned by another user", async () => {
      await deposit(ONE_ETH);

      await openPosition();

      const signed = await signPrice(90n);

      await assert.rejects(
        () =>
          outsiderContract.write.closePosition([
            1n,
            90n,
            signed.timestamp,
            signed.signature,
          ]),
        /Not position owner/
      );
    });
  });

  describe("Liquidation", () => {
    it("should liquidate a position below maintenance margin", async () => {
      await deposit(ONE_ETH);

      await openPosition({
        isLong: true,
        margin: ONE_ETH,
        leverage: 25n,
        price: 100n,
      });

      const signed = await signPrice(96n);

      await sendTransaction(
        outsiderContract.write.liquidatePosition([
          1n,
          96n,
          signed.timestamp,
          signed.signature,
        ])
      );

      const position = await contract.read.getPosition([1n]);

      const account = await contract.read.getAccount([
        trader.account.address,
      ]);

      assert.equal(position.isOpen, false);
      assert.equal(account[0], 0n);
      assert.equal(account[1], 0n);
      assert.equal(account[2], 0n);
    });

    it("should reject liquidation when maintenance margin is sufficient", async () => {
      await deposit(ONE_ETH);

      await openPosition({
        isLong: true,
        margin: ONE_ETH,
        leverage: 2n,
        price: 100n,
      });

      const signed = await signPrice(99n);

      await assert.rejects(
        () =>
          outsiderContract.write.liquidatePosition([
            1n,
            99n,
            signed.timestamp,
            signed.signature,
          ]),
        /Position not liquidatable/
      );
    });
  });

  describe("Administration", () => {
    it("should allow the owner to pause the contract", async () => {
      await sendTransaction(
        contract.write.setPaused([true])
      );

      assert.equal(await contract.read.paused(), true);
    });

    it("should prevent non-owners from pausing the contract", async () => {
      await assert.rejects(
        () =>
          outsiderContract.write.setPaused([true]),
        /Not owner/
      );
    });

    it("should reject deposits while paused", async () => {
      await sendTransaction(
        contract.write.setPaused([true])
      );

      await assert.rejects(
        () =>
          traderContract.write.deposit([], {
            value: ONE_ETH,
          }),
        /Contract paused/
      );
    });
  });
});

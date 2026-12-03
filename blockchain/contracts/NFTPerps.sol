
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract NFTPerps {
    // CONFIGURATION

    address public immutable owner;
    address public priceSigner;

    uint256 public constant MIN_LEVERAGE = 1;
    uint256 public constant MAX_LEVERAGE = 25;

    // 0.5% maintenance margin
    uint256 public constant MAINTENANCE_MARGIN_BPS = 50;
    uint256 public constant BPS = 10_000;

    uint256 public maxPriceAge = 300;
    bool public paused;
    uint256 public nextPositionId = 1;

    // EIP-712 SIGNATURE CONFIGURATION

    bytes32 private constant DOMAIN_TYPEHASH =
        keccak256(
            "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
        );

    bytes32 private constant PRICE_TYPEHASH =
        keccak256(
            "PriceUpdate(bytes32 collectionId,uint256 price,uint256 timestamp)"
        );

    bytes32 private constant NAME_HASH =
        keccak256("NFTPerps");

    bytes32 private constant VERSION_HASH =
        keccak256("1");

    uint256 private constant SECP256K1_HALF_ORDER =
        0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

    // ACCOUNTING

    mapping(address => uint256) public availableBalance;
    mapping(address => uint256) public reservedMargin;

    uint256 public totalUserClaims;

    // MARKET PRICES

    struct MarketPrice {
        uint256 price;
        uint256 timestamp;
    }

    mapping(bytes32 => MarketPrice) public marketPrices;

    // POSITIONS

    struct Position {
        uint256 id;
        address trader;
        bytes32 collectionId;

        bool isLong;
        bool isOpen;

        uint256 margin;
        uint256 leverage;
        uint256 notional;

        uint256 entryPrice;
        uint256 openedAt;
    }

    mapping(uint256 => Position) public positions;

    // EVENTS

    event Deposited(
        address indexed user,
        uint256 amount
    );

    event Withdrawn(
        address indexed user,
        uint256 amount
    );

    event PriceUpdated(
        bytes32 indexed collectionId,
        uint256 price,
        uint256 timestamp
    );

    event PositionOpened(
        uint256 indexed positionId,
        address indexed trader,
        bytes32 indexed collectionId,
        bool isLong,
        uint256 margin,
        uint256 leverage,
        uint256 entryPrice
    );

    event PositionClosed(
        uint256 indexed positionId,
        address indexed trader,
        uint256 exitPrice,
        int256 pnl,
        uint256 payout
    );

    event PositionLiquidated(
        uint256 indexed positionId,
        address indexed trader,
        uint256 liquidationPrice,
        int256 pnl,
        uint256 payout
    );

    event PriceSignerUpdated(
        address indexed newSigner
    );

    event MaxPriceAgeUpdated(
        uint256 newMaxAge
    );

    event PauseUpdated(bool paused);

    // MODIFIERS

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "Contract paused");
        _;
    }

    uint256 private lock = 1;

    modifier nonReentrant() {
        require(lock == 1, "Reentrant call");
        lock = 2;
        _;
        lock = 1;
    }

    // CONSTRUCTOR

    constructor(address initialPriceSigner) {
        require(
            initialPriceSigner != address(0),
            "Invalid signer"
        );

        owner = msg.sender;
        priceSigner = initialPriceSigner;
    }

    // DEPOSIT

    function deposit()
        external
        payable
        whenNotPaused
    {
        require(msg.value > 0, "Zero deposit");

        availableBalance[msg.sender] += msg.value;
        totalUserClaims += msg.value;

        emit Deposited(msg.sender, msg.value);
    }

    // WITHDRAWAL

    function withdraw(
        uint256 amount
    ) external nonReentrant {
        require(amount > 0, "Zero withdrawal");

        require(
            availableBalance[msg.sender] >= amount,
            "Insufficient available balance"
        );

        availableBalance[msg.sender] -= amount;
        totalUserClaims -= amount;

        (bool success, ) =
            payable(msg.sender).call{value: amount}("");

        require(success, "Transfer failed");

        emit Withdrawn(msg.sender, amount);
    }

    // EIP-712 DOMAIN

    function domainSeparator()
        public
        view
        returns (bytes32)
    {
        return keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                NAME_HASH,
                VERSION_HASH,
                block.chainid,
                address(this)
            )
        );
    }

    // PUBLIC PRICE UPDATE

    function updatePrice(
        bytes32 collectionId,
        uint256 price,
        uint256 timestamp,
        bytes calldata signature
    ) external {
        _verifyAndUpdatePrice(
            collectionId,
            price,
            timestamp,
            signature
        );
    }

    // PRICE VERIFICATION

    function _verifyAndUpdatePrice(
        bytes32 collectionId,
        uint256 price,
        uint256 timestamp,
        bytes calldata signature
    ) internal {
        require(price > 0, "Invalid price");

        require(
            timestamp <= block.timestamp,
            "Future price"
        );

        require(
            block.timestamp - timestamp <= maxPriceAge,
            "Stale price"
        );

        bytes32 structHash = keccak256(
            abi.encode(
                PRICE_TYPEHASH,
                collectionId,
                price,
                timestamp
            )
        );

        bytes32 digest = keccak256(
            abi.encodePacked(
                "\x19\x01",
                domainSeparator(),
                structHash
            )
        );

        address recovered =
            _recoverSigner(digest, signature);

        require(
            recovered == priceSigner,
            "Invalid price signature"
        );

        MarketPrice storage current =
            marketPrices[collectionId];

        require(
            timestamp >= current.timestamp,
            "Older price update"
        );

        if (timestamp == current.timestamp) {
            require(
                price == current.price,
                "Conflicting price update"
            );
        } else {
            current.price = price;
            current.timestamp = timestamp;

            emit PriceUpdated(
                collectionId,
                price,
                timestamp
            );
        }
    }

    // SIGNATURE RECOVERY

    function _recoverSigner(
        bytes32 digest,
        bytes calldata signature
    ) internal pure returns (address) {
        require(
            signature.length == 65,
            "Invalid signature length"
        );

        bytes32 r;
        bytes32 s;
        uint8 v;

        assembly {
            r := calldataload(signature.offset)
            s := calldataload(
                add(signature.offset, 32)
            )
            v := byte(
                0,
                calldataload(
                    add(signature.offset, 64)
                )
            )
        }

        require(
            uint256(s) <= SECP256K1_HALF_ORDER,
            "Invalid signature s"
        );

        require(
            v == 27 || v == 28,
            "Invalid signature v"
        );

        address signer =
            ecrecover(digest, v, r, s);

        require(
            signer != address(0),
            "Invalid recovered signer"
        );

        return signer;
    }

    // OPEN POSITION

    function openPosition(
        bytes32 collectionId,
        bool isLong,
        uint256 margin,
        uint256 leverage,
        uint256 price,
        uint256 timestamp,
        bytes calldata signature
    )
        external
        whenNotPaused
        returns (uint256)
    {
        require(margin > 0, "Invalid margin");

        require(
            leverage >= MIN_LEVERAGE &&
            leverage <= MAX_LEVERAGE,
            "Invalid leverage"
        );

        require(
            availableBalance[msg.sender] >= margin,
            "Insufficient balance"
        );

        _verifyAndUpdatePrice(
            collectionId,
            price,
            timestamp,
            signature
        );

        availableBalance[msg.sender] -= margin;
        reservedMargin[msg.sender] += margin;

        uint256 notional = margin * leverage;

        uint256 positionId = nextPositionId++;

        positions[positionId] = Position({
            id: positionId,
            trader: msg.sender,
            collectionId: collectionId,
            isLong: isLong,
            isOpen: true,
            margin: margin,
            leverage: leverage,
            notional: notional,
            entryPrice: price,
            openedAt: block.timestamp
        });

        emit PositionOpened(
            positionId,
            msg.sender,
            collectionId,
            isLong,
            margin,
            leverage,
            price
        );

        return positionId;
    }

    // PROFIT AND LOSS

    function calculatePnl(
        uint256 positionId,
        uint256 currentPrice
    )
        public
        view
        returns (int256)
    {
        Position memory p = positions[positionId];

        require(
            p.id != 0,
            "Position does not exist"
        );

        require(
            currentPrice > 0,
            "Invalid price"
        );

        if (currentPrice == p.entryPrice) {
            return 0;
        }

        uint256 difference;

        bool priceWentUp =
            currentPrice > p.entryPrice;

        if (priceWentUp) {
            difference =
                currentPrice - p.entryPrice;
        } else {
            difference =
                p.entryPrice - currentPrice;
        }

        // Prevent uint256 multiplication overflow.

        require(
            p.notional <=
                type(uint256).max / difference,
            "Pnl multiplication overflow"
        );

        uint256 pnlMagnitude =
            (p.notional * difference) /
            p.entryPrice;

        // Prevent unsafe conversion to int256.

        require(
            pnlMagnitude <=
                uint256(type(int256).max),
            "Pnl exceeds int256"
        );

        bool profitable =
            (p.isLong && priceWentUp) ||
            (!p.isLong && !priceWentUp);

        if (profitable) {
            return int256(pnlMagnitude);
        }

        return -int256(pnlMagnitude);
    }

    // CLOSE POSITION

    function closePosition(
        uint256 positionId,
        uint256 price,
        uint256 timestamp,
        bytes calldata signature
    ) external nonReentrant {
        Position storage p =
            positions[positionId];

        require(
            p.id != 0,
            "Position does not exist"
        );

        require(
            p.isOpen,
            "Position already closed"
        );

        require(
            p.trader == msg.sender,
            "Not position owner"
        );

        _verifyAndUpdatePrice(
            p.collectionId,
            price,
            timestamp,
            signature
        );

        int256 pnl =
            calculatePnl(positionId, price);

        uint256 payout =
            _settlePosition(p, pnl);

        p.isOpen = false;

        emit PositionClosed(
            positionId,
            msg.sender,
            price,
            pnl,
            payout
        );
    }

    // LIQUIDATION

    function liquidatePosition(
        uint256 positionId,
        uint256 price,
        uint256 timestamp,
        bytes calldata signature
    ) external nonReentrant {
        Position storage p =
            positions[positionId];

        require(
            p.id != 0,
            "Position does not exist"
        );

        require(
            p.isOpen,
            "Position already closed"
        );

        _verifyAndUpdatePrice(
            p.collectionId,
            price,
            timestamp,
            signature
        );

        int256 pnl =
            calculatePnl(positionId, price);

        uint256 equity =
            _calculateEquity(p.margin, pnl);

        uint256 maintenanceMargin =
            (p.notional *
                MAINTENANCE_MARGIN_BPS) /
            BPS;

        require(
            equity <= maintenanceMargin,
            "Position not liquidatable"
        );

        uint256 payout =
            _settlePosition(p, pnl);

        p.isOpen = false;

        emit PositionLiquidated(
            positionId,
            p.trader,
            price,
            pnl,
            payout
        );
    }

    // EQUITY CALCULATION

    function _calculateEquity(
        uint256 margin,
        int256 pnl
    )
        internal
        pure
        returns (uint256)
    {
        if (pnl >= 0) {
            uint256 profit = uint256(pnl);

            require(
                margin <=
                    type(uint256).max - profit,
                "Equity overflow"
            );

            return margin + profit;
        }

        uint256 loss = uint256(-pnl);

        if (loss >= margin) {
            return 0;
        }

        return margin - loss;
    }

    // SETTLEMENT

    function _settlePosition(
        Position storage p,
        int256 pnl
    )
        internal
        returns (uint256 payout)
    {
        address trader = p.trader;
        uint256 margin = p.margin;

        reservedMargin[trader] -= margin;

        payout =
            _calculateEquity(margin, pnl);

        if (pnl > 0) {
            uint256 profit = uint256(pnl);

            // Only pay profits from free liquidity.

            require(
                address(this).balance >=
                    totalUserClaims &&
                address(this).balance -
                    totalUserClaims >= profit,
                "Insufficient settlement liquidity"
            );

            totalUserClaims += profit;

        } else if (pnl < 0) {
            uint256 loss = uint256(-pnl);

            if (loss > margin) {
                loss = margin;
            }

            totalUserClaims -= loss;
        }

        availableBalance[trader] += payout;
    }

    // ADMINISTRATION

    function setPriceSigner(
        address newSigner
    ) external onlyOwner {
        require(
            newSigner != address(0),
            "Invalid signer"
        );

        priceSigner = newSigner;

        emit PriceSignerUpdated(newSigner);
    }

    function setMaxPriceAge(
        uint256 newMaxAge
    ) external onlyOwner {
        require(
            newMaxAge > 0,
            "Invalid age"
        );

        maxPriceAge = newMaxAge;

        emit MaxPriceAgeUpdated(newMaxAge);
    }

    function setPaused(
        bool status
    ) external onlyOwner {
        paused = status;

        emit PauseUpdated(status);
    }

    // ACCOUNT INFORMATION

    function getAccount(
        address user
    )
        external
        view
        returns (
            uint256 available,
            uint256 reserved,
            uint256 total
        )
    {
        available = availableBalance[user];
        reserved = reservedMargin[user];
        total = available + reserved;
    }

    // POSITION INFORMATION

    function getPosition(
        uint256 positionId
    )
        external
        view
        returns (Position memory)
    {
        return positions[positionId];
    }

    // CONTRACT LIQUIDITY

    function getContractLiquidity()
        external
        view
        returns (
            uint256 balance,
            uint256 claims,
            uint256 freeLiquidity
        )
    {
        balance = address(this).balance;
        claims = totalUserClaims;

        freeLiquidity =
            balance > claims
                ? balance - claims
                : 0;
    }
}

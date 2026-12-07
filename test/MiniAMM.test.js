const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MiniAMM", function () {

    let tokenA;
    let tokenB;
    let amm;
    let owner;
    let alice;
    let bob;
    let ammAddress;
    let tokenAAddress;
    let tokenBAddress;

    const DEAD = "0x000000000000000000000000000000000000dEaD";

    beforeEach(async function () {

        [owner, alice, bob] = await ethers.getSigners();

        const Token = await ethers.getContractFactory("MockERC20");

        tokenA = await Token.deploy("Token A", "TKA");
        tokenB = await Token.deploy("Token B", "TKB");

        await tokenA.waitForDeployment();
        await tokenB.waitForDeployment();

        tokenAAddress = await tokenA.getAddress();
        tokenBAddress = await tokenB.getAddress();

        const MiniAMM = await ethers.getContractFactory("MiniAMM");

        amm = await MiniAMM.deploy(
            tokenAAddress,
            tokenBAddress
        );

        await amm.waitForDeployment();

        ammAddress = await amm.getAddress();

        for (const user of [owner, alice, bob]) {

            await tokenA.mint(
                user.address,
                100000000n
            );

            await tokenB.mint(
                user.address,
                100000000n
            );

            await tokenA.connect(user).approve(
                ammAddress,
                ethers.MaxUint256
            );

            await tokenB.connect(user).approve(
                ammAddress,
                ethers.MaxUint256
            );
        }
    });

    async function seedPool() {
        await amm.addLiquidity(
            1000000n,
            4000000n,
            0n
        );
    }

    // ========================================
    // STEP 1: Mathematical functions
    // ========================================

    it("1. Calculates the correct quote", async function () {

        expect(
            await amm.quote(100n, 1000n, 4000n)
        ).to.equal(400n);
    });

    it("2. Calculates correct swap output for 100 tokens", async function () {

        expect(
            await amm.getAmountOut(100n, 1000n, 1000n)
        ).to.equal(90n);
    });

    it("3. Calculates correct swap output for 500 tokens", async function () {

        expect(
            await amm.getAmountOut(500n, 1000n, 1000n)
        ).to.equal(332n);
    });

    it("4. Calculates correct swap output for 1000 tokens", async function () {

        expect(
            await amm.getAmountOut(1000n, 1000n, 1000n)
        ).to.equal(499n);
    });

    it("5. Allows zero rounded swap output", async function () {

        expect(
            await amm.getAmountOut(1n, 1000n, 1000n)
        ).to.equal(0n);
    });

    it("6. Rejects zero input", async function () {

        await expect(
            amm.getAmountOut(0n, 1000n, 1000n)
        ).to.be.revertedWith("zero amount");
    });

    it("7. Rejects zero reserves", async function () {

        await expect(
            amm.getAmountOut(100n, 0n, 1000n)
        ).to.be.revertedWith("zero reserves");
    });

    // ========================================
    // STEP 2: Adding liquidity
    // ========================================

    it("8. Creates initial liquidity", async function () {

        await seedPool();

        expect(await amm.reserveA())
            .to.equal(1000000n);

        expect(await amm.reserveB())
            .to.equal(4000000n);

        expect(await amm.totalSupply())
            .to.equal(2000000n);

        expect(await amm.balanceOf(owner.address))
            .to.equal(1999000n);
    });

    it("9. Locks minimum liquidity forever", async function () {

        await seedPool();

        expect(await amm.balanceOf(DEAD))
            .to.equal(1000n);
    });

    it("10. Adds proportional liquidity", async function () {

        await seedPool();

        await amm.connect(alice).addLiquidity(
            100000n,
            400000n,
            0n
        );

        expect(await amm.balanceOf(alice.address))
            .to.equal(200000n);

        expect(await amm.reserveA())
            .to.equal(1100000n);

        expect(await amm.reserveB())
            .to.equal(4400000n);
    });

    it("11. Does not take excess token B", async function () {

        await seedPool();

        const before = await tokenB.balanceOf(alice.address);

        await amm.connect(alice).addLiquidity(
            100000n,
            500000n,
            0n
        );

        const after = await tokenB.balanceOf(alice.address);

        expect(before - after)
            .to.equal(400000n);
    });

    it("12. Does not take excess token A", async function () {

        await seedPool();

        const before = await tokenA.balanceOf(alice.address);

        await amm.connect(alice).addLiquidity(
            200000n,
            400000n,
            0n
        );

        const after = await tokenA.balanceOf(alice.address);

        expect(before - after)
            .to.equal(100000n);
    });

    it("13. Rejects insufficient initial liquidity", async function () {

        await expect(
            amm.addLiquidity(100n, 100n, 0n)
        ).to.be.revertedWith(
            "insufficient initial liquidity"
        );
    });

    it("14. Protects liquidity deposits from slippage", async function () {

        await expect(
            amm.addLiquidity(
                1000000n,
                4000000n,
                3000000n
            )
        ).to.be.revertedWith("slippage");
    });

    // ========================================
    // STEP 3: Removing liquidity
    // ========================================

    it("15. Removes proportional liquidity", async function () {

        await seedPool();

        await amm.removeLiquidity(
            100000n,
            0n,
            0n
        );

        expect(await amm.reserveA())
            .to.equal(950000n);

        expect(await amm.reserveB())
            .to.equal(3800000n);

        expect(await amm.balanceOf(owner.address))
            .to.equal(1899000n);
    });

    it("16. Preserves locked liquidity after the last provider exits", async function () {

        await seedPool();

        const shares = await amm.balanceOf(owner.address);

        await amm.removeLiquidity(
            shares,
            0n,
            0n
        );

        expect(await amm.totalSupply())
            .to.equal(1000n);

        expect(await amm.reserveA())
            .to.equal(500n);

        expect(await amm.reserveB())
            .to.equal(2000n);
    });

    it("17. Protects liquidity withdrawals from slippage", async function () {

        await seedPool();

        await expect(
            amm.removeLiquidity(
                100000n,
                999999n,
                999999n
            )
        ).to.be.revertedWith("slippage");
    });

    // ========================================
    // STEP 4: Token swaps
    // ========================================

    it("18. Swaps token A for token B", async function () {

        await seedPool();

        const expected = await amm.getAmountOut(
            100000n,
            await amm.reserveA(),
            await amm.reserveB()
        );

        const before = await tokenB.balanceOf(alice.address);

        await amm.connect(alice).swap(
            tokenAAddress,
            100000n,
            expected,
            alice.address
        );

        const after = await tokenB.balanceOf(alice.address);

        expect(after - before)
            .to.equal(expected);

        expect(await amm.reserveA())
            .to.equal(1100000n);
    });

    it("19. Swaps token B for token A", async function () {

        await seedPool();

        const expected = await amm.getAmountOut(
            100000n,
            await amm.reserveB(),
            await amm.reserveA()
        );

        const before = await tokenA.balanceOf(bob.address);

        await amm.connect(bob).swap(
            tokenBAddress,
            100000n,
            expected,
            bob.address
        );

        const after = await tokenA.balanceOf(bob.address);

        expect(after - before)
            .to.equal(expected);
    });

    it("20. Rejects swaps exceeding the slippage limit", async function () {

        await seedPool();

        await expect(
            amm.connect(alice).swap(
                tokenAAddress,
                100000n,
                9999999n,
                alice.address
            )
        ).to.be.revertedWith("slippage");
    });

    it("21. Rejects swaps in an empty pool", async function () {

        await expect(
            amm.connect(alice).swap(
                tokenAAddress,
                100000n,
                0n,
                alice.address
            )
        ).to.be.revertedWith("empty pool");
    });

    // ========================================
    // STEP 5: Invariant and fuzz testing
    // ========================================

    it("22. Invariant: reserve product never decreases after 40 swaps", async function () {

        await seedPool();

        let seed = 42n;

        for (let i = 0; i < 40; i++) {

            seed = (seed * 1664525n + 1013904223n)
                % 4294967296n;

            const amount = seed % 10000n + 100n;

            const inputToken = seed % 2n === 0n
                ? tokenAAddress
                : tokenBAddress;

            const oldK =
                (await amm.reserveA()) *
                (await amm.reserveB());

            await amm.connect(alice).swap(
                inputToken,
                amount,
                0n,
                alice.address
            );

            const newK =
                (await amm.reserveA()) *
                (await amm.reserveB());

            expect(newK >= oldK).to.equal(true);
        }
    });

    it("23. Fuzz: output is always smaller than output reserve", async function () {

        let seed = 123n;

        for (let i = 0; i < 100; i++) {

            seed = (seed * 1664525n + 1013904223n)
                % 4294967296n;

            const amountIn = seed % 1000000n + 1n;

            const reserveIn = seed % 500000n + 1n;

            const reserveOut = seed % 800000n + 1n;

            const output = await amm.getAmountOut(
                amountIn,
                reserveIn,
                reserveOut
            );

            expect(output < reserveOut)
                .to.equal(true);
        }
    });

    // ========================================
    // BONUS 1: Required input
    // ========================================

    it("24. Calculates the required input amount", async function () {

        expect(
            await amm.getAmountIn(
                90n,
                1000n,
                1000n
            )
        ).to.equal(100n);
    });

    // ========================================
    // BONUS 2: Donations, sync and skim
    // ========================================

    it("25. Direct donations do not change reserves and sync updates them", async function () {

        await seedPool();

        await tokenA.transfer(
            ammAddress,
            50000n
        );

        expect(await amm.reserveA())
            .to.equal(1000000n);

        await amm.sync();

        expect(await amm.reserveA())
            .to.equal(1050000n);
    });

    it("26. Skim transfers excess tokens without changing reserves", async function () {

        await seedPool();

        await tokenA.transfer(
            ammAddress,
            50000n
        );

        const before = await tokenA.balanceOf(bob.address);

        await amm.skim(bob.address);

        const after = await tokenA.balanceOf(bob.address);

        expect(after - before)
            .to.equal(50000n);

        expect(await amm.reserveA())
            .to.equal(1000000n);

        expect(await tokenA.balanceOf(ammAddress))
            .to.equal(1000000n);
    });

});
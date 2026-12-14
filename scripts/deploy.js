const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
    const accounts = await ethers.getSigners();
    const owner = accounts[0];

    const Token = await ethers.getContractFactory("MockERC20");

    const tokenA = await Token.deploy("Token A", "TKA");
    const tokenB = await Token.deploy("Token B", "TKB");

    await tokenA.waitForDeployment();
    await tokenB.waitForDeployment();

    const MiniAMM = await ethers.getContractFactory("MiniAMM");

    const amm = await MiniAMM.deploy(
        await tokenA.getAddress(),
        await tokenB.getAddress()
    );

    await amm.waitForDeployment();

    const ammAddress = await amm.getAddress();

    for (const account of accounts.slice(0, 5)) {
        await (await tokenA.mint(
            account.address,
            ethers.parseEther("500")
        )).wait();

        await (await tokenB.mint(
            account.address,
            ethers.parseEther("500")
        )).wait();
    }

    await (await tokenA.mint(
        owner.address,
        ethers.parseEther("1000")
    )).wait();

    await (await tokenB.mint(
        owner.address,
        ethers.parseEther("4000")
    )).wait();

    await (await tokenA.approve(
        ammAddress,
        ethers.MaxUint256
    )).wait();

    await (await tokenB.approve(
        ammAddress,
        ethers.MaxUint256
    )).wait();

    await (await amm.addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("4000"),
        0
    )).wait();

    const config = {
        amm: ammAddress,
        tokenA: await tokenA.getAddress(),
        tokenB: await tokenB.getAddress(),
        accounts: accounts.slice(0, 5).map(a => a.address)
    };

    fs.writeFileSync(
        path.join(__dirname, "../frontend/config.json"),
        JSON.stringify(config, null, 2)
    );

    console.log("MiniAMM deployed successfully!");
    console.log("Token A:", config.tokenA);
    console.log("Token B:", config.tokenB);
    console.log("MiniAMM:", config.amm);
    console.log("Initial liquidity added.");
    console.log("Frontend configuration created.");
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
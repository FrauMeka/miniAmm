import { ethers } from "ethers";

const $ = id => document.getElementById(id);

const provider = new ethers.JsonRpcProvider(
    "http://127.0.0.1:8545"
);

const tokenABI = [
    "function balanceOf(address) view returns (uint256)",
    "function approve(address,uint256) returns (bool)",
    "function transfer(address,uint256) returns (bool)"
];

const ammABI = [
    "function reserveA() view returns (uint256)",
    "function reserveB() view returns (uint256)",
    "function totalSupply() view returns (uint256)",
    "function balanceOf(address) view returns (uint256)",
    "function getAmountOut(uint256,uint256,uint256) view returns (uint256)",
    "function addLiquidity(uint256,uint256,uint256) returns (uint256,uint256,uint256)",
    "function removeLiquidity(uint256,uint256,uint256) returns (uint256,uint256)",
    "function swap(address,uint256,uint256,address) returns (uint256)",
    "function sync()",
    "function skim(address)"
];

let config;
let signer;
let amm;
let tokenA;
let tokenB;
let busy = false;

const parse = value => ethers.parseEther(String(value));

const format = value =>
    Number(ethers.formatEther(value)).toLocaleString(
        "en-US",
        { maximumFractionDigits: 4 }
    );

function status(message, error = false) {
    $("status").textContent = message;
    $("status").style.color = error ? "#f87171" : "#34d399";
}

async function initialize() {
    try {
        const response = await fetch("./config.json");

        if (!response.ok) {
            throw new Error("Deploy the contracts first.");
        }

        config = await response.json();

        for (let i = 0; i < config.accounts.length; i++) {
            const option = document.createElement("option");

            option.value = i;
            option.textContent = `Account ${i + 1}`;

            $("account").appendChild(option);
        }

        await connectAccount();

        status("Connected to local blockchain.");

    } catch (error) {
        status(error.message, true);
    }
}

async function connectAccount() {
    signer = await provider.getSigner(
        Number($("account").value)
    );

    amm = new ethers.Contract(
        config.amm,
        ammABI,
        signer
    );

    tokenA = new ethers.Contract(
        config.tokenA,
        tokenABI,
        signer
    );

    tokenB = new ethers.Contract(
        config.tokenB,
        tokenABI,
        signer
    );

    $("address").textContent = await signer.getAddress();

    await refresh();
}

async function refresh() {
    const address = await signer.getAddress();

    const [
        reserveA,
        reserveB,
        balanceA,
        balanceB,
        lpBalance,
        supply
    ] = await Promise.all([
        amm.reserveA(),
        amm.reserveB(),
        tokenA.balanceOf(address),
        tokenB.balanceOf(address),
        amm.balanceOf(address),
        amm.totalSupply()
    ]);

    $("reserveA").textContent = format(reserveA);
    $("reserveB").textContent = format(reserveB);

    $("balanceA").textContent = format(balanceA);
    $("balanceB").textContent = format(balanceB);
    $("lpBalance").textContent = format(lpBalance);

    $("totalSupply").textContent = format(supply);

    $("price").textContent = reserveA > 0n
        ? (Number(reserveB) / Number(reserveA)).toFixed(2)
        : "0";

    $("invariant").textContent =
        (Number(reserveA * reserveB) / 1e36).toExponential(4);

    await estimate();
}

async function estimate() {
    if (!amm) return;

    try {
        const amount = parse($("swapAmount").value);
        const aToB = $("direction").value === "A";

        const reserveIn = aToB
            ? await amm.reserveA()
            : await amm.reserveB();

        const reserveOut = aToB
            ? await amm.reserveB()
            : await amm.reserveA();

        const output = await amm.getAmountOut(
            amount,
            reserveIn,
            reserveOut
        );

        $("estimated").textContent =
            format(output) + (aToB ? " TKB" : " TKA");

    } catch {
        $("estimated").textContent = "0";
    }
}

function addHistory(label, hash) {
    const item = document.createElement("div");

    item.className = "transaction";

    const title = document.createElement("strong");
    title.textContent = "✓ " + label;

    const details = document.createElement("small");
    details.textContent = hash;

    item.append(title, details);

    const history = $("history");

    if (history.querySelector("p")) {
        history.innerHTML = "";
    }

    history.prepend(item);
}

async function execute(label, action) {
    if (busy || !amm) return;

    busy = true;

    const buttons = document.querySelectorAll("button");

    buttons.forEach(button => button.disabled = true);
    $("account").disabled = true;

    try {
        status("Processing " + label + "...");

        const tx = await action();

        await tx.wait();

        addHistory(label, tx.hash);

        await refresh();

        status(label + " successful!");

    } catch (error) {
        status(
            error.reason ||
            error.shortMessage ||
            error.message,
            true
        );

    } finally {
        busy = false;

        buttons.forEach(button => button.disabled = false);
        $("account").dis$("account").disabled = walletConnected;abled = false;
    }
}

$("swapButton").onclick = () =>
    execute("Token swap", async () => {

        const amount = parse($("swapAmount").value);
        const aToB = $("direction").value === "A";

        const token = aToB ? tokenA : tokenB;

        const tokenAddress = aToB
            ? config.tokenA
            : config.tokenB;

        const reserveIn = aToB
            ? await amm.reserveA()
            : await amm.reserveB();

        const reserveOut = aToB
            ? await amm.reserveB()
            : await amm.reserveA();

        const expected = await amm.getAmountOut(
            amount,
            reserveIn,
            reserveOut
        );

        const slippage = Number($("slippage").value);

        if (!Number.isFinite(slippage) ||
            slippage < 0 || slippage > 100) {
            throw new Error("Invalid slippage tolerance.");
        }

        const basisPoints = BigInt(
            Math.round(slippage * 100)
        );

        const minimum =
            expected * (10000n - basisPoints) / 10000n;

        await (await token.approve(
            config.amm,
            amount
        )).wait();

        return amm.swap(
            tokenAddress,
            amount,
            minimum,
            await signer.getAddress()
        );
    });

$("addButton").onclick = () =>
    execute("Add liquidity", async () => {

        const amountA = parse($("addA").value);
        const amountB = parse($("addB").value);

        await (await tokenA.approve(
            config.amm,
            amountA
        )).wait();

        await (await tokenB.approve(
            config.amm,
            amountB
        )).wait();

        return amm.addLiquidity(
            amountA,
            amountB,
            parse($("minShares").value)
        );
    });

$("removeButton").onclick = () =>
    execute("Remove liquidity", async () => {

        return amm.removeLiquidity(
            parse($("removeShares").value),
            parse($("minA").value),
            parse($("minB").value)
        );
    });

$("donateButton").onclick = () =>
    execute("Donate 100 TKA", async () => {

        return tokenA.transfer(
            config.amm,
            parse("100")
        );
    });

$("syncButton").onclick = () =>
    execute("Sync reserves", () => amm.sync());

$("skimButton").onclick = () =>
    execute("Skim excess tokens", async () => {

        return amm.skim(
            await signer.getAddress()
        );
    });

$("account").onchange = async () => {
    try {
        await connectAccount();
        status("Account switched.");
    } catch (error) {
        status(error.message, true);
    }
};

$("swapAmount").oninput = estimate;
$("direction").onchange = estimate;

document.querySelectorAll(".tab").forEach(tab => {

    tab.onclick = () => {

        document.querySelectorAll(".tab").forEach(t =>
            t.classList.remove("active")
        );

        document.querySelectorAll(".tab-content").forEach(content =>
            content.classList.remove("active")
        );

        tab.classList.add("active");

        $(tab.dataset.tab).classList.add("active");
    };
});

initialize();
let walletConnected = false;

async function connectMetaMask() {
    try {
        if (busy) return;

        if (!config) {
            throw new Error("Deploy contracts first.");
        }

        if (!window.ethereum) {
            throw new Error("MetaMask is not installed.");
        }

        await window.ethereum.request({
            method: "eth_requestAccounts"
        });

        await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: "0x7a69" }]
        });

        const walletProvider =
            new ethers.BrowserProvider(window.ethereum);

        const network = await walletProvider.getNetwork();

        if (network.chainId !== 31337n) {
            throw new Error("Select Hardhat Local.");
        }

        signer = await walletProvider.getSigner();

        const address = await signer.getAddress();

        amm = new ethers.Contract(
            config.amm, ammABI, signer
        );

        tokenA = new ethers.Contract(
            config.tokenA, tokenABI, signer
        );

        tokenB = new ethers.Contract(
            config.tokenB, tokenABI, signer
        );

        walletConnected = true;

        $("address").textContent = address;
        $("account").disabled = true;

        $("connectWallet").textContent =
            address.slice(0, 6) + "..." + address.slice(-4);

        $("connectWallet").classList.add("connected");
        $("disconnectWallet").hidden = false;

        await refresh();

        status("MetaMask connected successfully!");

    } catch (error) {
        status(error.shortMessage || error.message, true);
    }
}

$("connectWallet").onclick = connectMetaMask;

$("disconnectWallet").onclick = async () => {
    if (busy) return;
    window.location.reload();
};

if (window.ethereum) {
    window.ethereum.on("accountsChanged", () => {
        if (walletConnected) window.location.reload();
    });

    window.ethereum.on("chainChanged", () => {
        if (walletConnected) window.location.reload();
    });
}
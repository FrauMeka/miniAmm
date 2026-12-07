const fs = require("fs");

const reserveA = 1000000;
const reserveB = 4000000;

const amounts = [
    10000,
    50000,
    100000,
    250000,
    500000,
    1000000
];

const initialPrice = reserveB / reserveA;

let markdown = "# Price Impact Analysis\n\n";

markdown += "Initial reserves: 1,000,000 TKA and 4,000,000 TKB.\n\n";

markdown += "| Input A | Output B | Execution Price | Price Impact |\n";
markdown += "|---:|---:|---:|---:|\n";

const impacts = [];

for (const amount of amounts) {

    const inWithFee = amount * 997;

    const output = Math.floor(
        inWithFee * reserveB /
        (reserveA * 1000 + inWithFee)
    );

    const executionPrice = output / amount;

    const impact =
        (1 - executionPrice / initialPrice) * 100;

    impacts.push(impact);

    markdown += `| ${amount} | ${output} | ${executionPrice.toFixed(4)} | ${impact.toFixed(2)}% |\n`;
}

markdown += "\n## Price Impact Chart\n\n";
markdown += "```mermaid\n";
markdown += "xychart-beta\n";
markdown += '    title "Trade Size vs Price Impact"\n';
markdown += `    x-axis [${amounts.join(", ")}]\n`;
markdown += '    y-axis "Price Impact (%)" 0 --> 60\n';
markdown += `    bar [${impacts.map(x => x.toFixed(2)).join(", ")}]\n`;
markdown += "```\n";

markdown += "\nLarger trades cause greater price impact because the pool follows the constant-product formula.\n";

fs.mkdirSync("docs", { recursive: true });

fs.writeFileSync(
    "docs/price-impact.md",
    markdown
);

console.log("Price impact analysis created successfully!");
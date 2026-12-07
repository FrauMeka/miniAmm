# Price Impact Analysis

Initial reserves: 1,000,000 TKA and 4,000,000 TKB.

| Input A | Output B | Execution Price | Price Impact |
|---:|---:|---:|---:|
| 10000 | 39486 | 3.9486 | 1.29% |
| 50000 | 189931 | 3.7986 | 5.03% |
| 100000 | 362644 | 3.6264 | 9.34% |
| 250000 | 798078 | 3.1923 | 20.19% |
| 500000 | 1330663 | 2.6613 | 33.47% |
| 1000000 | 1996995 | 1.9970 | 50.08% |

## Price Impact Chart

```mermaid
xychart-beta
    title "Trade Size vs Price Impact"
    x-axis [10000, 50000, 100000, 250000, 500000, 1000000]
    y-axis "Price Impact (%)" 0 --> 60
    bar [1.29, 5.03, 9.34, 20.19, 33.47, 50.08]
```

Larger trades cause greater price impact because the pool follows the constant-product formula.

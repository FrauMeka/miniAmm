// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title MiniAMM — a constant-product market maker (Uniswap V2 idea) for ONE pair of tokens (STUDENT STARTER)
/// @notice x * y = k. Liquidity providers deposit both tokens and receive LP shares (this contract IS the LP token).
///         Traders swap one token for the other and pay a 0.3% fee that stays in the pool.
contract MiniAMM is ERC20, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============================================================
    //  PROVIDED PART (identical to the student starter file)
    // ============================================================
    uint256 public constant MINIMUM_LIQUIDITY = 1000;   // shares locked forever at the first deposit
    address public constant DEAD = address(0xdEaD);     // where the locked shares live
    uint256 public constant FEE_NUMERATOR = 997;        // 0.3% fee  ->  trader keeps 997/1000 of the input
    uint256 public constant FEE_DENOMINATOR = 1000;

    IERC20 public immutable tokenA;
    IERC20 public immutable tokenB;
    uint256 public reserveA;    // the pool's INTERNAL accounting of tokenA (not balanceOf!)
    uint256 public reserveB;

    event LiquidityAdded(address indexed provider, uint256 amountA, uint256 amountB, uint256 shares);
    event LiquidityRemoved(address indexed provider, uint256 amountA, uint256 amountB, uint256 shares);
    event Swap(address indexed sender, address indexed tokenIn, uint256 amountIn, uint256 amountOut, address indexed to);

    constructor(IERC20 a, IERC20 b) ERC20("MiniAMM LP", "MLP") {
        require(address(a) != address(0) && address(b) != address(0), "zero token");
        require(address(a) != address(b), "identical tokens");
        tokenA = a;
        tokenB = b;
    }

    // ============================================================
    //  YOUR CODE STARTS HERE
    // ============================================================

    // ------------------------------------------------------------
    // STEP 1 — Pure mathematics
    // ------------------------------------------------------------

    /// @notice Calculates the amount of another token required
    /// to maintain the current pool ratio.
    /// @param amountIn Input token amount.
    /// @param reserveIn Reserve of the input token.
    /// @param reserveOut Reserve of the other token.
    /// @return Proportional amount of the other token.
    function quote(
        uint256 amountIn,
        uint256 reserveIn,
        uint256 reserveOut
    ) public pure returns (uint256) {
        require(amountIn > 0, "zero amount");
        require(
            reserveIn > 0 && reserveOut > 0,
            "zero reserves"
        );

        return amountIn * reserveOut / reserveIn;
    }

    /// @notice Calculates swap output including a 0.3% fee.
    /// @param amountIn Input token amount.
    /// @param reserveIn Reserve of the input token.
    /// @param reserveOut Reserve of the output token.
    /// @return Output token amount.
    function getAmountOut(
        uint256 amountIn,
        uint256 reserveIn,
        uint256 reserveOut
    ) public pure returns (uint256) {
        require(amountIn > 0, "zero amount");
        require(
            reserveIn > 0 && reserveOut > 0,
            "zero reserves"
        );

        uint256 inWithFee = amountIn * FEE_NUMERATOR;

        uint256 numerator = inWithFee * reserveOut;

        uint256 denominator =
            reserveIn * FEE_DENOMINATOR + inWithFee;

        return numerator / denominator;
    }

    // ------------------------------------------------------------
    // STEP 2 — Add liquidity
    // ------------------------------------------------------------

    /// @notice Deposits tokens into the pool and mints LP shares.
    /// @dev Both tokens must be approved before calling.
    /// @param amountADesired Desired amount of token A.
    /// @param amountBDesired Desired amount of token B.
    /// @param minShares Minimum acceptable LP shares.
    /// @return usedA Actual amount of token A deposited.
    /// @return usedB Actual amount of token B deposited.
    /// @return shares LP shares minted to the caller.
    function addLiquidity(
        uint256 amountADesired,
        uint256 amountBDesired,
        uint256 minShares
    )
        external
        nonReentrant
        returns (
            uint256 usedA,
            uint256 usedB,
            uint256 shares
        )
    {
        require(
            amountADesired > 0 && amountBDesired > 0,
            "zero amount"
        );

        uint256 supply = totalSupply();

        if (supply == 0) {
            // First liquidity deposit
            usedA = amountADesired;
            usedB = amountBDesired;

            uint256 liquidity = Math.sqrt(usedA * usedB);

            require(
                liquidity > MINIMUM_LIQUIDITY,
                "insufficient initial liquidity"
            );

            shares = liquidity - MINIMUM_LIQUIDITY;

        } else {
            // Subsequent deposits preserve the pool ratio
            uint256 optimalB = quote(
                amountADesired,
                reserveA,
                reserveB
            );

            if (optimalB <= amountBDesired) {
                usedA = amountADesired;
                usedB = optimalB;

            } else {
                uint256 optimalA = quote(
                    amountBDesired,
                    reserveB,
                    reserveA
                );

                usedA = optimalA;
                usedB = amountBDesired;
            }

            shares = Math.min(
                usedA * supply / reserveA,
                usedB * supply / reserveB
            );
        }

        // Slippage protection
        require(shares > 0, "zero shares");
        require(shares >= minShares, "slippage");

        // Transfer only the required amounts
        tokenA.safeTransferFrom(
            msg.sender,
            address(this),
            usedA
        );

        tokenB.safeTransferFrom(
            msg.sender,
            address(this),
            usedB
        );

        // Permanently lock the initial minimum liquidity
        if (supply == 0) {
            _mint(DEAD, MINIMUM_LIQUIDITY);
        }

        // Mint LP shares to the liquidity provider
        _mint(msg.sender, shares);

        // Update internal reserves
        reserveA += usedA;
        reserveB += usedB;

        emit LiquidityAdded(
            msg.sender,
            usedA,
            usedB,
            shares
        );
    }

    // ------------------------------------------------------------
    // STEP 3 — Remove liquidity
    // ------------------------------------------------------------

    /// @notice Burns LP shares and returns proportional tokens.
    /// @param shares Number of LP shares to burn.
    /// @param minAmountA Minimum acceptable amount of token A.
    /// @param minAmountB Minimum acceptable amount of token B.
    /// @return amountA Amount of token A returned.
    /// @return amountB Amount of token B returned.
    function removeLiquidity(
        uint256 shares,
        uint256 minAmountA,
        uint256 minAmountB
    )
        external
        nonReentrant
        returns (
            uint256 amountA,
            uint256 amountB
        )
    {
        require(shares > 0, "zero shares");

        uint256 supply = totalSupply();

        require(supply > 0, "empty pool");

        // Calculate proportional withdrawal amounts
        amountA = shares * reserveA / supply;
        amountB = shares * reserveB / supply;

        require(
            amountA > 0 && amountB > 0,
            "zero output"
        );

        // Slippage protection
        require(
            amountA >= minAmountA &&
            amountB >= minAmountB,
            "slippage"
        );

        // Burn the caller's LP shares
        _burn(msg.sender, shares);

        // Update reserves before external transfers
        reserveA -= amountA;
        reserveB -= amountB;

        // Return tokens to the liquidity provider
        tokenA.safeTransfer(msg.sender, amountA);
        tokenB.safeTransfer(msg.sender, amountB);

        emit LiquidityRemoved(
            msg.sender,
            amountA,
            amountB,
            shares
        );
    }

    // ------------------------------------------------------------
    // STEP 4 — Swap tokens
    // ------------------------------------------------------------

    /// @notice Exchanges an exact input amount for another token.
    /// @dev The input token must be approved before calling.
    /// @param tokenIn Address of the input token.
    /// @param amountIn Amount of tokens to exchange.
    /// @param minAmountOut Minimum acceptable output amount.
    /// @param to Address receiving the output tokens.
    /// @return amountOut Actual output token amount.
    function swap(
        IERC20 tokenIn,
        uint256 amountIn,
        uint256 minAmountOut,
        address to
    )
        external
        nonReentrant
        returns (uint256 amountOut)
    {
        require(
            tokenIn == tokenA || tokenIn == tokenB,
            "invalid token"
        );

        require(to != address(0), "zero recipient");
        require(amountIn > 0, "zero amount");

        require(
            reserveA > 0 && reserveB > 0,
            "empty pool"
        );

        // Determine the swap direction
        bool aToB = tokenIn == tokenA;

        IERC20 tokenOut = aToB ? tokenB : tokenA;

        uint256 reserveIn = aToB ? reserveA : reserveB;
        uint256 reserveOut = aToB ? reserveB : reserveA;

        // Calculate output including the trading fee
        amountOut = getAmountOut(
            amountIn,
            reserveIn,
            reserveOut
        );

        require(amountOut > 0, "zero output");

        // Slippage protection
        require(
            amountOut >= minAmountOut,
            "slippage"
        );

        // Receive input tokens
        tokenIn.safeTransferFrom(
            msg.sender,
            address(this),
            amountIn
        );

        // Update reserves before sending output tokens
        if (aToB) {
            reserveA += amountIn;
            reserveB -= amountOut;
        } else {
            reserveB += amountIn;
            reserveA -= amountOut;
        }

        // Send output tokens to the recipient
        tokenOut.safeTransfer(to, amountOut);

        emit Swap(
            msg.sender,
            address(tokenIn),
            amountIn,
            amountOut,
            to
        );
    }

    // ------------------------------------------------------------
    // STEP 5 — Security
    // ------------------------------------------------------------
    // Reentrancy protection is implemented using nonReentrant
    // on all pool operations that modify reserves or transfer tokens.
    //
    // Reserves are updated before outgoing token transfers.
    //
    // Internal reserve accounting prevents direct token donations
    // from automatically changing the swap price.
    //
    // Minimum output and share requirements protect against
    // excessive slippage.
    //
    // MINIMUM_LIQUIDITY permanently locks the first 1000 LP shares.

    // ------------------------------------------------------------
    // BONUS 1 — Calculate required input
    // ------------------------------------------------------------

    /// @notice Calculates the input required for a desired output.
    /// @param amountOut Desired output token amount.
    /// @param reserveIn Reserve of the input token.
    /// @param reserveOut Reserve of the output token.
    /// @return Required input token amount.
    function getAmountIn(
        uint256 amountOut,
        uint256 reserveIn,
        uint256 reserveOut
    ) public pure returns (uint256) {
        require(amountOut > 0, "zero amount");
        require(reserveIn > 0, "zero reserve");

        require(
            amountOut < reserveOut,
            "insufficient liquidity"
        );

        uint256 numerator =
            reserveIn * amountOut * FEE_DENOMINATOR;

        uint256 denominator =
            (reserveOut - amountOut) * FEE_NUMERATOR;

        // Round up in favor of the pool
        return numerator / denominator + 1;
    }

    // ------------------------------------------------------------
    // BONUS 2 — Handle token donations
    // ------------------------------------------------------------

    /// @notice Updates internal reserves to actual token balances.
    /// @dev Can be called by any account.
    function sync() external nonReentrant {
        reserveA = tokenA.balanceOf(address(this));
        reserveB = tokenB.balanceOf(address(this));
    }

    /// @notice Transfers excess tokens without changing reserves.
    /// @param to Address receiving the excess tokens.
    function skim(address to) external nonReentrant {
        require(to != address(0), "zero recipient");

        uint256 balanceA = tokenA.balanceOf(address(this));
        uint256 balanceB = tokenB.balanceOf(address(this));

        if (balanceA > reserveA) {
            tokenA.safeTransfer(
                to,
                balanceA - reserveA
            );
        }

        if (balanceB > reserveB) {
            tokenB.safeTransfer(
                to,
                balanceB - reserveB
            );
        }
    }
}
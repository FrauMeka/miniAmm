## How to Run the Project

### 1. Prerequisites

Make sure you have the following installed:

- Node.js and npm
- Git
- Visual Studio Code (recommended)
- MetaMask browser extension (optional)

### 2. Clone the Repository

Open a terminal and run:

```bash
git clone https://github.com/FrauMeka/miniAmm.git
cd miniAmm
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start the Local Blockchain

Open the first terminal and run:

```bash
npm run chain
```

This starts a local Hardhat blockchain with test accounts and test ETH.

Keep this terminal running.

### 5. Deploy the Smart Contracts

Open a second terminal in the project directory and run:

```bash
npm run deploy
```

This command deploys Token A, Token B, and the MiniAMM smart contract. It also creates initial token balances, adds liquidity to the pool, and generates the frontend configuration.

### 6. Start the Frontend

Open a third terminal in the project directory and run:

```bash
npm run dev
```

Open the following address in your browser:

http://127.0.0.1:5173

### 7. Using the Application

The application allows users to:

- Swap Token A for Token B and vice versa.
- Add liquidity to the pool.
- Remove liquidity and receive tokens back.
- View personal token balances.
- Monitor pool reserves and the current exchange rate.
- Switch between local test accounts.
- Connect a MetaMask wallet.

The trading fee is 0.3% per swap.

### 8. Connect MetaMask (Optional)

Add a custom network in MetaMask using the following settings:

| Setting | Value |
|---|---|
| Network Name | Hardhat Local |
| RPC URL | http://127.0.0.1:8545 |
| Chain ID | 31337 |
| Currency Symbol | ETH |

Import one of the test accounts provided by the Hardhat node. Then open the frontend and click **Connect Wallet**.

Only use Hardhat test accounts for local development. Never send real funds to these accounts.

### 9. Run Automated Tests

To check the smart contract functionality, run:

```bash
npx hardhat test
```

To check test coverage, run:

```bash
npx hardhat coverage
```

### 10. Stop or Reset the Project

Press `Ctrl + C` in the running terminals to stop the application.

To reset the local blockchain and restore the initial balances, restart the blockchain, deploy the contracts again, and start the frontend.

### Important Note

This project is developed for educational purposes. All tokens and funds used in the local blockchain are for testing only and have no real monetary value.
![Uploading Screenshot 2026-12-15 at 12.13.28 PM.png…]()

import { network } from "hardhat";

const { ethers } = await network.connect({ network: "sepolia", chainType: "l1" });

/**
 * Token-to-token swap (swapTokenForToken) on Sepolia.
 * Env: SWAPPER_ADDRESS, TOKEN_A (sell), TOKEN_B (receive), TOKEN_A_AMOUNT (e.g. "1"), MIN_AMOUNT_OUT (optional).
 *
 * npx hardhat run scripts/interact-token-to-token.ts --network sepolia
 */
async function main() {
  const [caller] = await ethers.getSigners();
  console.log("Caller:", caller.address);

  const swapperAddress = process.env.SWAPPER_ADDRESS;
  if (!swapperAddress) throw new Error("SWAPPER_ADDRESS env var must be set");

  const tokenInAddress = process.env.TOKEN_A;
  const tokenOutAddress = process.env.TOKEN_B;
  if (!tokenInAddress || !tokenOutAddress) {
    throw new Error("TOKEN_A and TOKEN_B env vars must be set");
  }

  const amountStr = process.env.TOKEN_A_AMOUNT ?? "1";
  const erc20In = await ethers.getContractAt(
    [
      "function decimals() view returns (uint8)",
      "function symbol() view returns (string)",
      "function balanceOf(address) view returns (uint256)",
      "function approve(address,uint256) returns (bool)",
    ],
    tokenInAddress,
  );
  const [decimalsIn, symbolIn, balance] = await Promise.all([
    erc20In.decimals(),
    erc20In.symbol(),
    erc20In.balanceOf(caller.address),
  ]);
  const amountIn = ethers.parseUnits(amountStr, decimalsIn);

  if (balance < amountIn) {
    throw new Error(
      `Insufficient ${symbolIn}: have ${ethers.formatUnits(balance, decimalsIn)}, need ${amountStr}`,
    );
  }

  console.log(`Approving swapper to spend ${amountStr} ${symbolIn}...`);
  await (await erc20In.approve(swapperAddress, amountIn)).wait();

  const minAmountOut =
    process.env.MIN_AMOUNT_OUT !== undefined ? BigInt(process.env.MIN_AMOUNT_OUT) : 0n;

  const swapper = await ethers.getContractAt(
    "EthToTokenUniswapV3Swapper",
    swapperAddress,
  );

  const tokenOut = await ethers.getContractAt(
    "function symbol() view returns (string)",
    tokenOutAddress,
  );
  const symbolOut = await tokenOut.symbol();

  console.log(`Swapping ${amountStr} ${symbolIn} for ${symbolOut} (minOut: ${minAmountOut})...`);
  const tx = await swapper.swapTokenForToken(
    tokenInAddress,
    tokenOutAddress,
    amountIn,
    minAmountOut,
  );
  console.log("Swap tx hash:", tx.hash);

  const receipt = await tx.wait();
  if (!receipt) throw new Error("Transaction was not mined");
  console.log("Swap confirmed in block:", receipt.blockNumber);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

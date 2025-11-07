import { initSDK } from "./initSdk";

import {
  AmmV4Keys,
  AmmV5Keys,
  ApiV3PoolInfoStandardItem,
  Percent,
  TokenAmount,
  toToken,
} from "@raydium-io/raydium-sdk-v2";
import BN from "bn.js";
import Decimal from "decimal.js";
import fs from "fs";
import { LIQUIDITY_SOL_AMOUNT, POOL_ID } from "./constant/constant";

// ================= Add Liquidity ===================

export async function AddLiquidity(poolId: string) {
  try {
    const raydium = await initSDK();

    let poolKeys: AmmV4Keys | AmmV5Keys | undefined;
    let poolInfo: ApiV3PoolInfoStandardItem;

    if (raydium.cluster === "mainnet") {
      const data = await raydium.api.fetchPoolById({ ids: poolId });
      poolInfo = data[0] as ApiV3PoolInfoStandardItem;
    } else {
      const data = await raydium.liquidity.getPoolInfoFromRpc({ poolId });
      poolInfo = data.poolInfo;
      poolKeys = data.poolKeys;
    }

    const inputAmount = LIQUIDITY_SOL_AMOUNT.toString();

    const r = raydium.liquidity.computePairAmount({
      poolInfo,
      amount: inputAmount,
      baseIn: true,
      slippage: new Percent(1, 100),
    });

    const { execute } = await raydium.liquidity.addLiquidity({
      poolInfo,
      poolKeys,
      amountInA: new TokenAmount(
        toToken(poolInfo.mintA),
        new Decimal(inputAmount).mul(10 ** poolInfo.mintA.decimals).toFixed(0)
      ),
      amountInB: new TokenAmount(
        toToken(poolInfo.mintB),
        new Decimal(r.maxAnotherAmount.toExact())
          .mul(10 ** poolInfo.mintB.decimals)
          .toFixed(0)
      ),
      otherAmountMin: r.minAnotherAmount,
      fixedSide: "a",
      txVersion: undefined,
    });

    const { txId } = await execute({ sendAndConfirm: true });
    console.log("Liquidity added:", {
      txId: `https://explorer.solana.com/tx/${txId}?cluster=devnet`,
    });
  } catch (error) {
    console.log("Error", error);
  }
}
AddLiquidity(POOL_ID);
